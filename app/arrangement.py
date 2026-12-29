"""Revision-bound score versions. Only the arrangement's MIDI parts may be updated."""

import hashlib
import json
import re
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


class Solo(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    program: int
    mode: Literal["auto", "motif", "pattern", "improv", "guide"]
    variation: int = Field(ge=1, le=32)


SOLO_PROGRAMS = {
    0,
    4,
    7,
    11,
    16,
    18,
    21,
    24,
    25,
    26,
    27,
    29,
    30,
    32,
    33,
    35,
    36,
    40,
    42,
    56,
    57,
    60,
    64,
    65,
    66,
    67,
    68,
    70,
    71,
    73,
    81,
    128,
    129,
}
CHORD = re.compile(r"[A-G][b#]?(?:m|7|maj7|m7|dim|m7b5|sus2|sus4|6|m6|add9|9|m9|maj9)?")


class Section(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    kind: Literal["intro", "verse", "pre", "chorus", "bridge", "break", "instrumental", "solo", "outro"]
    units: int = Field(ge=1, le=16)
    energy: int = Field(ge=30, le=100)
    style: Style | Literal[""] = ""
    lead: bool
    choir: bool
    duet: Literal["off", "harmony", "answer"]

    meter: Literal["2/4", "3/4", "4/4", "5/4", "5/8", "6/8", "7/8", "9/8", "12/8"] = "4/4"
    words: str = Field(default="", max_length=2048)
    direction: str = Field(default="", max_length=240)
    tempo: int | None = Field(default=None, ge=40, le=240)
    revision: int = Field(default=0, ge=0, le=999)
    chords: str = Field(default="", max_length=4800)
    guide: list[Annotated[list[int], Field(min_length=4, max_length=4)]] = Field(default_factory=list, max_length=1024)
    solo: Solo | None = None

    @model_validator(mode="after")
    def check_section(self):
        tokens = self.words.split()
        if tokens[:1] == ["+"] or any(len(w) > 64 for w in tokens):
            raise ValueError("Invalid section syllables")
        symbols = [v for v in re.split(r"[\s,|]+", self.chords) if v]
        limit = self.units if not self.lead or self.guide else 1200
        if (
            (self.chords.strip() and not symbols)
            or len(symbols) > limit
            or any(not CHORD.fullmatch(v) for v in symbols)
        ):
            raise ValueError("Invalid section chords")
        if self.solo is not None:
            if (
                (self.kind == "solo" and (self.lead or self.choir or self.duet != "off"))
                or (self.kind != "solo" and self.solo.mode == "guide")
                or self.solo.program not in SOLO_PROGRAMS
                or (self.solo.mode == "guide" and not self.guide)
            ):
                raise ValueError("Invalid solo settings")
        if self.guide and not self.lead and (self.kind != "solo" or self.solo is None):
            raise ValueError("Inactive section melody")
        end = 0
        for pitch, start, duration, velocity in self.guide:
            if not (
                0 <= pitch <= 127
                and end <= start
                and duration > 0
                and start + duration <= 96000
                and 1 <= velocity <= 127
            ):
                raise ValueError("Invalid monophonic section guide")
            end = start + duration
        return self


class Arrangement(BaseModel):
    model_config = ConfigDict(extra="forbid")
    source: str = Field(pattern=r"^[A-Za-z0-9_-]{1,64}$")
    start: int = Field(ge=0, lt=86400000)
    end: int = Field(gt=0, le=86400000)
    bpm: float = Field(ge=40, le=240, allow_inf_nan=False)
    key: str = Field(pattern=r"^(auto|[A-G][#b]?m?)$")
    style: Style
    reference_mode: Literal["blend", "palette"] = "blend"
    main_guide: list[
        tuple[
            Annotated[int, Field(strict=True, ge=16, le=111)],
            Annotated[float, Field(ge=0, lt=600000)],
            Annotated[float, Field(gt=0, le=600000)],
        ]
    ] = Field(default_factory=list, max_length=10000)
    artist: str = Field(default="", max_length=64)
    choir: Literal["none", "gospel", "canon", "pop", "harmony", "jazz", "unison"]
    form: Literal["keep", "develop", "blocks"]
    blocks: list[Section] = Field(default_factory=list, max_length=24)
    programs: dict[Literal["bass", "keys", "accent"], Annotated[int, Field(ge=0, le=127, strict=True)]] = Field(
        default_factory=dict
    )
    duet_singer: str = "leo"
    lead_lyrics: list[Annotated[str, Field(min_length=1, max_length=64)]] = Field(
        default_factory=list, max_length=10000
    )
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
        if sum(len(b.guide) for b in self.blocks) > 4096:
            raise ValueError("Too many local notes")
        if self.main_guide and (
            not self.blocks
            or any(b.lead and not b.guide for b in self.blocks)
            or len(self.main_guide) != len(self.lyrics)
        ):
            raise ValueError("Unexpected main guide")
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
    solos = {f"solo{i}": (i, b.solo) for i, b in enumerate(cfg.blocks) if b.solo}
    if {key for key in ids if key.startswith("solo")} != set(solos):
        raise ValueError("Mismatched solo tracks")
    for p in result.parts:
        if p.id in solos:
            slot, solo = solos[p.id]
            kit = solo.program >= 128
            if (
                p.percussion != kit
                or p.program != (0 if kit else solo.program)
                or any(n.channel != (9 if kit else 10 + slot % 6) for n in p.notes)
            ):
                raise ValueError("Mismatched solo instrument")
    if cfg.lead_lyrics and len(cfg.lead_lyrics) != sum(len(p.notes) for p in result.parts if p.id == "lead"):
        raise ValueError("Mismatched lead lyrics")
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
        or ids
        - set(solos)
        - {"lead", "duet", "drums", "bass", "keys", "accent", "choir0", "choir1", "choir2", "choir3"}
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
    receipt = cfg.model_dump(exclude={"replace", "lyrics", "lead_lyrics", "choir_lyrics", "duet_lyrics"})
    if track.music_part_id != "lead":
        receipt.pop("main_guide", None)
        for block in receipt["blocks"]:
            block.pop("guide", None)
    receipt.update(backend="mta-arranger-1", fingerprint=fingerprint(track))
    if track.music_part_id == "lead":
        receipt["lyrics"] = cfg.lyrics
        if cfg.lead_lyrics:
            receipt["lead_lyrics"] = cfg.lead_lyrics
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
