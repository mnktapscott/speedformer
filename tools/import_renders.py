"""Turn the Blender renders into the site's web images (WebP + JPEG, several widths) and update src/images.json.
    python tools/import_renders.py "C:\path\to\renders_final"
With no folder given it uses images/renders-final, then images/renders-placeholder. File names: HERO-01.png, MACRO-01.png and so on.
The studio photo (speedform-studio) is not touched. Needs Pillow.
"""
import json, sys
from pathlib import Path
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "images" / "renders-placeholder"
OUT = ROOT / "images"
MANIFEST = ROOT / "src" / "images.json"

FINAL = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "images" / "renders-final"   # final renders take priority over the placeholders
def load(n):
    p = FINAL / (n + ".png")
    return Image.open(p if p.exists() else SRC / (n + ".png")).convert("RGB")
VARIANTS = (480, 960)   # smaller copies for phones and small tiles; the page picks the right one
def save(im, name):
    """Writes name.webp/.jpg at full size plus -480 and -960 copies. Returns the widths made."""
    w = im.width; widths = []
    big = w >= 2000   # the biggest pictures get a slightly lower quality: they are soft, photographic and dark
    for vw in VARIANTS:
        if vw < w:
            v = im.resize((vw, round(im.height * vw / w)), Image.LANCZOS)
            v.save(OUT / ("%s-%d.jpg" % (name, vw)), quality=80, optimize=True, progressive=True)
            v.save(OUT / ("%s-%d.webp" % (name, vw)), quality=78, method=6); widths.append(vw)
    im.save(OUT / (name + ".jpg"), quality=78 if big else 80, optimize=True, progressive=True)
    im.save(OUT / (name + ".webp"), quality=74 if big else 78, method=6)
    return widths + [w]
def sizes_for(name):
    if name.startswith("gallery-"): return "(min-width: 800px) 32vw, 48vw"
    if name.startswith("detail-"): return "(min-width: 800px) 33vw, 100vw"
    if name.startswith("piece-"): return "(min-width: 700px) 33vw, 100vw"
    if name in ("hero", "hero-art", "material", "obsession", "family"): return "100vw"
    return None

# name: (source file, width, height, centre x, centre y, alt text)
BLOCK = "a black block with flat aluminium pins"
SLOTS = {
    "hero": ("HERO-02", 1000, 1250, .5, .5, "The Speedformer piece: a Porsche 911 form drawn by raised aluminium pins on a black block, lit low from the side.", True),
    "material": ("MACRO-01", 2400, 1050, .5, .5, "A close view of machined aluminium pin tops rising in a curve, in soft focus.", False),
    "obsession": ("MACRO-01", 2400, 1050, .5, .5, "A close view of aluminium pin tops along a roofline.", False),
    "plate": ("PLATE-01", 1200, 1500, .5, .5, "The Speedformer nameplate on the side of the black block, with its edition number.", False),
    "detail-tool": ("TOOL-02", 1600, 1200, .68, .5, "The aluminium gear-knob tool and its graduated rod, resting beside the block.", False),
    "detail-wood": ("EDGE-01", 1600, 1200, .42, .5, "The rounded edge of the block, its rim, the flush pins at the corner and the nameplate.", False),
    "detail-pins": ("PROFILE-01", 1200, 900, .30, .5, "Side view of the piece: the tips of the aluminium pins draw the profile of a Porsche 911, with the gear-knob tool beside them.", False),
    "hero-art": ("PROFILE-01", 2400, 1350, .5, .5, "Side view of the piece: the tips of the aluminium pins draw the profile of a Porsche 911, above a black block with a metal nameplate.", True),
    "detail-plate": ("PLATE-01", 1200, 1200, .5, .45, "The Speedformer nameplate.", False),
    "detail-pins-2": ("EDGE-01", 1600, 1000, .5, .5, "The rim of the block with the flush pins at the corner.", False),
    "og": ("HERO-01", 1200, 630, .5, .5, "The Speedformer piece.", False),
    "family": ("FAMILY-01", 2400, 975, .5, 0.0, "All three sizes of the piece side by side: 1:24 compact, 1:18 display and 1:12 luxury, with a credit card for scale.", False),
    "piece-911": ("SCALE-18", 1200, 800, .5, .55, "The piece in the 1:18 display size, a Porsche 911, beside a credit card for scale.", False),
    "piece-enzo": ("SCALE-24", 1200, 800, .5, .55, "The piece in the 1:24 compact size, a Ferrari Enzo, beside a credit card for scale.", False),
    "piece-cobra": ("SCALE-12", 1200, 800, .5, .55, "The piece in the 1:12 luxury size, a Shelby Cobra, beside a credit card for scale.", False),
}
GALLERY = [  # gallery-1 to gallery-12
    ("HERO-01", .5, .5, "The Speedformer piece, three-quarter view: a Porsche 911 form in raised aluminium pins."),
    ("PROFILE-01", .5, .5, "Side view: the tips of the pins draw the profile of a Porsche 911."),
    ("SCALE-18", .5, .55, "The 1:18 display size beside a credit card for scale."),
    ("TOOL-02", .55, .5, "The gear-knob tool and graduated rod beside the block."),
    ("EDGE-01", .5, .5, "The rounded edge, the rim and the nameplate."),
    ("FAMILY-01", .5, .55, "All three sizes together, 1:24, 1:18 and 1:12, with a credit card for scale."),
    ("MACRO-01", .5, .5, "Pin tops along the roofline, close up."),
    ("SCALE-24", .5, .55, "The 1:24 compact size, a Ferrari Enzo, beside a credit card."),
    ("PLATE-01", .5, .48, "The Speedformer nameplate with its edition number."),
    ("TOP-01", .5, .5, "A plan view of the car in pin tops, from directly above."),
    ("SCALE-12", .5, .55, "The 1:12 luxury size, a Shelby Cobra, beside a credit card."),
    ("TOOL-01", .5, .42, "The gear-knob tool standing in its corner of the block."),
]

def fit(im, w, h, cx, cy): return ImageOps.fit(im, (w, h), Image.LANCZOS, centering=(cx, cy))

manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
for name, (src, w, h, cx, cy, alt, eager) in SLOTS.items():
    widths = save(fit(load(src), w, h, cx, cy), name)
    entry = {"w": w, "h": h, "alt": alt}
    if len(widths) > 1 and sizes_for(name): entry["widths"] = widths; entry["sizes"] = sizes_for(name)
    if eager: entry["eager"] = True
    manifest[name] = entry
    print("wrote", name, "<-", src)
for i, (src, cx, cy, alt) in enumerate(GALLERY, 1):
    widths = save(fit(load(src), 1200, 800, cx, cy), "gallery-%d" % i)
    manifest["gallery-%d" % i] = {"w": 1200, "h": 800, "alt": alt, "widths": widths, "sizes": sizes_for("gallery-%d" % i)}
    print("wrote gallery-%d <- %s" % (i, src))
MANIFEST.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
