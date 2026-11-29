"""Turn Blender renders into the site's images (JPEG + WebP). Needs Pillow.
    python tools/make_images.py <folder with r1-911.png, r2-gto.png, ... m1-911.png ...>
The hero is the render lifted onto a black canvas so the sculpture sits in the lower half under the logo.
"""
import sys
from pathlib import Path
from PIL import Image, ImageOps, ImageChops

ROOT = Path(__file__).resolve().parent.parent
SRC = Path(sys.argv[1])
OUT = ROOT / "images"; OUT.mkdir(exist_ok=True)

def save(im, name):
    im.convert("RGB").save(OUT / (name + ".jpg"), quality=84, optimize=True, progressive=True)
    im.convert("RGB").save(OUT / (name + ".webp"), quality=82, method=6)
    print("wrote", name, im.size)

def load(n): return Image.open(SRC / (n + ".png")).convert("RGB")
def fit(im, w, h, cy=.5): return ImageOps.fit(im, (w, h), Image.LANCZOS, centering=(.5, cy))

# hero: product in the lower part of a taller black 4:3 canvas, so the logo and strap line have clear black above it
r = ImageChops.lighter(load("r1-911"), Image.new("RGB", (2400, 1500), (11, 11, 11)))  # lift the render black to the page black #0B0B0B
r = r.resize((1488, 930), Image.LANCZOS)
canvas = Image.new("RGB", (2400, 2000), (11, 11, 11)); canvas.paste(r, (456, 2000 - 930 - 10)); save(canvas, "hero")
save(fit(load("m1-911"), 2400, 1050), "material")
save(fit(load("m3-enzo"), 2400, 1050), "obsession")
for i, n in enumerate(["r1-911", "r2-gto", "r5-911b", "r4-gt40", "r3-enzo", "m2-gto"], 1):
    save(fit(load(n), 1200, 800), "gallery-%d" % i)
save(fit(load("plate"), 1600, 1000, .38), "plate")

# close-ups for the FORM * OBSESSION chapter
save(fit(load("m2-gto"), 1600, 1000), "detail-pins")
save(fit(load("m3-enzo"), 1600, 1000), "detail-pins-2")
save(load("plate").crop((560, 280, 1500, 1220)).resize((1200, 1200), Image.LANCZOS), "detail-plate")
for shot, name in (("detail-knob", "detail-tool"), ("detail-edge", "detail-wood")):
    if (SRC / (shot + ".png")).exists(): save(fit(load(shot), 1200, 1200), name)
    else: print("waiting for render:", shot)
