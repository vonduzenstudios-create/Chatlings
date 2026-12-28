#!/usr/bin/env python3
"""Records the band: one mp3 per instrument, holding a few single notes, one after another at a fixed spacing.

The notes come from the MuseScore General soundfont (MIT licence, see samples/LICENSE.txt). On Ubuntu:
    apt install fluidsynth ffmpeg musescore-general-soundfont && pip install numpy scipy
    python3 src/audio/band/make_samples.py [instrument...]
It also writes instruments.json, which tells the player where each note is.
"""
import json, struct, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np
from scipy.signal import lfilter

FONT = "/usr/share/sounds/sf3/MuseScore_General_Full.sf3"
OUT = Path(__file__).parent / "samples"
RATE = 44100
LEAD = 0.03  # Silence before each note, so that one note's start never catches the last one's end.

def steps(lo, hi, by=4): return list(range(lo, hi + 1, by))

# name: (bank, program, notes, seconds held, seconds in all, strength of the touch)
PLUCKED = {
    "guitar": (0, 24, steps(40, 80), 2.0, 2.3, 80),
    "ukulele": (8, 24, steps(55, 83), 1.4, 1.7, 85),
    "bass": (0, 32, steps(28, 52), 1.6, 1.9, 95),
    "marimba": (0, 12, steps(45, 89), 1.2, 1.4, 85),
    "vibraphone": (0, 11, steps(53, 89), 2.6, 3.0, 75),
    "glockenspiel": (0, 9, steps(72, 96), 1.6, 2.0, 70),
    "xylophone": (0, 13, steps(60, 92), 0.7, 0.9, 85),
    "piano": (0, 0, steps(36, 88), 2.2, 2.5, 78),
    "epiano": (0, 4, steps(40, 84), 2.6, 3.0, 70),
    "celesta": (0, 8, steps(60, 96), 1.8, 2.1, 80),
    "harp": (0, 46, steps(40, 88), 2.2, 2.5, 85),
    "pizzicato": (0, 45, steps(36, 84), 0.9, 1.1, 90),
    "banjo": (0, 105, steps(48, 76), 1.2, 1.4, 85),
    "koto": (0, 107, steps(48, 84), 1.8, 2.1, 90),
    "shamisen": (0, 106, steps(48, 80), 1.1, 1.3, 90),
    "timpani": (0, 47, steps(36, 52), 1.6, 2.0, 95),
    "bells": (0, 14, steps(60, 80), 2.8, 3.2, 85),
}
HELD = {
    "clarinet": (0, 71, steps(50, 86), 2.6, 2.8, 80),
    "bassoon": (0, 70, steps(34, 66), 2.4, 2.6, 88),
    "flute": (0, 73, steps(60, 92), 2.6, 2.8, 80),
    "recorder": (0, 74, steps(60, 88), 2.4, 2.6, 80),
    "accordion": (0, 21, steps(48, 88), 2.6, 2.8, 80),
    "fiddle": (0, 110, steps(55, 91), 2.4, 2.6, 85),
    "strings": (0, 48, steps(36, 88), 3.4, 3.8, 80),
    "tuba": (0, 58, steps(28, 56), 1.8, 2.0, 95),
    "trombone": (0, 57, steps(40, 68), 2.2, 2.4, 95),
    "horns": (0, 60, steps(40, 76), 2.8, 3.1, 100),
    "trumpet": (0, 56, steps(55, 83), 2.2, 2.4, 95),
    "mutedTrumpet": (0, 59, steps(55, 83), 2.2, 2.4, 90),
    "choir": (0, 52, steps(48, 80), 3.2, 3.6, 85),
}
# name: (kit or program, note, touch). Programs below 1000 are drum kits; the rest are 1000 + bank * 1000 + program.
P = lambda bank, program: 1000 + bank * 1000 + program
DRUMS = {
    "kick": (40, 36, 90), "brush": (40, 38, 85), "slap": (40, 39, 85), "swirl": (40, 40, 70),
    "hat": (40, 42, 80), "pedal": (40, 44, 80), "ride": (32, 51, 80), "sidestick": (0, 37, 90),
    "snare": (0, 38, 95), "crash": (48, 49, 90), "tambourine": (0, 54, 85), "cowbell": (0, 56, 80),
    "bongoHigh": (0, 60, 90), "bongoLow": (0, 61, 90), "congaHigh": (0, 63, 90), "congaLow": (0, 64, 90),
    "cabasa": (0, 69, 85), "maracas": (0, 70, 85), "claves": (0, 75, 85), "blockHigh": (0, 76, 90),
    "blockLow": (0, 77, 90), "triangle": (0, 81, 75), "clap": (0, 39, 85),
    "taikoLow": (P(0, 116), 45, 110), "taiko": (P(0, 116), 52, 105), "taikoHigh": (P(0, 116), 60, 95),
    "bassDrum": (P(8, 116), 48, 105), "swell": (P(0, 119), 60, 90),
}
DRUM_SLOT = 1.6

def varlen(n):
    out = [n & 127]
    while n := n >> 7: out.append((n & 127) | 128)
    return bytes(reversed(out))

def midi(events):
    """Events are (seconds, bytes). At 120 bpm with 960 ticks a beat, a second is 1920 ticks."""
    track, at = b"", 0
    for t, data in sorted(events, key=lambda e: e[0]):
        tick = round(t * 1920)
        track += varlen(tick - at) + data
        at = tick
    track += varlen(1920) + b"\xff\x2f\x00"
    return b"MThd" + struct.pack(">IHHH", 6, 0, 1, 960) + b"MTrk" + struct.pack(">I", len(track)) + track

def record(events, seconds):
    with tempfile.TemporaryDirectory() as d:
        Path(d, "a.mid").write_bytes(midi(events))
        subprocess.run(["fluidsynth", "-ni", "-q", "-R", "0", "-C", "0", "-g", "0.5", "-o", "synth.dynamic-sample-loading=1", "-r", str(RATE), "-T", "raw", "-O", "float", "-F", f"{d}/a.raw", FONT, f"{d}/a.mid"], check=True, capture_output=True)
        a = np.fromfile(f"{d}/a.raw", np.float32).reshape(-1, 2).mean(1).astype(np.float64)
    n = round(seconds * RATE)
    return np.pad(a, (0, max(0, n - len(a))))[:n]

def loudness(a):
    """Loudest 0.4 s, weighted the way ears (and BS.1770) do."""
    a = lfilter([1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, 0.73248077421585], a)
    a = lfilter([1, -2, 1], [1, -1.99004745483398, 0.99007225036621], a)
    w = int(0.4 * RATE)
    total = np.cumsum(np.pad(a * a, (w, w)))
    return 10 * np.log10((total[w:] - total[:-w]).max() / w + 1e-12)

def finish(name, notes, slot, even):
    """Bring every instrument to the same loudness, so the mix can be set by role alone."""
    n = round(slot * RATE)
    fade = np.ones(n)
    fade[-round(0.06 * RATE):] = np.linspace(1, 0, round(0.06 * RATE))
    levels = [loudness(a) for a in notes]
    middle = float(np.median(levels))
    notes = [a * fade * 10 ** ((middle - l) * even / 20) for a, l in zip(notes, levels)]
    a = np.concatenate(notes)
    gain = 0.89 / np.abs(a).max()
    pcm = (a * gain * 32767).astype("<i2").tobytes()
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "s16le", "-ar", str(RATE), "-ac", "1", "-i", "-", "-c:a", "libmp3lame", "-b:a", "64k", str(OUT / f"{name}.mp3")], input=pcm, check=True)
    # What to multiply by to reach -20 on the loudness scale.
    return round(10 ** ((-20 - max(loudness(a * gain) for a in notes)) / 20), 3)

def instrument(item):
    name, (bank, program, notes, hold, slot, touch) = item
    setup = [(0, bytes([0xB0, 0, bank])), (0, bytes([0xC0, program]))]
    events = list(setup)
    for i, n in enumerate(notes):
        t = 0.05 + i * (slot + 1)
        events += [(t + LEAD, bytes([0x90, n, touch])), (t + LEAD + hold, bytes([0x80, n, 0]))]
    a = record(events, 0.05 + len(notes) * (slot + 1))
    at = lambda i: round((0.05 + i * (slot + 1)) * RATE)
    cut = [a[at(i): at(i) + round(slot * RATE)] for i in range(len(notes))]
    return name, {"notes": notes, "slot": slot, "gain": finish(name, cut, slot, 0.6), "held": name in HELD}

def drum(spec):
    where, n, touch = spec
    if where < 1000: channel, setup = 9, [(0, bytes([0xC9, where]))]
    else: channel, setup = 0, [(0, bytes([0xB0, 0, (where - 1000) // 1000])), (0, bytes([0xC0, (where - 1000) % 1000]))]
    t = 0.05
    a = record(setup + [(t + LEAD, bytes([0x90 | channel, n, touch])), (t + LEAD + 1.4, bytes([0x80 | channel, n, 0]))], t + DRUM_SLOT)
    return a[round(t * RATE):][: round(DRUM_SLOT * RATE)]

def main():
    OUT.mkdir(exist_ok=True)
    book = OUT.parent / "instruments.json"
    known = json.loads(book.read_text()) if book.exists() else {}
    wanted = sys.argv[1:]
    jobs = [i for i in [*PLUCKED.items(), *HELD.items()] if not wanted or i[0] in wanted]
    with ThreadPoolExecutor(4) as pool:
        for name, facts in pool.map(instrument, jobs): known[name] = facts
        if not wanted or "drums" in wanted:
            hits = list(pool.map(drum, DRUMS.values()))
            known["drums"] = {"notes": list(range(len(hits))), "slot": DRUM_SLOT, "gain": finish("drums", hits, DRUM_SLOT, 1), "held": False, "names": list(DRUMS)}
    book.write_text("{\n" + ",\n".join(f"  {json.dumps(k)}: {json.dumps(v)}" for k, v in sorted(known.items())) + "\n}\n")

if __name__ == "__main__": main()
