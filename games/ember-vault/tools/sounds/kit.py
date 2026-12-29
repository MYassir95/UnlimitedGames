"""Helpers for building sounds: noise, tones, drums, rooms, loops and mastering. Mono sounds are 1-D, stereo ones (2, n)."""

import subprocess
from pathlib import Path

import numpy as np
from scipy import signal

RATE = 44100
# The game repeats a loop from this second on, so the file holds spare sound on both sides of the seam.
LEAD, SPARE = 0.1, 0.4


def seconds(count: float) -> int:
    return round(count * RATE)


def clock(length: float) -> np.ndarray:
    return np.arange(seconds(length)) / RATE


def noise(length: float, seed: int, channels: int = 1) -> np.ndarray:
    made = np.random.default_rng(seed).standard_normal((channels, seconds(length)))
    return made[0] if channels == 1 else made


def band(sound: np.ndarray, low: float | None, high: float | None, order: int = 2) -> np.ndarray:
    kind, edges = (
        ("bandpass", (low, high)) if low and high else ("highpass", low) if low else ("lowpass", high)
    )
    return signal.sosfilt(signal.butter(order, edges, kind, fs=RATE, output="sos"), sound)


def drift(length: float, period: float, seed: int) -> np.ndarray:
    """A slow random curve from 0 to 1 that ends where it starts, for gusts and swells in loops."""
    knots = max(4, round(length / period))
    made = np.random.default_rng(seed).random(knots)
    made = (made - made.min()) / (made.max() - made.min())
    at = np.linspace(0, knots, seconds(length), endpoint=False)
    index, share = at.astype(int), at % 1
    share = share * share * (3 - 2 * share)
    return made[index % knots] * (1 - share) + made[(index + 1) % knots] * share


def tone(pitch: np.ndarray | float, length: float) -> np.ndarray:
    return np.sin(2 * np.pi * np.cumsum(np.broadcast_to(pitch, seconds(length))) / RATE)


def fall(length: float, half: float, attack: float = 0.002) -> np.ndarray:
    """Loudness over time: up in `attack` seconds, then half as loud every `half` seconds."""
    t = clock(length)
    return np.minimum(1, t / attack) * 0.5 ** (np.maximum(0, t - attack) / half)


def swell(length: float, peak: float, sharp: float = 2) -> np.ndarray:
    """Loudness that rises to its height at `peak` seconds and falls to nothing at the end."""
    t = clock(length)
    return np.where(t < peak, t / peak, (length - t) / (length - peak)).clip(0, 1) ** sharp


def boom(pitch: float, half: float = 0.18, length: float = 1.6, drop: float = 0.9) -> np.ndarray:
    """A deep drum: the pitch falls onto `pitch`, with the uneven overtones of a round skin."""
    t = clock(length)
    slide = 1 + drop * np.exp(-t / 0.035)
    parts = [(1, 1, 1), (1.59, 0.45, 0.5), (2.14, 0.28, 0.35), (2.65, 0.16, 0.25)]
    return sum(level * tone(pitch * ratio * slide, length) * fall(length, half * lasts) for ratio, level, lasts in parts)


def bell(pitch: float, half: float, length: float, bright: float = 1) -> np.ndarray:
    parts = [(0.5, 0.6, 1.4), (1, 1, 1), (1.19, 0.55, 0.8), (1.5, 0.35, 0.6), (2, 0.6, 0.5), (2.74, 0.3 * bright, 0.3), (3.76, 0.22 * bright, 0.2), (5.4, 0.14 * bright, 0.12)]
    return sum(
        level * tone(pitch * ratio, length) * fall(length, half * lasts, 0.004) for ratio, level, lasts in parts
    )


def clip(source: Path, start: float = 0, end: float | None = None, rate: float = 1, stereo: bool = False) -> np.ndarray:
    """Reads a recording, or a part of it. A `rate` below 1 makes it lower and longer."""
    command = ["ffmpeg", "-v", "error", "-i", str(source), "-f", "f32le", "-ac", "2" if stereo else "1", "-ar", str(RATE), "-"]
    raw = subprocess.run(command, capture_output=True, check=True).stdout
    sound = np.frombuffer(raw, np.float32).astype(float)
    if stereo:
        sound = sound.reshape(-1, 2).T
    sound = sound[..., seconds(start) : None if end is None else seconds(end)]
    if rate != 1:
        sound = signal.resample_poly(sound, 200, round(200 * rate), axis=-1)
    return soften(sound)


def soften(sound: np.ndarray, into: float = 0.002, out: float = 0.02) -> np.ndarray:
    count = sound.shape[-1]
    ramp = np.minimum(1, np.arange(count) / seconds(into)) * np.minimum(1, np.arange(count)[::-1] / seconds(out))
    return sound * ramp


def level(sound: np.ndarray) -> float:
    """The loudest 50 ms, in decibels below full scale."""
    window = seconds(0.05)
    power = np.atleast_2d(sound**2).mean(0)
    if len(power) < window:
        return 10 * np.log10(power.mean() + 1e-12)
    return 10 * np.log10(np.convolve(power, np.ones(window) / window, "valid").max() + 1e-12)


def even(sound: np.ndarray, target: float) -> np.ndarray:
    return sound * 10 ** ((target - level(sound)) / 20)


def layers(length: float, *parts: tuple, channels: int = 1) -> np.ndarray:
    """Puts sounds together. Each part is (seconds from the start, sound, its level in dB, and optionally its side from -1 to 1)."""
    made = np.zeros((channels, seconds(length)))
    for at, sound, loud, *side in parts:
        add(made, at, even(sound, loud), side[0] if side else 0)
    return made[0] if channels == 1 else made


def add(into: np.ndarray, at: float, sound: np.ndarray, side: float = 0, around: bool = False) -> None:
    """Adds a sound in place. With `around`, what runs past the end continues at the start, as a loop needs."""
    start, size = seconds(at), into.shape[-1]
    sides = [np.cos((side + 1) * np.pi / 4) * np.sqrt(2), np.sin((side + 1) * np.pi / 4) * np.sqrt(2)] if len(into) == 2 else [1]
    for channel, share in enumerate(sides):
        voice = (sound if sound.ndim == 1 else sound[channel]) * share
        if around:
            index = (start + np.arange(len(voice))) % size
            np.add.at(into[channel], index, voice)
        else:
            count = min(len(voice), size - start)
            into[channel, start : start + count] += voice[:count]


def room(sound: np.ndarray, length: float, wet: float, bright: float = 3500, seed: int = 1, delay: float = 0.02) -> np.ndarray:
    """Lets a sound ring in a space. High notes die first, as they do between stone walls."""
    channels = 1 if sound.ndim == 1 else 2
    tail = np.zeros((channels, seconds(length + delay)))
    for low, high, lasts in [(60, 300, 1), (300, 1200, 0.85), (1200, bright, 0.55)]:
        part = band(noise(length, seed + int(low), channels).reshape(channels, -1), low, high)
        tail[:, -part.shape[-1] :] += part * fall(length, length * lasts / 9, 0.01)
    tail /= np.sqrt((tail**2).sum(-1, keepdims=True))
    dry = np.atleast_2d(sound)
    rung = np.stack([signal.fftconvolve(dry[i], tail[i]) for i in range(channels)])
    rung[:, : dry.shape[-1]] += dry * (1 - wet) / max(wet, 1e-6)
    return (rung * wet)[0] if channels == 1 else rung * wet


def circle(sound: np.ndarray, length: float) -> np.ndarray:
    """Folds everything after `length` onto the beginning, which turns a piece with a tail into a loop."""
    size = seconds(length)
    made = np.zeros((*sound.shape[:-1], size))
    for start in range(0, sound.shape[-1], size):
        part = sound[..., start : start + size]
        made[..., : part.shape[-1]] += part
    return made


def join(sound: np.ndarray, start: float, length: float, blend: float = 0.08) -> np.ndarray:
    """Cuts a loop out of a recording. The last moments blend into what comes before `start`."""
    first, size, over = seconds(start), seconds(length), seconds(blend)
    made = sound[..., first : first + size].copy()
    share = np.linspace(0, 1, over)
    made[..., -over:] = made[..., -over:] * np.sqrt(1 - share) + sound[..., first - over : first] * np.sqrt(share)
    return made


def master(sound: np.ndarray, target: float, loop: bool = False) -> np.ndarray:
    """Removes rumble no speaker plays, sets the level and rounds off peaks instead of cutting them."""
    # A filter needs a moment to settle. In a loop that moment has to be the end of the loop, or the seam clicks.
    before = seconds(1) if loop else 0
    ready = np.concatenate([sound[..., -before:], sound], -1) if loop else sound
    loud = even(band(ready, 30, None)[..., before:], target)
    ceiling = 10 ** (-2 / 20)
    knee = ceiling * 0.6
    over = np.abs(loud) > knee
    loud[over] = np.sign(loud[over]) * (knee + (ceiling - knee) * np.tanh((np.abs(loud[over]) - knee) / (ceiling - knee)))
    return loud


def trim(sound: np.ndarray, floor: float = -52) -> np.ndarray:
    """Ends a sound where its echo can no longer be heard, so files hold no silence."""
    size = seconds(0.02)
    parts = np.sqrt((sound[: len(sound) // size * size].reshape(-1, size) ** 2).mean(1))
    heard = np.flatnonzero(parts > parts.max() * 10 ** (floor / 20))
    return soften(sound[: (heard[-1] + 1) * size], out=0.12)


def loudness(path: Path) -> float:
    """How loud a file sounds over its whole length, in LUFS."""
    run = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(path), "-af", "ebur128", "-f", "null", "-"], capture_output=True, text=True, errors="ignore")
    return float(run.stderr.split("Summary:")[-1].split("I:")[1].split("LUFS")[0])


def save(sound: np.ndarray, path: Path, kbits: int, loop: bool = False) -> None:
    if loop:
        sound = np.concatenate([sound[..., -seconds(LEAD) :], sound, sound[..., : seconds(SPARE)]], -1)
    channels = 1 if sound.ndim == 1 else 2
    data = np.atleast_2d(sound).T.astype(np.float32).tobytes()
    command = ["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(RATE), "-ac", str(channels), "-i", "-", "-map_metadata", "-1", "-c:a", "libmp3lame", "-b:a", f"{kbits}k", str(path)]
    subprocess.run(command, input=data, check=True)
