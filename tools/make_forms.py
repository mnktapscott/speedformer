"""Build src/forms.json: side-profile silhouettes of cars for the hero animation.
Each profile is the top outline seen from the side, taken from the car height maps in ../speedform-build
(for each column along the car, the highest point across its width, cut at wheel-centre height).
    python tools/make_forms.py
"""
import base64, json, struct
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT.parent / "speedform-build"
N = 160
CARS = [  # file, label, fraction of height cut off at the bottom (wheel-centre). The hero plays them in this order.
    ("porsche-911", "PORSCHE 911", .24),
    ("ferrari-enzo", "FERRARI ENZO", .29),
    ("F40", "FERRARI F40", None),            # no height map: drawn by hand below
    ("ferrari-250-gto", "FERRARI 250 GTO", .06),
]

# Ferrari F40: a hand-drawn side profile (height as a fraction of length, cut at wheel-centre): low nose, steep screen,
# short roof, long sloping engine cover, and the tall rear wing. Approximate, drawn for the animation.
F40_POINTS = [(0, .045), (.03, .068), (.10, .082), (.22, .098), (.31, .118), (.37, .160), (.43, .188), (.52, .192), (.60, .180),
              (.68, .150), (.76, .138), (.84, .140), (.88, .150), (.91, .192), (.96, .196), (.985, .190), (1, .090)]

def hand_profile(pts, n):
    xs = [p[0] for p in pts]; ys = [p[1] for p in pts]
    out = []
    for k in range(n):
        x = (k + .5) / n
        j = max(0, min(len(xs) - 2, next((i for i in range(len(xs) - 1) if xs[i] <= x <= xs[i + 1]), len(xs) - 2)))
        t = (x - xs[j]) / (xs[j + 1] - xs[j])
        p0, p1, p2, p3 = ys[max(0, j - 1)], ys[j], ys[j + 1], ys[min(len(ys) - 1, j + 2)]
        out.append(.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    return out
out = []
for fname, label, cut in CARS:
    if cut is None:
        s = hand_profile(F40_POINTS, N)
        out.append({"label": label, "p": [round(max(0.0, v), 4) for v in s]}); print(label, "(hand-drawn) max = %.3f" % max(s)); continue
    p = SRC / (fname + ".json")
    if not p.exists(): print("missing", fname); continue
    j = json.loads(p.read_text(encoding="utf-8"))
    nx, ny, L, H = j["nx"], j["ny"], j["L"], j["H"]
    q = struct.unpack("<%dH" % (nx * ny), base64.b64decode(j["data"]))
    col = []
    for i in range(nx):
        m = 0
        for y in range(ny):
            v = q[y * nx + i]
            if v > m: m = v
        col.append(max(0.0, (m / 65535 - cut)) * H / L)   # height as a fraction of car length
    # max-pool to N samples, then light smoothing
    s = [max(col[int(k * nx / N): max(int((k + 1) * nx / N), int(k * nx / N) + 1)]) for k in range(N)]
    s = [sum(s[max(0, k - 1): k + 2]) / len(s[max(0, k - 1): k + 2]) for k in range(N)]
    out.append({"label": label, "p": [round(v, 4) for v in s]})
    print(label, "max height / length = %.3f" % max(s))
(ROOT / "src" / "forms.json").write_text(json.dumps(out, separators=(",", ":")), encoding="utf-8")
print("wrote src/forms.json", len(out), "cars")