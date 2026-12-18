# The AI face in the Scan chapter

The face in the Scan chapter's phone is AI-generated, not a real person. The site labels it "AI-generated face for
demo" wherever it shows and never presents it as a user.

## Source

The owner's `ai-face-source/face-circle.mp4` (not committed: see .gitignore): 720 × 1280, 24 fps, 240 frames
(10.0 s of picture, 10.03 s with its sound). Encoded December 18, 2026 (task t-1205-1531-ed1e).

What she does, measured on the frames (frame-to-frame SSIM of her face, and 12 and 24 fps tiles), source seconds:

| Source        | She                                                                 |
| ------------- | ------------------------------------------------------------------- |
| 0 to 0.29     | looks ahead, still                                                  |
| 0.29 to 0.42  | blinks                                                              |
| 0.45 to 1.33  | turns left (as seen on screen), holds to 1.79                       |
| 1.83 to 2.67  | turns from left to up, holds to 3.25                                |
| 3.29 to 4.2   | turns from up to right, holds to 4.7                                |
| 4.75 to 6.0   | comes back through center and looks left again, holds to 6.6       |
| 6.67 to 7.6   | comes back to center                                                |
| 7.85 to 8.2   | blinks and looks down, settled by 8.75                              |
| 8.75 to 10    | looks ahead, still                                                  |

So the rough timings (left 1.5 to 2.5, up 3 to 3.8, right 4.3 to 5.2, center 5.5 to 6.3, down 7.8 to 8.8) run
a little late, the "center" at 5.5 to 6.3 is a second look left, and "down" is a look down after a blink rather
than a tilt of the head.

## The loop

`CROP=720:720:0:40 WRAP=0.25 FADE=0.25` (the script's defaults): the source's 0.25 to 10 s, its last 0.25 s
(still, front-facing) cross-faded into the source's first 0.25 s (still, front-facing). A 9.75 s, 234-frame loop,
a 680 px square, no sound. Loop time = source time − 0.25.

- The whole 10 s is used: left, up, right and down each happen once in it, and it is front-facing and still at
  both ends. The second look left can't be cut out cleanly: she is moving all through 4.75 to 7.6 s, so any splice
  there would ghost. The ring holds through it (the left side is already scanned).
- The loop starts at 0.25 s, the last front-facing, eyes-open frame before her blink and first turn, and that is
  the poster. The fade can't be longer than that 0.25 s (its second half is the source's 0 to 0.25 s), and a longer
  start would put the blink into the fade.
- The crop: y 40 to 760 keeps her bun inside the circle at every turn (y 100 clipped it looking left, up and left
  again). The circle on the page is inscribed in the square.

Seam (SSIM of 680 px frames, from `encode`): the wrap (last frame to first) 0.990; the lowest step inside the
cross-fade 0.989; ordinary steps median 0.960, lowest 0.903 (234 steps). The seam is smoother than an ordinary step.

Files: `public/media/ai-face.webm` 488,585 bytes (VP9, CRF 33, two passes), `ai-face.mp4` 822,868 bytes (H.264,
CRF 22, faststart), `src/assets/chapters/ai-face-first.png` 341,575 bytes (Astro makes the AVIF/WebP).

## The ring's timing table (`FACE_LOOP`, src/lib/v3.ts)

Each side's 15 ticks fill evenly over its turn and hold, at least a second each:

| Side  | Loop           | Source         | Ticks                 |
| ----- | -------------- | -------------- | --------------------- |
| left  | 0.25 to 1.5    | 0.5 to 1.75    | 38 to 52 (9 o'clock)  |
| up    | 1.625 to 2.875 | 1.875 to 3.125 | 53 to 7 (12)          |
| right | 3 to 4.375     | 3.25 to 4.625  | 8 to 22 (3)           |
| hold at 45 | 4.375 to 7.5 | 4.625 to 7.75 | (back through center, the second look left, center) |
| down  | 7.5 to 8.5     | 7.75 to 8.75   | 23 to 37 (6)          |

Full (60 of 60) at 8.5 s as she settles at center, pulse 0.75 s, hold, fade from 9.5 s, empty at the restart
(9.75 s). At most 15 ticks a second, 8.25 s from the first tick to full, inside the app's pace.

The ring is drawn from the video's own time (`src/scripts/chapters/scan-video.ts`: requestVideoFrameCallback,
otherwise requestAnimationFrame reading currentTime, and on "seeked"), never a timer of its own, so it can't
drift from her head. Under Reduce Motion the video never loads: the front-facing poster, the ring drawn full,
no pulse.

## Steps (to encode again)

```sh
# 1. Tiles of the source, 8 frames a second, with the crop drawn on each (ai-face-source/work/tile-NN.png).
sh scripts/encode-face-loop.sh frames
# 2. Read each turn's times off the tiles (frame n of tile k is at (k - 1) * 5 + (n - 1) / 8 s).
# 3. Encode: WebM, MP4, the poster (the loop's first frame), and the SSIM of the wrap and the cross-fade.
sh scripts/encode-face-loop.sh encode
# 4. Set FACE_LOOP in src/lib/v3.ts to the measured times (source - WRAP) and the printed length, then:
npm test && npm run build && node scripts/check-face-loop.mjs
node scripts/render-face-loop-sheet.mjs   # reports/face-loop/contact-sheet.png and reduced-motion.png
```

What `encode` runs (with the defaults):

```sh
ffmpeg -i ai-face-source/face-circle.mp4 -filter_complex "[0:v]crop=720:720:0:40,scale=680:680:flags=lanczos,split[s1][s2];\
[s1]trim=0.25:10,setpts=PTS-STARTPTS[a];[s2]trim=0:0.25,setpts=PTS-STARTPTS[b];\
[a][b]xfade=transition=fade:duration=0.25:offset=9.5,format=yuv420p[v]" \
  -map "[v]" -an -c:v libx264 -qp 0 -preset veryfast ai-face-source/work/master.mkv
ffmpeg -i ai-face-source/work/master.mkv -an -c:v libx264 -preset veryslow -tune film -crf 22 -profile:v high \
  -pix_fmt yuv420p -movflags +faststart public/media/ai-face.mp4
ffmpeg -i ai-face-source/work/master.mkv -an -c:v libvpx-vp9 -b:v 0 -crf 33 -row-mt 1 -deadline good -cpu-used 1 \
  -pass 1 -passlogfile ai-face-source/work/vp9 -f null /dev/null
ffmpeg -i ai-face-source/work/master.mkv -an -c:v libvpx-vp9 -b:v 0 -crf 33 -row-mt 1 -deadline good -cpu-used 1 \
  -pass 2 -passlogfile ai-face-source/work/vp9 public/media/ai-face.webm
ffmpeg -ss 0 -i ai-face-source/work/master.mkv -frames:v 1 src/assets/chapters/ai-face-first.png
```

`-an` drops the sound. Both files must stay under 1,500,000 bytes (`node scripts/check-face-loop.mjs` checks size,
no audio, square, the length against `FACE_LOOP.seconds`, and the poster); if one is over, raise the CRF.

A loop over 5 s that loops on needs a pause button: the chapter has one.
