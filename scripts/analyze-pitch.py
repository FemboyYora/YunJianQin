"""Estimate the sounding pitch of each instrument sample and compare with its manifest MIDI.

Usage: python scripts/analyze-pitch.py [instrument ...]
Prints: midi, expected note, measured Hz, measured MIDI (float), cents deviation, duration.
"""
import json
import math
import sys
from pathlib import Path

import numpy as np
import soundfile as sf

ROOT = Path(__file__).resolve().parent.parent
AUDIO = ROOT / "src" / "assets" / "audio"
NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]


def note_name(midi: int) -> str:
    return f"{NAMES[midi % 12]}{midi // 12 - 1}"


def f0_acf(frame: np.ndarray, sr: int, fmin: float, fmax: float):
    """Autocorrelation pitch estimate with parabolic interpolation.

    Returns (hz, confidence) where confidence is the normalised autocorrelation peak.
    """
    x = frame.astype(np.float64) - frame.mean()
    x = x * np.hanning(len(x))
    n = len(x)
    spec = np.fft.rfft(x, 2 * n)
    r = np.fft.irfft(np.abs(spec) ** 2)[:n]
    if r[0] <= 0:
        return None
    r = r / r[0]
    lo = max(2, int(sr / fmax))
    hi = min(n - 2, int(sr / fmin))
    if hi <= lo + 2:
        return None
    peak = float(r[lo:hi].max())
    k = lo + int(np.argmax(r[lo:hi]))
    # Prefer the earliest strong peak to avoid octave-down errors.
    for j in range(lo + 1, hi - 1):
        if r[j] > r[j - 1] and r[j] >= r[j + 1] and r[j] > 0.85 * peak:
            k = j
            break
    a, b, c = r[k - 1], r[k], r[k + 1]
    den = a - 2 * b + c
    delta = 0.5 * (a - c) / den if abs(den) > 1e-12 else 0.0
    hz = sr / (k + delta)
    if not (fmin <= hz <= fmax):
        return None
    return hz, float(r[k])


def estimate_hz(signal: np.ndarray, sr: int, fmin: float, fmax: float):
    """Measure the pitch on several frames after the attack; return the median."""
    dur = len(signal) / sr
    size = min(len(signal), int(0.37 * sr))
    estimates = []
    for frac in (0.06, 0.12, 0.2, 0.3, 0.42):
        start = int(frac * len(signal))
        if start + size > len(signal):
            continue
        res = f0_acf(signal[start : start + size], sr, fmin, fmax)
        if res is not None and res[1] > 0.5:
            estimates.append(res[0])
    if not estimates:
        return None
    return float(np.median(estimates))


def main():
    instruments = sys.argv[1:] or ["piano", "harp"]
    manifest = json.loads((AUDIO / "manifest.json").read_text(encoding="utf-8"))
    for inst in instruments:
        print(f"\n===== {inst} =====")
        bad = 0
        for item in manifest[inst]:
            midi = item["midi"]
            path = AUDIO / inst / f"{midi}.mp3"
            signal, sr = sf.read(str(path), always_2d=True, dtype="float32")
            mono = signal.mean(axis=1)
            expected = 440.0 * 2 ** ((midi - 69) / 12)
            # search a generous range around the expected pitch
            fmin = expected / 2 ** (8 / 12)
            fmax = expected * 2 ** (8 / 12)
            hz = estimate_hz(mono, sr, fmin, min(fmax, sr / 2 - 100))
            dur = len(mono) / sr
            if hz is None:
                print(f"{midi:3d} {note_name(midi):<4} expected {expected:7.2f} Hz  -> unvoiced   dur={dur:.2f}s")
                bad += 1
                continue
            got_midi = 69 + 12 * math.log2(hz / expected) + midi
            cents = 1200 * math.log2(hz / expected)
            flag = "  <-- OFF" if abs(cents) > 30 else ""
            if flag:
                bad += 1
            print(
                f"{midi:3d} {note_name(midi):<4} expected {expected:7.2f} Hz  got {hz:7.2f} Hz  "
                f"midi {got_midi:6.2f}  {cents:+6.1f}c  dur={dur:.2f}s src={item['src']}{flag}"
            )
        print(f"-- {inst}: {bad} suspect sample(s)")


if __name__ == "__main__":
    main()
