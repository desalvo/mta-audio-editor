"""Revision-bound score versions. Only the arrangement's MIDI parts may be updated."""

import hashlib
import json
from typing import Annotated, Literal

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field, model_validator
from .voice_profiles import VOICES
from .music_publication import parse_import


class Arrangement(BaseModel):
    model_config = ConfigDict(extra="forbid")
    source: str = Field(pattern=r"^[A-Za-z0-9_-]{1,64}$")
    start: int = Field(ge=0, lt=86400000)
    end: int = Field(gt=0, le=86400000)
    bpm: float = Field(ge=40, le=240, allow_inf_nan=False)
    key: str = Field(pattern=r"^(auto|[A-G][#b]?m?)$")
    style: Literal[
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
    ]
    choir: Literal["none", "gospel", "canon", "pop", "harmony", "jazz", "unison"]
    form: Literal["keep", "develop"]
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
        if (
            self.singer not in VOICES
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
        or ids - {"lead", "drums", "bass", "keys", "accent", "choir0", "choir1", "choir2", "choir3"}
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
    receipt = cfg.model_dump(exclude={"replace", "lyrics", "choir_lyrics"})
    receipt.update(backend="mta-arranger-1", fingerprint=fingerprint(track))
    if track.music_part_id == "lead":
        receipt["lyrics"] = cfg.lyrics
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
