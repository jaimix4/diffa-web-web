"""Turn the extracted Gkeyll run 00101 frames into a seamless video loop for the
'Plasma micro-turbulence' row.

Source: the int16 frames written by the movie viewer's extract_movie.py
(<hub>/tcv-sims/analysis/movie/data/<run>/), outboard-midplane (x, y) plane,
ion density fluctuation dn/<n>_y. Value = int16 * scale; -32768 = no data.

The picture: x (radial, core -> SOL) runs left -> right, y (binormal) bottom -> top,
cropped to the card aspect ratio. Physical aspect is kept (no stretching).
The end of the clip is crossfaded into its start so it loops without a jump.

Run with any Python that has numpy + scipy, and ffmpeg on the PATH:
    python export/make_turbulence_video.py
    python export/make_turbulence_video.py --frames 432:864 --fps 24 --vmax 0.5
"""
import argparse, json, subprocess
from pathlib import Path

import numpy as np
from scipy.ndimage import map_coordinates

HUB = Path("/Users/jaimecaballero/Desktop/differ_phd/diff-op-gkeyll/DG_implementation/"
           "claude_code_extr/tcv-sims/analysis/movie")
RUN = "gkeyll_tcv_miller_scan_00101"
OUT = Path(__file__).resolve().parent.parent / "media"

p = argparse.ArgumentParser()
p.add_argument("--q", default="ion_M0", help="ion_M0 | elc_M0 | field")
p.add_argument("--frames", default="432:864", help="start:stop (saturated phase = 432:864)")
p.add_argument("--fps", type=int, default=24)
p.add_argument("--xfade", type=int, default=36, help="frames crossfaded at the loop seam")
p.add_argument("--vmax", type=float, default=0.5, help="colour limit (|dn/<n>|)")
p.add_argument("--size", default="1200x1000", help="output WxH; sets the card aspect ratio")
p.add_argument("--y0", type=float, default=0.0, help="centre of the binormal window [cm]")
p.add_argument("--cmap", default="poster (inferno diverging)")
p.add_argument("--crf", type=int, default=22)
p.add_argument("--name", default="turbulence-00101")
a = p.parse_args()

meta = json.load(open(HUB / "data" / RUN / "meta.json"))
nx, ny = meta["xy"]["nx"], meta["xy"]["ny"]
xe, ye = np.array(meta["xy"]["x_cm"]), np.array(meta["xy"]["y_cm"])  # cell edges [cm]
scale = meta["quantities"][a.q]["scale"]
raw = np.fromfile(HUB / "data" / RUN / f"{a.q}_xy.i16", dtype="<i2").reshape(-1, nx, ny)
f0, f1 = (int(s) for s in a.frames.split(":"))
data = raw[f0:f1].astype(np.float32)
data[raw[f0:f1] == -32768] = 0.0
data *= scale
N = len(data)

# Output pixel grid in physical units: full radial range, binormal window of matching aspect.
W, H = (int(s) for s in a.size.split("x"))
Lx = xe[-1] - xe[0]
Ly = Lx * H / W
assert Ly <= ye[-1] - ye[0], "window taller than the box: use a wider --size"
xs = xe[0] + (np.arange(W) + 0.5) / W * Lx
ys = a.y0 + Ly / 2 - (np.arange(H) + 0.5) / H * Ly          # top row = +y
# Fractional indices into the (nx, ny) cell-centred array; y is periodic.
dx, dy = Lx / nx, (ye[-1] - ye[0]) / ny
ix = (xs - xe[0]) / dx - 0.5
PAD = 4                                                         # periodic padding in y
iy = np.mod((ys - ye[0]) / dy - 0.5, ny) + PAD
IY, IX = np.meshgrid(iy, ix, indexing="ij")                    # (H, W)
coords = np.array([IX.ravel(), IY.ravel()])

lut = np.array(json.load(open(HUB / "viewer" / "colormaps.json"))[a.cmap], dtype=np.uint8)

def render(field):
    padded = np.concatenate([field[:, -PAD:], field, field[:, :PAD]], axis=1)
    v = map_coordinates(padded, coords, order=3, mode="nearest").reshape(H, W)
    t = np.clip((v + a.vmax) / (2 * a.vmax) * 255, 0, 255).astype(np.uint8)
    return lut[t]

# Seamless loop: out[j] = c[j] for j >= K; for j < K blend c[N-K+j] -> c[j].
# Weights are normalised by sqrt(w^2 + (1-w)^2) so the fluctuation amplitude
# does not dip in the middle of the fade (the two fields are uncorrelated).
K = a.xfade
L = N - K
def frame(j):
    if j >= K:
        return data[j]
    w = (j + 0.5) / K
    return (w * data[j] + (1 - w) * data[N - K + j]) / np.hypot(w, 1 - w)

OUT.mkdir(exist_ok=True)
mp4 = OUT / f"{a.name}.mp4"
cmd = ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
       "-s", f"{W}x{H}", "-r", str(a.fps), "-i", "-",
       "-c:v", "libx264", "-preset", "slow", "-crf", str(a.crf), "-pix_fmt", "yuv420p",
       "-movflags", "+faststart", "-an", str(mp4)]
enc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
for j in range(L):
    img = render(frame(j))
    if j == 0:   # static poster = first frame of the loop
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
                        "-s", f"{W}x{H}", "-i", "-", "-q:v", "3", str(OUT / f"{a.name}.jpg")],
                       input=img.tobytes(), check=True)
    enc.stdin.write(img.tobytes())
enc.stdin.close()
enc.wait()
print(f"{mp4}: {L} frames ({f0}..{f1 - 1}, seam crossfade {K}), {L / a.fps:.1f} s at {a.fps} fps, "
      f"{mp4.stat().st_size / 1e6:.1f} MB; plasma time {N * 2e-3:.3f} ms")
