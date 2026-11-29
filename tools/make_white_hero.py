"""Cut the product render out of its dark background and put it on white (for the white form section).
    python tools/make_white_hero.py [source.png]     default: images/renders-placeholder/HERO-01.png
Writes images/product.jpg and .webp and updates src/images.json. Polygon points are for the HERO-01 framing (1280 x 720 space);
for a new render with a different camera, adjust OUTER and INNER below. Needs Pillow, numpy and opencv-python-headless.
"""
import sys, json
from pathlib import Path
import numpy as np, cv2
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
FINAL = ROOT / "images" / "renders-final" / "HERO-01.png"
SRC = Path(sys.argv[1]) if len(sys.argv) > 1 else (FINAL if FINAL.exists() else ROOT / "images" / "renders-placeholder" / "HERO-01.png")
W, H = 1280, 720
OUTER = [(215,270),(320,228),(380,188),(470,148),(560,132),(690,132),(762,168),(832,224),(960,284),(1088,318),(1090,545),(1066,540),(836,662),(826,658),(248,482),(228,470)]   # anything outside is background
INNER = [(252,300),(332,256),(400,216),(500,182),(600,170),(700,176),(780,226),(900,286),(1000,334),(1046,346),(1046,508),(880,614),(800,638),(262,468)]   # anything inside is object

im = Image.open(SRC).convert("RGB")
small = np.array(im.resize((W, H), Image.LANCZOS))
mask = np.zeros((H, W), np.uint8)   # 0 = sure background
cv2.fillPoly(mask, [np.array(OUTER, np.int32)], cv2.GC_PR_BGD)
cv2.fillPoly(mask, [np.array(INNER, np.int32)], cv2.GC_PR_FGD)
core = np.zeros((H, W), np.uint8); cv2.fillPoly(core, [np.array(INNER, np.int32)], 1)
core = cv2.erode(core, np.ones((25, 25), np.uint8)); mask[core == 1] = cv2.GC_FGD
bgd, fgd = np.zeros((1, 65)), np.zeros((1, 65))
cv2.grabCut(cv2.cvtColor(small, cv2.COLOR_RGB2BGR), mask, None, bgd, fgd, 8, cv2.GC_INIT_WITH_MASK)
fg = np.where((mask == cv2.GC_FGD) | (mask == cv2.GC_PR_FGD), 255, 0).astype(np.uint8)
fg = cv2.morphologyEx(fg, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
fg = cv2.morphologyEx(fg, cv2.MORPH_CLOSE, np.ones((7, 7), np.uint8))
n, lab, stats, _ = cv2.connectedComponentsWithStats(fg)
if n > 2: fg = np.where(lab == 1 + np.argmax(stats[1:, cv2.CC_STAT_AREA]), 255, 0).astype(np.uint8)   # keep the one big object
# fill holes
inv = 255 - fg; ff = inv.copy(); h2 = np.zeros((H + 2, W + 2), np.uint8); cv2.floodFill(ff, h2, (0, 0), 0); fg = fg | ff
clip = np.zeros((H, W), np.uint8); cv2.fillPoly(clip, [np.array(OUTER, np.int32)], 255); fg = cv2.bitwise_and(fg, clip)   # hard limit: nothing outside the outline, so floor shadow can never leak in
Image.fromarray(fg).save(ROOT / "images" / "_mask-preview.png")
alpha = Image.fromarray(fg).resize(im.size, Image.LANCZOS).filter(__import__("PIL.ImageFilter", fromlist=["x"]).GaussianBlur(1.6))
white = Image.new("RGB", im.size, (255, 255, 255))
out = Image.composite(im, white, alpha)
ys, xs = np.where(np.array(alpha) > 40)
pad = 60
box = (max(0, xs.min() - pad), max(0, ys.min() - pad), min(im.width, xs.max() + pad), min(im.height, ys.max() + pad))
out = out.crop(box)
w = 2000; h = round(out.height * w / out.width); out = out.resize((w, h), Image.LANCZOS)
out.save(ROOT / "images" / "product.jpg", quality=88, optimize=True, progressive=True)
out.save(ROOT / "images" / "product.webp", quality=86, method=6)
mf = ROOT / "src" / "images.json"; m = json.loads(mf.read_text(encoding="utf-8-sig"))
m["product"] = {"w": w, "h": h, "alt": "The Speedformer piece on white: a Porsche 911 form in raised aluminium pins on a black block with a nameplate."}
mf.write_text(json.dumps(m, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
print("product", w, h)
