#!/usr/bin/env bash
# Render finale del trailer "keynote": 1920×1080, 60 fps, motion blur a 180°.
#   scripts/keynote-render.sh                                   → out/endless-keynote.mp4
#   SCALE=2 OUT=out/endless-keynote-4k.mp4 scripts/keynote-render.sh   → 3840×2160
# 1) Remotion renderizza più istanti dentro l'apertura dell'otturatore per ogni frame
#    (composizione EndlessKeynoteSubframes; quanti dipende dalla velocità, vedi timeline.ts)
# 2) keynote-blend.py li media e codifica il video.
set -euo pipefail
cd "$(dirname "$0")/.."
SCALE="${SCALE:-1}"
OUT="${OUT:-out/endless-keynote.mp4}"
rm -rf out/keynote-subframes
mkdir -p out/keynote-subframes
node --experimental-strip-types --no-warnings -e "
import('./src/keynote/core/timeline.ts').then((m) => {
  const n = Array.from({ length: m.DURATION }, (_, i) => m.samplesAt(i));
  console.log(JSON.stringify(n));
});" > out/keynote-subframes/samples.json
npx remotion render EndlessKeynoteSubframes out/keynote-subframes --sequence \
  --image-format=jpeg --jpeg-quality=94 --scale="$SCALE" --concurrency="${CONCURRENCY:-4}" --log=error
python3 scripts/keynote-blend.py out/keynote-subframes "$OUT"
rm -rf out/keynote-subframes
echo "Fatto: $OUT"
