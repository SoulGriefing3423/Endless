#!/usr/bin/env python3
"""Fonde i sotto-fotogrammi del trailer in fotogrammi con motion blur (otturatore a 180°)
e li codifica in H.264.

Uso: keynote-blend.py <cartella dei sotto-fotogrammi> <video in uscita>
La cartella contiene i JPEG in ordine e samples.json (quanti campioni per ogni frame finale).
"""
import json
import subprocess
import sys
from multiprocessing import Pool
from pathlib import Path

import numpy as np
from PIL import Image

work = Path(sys.argv[1])
out = sys.argv[2]
counts = json.loads((work / "samples.json").read_text())
files = sorted(p for p in work.iterdir() if p.suffix in (".jpeg", ".jpg", ".png"))
assert len(files) == sum(counts), f"{len(files)} immagini, attese {sum(counts)}"

groups = []
i = 0
for n in counts:
    groups.append(files[i : i + n])
    i += n

w, h = Image.open(files[0]).size
rng = np.random.default_rng(7)
# Rumore triangolare di ±1/2 livello: evita le fasce nei gradienti scuri dopo la media.
DITHER = (rng.random((h, w, 3), dtype=np.float32) - rng.random((h, w, 3), dtype=np.float32)) * 0.5


def blend(paths):
    acc = np.zeros((h, w, 3), dtype=np.float32)
    for p in paths:
        acc += np.asarray(Image.open(p).convert("RGB"), dtype=np.float32)
    acc /= len(paths)
    if len(paths) > 1:
        acc += DITHER
    return np.clip(acc + 0.5, 0, 255).astype(np.uint8).tobytes()


ffmpeg = subprocess.Popen(
    [
        "ffmpeg", "-y", "-loglevel", "error",
        "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{w}x{h}", "-r", "60", "-i", "-",
        "-c:v", "libx264", "-preset", "slow", "-crf", "14", "-tune", "film",
        "-pix_fmt", "yuv420p", "-profile:v", "high",
        "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709",
        "-movflags", "+faststart", out,
    ],
    stdin=subprocess.PIPE,
)
with Pool(3) as pool:
    for k, frame in enumerate(pool.imap(blend, groups, chunksize=4)):
        ffmpeg.stdin.write(frame)
        if k % 120 == 0:
            print(f"fusi {k}/{len(groups)}", flush=True)
ffmpeg.stdin.close()
sys.exit(ffmpeg.wait())
