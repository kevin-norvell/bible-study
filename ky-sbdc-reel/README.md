# Kentucky SBDC Impact Reel

15-second motion graphics piece, 1920x1080 at 60fps, with a synthesized 120 BPM soundtrack. Output: `ky-sbdc-impact-reel.mp4`.

Everything is code. Each frame is a pure function of time drawn on a canvas (`reel.js`), with 4-sample motion blur, whip smear, grain, and camera shake on beat impacts.

| Time | Beat |
|---|---|
| 0.0-1.85 | Streak open, scramble-decode title, START. / GROW. / SUCCEED. on the beat |
| 1.85-2.3 | The red period of SUCCEED. becomes an iris into the map |
| 2.3-5.0 | Kentucky outline draws, 17 office pins pop, network pulses |
| 5.0-11.0 | Four impact stats with rolling odometers and custom data viz |
| 11.0-12.8 | NO-COST. CONFIDENTIAL. COACHING. kinetic stack |
| 12.8-15.0 | End card with contact info |

Stats are cumulative since the network began in 1981 (85,972 clients, 48,426 jobs, 3,754 businesses started, $1.2B+ capital, 17 offices). Confirm against the latest annual report before external use. Map pins are placed by region, not exact office addresses.

## Preview and rebuild

```bash
python3 -m http.server 8765          # from this folder
# live preview: http://127.0.0.1:8765/index.html#play
# single frame:  http://127.0.0.1:8765/index.html?t=9.9
node render.js ./frames              # 900 PNGs (needs Playwright + Chromium)
python3 audio.py audio.wav           # needs numpy
ffmpeg -framerate 60 -i frames/f%04d.png -i audio.wav -c:v libx264 -crf 16 \
  -pix_fmt yuv420p -c:a aac -b:a 256k -shortest ky-sbdc-impact-reel.mp4
```

Fonts: Carlito (metric-compatible with Calibri, the brand font), SIL Open Font License.
