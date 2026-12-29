"""Revision-bound score versions. Only the arrangement's MIDI parts may be updated."""

import hashlib
import json
from pathlib import Path
from typing import Annotated, Literal

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field, model_validator
from .voice_profiles import VOICES
from .music_publication import parse_import


ARTISTS = json.loads((Path(__file__).parent / "static" / "arranger_artists.json").read_text(encoding="utf-8"))

Style = Literal[
    "funky",
    "house",
    "blues",
    "motown",
    "soul",
    "dance",
    "lounge",
    "jazz",
    "bossa-nova",
    "samba",
    "reggae",
    "ska",
    "disco",
    "pop",
    "rock",
    "hard-rock",
    "indie",
    "unplugged",
    "country",
    "bluegrass",
    "orchestral",
    "synthwave",
    "lofi",
    "neo-soul",
    "gospel",
    "latin-jazz",
    "fusion",
    "hip-hop",
    "trap",
    "techno",
    "drum-and-bass",
    "afrobeat",
    "progressive-rock",
    "ballad",
    "60s",
    "70s",
    "80s",
    "90s",
    "power-ballad",
    "pop-rnb",
    "funk-pop",
    "soul-funk",
    "symphonic-rock",
    "space-rock",
    "new-wave",
    "quiet-storm",
    "adult-contemporary",
    "arena-rock",
    "2000s",
    "2010s",
    "2020s",
    "latin-pop",
    "reggaeton",
    "italian-pop",
    "modern-pop",
    "urban-rnb",
]


class Section(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    kind: Literal["intro", "verse", "pre", "chorus", "bridge", "solo", "outro"]
    units: int = Field(ge=1, le=16)
    energy: int = Field(ge=30, le=100)
    style: Style | Literal[""] = ""
    lead: bool
    choir: bool
    duet: Literal["off", "harmony", "answer"]


class Arrangement(BaseModel):
    model_config = ConfigDict(extra="forbid")
    source: str = Field(pattern=r"^[A-Za-z0-9_-]{1,64}$")
    start: int = Field(ge=0, lt=86400000)
    end: int = Field(gt=0, le=86400000)
    bpm: float = Field(ge=40, le=240, allow_inf_nan=False)
    key: str = Field(pattern=r"^(auto|[A-G][#b]?m?)$")
    style: Style
    artist: str = Field(default="", max_length=64)
    choir: Literal["none", "gospel", "canon", "pop", "harmony", "jazz", "unison"]
    form: Literal["keep", "develop", "blocks"]
    blocks: list[Section] = Field(default_factory=list, max_length=24)
    programs: dict[Literal["bass", "keys", "accent"], Annotated[int, Field(ge=0, le=127, strict=True)]] = Field(
        default_factory=dict
    )
    duet_singer: str = "leo"
    duet_lyrics: list[Annotated[str, Field(min_length=1, max_length=64)]] = Field(
        default_factory=list, max_length=10000
    )
    language: Literal["it", "en"]
    lyrics: list[Annotated[str, Field(min_length=1, max_length=64)]] = Field(min_length=1, max_length=10000)
    singer: str = "alba"
    ensemble: list[str] = Field(default_factory=list, max_length=8)
    doubled: bool = False
    choir_lyrics: dict[str, list[Annotated[str, Field(min_length=1, max_length=64)]]] = Field(
        default_factory=dict, max_length=4
    )

    @model_validator(mode="after")
    def check_cast(self):
        if self.artist and self.artist not in ARTISTS:
            raise ValueError("Unknown arrangement reference")
        if (self.form == "blocks") != bool(self.blocks) or self.blocks and not any(b.lead for b in self.blocks):
            raise ValueError("Invalid arrangement form")
        if (
            self.duet_singer not in VOICES
            or self.singer not in VOICES
            or (self.ensemble and len(self.ensemble) != 8)
            or any(v not in VOICES for v in self.ensemble)
        ):
            raise ValueError("Unknown arrangement singer or incomplete cast")
        return self

    replace: str = Field(default="", pattern=r"^$|^[0-9a-f]{32}$")


def parse(data):
    raw = json.loads(data)
    if not isinstance(raw, dict):
        raise ValueError("Invalid arrangement")
    cfg = Arrangement.model_validate(raw.pop("arrangement", None))
    pub, expected, result = parse_import(json.dumps(raw, allow_nan=False).encode())
    ids = {p.id for p in result.parts}
    duet = next((p for p in result.parts if p.id == "duet"), None)
    if bool(duet) != any(b.lead and b.duet != "off" for b in cfg.blocks) or len(cfg.duet_lyrics) != (
        len(duet.notes) if duet else 0
    ):
        raise ValueError("Mismatched duet")
    if cfg.choir_lyrics:
        sizes = {p.id: len(p.notes) for p in result.parts if p.id.startswith("choir")}
        if {key: len(words) for key, words in cfg.choir_lyrics.items()} != sizes:
            raise ValueError("Mismatched choir lyrics")
    if (
        cfg.end <= cfg.start
        or cfg.end - cfg.start > 600000
        or result.offset_ms != cfg.start
        or result.alternatives
        or not {"lead", "drums", "bass", "keys"} <= ids
        or ids - {"lead", "duet", "drums", "bass", "keys", "accent", "choir0", "choir1", "choir2", "choir3"}
        or any(
            p.source_model != "mta-arranger-1" or not p.notes or p.controls or p.program is None for p in result.parts
        )
        or any(n.start_ms + n.duration_ms > 601000 for p in result.parts for n in p.notes)
    ):
        raise ValueError("Invalid arrangement parts or selection")
    return pub, expected, result, cfg


def fingerprint(track):
    # Include clips, MIDI, name, instrument, routing and timing. Mixer-only edits survive.
    data = track.model_dump(
        mode="json",
        exclude={
            "music_generation",
            "waveform_peaks",
            "waveform_revision",
            "volume_db",
            "gain_db",
            "pan",
            "mute",
            "solo",
            "color",
            "inserts",
        },
    )
    return hashlib.sha256(json.dumps(data, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


def stamp(track, cfg):
    receipt = cfg.model_dump(exclude={"replace", "lyrics", "choir_lyrics", "duet_lyrics"})
    receipt.update(backend="mta-arranger-1", fingerprint=fingerprint(track))
    if track.music_part_id == "lead":
        receipt["lyrics"] = cfg.lyrics
    elif track.music_part_id == "duet":
        receipt["lyrics"] = cfg.duet_lyrics
        receipt["singer"] = cfg.duet_singer
    elif track.music_part_id in cfg.choir_lyrics:
        receipt["lyrics"] = cfg.choir_lyrics[track.music_part_id]
        if cfg.ensemble:
            receipt["singer"] = cfg.ensemble[int(track.music_part_id[-1])]
    track.music_generation = receipt


def prior_parts(project, cfg, result):
    if not any(t.id == cfg.source and (not cfg.replace or t.music_result_id != cfg.replace) for t in project.tracks):
        raise HTTPException(409, "Original guide missing or part of the arrangement")
    if not cfg.replace:
        return {}
    previous = [t for t in project.tracks if t.music_result_id == cfg.replace]
    if (
        cfg.replace not in project.music_imports
        or len(previous) != len(result.parts)
        or {t.music_part_id for t in previous} != {p.id for p in result.parts}
    ):
        raise HTTPException(409, "Parts changed. Save a new arrangement version.")
    for t in previous:
        meta = t.music_generation
        if (
            t.kind != "midi"
            or meta.get("backend") != "mta-arranger-1"
            or meta.get("source") != cfg.source
            or meta.get("fingerprint") != fingerprint(t)
        ):
            raise HTTPException(409, "Manual edits detected. Save a new version to preserve them.")
    return {t.music_part_id: t for t in previous}
