"""Builds sounds of the game. See README.md: python build.py <folder with the recordings> [name ...]"""

import sys
from pathlib import Path

import numpy as np

from kit import (
    add, band, bell, boom, circle, clip, clock, drift, fall, join, layers, level, loudness, master, noise, room, save,
    seconds, swell, tone, RATE,
)

SOURCES = Path(sys.argv[1]) if len(sys.argv) > 1 else Path()
OUT = Path(__file__).parents[2] / "assets" / "audio"


def take(pack: str, name: str, start: float = 0, end: float | None = None, rate: float = 1, stereo: bool = False) -> np.ndarray:
    found = sorted((SOURCES / pack).rglob(f"{name}.*"))
    if not found:
        raise FileNotFoundError(f"{pack}/{name}")
    return clip(found[0], start, end, rate, stereo)


def metal(name: str, rate: float = 1) -> np.ndarray:
    return take("100-cc0-metal-and-wood-sfx", name, rate=rate)


def rpg(name: str, rate: float = 1) -> np.ndarray:
    return take("80-cc0-rpg-sfx", name, rate=rate)


def fallen(name: str, rate: float = 1) -> np.ndarray:
    return take("75-cc0-breaking-falling-hit-sfx", f"bfh1_{name}", rate=rate)


def air(length: float, seed: int, peak: float, low: float, high: float) -> np.ndarray:
    return band(noise(length, seed), low, high) * swell(length, peak)


# --- Effects: name -> (loudest 50 ms in dB, kbit/s, sound) ---------------------------------------------------------


def dodge(index: int) -> np.ndarray:
    """Cloth and air, and the feet landing."""
    late = 0.012 * index
    return layers(
        0.55,
        (0, air(0.4, 11 + index, 0.1 + late, 220, 700), -15),
        (0.02, air(0.34, 21 + index, 0.12 + late, 700, 2400), -18),
        (0.04, air(0.22, 31 + index, 0.08, 2600, 6500), -29),
        (0.29 + late, boom(92 - 6 * index, 0.035, 0.2), -21),
        (0.29 + late, rpg(f"stones_0{index}", 0.8)[: seconds(0.2)], -30),
    )


def evade() -> np.ndarray:
    """The world holding its breath after a blow that missed by a hair."""
    return room(layers(
        0.9,
        (0, air(0.2, 5, 0.17, 1200, 5200), -22),
        (0.16, bell(587, 0.14, 0.7, 0.7), -18),
        (0.16, bell(880, 0.1, 0.6, 0.5), -24),
        (0.14, tone(50 + 90 * np.exp(-clock(0.6) / 0.08), 0.6) * fall(0.6, 0.12), -16),
    ), 1.1, 0.4)


def stagger(index: int) -> np.ndarray:
    """A guard gives way: iron, bone and stone at once."""
    return room(layers(
        0.9,
        (0, metal("metal_slam_01" if index == 1 else "metal_sheet_05", 0.8), -11),
        (0, boom(58, 0.11, 0.7), -9),
        (0.015, take("breaking-rock", "rock_break", rate=0.75 + 0.1 * index), -12),
        (0.06, metal(f"wood_cracking_0{3 + index % 2}", 0.7), -22),
    ), 0.8, 0.22)


def ward() -> np.ndarray:
    return room(layers(
        1.1,
        (0, air(0.7, 41, 0.35, 900, 3800), -24),
        (0.08, bell(294, 0.3, 1), -18),
        (0.2, bell(440, 0.3, 0.9), -20),
    ), 1.4, 0.5)


def wardhit(index: int) -> np.ndarray:
    return room(layers(0.5, (0, metal("metal_hit_03", 0.75 + 0.1 * index), -14), (0, bell(392 + 48 * index, 0.09, 0.5), -17), (0, boom(120, 0.04, 0.2), -18)), 0.7, 0.3)


def shatter() -> np.ndarray:
    return room(layers(
        1.2,
        (0, take("100-cc0-sfx-2", "sfx100v2_glass_01", rate=0.7), -14),
        (0.02, take("100-cc0-sfx-2", "sfx100v2_glass_04", rate=0.6), -16),
        (0, boom(74, 0.1, 0.6), -12),
        (0.05, bell(523, 0.12, 0.8), -22),
    ), 0.9, 0.25)


def laststand() -> np.ndarray:
    """Two heartbeats, then the fire comes back."""
    return room(layers(
        2.6,
        (0, boom(50, 0.09, 0.6), -9),
        (0.28, boom(58, 0.07, 0.5), -12),
        (0.55, take("catching-fire", "flame", rate=0.5), -12),
        (0.5, air(1.8, 51, 0.5, 300, 2600), -18),
        (0.62, bell(147, 0.5, 1.9), -15),
        (0.62, bell(220, 0.5, 1.9), -19),
    ), 1.8, 0.35)


def slam(index: int) -> np.ndarray:
    """Something heavy strikes the ground."""
    return room(layers(
        1.5,
        (0, boom(44 + 5 * index, 0.13, 1.1, 1.6), -7),
        (0, take("breaking-rock", "rock_break", rate=0.6 + 0.08 * index), -8),
        (0, band(noise(0.05, 45), 600, 5000) * fall(0.05, 0.006, 0.0005), -19),
        (0.01, take("moving-boulder", "boulder_drop", rate=0.75), -10),
        (0.16, fallen(f"rock_falling_0{1 if index == 1 else 3}", 0.75), -23),
        (0.34, fallen(f"rock_falling_0{5 if index == 1 else 9}", 0.8), -28),
    ), 1.5, 0.2)


def chest() -> np.ndarray:
    return room(layers(
        2,
        (0, metal("lock_open_01", 0.8), -17),
        (0.62, metal("wood_squeak_01", 0.55), -20),
        (0.95, metal("wood_close_01", 0.65), -13),
        (0.95, boom(70, 0.07, 0.4), -15),
        (0.8, air(1.1, 61, 0.4, 1500, 6000), -31),
        (1.0, bell(440, 0.3, 1), -25),
        (1.12, bell(659, 0.25, 0.85), -28),
    ), 1.3, 0.3)


def trade() -> np.ndarray:
    return room(layers(1.6, (0, rpg("book_03", 0.8), -20), (0.32, rpg("item_coins_04", 0.85), -16)), 0.7, 0.2)


def lift(index: int) -> np.ndarray:
    return room(layers(0.35, (0, rpg(f"blade_0{2 * index - 1}", 0.62), -20), (0, boom(150, 0.03, 0.2), -21), (0, rpg("item_stone_04", 0.7), -22)), 0.5, 0.25)


def learn() -> np.ndarray:
    """A mark struck into metal, still glowing."""
    return room(layers(
        1.7,
        (0, metal("hammer_01", 0.62), -13),
        (0, boom(66, 0.13, 0.8), -11),
        (0.04, take("catching-fire", "flame", rate=0.8), -15),
        (0.05, bell(294, 0.4, 1.6), -19),
        (0.17, bell(440, 0.4, 1.5), -21),
        (0.29, bell(587, 0.35, 1.4), -24),
    ), 1.6, 0.32)


def ready() -> np.ndarray:
    """Focus is full: a breath of fire drawn in and held."""
    return room(layers(
        1.5,
        (0, air(0.75, 71, 0.5, 350, 2200), -19),
        (0.42, take("catching-fire", "flame", rate=0.7), -16),
        (0.46, boom(74, 0.1, 0.6), -15),
        (0.46, bell(294, 0.35, 1), -18),
        (0.5, bell(587, 0.25, 0.9), -24),
    ), 1.3, 0.35)


def refuse() -> np.ndarray:
    return layers(0.3, (0, boom(104, 0.035, 0.25), -15), (0, band(metal("wood_hit_09", 0.9), None, 1200), -17))


def arrive() -> np.ndarray:
    """The low blow and long note under the name of a place."""
    length = 4.2
    bowed = sum(tone(pitch * (1 + 0.0016 * np.sin(2 * np.pi * (0.31 + 0.07 * i) * clock(length) + i)), length) / (1 + i * 0.6)
                for i, pitch in enumerate([73.4, 110, 146.8, 174.6, 220.6, 293.4]))
    return room(layers(
        length,
        (0, boom(38, 0.5, 2.5, 0.7), -7),
        (0, boom(57, 0.3, 1.8), -11),
        (0.1, bowed[: seconds(3.9)] * swell(3.9, 0.9, 1.5), -17),
        (0, air(3, 81, 0.7, 250, 1400), -27),
    ), 2.6, 0.4, 2200)


def far(parts: list[tuple], length: float, dull: float, seed: int) -> np.ndarray:
    """A sound from somewhere out of sight: dull, and more echo than sound."""
    return band(room(layers(length, *parts), 3.6, 0.82, max(dull, 1800), seed, 0.06), 70, dull)


def fire_staff(number: int, start: float, end: float, rate: float) -> np.ndarray:
    return take("fire-staff-sound-effects", f"*Staff {number}-Audio", start, end, rate)


FAR = {
    "gate": [
        lambda: far([(0, take("80-cc0-creature-sfx", "howl", rate=0.5), -10)], 2.6, 1500, 91),
        lambda: far([(0, fallen("rock_falling_01", 0.6), -12), (0.7, fallen("rock_falling_03", 0.55), -14), (1.3, take("moving-boulder", "boulder_drop", rate=0.6), -10)], 2.8, 1700, 92),
        lambda: far([(0, take("tree-creaking", "tree_creak", 0.1, 1.5, 0.5), -10)], 3, 1300, 93),
    ],
    "court": [
        lambda: far([(0, bell(98, 1.1, 4.4, 0.5), -8)], 4.5, 1300, 94),
        lambda: far([(0, rpg("chain_03", 0.5), -12), (1.1, rpg("chain_01", 0.45), -17)], 2.8, 2600, 95),
        lambda: far([(0, metal("metal_open_01", 0.45), -20), (1.5, take("100-cc0-sfx-2", "sfx100v2_door_03", rate=0.45), -8)], 3.4, 1300, 96),
    ],
    "vault": [
        lambda: far([(0, take("80-cc0-creture-sfx-2", "roar_05", rate=0.42), -9)], 3.2, 900, 97),
        lambda: far([(0, take("cave-in", "cave_in", 0.2, 2.6, 0.6), -16), (0.4, take("muffled-distant-explosion", "explosion", 0, 2.4, 0.8), -9)], 3.8, 1500, 98),
        lambda: far([(0, fire_staff(2, 0, 2.6, 0.55), -10)], 4, 1000, 99),
    ],
}

def ledge_warn() -> np.ndarray:
    """Cracks run through the stone, and grit begins to slide."""
    return layers(
        1.5,
        (0, metal("wood_cracking_02", 0.5), -20),
        (0.15, band(noise(1.3, 151), 90, 420) * swell(1.3, 1.15), -20),
        (0.45, rpg("stones_02", 0.7), -23),
        (0.85, metal("wood_cracking_04", 0.55), -18),
        (1.05, rpg("stones_03", 0.75), -20),
    )


def ledge() -> np.ndarray:
    return layers(
        1.4,
        (0, take("breaking-rock", "rock_break", rate=0.7), -10),
        (0, boom(56, 0.09, 0.7), -11),
        (0.12, fallen("rock_falling_05", 0.8), -15),
        (0.4, fallen("rock_falling_09", 0.75), -20),
    )


def blades_warn() -> np.ndarray:
    """A ratchet winds up under the floor, faster and faster."""
    clicks = [(sum(0.17 * 0.86**k for k in range(i)), metal("lock_open_01", 1.5 + 0.03 * i)[: seconds(0.09)], -25 + 0.8 * i) for i in range(10)]
    return layers(1, *clicks, (0, band(noise(0.95, 152), 160, 700) * swell(0.95, 0.85), -27))


def blades() -> np.ndarray:
    return layers(
        0.9,
        (0, rpg("blade_02", 0.8), -14),
        (0.01, metal("metal_slam_01", 1.25), -15),
        (0.02, rpg("blade_03", 0.7), -16),
        (0, boom(88, 0.05, 0.3), -15),
        (0.66, metal("metal_close_01", 1.1), -25),
    )


def vent_warn() -> np.ndarray:
    """Gas hisses through the grate, and something far below answers."""
    return layers(
        1.25,
        (0, band(noise(1.25, 153), 2600, 7000) * swell(1.25, 1.15, 1.6), -25),
        (0, band(noise(1.25, 154), 70, 260) * swell(1.25, 1.2, 1.3), -17),
        (0.35, rpg("spell_fire_03", 0.6), -26),
    )


def vent() -> np.ndarray:
    return layers(
        1.6,
        (0, take("catching-fire", "flame", rate=0.6), -11),
        (0, boom(62, 0.1, 0.7), -12),
        (0.02, band(noise(1.5, 155), 120, 900) * fall(1.5, 0.35, 0.05), -15),
        (0.05, band(noise(1.2, 156), 1500, 4500) * fall(1.2, 0.2, 0.04), -23),
    )


def unseal() -> np.ndarray:
    """Chains fall, the lid grinds, and a horn that no one has blown for years answers from below."""
    length = 2.8
    horn = sum(tone(pitch * (1 + 0.004 * np.sin(2 * np.pi * 4.3 * clock(length))), length) / (1 + i) for i, pitch in enumerate([65.4, 98, 130.8, 196]))
    return room(layers(
        length,
        (0, metal("metal_slam_01", 0.9), -13),
        (0.02, rpg("chain_01", 0.8), -17),
        (0.05, take("stone-door", "stone_door", 0, 1.8, 0.8), -15),
        (0, boom(46, 0.16, 1.2, 1.3), -8),
        (0.3, horn[: seconds(2.4)] * swell(2.4, 0.5, 1.4), -14),
    ), 1.9, 0.3, 2400)


def rise(index: int) -> np.ndarray:
    """Earth breaks open, and something pulls itself out."""
    return layers(
        1.3,
        (0, take("breaking-rock", "rock_break", rate=0.55 + 0.07 * index), -15),
        (0.05, band(noise(1.1, 160 + index), 80, 480) * swell(1.1, 0.4), -17),
        (0.1, fallen(f"rock_falling_0{3 if index == 1 else 5}", 0.7), -17),
        (0.5, rpg(f"stones_0{1 + index}", 0.75), -20),
        (0.45, take("80-cc0-creature-sfx", f"troll_0{1 + index}", rate=0.7), -21),
    )


def wake() -> np.ndarray:
    """A blade drawn off the stone it stood on, and the breath of whoever holds it."""
    return room(layers(
        2.6,
        (0, metal("metal_open_01", 0.6), -20),
        (0.1, rpg("blade_03", 0.5), -16),
        (0.42, take("80-cc0-creature-sfx", "roar_02", rate=0.62), -10),
        (0.42, boom(48, 0.16, 1.2, 1.2), -9),
        (0.46, metal("metal_slam_01", 0.7), -17),
    ), 1.8, 0.28, 2600)


def shrine() -> np.ndarray:
    """Three low bells and a breath, as if someone had been waiting for the question."""
    return room(layers(
        2.4,
        (0, bell(196, 0.6, 2.3), -17),
        (0.12, bell(233, 0.6, 2.2), -20),
        (0.3, bell(294, 0.55, 2), -22),
        (0, air(1.8, 170, 0.7, 500, 2400), -28),
    ), 2.2, 0.5)


def oath() -> np.ndarray:
    """The word given: a great bell, and the light that closes over it."""
    return room(layers(
        3.2,
        (0, boom(52, 0.2, 1.4), -10),
        (0, bell(98, 0.9, 3), -12),
        (0.03, bell(147, 0.9, 2.9), -15),
        (0.1, bell(233, 0.7, 2.4), -19),
        (0, take("catching-fire", "flame", rate=0.55), -18),
        (0.1, air(1.8, 171, 0.4, 1200, 5200), -26),
    ), 2.6, 0.42)


EFFECTS = {
    "unseal": (-9, 64, unseal),
    **{f"rise-{i}": (-14, 56, lambda i=i: rise(i)) for i in (1, 2)},
    "wake": (-8, 64, wake),
    "shrine": (-14, 64, shrine),
    "oath": (-10, 64, oath),
    "ledge-warn": (-18, 56, ledge_warn),
    "ledge": (-10, 64, ledge),
    "blades-warn": (-19, 56, blades_warn),
    "blades": (-11, 64, blades),
    "vent-warn": (-18, 56, vent_warn),
    "vent": (-11, 64, vent),
    **{f"dodge-{i}": (-15, 64, lambda i=i: dodge(i)) for i in (1, 2, 3)},
    "evade": (-14, 64, evade),
    **{f"stagger-{i}": (-9, 64, lambda i=i: stagger(i)) for i in (1, 2)},
    "ward": (-15, 64, ward),
    **{f"wardhit-{i}": (-13, 64, lambda i=i: wardhit(i)) for i in (1, 2)},
    "shatter": (-10, 64, shatter),
    "laststand": (-8, 64, laststand),
    **{f"slam-{i}": (-6, 64, lambda i=i: slam(i)) for i in (1, 2)},
    "chest": (-12, 64, chest),
    "trade": (-14, 64, trade),
    **{f"lift-{i}": (-17, 64, lambda i=i: lift(i)) for i in (1, 2)},
    "learn": (-10, 64, learn),
    "ready": (-12, 64, ready),
    "refuse": (-15, 64, refuse),
    "arrive": (-8, 64, arrive),
    **{f"far-{place}-{i + 1}": (-14, 48, make) for place, made in FAR.items() for i, make in enumerate(made)},
}

# --- Places: beds that never end -----------------------------------------------------------------------------------


def wash(length: float, seed: int, low: float, high: float, steep: float = 3) -> np.ndarray:
    """Endless stereo noise between two pitches. It is made of whole waves, so it has no seam."""
    size = seconds(length)
    pitch = np.fft.rfftfreq(size, 1 / RATE)
    pitch[0] = 1e-3
    shape = 1 / np.sqrt((1 + (low / pitch) ** (2 * steep)) * (1 + (pitch / high) ** (2 * steep)))
    random = np.random.default_rng(seed)
    made = np.stack([np.fft.irfft(shape * np.exp(2j * np.pi * random.random(len(pitch))), size) for _ in range(2)])
    return made / made.std()


def wind(length: float = 44) -> np.ndarray:
    """Cold air through a ravine: slow gusts, and now and then a whistle over the stone."""
    gust = drift(length, 5.5, 101)
    made = 0.9 * wash(length, 102, 90, 260) * (0.3 + 0.7 * gust)
    made += 0.55 * wash(length, 103, 260, 700) * (0.1 + 1.1 * gust**1.7)
    made += 0.12 * wash(length, 104, 2600, 6500, 1.5) * gust**2.5
    for index, pitch in enumerate([392, 498, 621]):
        made += 0.55 * wash(length, 110 + index, pitch * 0.965, pitch * 1.035, 8) * (gust * drift(length, 3.4, 120 + index)) ** 2
    return made


def pit(length: float = 44) -> np.ndarray:
    """Heat far below: a rumble that comes and goes, molten stone turning over and sparks."""
    random = np.random.default_rng(130)
    breath = drift(length, 7, 131)
    made = 1.1 * wash(length, 132, 38, 95) * (0.5 + 0.5 * breath)
    made += 0.6 * wash(length, 133, 95, 240) * (0.35 + 0.65 * drift(length, 4.5, 134))
    made += 0.12 * wash(length, 135, 500, 1300, 2) * breath
    rest = np.zeros_like(made)
    for _ in range(58):
        size = random.uniform(0.05, 0.13)
        low = random.uniform(70, 150)
        bubble = tone(low * (1 + 1.1 * np.linspace(0, 1, seconds(size)) ** 2), size) * swell(size, size * 0.35, 1)
        add(rest, random.uniform(0, length), bubble * random.uniform(0.4, 1) * 2.6, random.uniform(-0.8, 0.8), around=True)
    for _ in range(150):
        spark = band(random.standard_normal(seconds(0.012)), 1400, 5200) * fall(0.012, 0.002, 0.0004)
        add(rest, random.uniform(0, length), spark * random.uniform(0.1, 1) ** 2 * 1.6, random.uniform(-1, 1), around=True)
    return made + circle(room(rest, 1.6, 0.45, 2600, 136), length)


def heartbeat(length: float = 6.4) -> np.ndarray:
    made = np.zeros((1, seconds(length)))
    for beat in range(8):
        for at, pitch, loud in [(0, 54, 1), (0.25, 64, 0.6)]:
            # Rounding the wave off adds the overtones that small speakers can play.
            thud = np.tanh(3 * boom(pitch, 0.055, 0.4, 0.5)) * fall(0.4, 0.07)
            add(made, beat * 0.8 + at, loud * (1 if beat % 4 else 1.12) * band(thud, 40, 420), around=True)
    return made[0]


# --- Fights: drums that join the music while enemies are near. Four beats take three seconds in the recording. -----

BAR = 3.0
STEP = BAR / 16


def strings(pitch: float, length: float, dull: float) -> np.ndarray:
    """One short, hard stroke of low strings."""
    voices = sum(tone(pitch * part * tune, length) / part for part in range(1, 1 + int(dull // pitch)) for tune in (0.996, 1, 1.0045))
    return voices * fall(length, 0.045, 0.008)


def horns(pitch: float, length: float) -> np.ndarray:
    made = np.zeros(seconds(length))
    for part in range(1, 11):
        # Louder brass is brighter brass, so the high notes swell later and leave sooner.
        made += sum(tone(pitch * part * tune, length) for tune in (0.997, 1.002)) * swell(length, length * 0.55, 1 + 0.45 * part) / part
    return made


def fight(bars: int, rate: float, root: float, drums: list[dict], loop: list[float], accents: list[tuple], calls: list[tuple]) -> np.ndarray:
    """
    `drums` gives each bar's strokes as {step: strength}, `loop` how loud the recorded drummers are in each bar, in dB,
    `accents` the (bar, step, sound, dB, side) of single sounds and `calls` the (bar, half tones, bars, dB) of the horns.
    """
    bar, step = BAR / rate, STEP / rate
    length = bars * bar
    made = np.zeros((2, seconds(length + 6)))
    source = SOURCES / "cinematic-percussion-loop" / "percussion.wav"
    drummers = clip(source, rate=rate, stereo=True)
    stroke = clip(source, 5.619, 5.8, rate * 0.9)
    skins = [boom(pitch, half, 1.6) for pitch, half in [(41, 0.26), (52, 0.16), (69, 0.1)]]

    def put(at: float, sound: np.ndarray, loud: float, side: float = 0) -> None:
        add(made, at, sound * 10 ** ((loud - level(sound)) / 20), side)

    for index in range(bars):
        start = seconds((index % 4) * bar)
        part = drummers[:, start : start + seconds(bar)]
        put(index * bar, band(part, None, 1600), loop[index])
        for beat, strength in drums[index % len(drums)].items():
            loud = -7 + 20 * np.log10(strength)
            put((index * bar) + beat * step, skins[0 if strength > 0.9 else 1 if strength > 0.55 else 2], loud, 0.25 * (beat % 3 - 1))
            put((index * bar) + beat * step, stroke, loud - 8, -0.2 * (beat % 3 - 1))
        for beat in range(16):
            half = 1 if index % 4 == 3 and beat >= 8 else 0
            put(index * bar + beat * step, strings(root * 2 ** (half / 12), 0.2, 520), (-19 if beat in (0, 3, 6, 10, 12) else -26) - (3 if index < 2 else 0), 0.45 if beat % 2 else -0.45)
    for index, beat, sound, loud, side in accents:
        put(index * bar + beat * step, sound, loud, side)
    for index, half, lasts, loud in calls:
        put(index * bar, horns(root * 2 ** (half / 12), lasts * bar), loud, 0.15 if half else -0.15)
    return circle(room(made, 1.5, 0.24, 2800, 140), length)


def fight_gate() -> np.ndarray:
    drums = [{0: 1, 6: 0.7}, {0: 1, 6: 0.7, 10: 0.5, 14: 0.45}, {0: 1, 3: 0.5, 6: 0.8, 12: 0.7}, {0: 1, 6: 0.8, 10: 0.7, 12: 0.8, 13: 0.5, 14: 0.8, 15: 0.6}]
    wood = metal("wood_hit_07", 0.8)
    accents = [(bar, step, wood, -23, 0.6 if step == 4 else -0.6) for bar in range(2, 8) for step in (4, 11)]
    return fight(8, 1, 73.4, drums, [-18, -16, -13, -12, -11, -11, -10, -9], accents, [(3, 0, 1.6, -19), (7, 1, 1.3, -18)])


def fight_court() -> np.ndarray:
    drums = [{0: 1, 8: 0.95}, {0: 1, 8: 0.95, 11: 0.5, 14: 0.6}, {0: 1, 6: 0.6, 8: 0.95, 14: 0.5}, {0: 1, 4: 0.7, 8: 1, 10: 0.6, 12: 0.8, 14: 0.8}]
    anvil, chain = room(metal("hammer_04", 0.5), 1.2, 0.4), rpg("chain_01", 0.6)
    accents = [(bar, step, anvil, -19, -0.5) for bar in range(8) for step in (4, 12)]
    accents += [(bar, 15, chain, -26, 0.7) for bar in (1, 3, 5, 7)] + [(bar, 0, bell(130.8, 0.8, 3, 0.5), -20, 0.3) for bar in (0, 4)]
    return fight(8, 0.94, 65.4, drums, [-17, -15, -14, -12, -13, -12, -11, -10], accents, [(2, 0, 1.8, -20), (6, 1, 1.8, -19)])


def fight_vault() -> np.ndarray:
    drums = [{0: 1, 2: 0.7, 8: 1, 10: 0.7}, {0: 1, 2: 0.7, 6: 0.6, 8: 1, 10: 0.7, 13: 0.6}, {0: 1, 2: 0.7, 8: 1, 10: 0.7, 12: 0.5, 14: 0.6}, {0: 1, 2: 0.8, 4: 0.8, 8: 1, 10: 0.8, 12: 0.9, 13: 0.6, 14: 0.9, 15: 0.7}]
    scrape, slab = take("100-cc0-metal-and-wood-sfx", "metal_open_01", rate=0.4), take("moving-boulder", "boulder_drop", rate=0.6)
    accents = [(bar, 8, scrape, -24, 0.6) for bar in (1, 5)] + [(bar, 0, slab, -14, -0.2) for bar in (0, 2, 4, 6)]
    return fight(8, 0.88, 55, drums, [-14, -13, -12, -11, -11, -10, -9, -8], accents, [(1, 0, 1.8, -17), (3, 1, 1, -17), (5, 0, 1.8, -16), (7, 1, 1, -15)])


def shrine() -> np.ndarray:
    return circle(take("dark-shrine-loop", "shrine", stereo=True), 53.4)


def caverns() -> np.ndarray:
    return take("ancient-caverns-horror-ambient-loop", "caverns", stereo=True)


def pursuit() -> np.ndarray:
    return join(take("determined-pursuit-epic-orchestra-loop", "pursuit", stereo=True), 30.0, 72)


def lament() -> np.ndarray:
    return join(take("laments-of-the-war", "lament", stereo=True), 27.5, 96)


# name -> (loudness of the whole file in LUFS, kbit/s, sound)
LOOPS = {
    "ambience-gate": (-30, 64, wind),
    "ambience-vault": (-29, 64, pit),
    "heartbeat": (-24, 56, heartbeat),
    "music-court": (-26, 80, shrine),
    "music-vault": (-26, 64, caverns),
    "fight-gate": (-20, 80, fight_gate),
    "fight-court": (-20, 80, fight_court),
    "fight-vault": (-20, 80, fight_vault),
    "guardian-gate": (-16.1, 80, pursuit),
    "guardian-court": (-16.1, 80, lament),
}


def build(name: str) -> None:
    path = OUT / f"{name}.mp3"
    if name in EFFECTS:
        target, kbits, make = EFFECTS[name]
        save(master(make(), target), path, kbits)
    else:
        target, kbits, make = LOOPS[name]
        sound = make()
        peak = -12.0
        # Loudness over the whole length can only be measured, so aim, measure and correct.
        for _ in range(2):
            save(master(sound, peak, loop=True), path, kbits, loop=True)
            peak += target - loudness(path)
        save(master(sound, peak, loop=True), path, kbits, loop=True)
        print(f"{name}: length {sound.shape[-1]} / {RATE}")
    print(f"{name}: {path.stat().st_size / 1000:.0f} kB")


if __name__ == "__main__":
    for chosen in sys.argv[2:] or [*EFFECTS, *LOOPS]:
        build(chosen)
