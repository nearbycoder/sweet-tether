#!/usr/bin/env bash
# Turn studio recordings into what the page loads. Usage: tools/sound.sh <recordings folder>
set -euo pipefail
cd "$(dirname "$0")/.."
IN="$1"; OUT=docs/play/sound; mkdir -p "$OUT"
enc() { ffmpeg -v error -y -i "$1" -af "$3" -ar 44100 ${5:-} -c:a libmp3lame -b:a "$4" -map_metadata -1 "$2"; }
export -f enc
{
  for f in "$IN"/lines/*.wav; do n=$(basename "$f" .wav); [[ $n == n_* ]] || printf '%s\0%s\0%s\0%s\0%s\0' "$f" "$OUT/$n.mp3" "highpass=f=90,loudnorm=I=-17:TP=-1.5:LRA=9" 64k "-ac 1"; done
  for f in "$IN"/sfx/*.wav; do printf '%s\0%s\0%s\0%s\0%s\0' "$f" "$OUT/$(basename "$f" .wav).mp3" anull 80k "-ac 1"; done
  for n in pier brass middle two; do printf '%s\0%s\0%s\0%s\0%s\0' "$IN/music/$n-loop.wav" "$OUT/music-$n.mp3" "volume=-1dB" 112k "-ac 2"; done
  for n in both ride; do printf '%s\0%s\0%s\0%s\0%s\0' "$IN/music/$n.wav" "$OUT/music-$n.mp3" "volume=-1dB" 128k "-ac 2"; done
} | xargs -0 -n 5 -P 4 bash -c 'enc "$1" "$2" "$3" "$4" "$5"' _
du -sh "$OUT"
