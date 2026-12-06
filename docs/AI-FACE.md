# The AI face in the Scan chapter

The face in the Scan chapter's phone is AI-generated, not a real person. The site labels it "AI-generated face for
demo" wherever it shows and never presents it as a user.

## Status (December 5, 2026): the code is ready, the video is not encoded yet

The source is the owner's `ai-face-source/face-circle.mp4` (kept on the owner's Mac, not committed: see
.gitignore): 720 × 1280, 24 fps, 10.03 s, with sound. She looks ahead, turns her head left, up, right, back to
center, down, and back to center.

The worker on task t-1205-1531-ed1e could not read it (the policy hook stops reads outside the worktree), so:

- `public/media/ai-face.webm`, `ai-face.mp4` and `src/assets/chapters/ai-face-first.png` are still the old
  Gemini loop (`gemini_generated_video_e2f8689b.mp4`, 3.25 s, one turn to profile);
- the ring's timing table (`FACE_LOOP` in `src/lib/v3.ts`) is for the new loop, from the owner's rough timings,
  not measured on the frames;
- `node scripts/check-face-loop.mjs` fails until the encoded video is as long as the table says (9.5 s).

To finish, with the source in the worktree's `ai-face-source/`, follow the steps below.

## The loop

The site uses the source's 0 to 10 s, turned round to start at 0.875 s, the last front-facing frame before her
first turn: 0.875 to 10 s, then a 0.5 s cross-fade from the front-facing 9.5 to 10 s into the front-facing 0 to
0.5 s, then on to 0.875 s. A 9.5 s loop, cropped to a 680 px square round her head, no sound.

Why this way round:

- the loop's wrap (its last frame to its first) is two frames that follow each other in the source, so it has no
  seam at all; the cut in the footage (10 s back to 0 s) is cross-faded where she is still and facing ahead, so
  it is no bigger than an ordinary step;
- the ring is full as she is back at center after looking down (8.125 s into the loop) and stays full for
  1.4 s, its pulse and a hold, before it empties at the restart, just before she turns left again. Starting the
  loop at 0 s instead would leave it under a second, with no hold after the pulse;
- the loop's first frame, the poster, is front-facing (eyes open, to be checked on the tiles).

The whole 10 s is used because she does left, up, right and down once each, in that order, and is back at center
at both ends; there is no shorter stretch with all four.

## The ring's timing table (`FACE_LOOP`, src/lib/v3.ts)

Loop time = source time − 0.875 s. Each side's 15 ticks fill evenly over its turn, taken from leaving the last
pose to the end of its own (left and right as seen on screen):

| Turn  | Source (owner's rough timings)  | Loop            | Ticks              |
| ----- | ------------------------------- | --------------- | ------------------ |
| left  | 1.2 to 2.5 s (held 1.5 to 2.5)  | 0.325 to 1.625  | 38 to 52 (9 o'clock) |
| up    | 2.5 to 3.8 s (held 3 to 3.8)    | 1.625 to 2.925  | 53 to 7 (12)       |
| right | 3.8 to 5.2 s (held 4.3 to 5.2)  | 2.925 to 4.325  | 8 to 22 (3)        |
| center, the ring holds | 5.2 to 7.4 s     | 4.325 to 6.525  |                    |
| down  | 7.4 to 9.0 s (held 7.8 to 8.8)  | 6.525 to 8.125  | 23 to 37 (6)       |

Full (60 of 60) at 8.125 s, pulse 0.75 s, hold, fade from 9.25 s, empty at the restart. At most 15 ticks a second
and 7.8 s from the first tick to full, inside the app's pace. These are PROVISIONAL: measure them on the tiles.

The ring is drawn from the video's own time (`src/scripts/chapters/scan-video.ts`: requestVideoFrameCallback,
otherwise requestAnimationFrame reading currentTime, and on "seeked"), never a timer of its own, so it can't
drift from her head. Under Reduce Motion the video never loads: the front-facing poster, the ring drawn full,
no pulse.

## Steps

```sh
# 1. Tiles of the source, 8 frames a second, with the crop drawn on each (ai-face-source/work/tile-NN.png).
#    Check her whole head stays inside the square through every turn, up and down included; move CROP if not.
CROP=720:720:0:240 sh scripts/encode-face-loop.sh frames
# 2. Read each turn's times off the tiles (frame n of tile k is at (k - 1) * 5 + (n - 1) / 8 s), and pick WRAP:
#    the last front-facing, eyes-open frame before she turns left. Keep times on frame boundaries (1/24 s).
# 3. Encode: WebM, MP4, the poster (the loop's first frame), and the SSIM of the wrap and of the cross-fade
#    beside an ordinary step.
CROP=720:720:0:240 START=0 END=10 WRAP=0.875 FADE=0.5 sh scripts/encode-face-loop.sh encode
# 4. Set FACE_LOOP in src/lib/v3.ts to the measured times (source - WRAP) and the printed length, then:
npm test && npm run build && node scripts/check-face-loop.mjs
node scripts/render-face-loop-sheet.mjs   # reports/face-loop/contact-sheet.png and reduced-motion.png
```

What `encode` runs (with the defaults above):

```sh
ffmpeg -i ai-face-source/face-circle.mp4 -filter_complex "[0:v]crop=720:720:0:240,scale=680:680:flags=lanczos,split[s1][s2];\
[s1]trim=0.875:10,setpts=PTS-STARTPTS[a];[s2]trim=0:0.875,setpts=PTS-STARTPTS[b];\
[a][b]xfade=transition=fade:duration=0.5:offset=8.625,format=yuv420p[v]" \
  -map "[v]" -an -c:v libx264 -qp 0 -preset veryfast ai-face-source/work/master.mkv
ffmpeg -i ai-face-source/work/master.mkv -an -c:v libx264 -preset veryslow -tune film -crf 22 -profile:v high \
  -pix_fmt yuv420p -movflags +faststart public/media/ai-face.mp4
ffmpeg -i ai-face-source/work/master.mkv -an -c:v libvpx-vp9 -b:v 0 -crf 33 -row-mt 1 -deadline good -cpu-used 1 \
  -pass 1 -passlogfile ai-face-source/work/vp9 -f null /dev/null
ffmpeg -i ai-face-source/work/master.mkv -an -c:v libvpx-vp9 -b:v 0 -crf 33 -row-mt 1 -deadline good -cpu-used 1 \
  -pass 2 -passlogfile ai-face-source/work/vp9 public/media/ai-face.webm
ffmpeg -ss 0 -i ai-face-source/work/master.mkv -frames:v 1 src/assets/chapters/ai-face-first.png
```

`-an` drops the sound. Both files must stay under 1,500,000 bytes (the old 3.25 s loop at these settings was
165 KB WebM and 277 KB MP4, so 9.5 s should be about 0.5 and 0.8 MB); if one is over, raise the CRF. The script
and the sheet were tried end to end on a synthetic stand-in (a disc moving on the owner's timings,
`ai-face-source/synthetic/`): 9.500 s, 228 frames, 680 × 680, no audio, and the ring followed the disc.

A loop over 5 s that loops on needs a pause button: the chapter has one.
