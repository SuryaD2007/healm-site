#!/bin/sh
# Encodes the Scan chapter's AI face loop from the owner's source video (docs/AI-FACE.md).
#
#   sh scripts/encode-face-loop.sh frames   # 1. contact tiles of the source at 8 frames a second, crop drawn
#   sh scripts/encode-face-loop.sh encode   # 2. the loop: WebM, MP4, the poster, and the seam's SSIM
#
# The loop is the stretch START to END of the source, turned round so it starts at WRAP (front-facing, just
# before her first turn): WRAP to END, then a FADE-second cross-fade from END's front-facing frames into START's,
# then on to WRAP. So the cut in the footage is cross-faded in a still, front-facing stretch, and the loop's own
# wrap (its last frame to its first) is two frames that follow each other in the source.
# Loop time = source time - WRAP (from WRAP on); its length is END - START - FADE. Keep all four on frame
# boundaries (multiples of 1/24 s; the tiles' 0.125 s steps are 3 frames), so the length is exact.
#
# Settings (environment, defaults below): SRC, START, END, WRAP, FADE (seconds of the source); CROP (w:h:x:y in
# the source, square, holding her whole head through every turn); SIZE (the output square); POSTER_AT (seconds
# into the loop for the front-facing, eyes-open poster: 0, the loop's first frame, so nothing jumps); and for a
# dry run MEDIA, POSTER and WORK (where the videos, the poster and the working files go).
# Everything it writes besides public/media/ai-face.* and the poster stays in ai-face-source/ (gitignored).
set -eu

SRC=${SRC:-ai-face-source/face-circle.mp4}
START=${START:-0}
END=${END:-10}
WRAP=${WRAP:-0.25}   # front, eyes open, just before her blink and first turn
FADE=${FADE:-0.25}   # at most WRAP - START: the fade's second half is START to WRAP
CROP=${CROP:-720:720:0:40}   # her bun stays inside the circle at every turn (0:100 clips it)
SIZE=${SIZE:-680}
POSTER_AT=${POSTER_AT:-0}
WORK=${WORK:-ai-face-source/work}
MEDIA=${MEDIA:-public/media}
POSTER=${POSTER:-src/assets/chapters/ai-face-first.png}
mkdir -p "$WORK" "$MEDIA"

cw=$(echo "$CROP" | cut -d: -f1); ch=$(echo "$CROP" | cut -d: -f2)
cx=$(echo "$CROP" | cut -d: -f3); cy=$(echo "$CROP" | cut -d: -f4)
[ "$cw" = "$ch" ] || { echo "CROP must be square: $CROP" >&2; exit 1; }

case "${1:-}" in
frames)
  # Eight frames a second, the crop drawn on each, five seconds a sheet (8 x 5 tiles).
  rm -f "$WORK"/tile-*.png
  ffmpeg -v error -y -i "$SRC" -an -vf "fps=8,drawbox=x=$cx:y=$cy:w=$cw:h=$ch:color=0x8FE3CF@0.9:t=16,scale=180:-2,tile=8x5" \
    "$WORK/tile-%02d.png"
  echo "Tiles in $WORK/tile-NN.png: 40 frames each (5 s), left to right, top to bottom, 0.125 s apart."
  ;;
encode)
  tail=$(echo "$END - $WRAP" | bc -l)       # WRAP to END
  off=$(echo "$tail - $FADE" | bc -l)       # where END's frames start to fade into START's
  body=$(echo "$END - $START - $FADE" | bc -l)
  ffmpeg -v error -y -i "$SRC" -filter_complex "[0:v]crop=$CROP,scale=$SIZE:$SIZE:flags=lanczos,split[s1][s2];\
[s1]trim=$WRAP:$END,setpts=PTS-STARTPTS[a];[s2]trim=$START:$WRAP,setpts=PTS-STARTPTS[b];\
[a][b]xfade=transition=fade:duration=$FADE:offset=$off,format=yuv420p[v]" \
    -map "[v]" -an -c:v libx264 -qp 0 -preset veryfast "$WORK/master.mkv"
  ffmpeg -v error -y -i "$WORK/master.mkv" -an -c:v libx264 -preset veryslow -tune film -crf 22 -profile:v high \
    -pix_fmt yuv420p -movflags +faststart "$MEDIA/ai-face.mp4"
  ffmpeg -v error -y -i "$WORK/master.mkv" -an -c:v libvpx-vp9 -b:v 0 -crf 33 -row-mt 1 -deadline good -cpu-used 1 \
    -pass 1 -passlogfile "$WORK/vp9" -f null /dev/null
  ffmpeg -v error -y -i "$WORK/master.mkv" -an -c:v libvpx-vp9 -b:v 0 -crf 33 -row-mt 1 -deadline good -cpu-used 1 \
    -pass 2 -passlogfile "$WORK/vp9" "$MEDIA/ai-face.webm"
  ffmpeg -v error -y -ss "$POSTER_AT" -i "$WORK/master.mkv" -frames:v 1 "$POSTER"

  # Every step's SSIM (frame i against i + 1), the loop's wrap (its last frame against its first), and the
  # steps through the cross-fade, each beside an ordinary step (the median).
  ffmpeg -v error -y -i "$WORK/master.mkv" -i "$WORK/master.mkv" \
    -lavfi "[1:v]trim=start_frame=1,setpts=PTS-STARTPTS[n];[0:v][n]ssim=stats_file=$WORK/steps.txt" -f null -
  ffmpeg -v error -y -sseof -0.05 -i "$WORK/master.mkv" -update 1 -frames:v 1 "$WORK/last.png"
  ffmpeg -v error -y -i "$WORK/master.mkv" -frames:v 1 "$WORK/first.png"
  wrap=$(ffmpeg -i "$WORK/last.png" -i "$WORK/first.png" -lavfi ssim -f null - 2>&1 | sed -n 's/.* All:\([0-9.]*\).*/\1/p')
  fps=$(ffprobe -v error -select_streams v:0 -show_entries stream=r_frame_rate -of csv=p=0 "$WORK/master.mkv")
  first=$(echo "($off) * $fps" | bc -l | cut -d. -f1); last=$(echo "($off + $FADE) * $fps + 1" | bc -l | cut -d. -f1)
  fadeLowest=$(awk -v a="${first:-0}" -v b="$last" '{ split($1, n, ":"); if (n[2] >= a && n[2] <= b) { sub(/.*All:/, ""); print $1 } }' "$WORK/steps.txt" | sort -n | head -1)
  steps=$(sed -n 's/.* All:\([0-9.]*\).*/\1/p' "$WORK/steps.txt" | sort -n)
  count=$(echo "$steps" | wc -l | tr -d ' ')
  median=$(echo "$steps" | sed -n "$(( (count + 1) / 2 ))p")
  lowest=$(echo "$steps" | head -1)
  echo "Loop: $body s: the source's $WRAP to $END s, a $FADE s cross-fade into $START s, on to $WRAP s."
  echo "SSIM: the wrap $wrap; the cross-fade's lowest step $fadeLowest (loop $off to $(echo "$off + $FADE" | bc -l) s);"
  echo "      ordinary steps: median $median, lowest of all $lowest ($count steps)."
  ls -l "$MEDIA/ai-face.webm" "$MEDIA/ai-face.mp4" "$POSTER"
  echo "Now set FACE_LOOP.seconds in src/lib/v3.ts to $body, and each turn to its source time minus $WRAP s."
  ;;
*)
  echo "usage: sh scripts/encode-face-loop.sh frames|encode" >&2
  exit 2
  ;;
esac
