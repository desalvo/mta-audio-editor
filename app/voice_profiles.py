"""Formant, spectral tilt and suggested MIDI tessitura, not recordings."""

# name, formant multiplier, spectral exponent, register, low, high
VOICES = {
    "alba": ("Alba", 1.12, 1.24, "Soprano", 60, 84),
    "bruno": ("Bruno", 0.94, 1.04, "Baritone", 43, 67),
    "iride": ("Iride", 1.20, 0.91, "Soprano", 62, 86),
    "clara": ("Clara", 1.155, 1.52, "Soprano", 60, 84),
    "elisa": ("Elisa", 1.095, 1.42, "Mezzo", 55, 79),
    "mira": ("Mira", 1.072, 0.96, "Mezzo", 55, 79),
    "flora": ("Flora", 1.055, 1.25, "Mezzo", 53, 77),
    "viola": ("Viola", 1.025, 1.55, "Alto", 52, 76),
    "diana": ("Diana", 1.01, 1.10, "Alto", 50, 74),
    "elia": ("Elia", 1.04, 0.93, "Countertenor", 53, 77),
    "andrea": ("Andrea", 0.995, 1.32, "Tenor", 48, 72),
    "leo": ("Leo", 0.98, 0.85, "Tenor", 48, 74),
    "remo": ("Remo", 0.96, 1.55, "Tenor", 48, 72),
    "marco": ("Marco", 0.92, 1.43, "Baritone", 43, 67),
    "dario": ("Dario", 0.895, 0.9, "Baritone", 43, 67),
    "ugo": ("Ugo", 0.87, 1.22, "Bass", 40, 64),
    "aldo": ("Aldo", 0.84, 1.5, "Bass", 36, 60),
}


def library():
    return [{"id": k, "name": v[0], "register": v[3], "low": v[4], "high": v[5]} for k, v in VOICES.items()]
