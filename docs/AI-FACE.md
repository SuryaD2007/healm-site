# The AI face in the Scan chapter

`ai-face-source/gemini_generated_video_e2f8689b.mp4` (kept on the owner's Mac, not committed: see .gitignore) is
the owner's video from Google Gemini: an AI-generated face, not a real person, 720 × 1280, 24 fps, 10 s, with sound. The site labels it "AI-generated face for demo" wherever it shows
and never presents it as a user.

The site uses its first 3.75 s (front, a turn to profile, back to front; at 4.0 s the eyes close and the head
looks up, so that part is left out), cropped to a 680 px square round the face, without sound. The last 0.5 s
is cross-faded into the first 0.5 s, so the loop (3.25 s, starting at 0.5 s) has no seam: the step from its
last frame to its first is the size of an ordinary step mid-turn (SSIM 0.980 against 0.979).

```sh
SRC=ai-face-source/gemini_generated_video_e2f8689b.mp4
ffmpeg -i "$SRC" -filter_complex "[0:v]trim=0:3.75,setpts=PTS-STARTPTS,crop=680:680:20:110,split[a][b];\
[a]trim=0.5:3.75,setpts=PTS-STARTPTS[main];[b]trim=0:0.5,setpts=PTS-STARTPTS[head];\
[main][head]xfade=transition=fade:duration=0.5:offset=2.75,format=yuv420p[v]" \
  -map "[v]" -an -c:v libx264 -qp 0 -preset veryfast master.mkv
# MP4: about 277 KB
ffmpeg -i master.mkv -an -c:v libx264 -preset veryslow -tune film -crf 22 -profile:v high -pix_fmt yuv420p \
  -movflags +faststart public/media/ai-face.mp4
# WebM: about 165 KB (two passes)
ffmpeg -i master.mkv -an -c:v libvpx-vp9 -b:v 0 -crf 33 -row-mt 1 -deadline good -cpu-used 1 -pass 1 -f null /dev/null
ffmpeg -i master.mkv -an -c:v libvpx-vp9 -b:v 0 -crf 33 -row-mt 1 -deadline good -cpu-used 1 -pass 2 public/media/ai-face.webm
# Poster: the loop's first frame
ffmpeg -i master.mkv -frames:v 1 src/assets/chapters/ai-face-first.png
```

If the loop's length or the head's turn changes, change `FACE_LOOP` in `src/lib/v3.ts` to match (the ring
fills only during `turn`) and run `npm test`.
