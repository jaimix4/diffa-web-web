# Research-groups banners: data-driven hover animations (DIFFER website draft)

A static demo page, not part of any site and not meant to be published. It is built from the paper sketch: three rows (one per research group), with the text and the graphic alternating sides. Each graphic is static until the mouse is over its row. It then plays, and when the mouse leaves it stops on the frame it reached.

| Row | Graphic | Source |
|---|---|---|
| Plasma micro-turbulence | video loop | Gkeyll 3D TCV run 00101, outboard-midplane δn_i/⟨n_i⟩_y, frames 432–863 (saturated phase) |
| Integrated modelling | live canvas, one black line | 1D pressure profile with pellet injection, `js/pellet.js` |
| Plasma surface-interaction | video loop | UPP plasma, phone video (Sep 2026) |

## View it

Open `index.html` in a browser. A server isn't needed: there is no `fetch`, and the scripts are plain `<script>` tags. Roboto loads from Google Fonts, so it needs internet; offline it falls back to the system sans-serif.

## Updating the live site (cache)

The domain goes through Cloudflare, which tells browsers to keep files for 4 hours. So `index.html` links `css/style.css?v=N` and `js/*.js?v=N`. **Whenever you change the CSS or JS, bump N in `index.html`** in the same commit; otherwise browsers combine new HTML with old CSS and the layout breaks. To see your own change immediately: Cmd + Shift + R.

## Files

```
index.html                  page structure (one <article class="group"> per row)
css/style.css               layout and type; everything scales with --cell-w
js/main.js                  hover -> play / leave -> pause, per row
js/pellet.js                pellet-injection model + canvas line
media/                      videos and their static frames (posters)
export/make_turbulence_video.py   Gkeyll frames -> media/turbulence-00101.{mp4,jpg}
```

**Layout.** One variable, `--cell-w` in `css/style.css`, sets the width of a cell. Everything else is a fraction of it: the cell height (aspect 6:5, as in the sketch), the font sizes and the padding. So the type keeps the sketch's proportion to the frames at any screen size. On wide screens the grid stops growing at 2 × 640 px and the rest becomes margin.

**Colours.** The page background `--paper` is the zero colour of the poster colormap, so the turbulence field fades into the page.

## Turbulence video

```bash
python export/make_turbulence_video.py              # needs numpy + scipy (e.g. env pgkyl-av) and ffmpeg
python export/make_turbulence_video.py --vmax 0.7 --fps 30 --frames 300:864 --q field
```

It reads the int16 frames that the movie viewer already extracted (`claude_code_extr/tcv-sims/analysis/movie/data/`), so the 25 GB run isn't touched.

**Picture.**
- Radial (core → SOL) runs left → right, binormal runs bottom → top.
- The binormal window is cropped to the 6:5 frame; the physical aspect is kept.
- The values are upsampled bicubically and coloured with the poster's inferno-diverging map.

**Seamless loop.** The last 36 frames are crossfaded into the first ones, so the loop has no jump. The crossfade is variance-preserving, so the contrast doesn't dip.

**Output.** H.264 MP4 (8.6 MB) at 1200 × 1000, 16.5 s at 24 fps, covering 0.86 ms of plasma time. The static frame is the poster JPG, which is the loop's first frame.

## Pellet model (`js/pellet.js`)

The model is deliberately simple and tuned to read well on screen, not to match any device.

**Grid.** 1D in ρ (core → edge), cylindrical; the drawn line is p = nT.

**Transport.** Perturbations of density and temperature about a fixed background diffuse (D, χ) and relax back to it (τ_n, τ_T). χ > D and τ_T < τ_n.

**Pellet.**
- It enters at the edge and ablates with the neutral-gas-shielding scaling, dr/dt ∝ −n^(1/3) T^(5/3) r^(−2/3). So most of it is deposited near the end of its path, around ρ ≈ 0.6.
- Each deposit cools the plasma locally: nT is kept, minus an ionisation loss.

**What you see per pellet:**
1. A small cooling dip travels inward.
2. Temperature recovers faster than the density leaves, so a pressure shoulder builds.
3. The shoulder diffuses away before the next pellet, about every 1.5 s.

**Static frame.** The model is warmed up for 1.2 s, so the static frame shows a shoulder like the one in the sketch.

The parameters are at the top of the file.

## UPP video

The original is `media/PXL_20260924_145312751~2.mp4`: 1374×1256, 10-bit HEVC, HLG HDR. It is git-ignored.
- Many browsers (Firefox, and Chrome on many systems) can't play HEVC, so it is re-encoded to 8-bit H.264 SDR at the card size.
- The colours are converted from BT.2020 to BT.709. This ffmpeg build has no `zscale`, so there is no proper HDR tone-map; HLG is designed to look acceptable on SDR displays anyway.
- It is cropped to 6:5, which takes about 4 % off the top and bottom.
- **Seamless loop:** the clip starts at 1 s, and its last second is crossfaded into the first second (`xfade`), so the loop doesn't jump. It is 11.9 s long.
- The static frame is the middle of the loop (5.4 s).

```bash
IN="media/PXL_20260924_145312751~2.mp4"
PRE="colorspace=all=bt709:iall=bt2020:itrc=bt2020-10:format=yuv420p,crop=iw:iw/1.2,scale=1200:1000:flags=lanczos"
ffmpeg -i "$IN" -filter_complex "[0:v]$PRE,split[a][b];[a]trim=start=1,setpts=PTS-STARTPTS[main];[b]trim=end=1,setpts=PTS-STARTPTS[head];[main][head]xfade=transition=fade:duration=1:offset=10.9,format=yuv420p[v]" \
       -map "[v]" -c:v libx264 -preset slow -crf 22 -pix_fmt yuv420p -color_primaries bt709 -color_trc bt709 -colorspace bt709 \
       -movflags +faststart -an media/upp.mp4
ffmpeg -ss 5.4 -i media/upp.mp4 -frames:v 1 -q:v 3 media/upp.jpg
```

**Behaviour** (`data-kind="loop"`): it loops while hovered and pauses on the current frame when the mouse leaves, like the turbulence row. `data-kind="once"` (play to the end and hold the last frame) is still available in `js/main.js`.

## Log

- 2026-12-08: First version. Three rows from the paper sketch: turbulence loop from run 00101, pellet-injection model, UPP placeholder. Checked with headless Chrome screenshots at 1440×900 and 1920×1080.
- 2026-12-08: Real UPP video in (HLG HDR -> H.264 SDR, 1200×1000, 2.1 MB; still frame at 6.4 s). Placeholder removed. `.gitignore` keeps the original out of the repo.
- 2026-12-08: UPP row now loops (was play-once), with a seamless 1 s crossfade at the seam.
