"""Speedformer Instagram teaser: 9 seconds, 1080 x 1920 (Reels, Stories, TikTok), no audio, H.264.
    python tools/make_teaser.py        ->  teaser/speedformer-teaser.mp4
Uses the site's own hero line animation, the placeholder renders and the logo. Needs Pillow, numpy, opencv-python-headless,
fonttools, brotli and imageio-ffmpeg (all pip installable). Key text stays inside the Reels safe area (y 250 to 1580).
"""
import json, re, subprocess, sys
from pathlib import Path
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "teaser"; OUT.mkdir(exist_ok=True); (OUT / "_fonts").mkdir(exist_ok=True)
W, H, FPS, DUR = 1080, 1920, 30, 9.0
BG = np.array([11, 11, 11], np.float32); ORANGE = (255, 90, 31); WHITE = (242, 242, 242)
clamp = lambda v, a=0.0, b=1.0: max(a, min(b, v))
easeO = lambda x: 1 - (1 - x) ** 3
easeIO = lambda x: 4 * x ** 3 if x < .5 else 1 - (-2 * x + 2) ** 3 / 2
easeIn = lambda x: x * x

# ---- fonts: the site's web fonts, converted for Pillow ------------------------------------------------------
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
def font_path(name, src, wght=None):
    p = OUT / "_fonts" / (name + ".ttf")
    if not p.exists():
        f = TTFont(ROOT / "fonts" / src); f.flavor = None
        if wght: f = instancer.instantiateVariableFont(f, {"wght": wght})
        f.save(p)
    return str(p)
GIGA = font_path("giga500", "lexend-giga-variable.woff2", 500)
MONO = font_path("mono600", "ibm-plex-mono-600.woff2")

def text_layer(s, size, color, font, tracking=.3):
    """Text with wide tracking, returned as an RGBA array that is cropped tight."""
    f = ImageFont.truetype(font, size); gap = size * tracking
    w = int(sum(f.getlength(c) + gap for c in s) + size); h = int(size * 1.6)
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0)); d = ImageDraw.Draw(im); x = size * .5
    for c in s: d.text((x, size * .25), c, font=f, fill=color + (255,)); x += f.getlength(c) + gap
    a = np.array(im); ys, xs = np.where(a[..., 3] > 0)
    return a[ys.min():ys.max() + 1, xs.min():xs.max() + 1]

# ---- the logo (traced SVG path of M, L, Q, Z) ----------------------------------------------------------------
def logo_mask(width):
    d = re.search(r' d="([^"]+)"', (ROOT / "assets" / "speedformer-logo-white-on-black.svg").read_text(encoding="utf-8")).group(1)
    toks = re.findall(r"[MLQZ]|-?\d+\.?\d*", d); subs, cur, i, last = [], [], 0, (0, 0)
    while i < len(toks):
        t = toks[i]
        if t == "M":
            if cur: subs.append(cur)
            last = (float(toks[i + 1]), float(toks[i + 2])); cur = [last]; i += 3
        elif t == "L": last = (float(toks[i + 1]), float(toks[i + 2])); cur.append(last); i += 3
        elif t == "Q":
            cx, cy, x, y = map(float, toks[i + 1:i + 5]); x0, y0 = last
            for k in range(1, 9): u = k / 8; cur.append(((1 - u) ** 2 * x0 + 2 * (1 - u) * u * cx + u * u * x, (1 - u) ** 2 * y0 + 2 * (1 - u) * u * cy + u * u * y))
            last = (x, y); i += 5
        else:
            if cur: subs.append(cur); cur = []
            i += 1
    if cur: subs.append(cur)
    S = 3; m = np.zeros((300 * S, 1640 * S), np.uint8)
    for sp in subs:   # even-odd fill: XOR each outline in
        t = np.zeros_like(m); cv2.fillPoly(t, [np.array(sp, np.float32).__mul__(S).astype(np.int32)], 1); m ^= t
    ys, xs = np.where(m > 0); m = m[ys.min():ys.max() + 1, xs.min():xs.max() + 1].astype(np.float32)
    h = int(m.shape[0] * width / m.shape[1])
    return cv2.resize(m, (width, h), interpolation=cv2.INTER_AREA)

# ---- compositing helpers ----------------------------------------------------------------------------------------
def over(frame, layer_rgb, alpha, x, y):
    """Blend an RGB layer with a per-pixel alpha (0..1) onto the frame at (x, y), clipped to the frame."""
    h, w = alpha.shape; x0, y0 = max(0, x), max(0, y); x1, y1 = min(W, x + w), min(H, y + h)
    if x1 <= x0 or y1 <= y0: return
    a = alpha[y0 - y:y1 - y, x0 - x:x1 - x][..., None]; src = layer_rgb[y0 - y:y1 - y, x0 - x:x1 - x]
    frame[y0:y1, x0:x1] = frame[y0:y1, x0:x1] * (1 - a) + src * a
def put_text(frame, layer, cx, y, alpha=1.0):
    if alpha <= 0: return
    over(frame, layer[..., :3].astype(np.float32), layer[..., 3].astype(np.float32) / 255 * alpha, int(cx - layer.shape[1] / 2), int(y))
def put_logo(frame, mask, cx, y, alpha=1.0, color=WHITE):
    if alpha <= 0: return
    over(frame, np.full(mask.shape + (3,), color, np.float32), mask * alpha, int(cx - mask.shape[1] / 2), int(y))
def photo(path, base_w, feather=70, crop=None):
    im = np.array(Image.open(path).convert("RGB")).astype(np.float32); h, w = im.shape[:2]
    if crop: im = im[int(crop[1] * h):int(crop[3] * h), int(crop[0] * w):int(crop[2] * w)]; h, w = im.shape[:2]
    return im, base_w, int(h * base_w / w), feather
def put_photo(frame, ph, cy, zoom, alpha):
    im, bw, bh, feather = ph
    z = cv2.resize(im, (int(bw * zoom), int(bh * zoom)), interpolation=cv2.INTER_LINEAR)
    x0 = (z.shape[1] - bw) // 2; y0 = (z.shape[0] - bh) // 2; z = z[y0:y0 + bh, x0:x0 + bw]
    a = np.ones((bh, bw), np.float32)
    ramp = np.clip(np.arange(bh) / feather, 0, 1) * np.clip((bh - 1 - np.arange(bh)) / feather, 0, 1)
    a *= ramp[:, None] * alpha
    over(frame, z, a, 0, int(cy - bh / 2))

# ---- the hero line animation, ported from src/hero-anim.js ---------------------------------------------------------------
forms = json.loads((ROOT / "src" / "forms.json").read_text(encoding="utf-8"))
N_LINES, DRAW_W, X0 = 108, 940, 70
def heights(f):
    p = f["p"]; out = []
    for i in range(N_LINES):
        pos = (i + .5) / N_LINES * (len(p) - 1); a = int(pos); b = min(len(p) - 1, a + 1); t = pos - a
        out.append(max(3.0, (p[a] * (1 - t) + p[b] * t) * DRAW_W))
    return out
def draw_car(frame, hts, base, t, fade_alpha=1.0):
    """t = seconds into this car's animation. Orange outline draws, white lines rise left to right, hold, then fall."""
    gap = DRAW_W / N_LINES; lw = max(3, int(gap * .42)); layer = frame.copy()
    for i in range(N_LINES):
        k = easeO(clamp((t - (1.0 + i / N_LINES * .9)) / .35)); fall = easeIn(clamp((t - 2.7 - i / N_LINES * .35) / .4))
        hh = hts[i] * k * (1 - fall)
        if hh < 2: continue
        x = int(X0 + gap * (i + .5)); cv2.line(layer, (x, base), (x, int(base - hh)), WHITE, lw, cv2.LINE_AA)
    drawn = easeIO(clamp((t - .0) / .9)); ao = 1 - clamp((t - 2.7) / .5)
    if ao > 0 and drawn > 0:
        upto = drawn * (N_LINES - 1); pts = [(X0 + gap * (i + .5), base - hts[i]) for i in range(int(upto) + 1)]
        fi = int(upto); fr = upto - fi
        if fi < N_LINES - 1 and fr > 0: pts.append((X0 + gap * (fi + .5) + gap * fr, base - (hts[fi] + (hts[fi + 1] - hts[fi]) * fr)))
        ol = layer.copy(); cv2.polylines(ol, [np.array(pts, np.int32)], False, ORANGE, 4, cv2.LINE_AA)
        layer = layer * (1 - ao) + ol * ao if ao < 1 else ol
    frame[:] = frame * (1 - fade_alpha) + layer * fade_alpha

# ---- assets ---------------------------------------------------------------------------------------------------------------
cars = [heights(forms[0]), heights(forms[1])]   # Porsche 911, Ferrari Enzo
logo_top, logo_end = logo_mask(700), logo_mask(840)
T_TAG = text_layer("PURE SPEED. UNCUT.", 34, ORANGE, GIGA, .3)
T_PERFECT = text_layer("PERFECT FORM. YOURS ALONE.", 34, WHITE, GIGA, .22)
T_ATOM = text_layer("BEAUTY IN EVERY ATOM.", 34, WHITE, GIGA, .22)
T_UNCUT = text_layer("UNCUT. PURE SPEED.", 34, ORANGE, GIGA, .26)
T_ED = text_layer("1ST EDITION. ONLY 250 WORLDWIDE.", 30, WHITE, MONO, .2)
T_URL = text_layer("SPEEDFORMER.COM", 50, (11, 11, 11), GIGA, .2)
T_FREE = text_layer("FREE TO RESERVE.", 30, ORANGE, MONO, .24)
PH1 = photo(ROOT / "images" / "renders-placeholder" / "HERO-01.png", 1080, 60, (0.13, 0.07, 0.90, 0.88))
PH2 = photo(ROOT / "images" / "renders-final" / "MACRO-01.png", 1080, 90) if (ROOT / "images" / "renders-final" / "MACRO-01.png").exists() else photo(ROOT / "images" / "renders-placeholder" / "MACRO-01.png", 1080, 90)

def render(t):
    f = np.empty((H, W, 3), np.float32); f[:] = BG
    # A: the hero line animation, two cars (0 to 3.9 s)
    if t < 3.9:
        a = clamp(t / .5) * (1 - clamp((t - 3.5) / .4))
        put_logo(f, logo_top, W / 2, 300, a); put_text(f, T_TAG, W / 2, 440, clamp((t - .4) / .5) * (1 - clamp((t - 3.5) / .4)))
        draw_car(f, cars[0], 1020, max(0, t - .3)); draw_car(f, cars[1], 1420, max(0, t - .6))
    # B1: the piece, slow push in (3.9 to 5.7 s)
    if 3.9 <= t < 5.7:
        a = clamp((t - 3.9) / .25) * (1 - clamp((t - 5.5) / .2))
        put_photo(f, PH1, H / 2 - 60, 1.0 + .05 * (t - 3.9) / 1.8, a); put_text(f, T_PERFECT, W / 2, 1500, clamp((t - 4.15) / .35) * (1 - clamp((t - 5.5) / .2)))
    # B2: close on the pins (5.7 to 7.3 s)
    if 5.7 <= t < 7.3:
        a = clamp((t - 5.7) / .2) * (1 - clamp((t - 7.1) / .2)); u = (t - 5.7) / 1.6
        put_photo(f, PH2, H / 2 - 40, 1.0 + .09 * u, a)
        put_text(f, T_ATOM, W / 2, 440, clamp((t - 5.85) / .3) * (1 - clamp((t - 7.1) / .2)))
        put_text(f, T_UNCUT, W / 2, 1280, clamp((t - 6.2) / .3) * (1 - clamp((t - 7.1) / .2)))
    # C: end card (7.3 to 9.0 s)
    if t >= 7.3:
        put_logo(f, logo_end, W / 2, 640, easeO(clamp((t - 7.35) / .4)))
        put_text(f, T_ED, W / 2, 860, clamp((t - 7.75) / .3))
        s = easeO(clamp((t - 8.0) / .3))
        if s > 0:
            bw, bh = int(760 * (.92 + .08 * s)), int(128 * (.92 + .08 * s)); box = np.zeros((bh, bw), np.float32) + 1
            over(f, np.full((bh, bw, 3), ORANGE, np.float32), box * s, W // 2 - bw // 2, 1010 - (bh - 128) // 2)
            put_text(f, T_URL, W / 2, 1010 + 64 - T_URL.shape[0] / 2, s)
        put_text(f, T_FREE, W / 2, 1195, clamp((t - 8.3) / .3))
    return np.clip(f, 0, 255).astype(np.uint8)

if __name__ == "__main__":
    import imageio_ffmpeg
    out = OUT / "speedformer-teaser.mp4"
    cmd = [imageio_ffmpeg.get_ffmpeg_exe(), "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", "%dx%d" % (W, H), "-r", str(FPS), "-i", "-",
           "-c:v", "libx264", "-preset", "slow", "-crf", "17", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-t", str(DUR), str(out)]
    p = subprocess.Popen(cmd, stdin=subprocess.PIPE, stderr=subprocess.DEVNULL)
    total = int(DUR * FPS)
    for n in range(total):
        p.stdin.write(render(n / FPS).tobytes())
        if n in (45, 60, 90, 120, 160, 200, 240, 262): Image.fromarray(render(n / FPS)).resize((270, 480)).save(OUT / ("_f%03d.png" % n))
    p.stdin.close(); p.wait(); print("wrote", out, "frames", total)
