#!/usr/bin/env python3
"""Static build for the Speedformer site. Python 3 standard library only.

    python build.py            # writes ./dist
    python build.py --check    # build, then smoke-check the output

All links in the page are relative, so it works at a domain root or under a GitHub Pages repo path.
"""
import html, json, re, shutil, sys
from pathlib import Path

ROOT = Path(__file__).parent
THEME = sys.argv[sys.argv.index("--theme") + 1] if "--theme" in sys.argv else ""   # python build.py --theme silver  ->  dist-silver
DIST = ROOT / ("dist-" + THEME if THEME else "dist")
cfg = json.loads((ROOT / "site.config.json").read_text(encoding="utf-8"))
countries = json.loads((ROOT / "src/countries.json").read_text(encoding="utf-8"))
esc = html.escape

images = json.loads((ROOT / "src/images.json").read_text(encoding="utf-8"))

def picture(name):
    """<picture> with WebP and JPEG from images/. Falls back to a labelled neutral panel if the image does not exist yet."""
    s = images[name]
    d = ROOT / "images"
    if not (d / (name + ".jpg")).exists():
        return '<div class="slot slot-light" role="img" aria-label="Image to come"><span class="slot-label">[IMAGE: %s]</span></div>' % name.upper()
    load = 'loading="eager" fetchpriority="high"' if s.get("eager") else 'loading="lazy" decoding="async"'
    widths = s.get("widths") or []
    def srcset(ext):   # name-480.ext 480w, name-960.ext 960w, name.ext 1200w
        return ", ".join("images/%s%s.%s %dw" % (name, "" if w == widths[-1] else "-%d" % w, ext, w) for w in widths)
    have_variants = len(widths) > 1 and all((d / ("%s-%d.jpg" % (name, w))).exists() for w in widths[:-1])
    if have_variants:
        sz = s.get("sizes", "100vw")
        src = '<source type="image/webp" srcset="%s" sizes="%s">' % (srcset("webp"), sz)
        return '<picture>%s<img src="images/%s.jpg" srcset="%s" sizes="%s" width="%d" height="%d" alt="%s" %s></picture>' % (src, name, srcset("jpg"), sz, s["w"], s["h"], esc(s["alt"], quote=True), load)
    src = ""
    if (d / (name + ".webp")).exists(): src = '<source type="image/webp" srcset="images/%s.webp">' % name
    return '<picture>%s<img src="images/%s.jpg" width="%d" height="%d" alt="%s" %s></picture>' % (src, name, s["w"], s["h"], esc(s["alt"], quote=True), load)
def render(tpl, ctx):
    tpl = re.sub(r"\{\{pic:([\w-]+)\}\}", lambda m: picture(m.group(1)), tpl)
    return re.sub(r"\{\{(\w+)\}\}", lambda m: str(ctx[m.group(1)]) if m.group(1) in ctx else m.group(0), tpl)

LEGAL = [("privacy", "PRIVACY POLICY"), ("cookies", "COOKIE POLICY"), ("terms", "TERMS OF USE"), ("accessibility", "ACCESSIBILITY")]   # separate pages, from src/legal/*.html

def apply_silver():
    """The silver version: every orange accent becomes silver (steel grey on the white How it works drawings, so it stays readable)."""
    SILVER, STEEL = "#9AA0A8", "#5B6168"
    for f, new in (("tokens/speedformer-tokens.css", SILVER), ("hero-anim.js", SILVER), ("how.js", STEEL), ("favicon.svg", SILVER)):
        p = DIST / f; p.write_text(p.read_text(encoding="utf-8").replace("#FF5A1F", new), encoding="utf-8")
def main():
    DIST.mkdir(exist_ok=True)
    for old in DIST.iterdir(): shutil.rmtree(old) if old.is_dir() else old.unlink()   # clear contents, keep the folder (a preview server may be using it)
    for d in ("assets", "fonts", "tokens", "images") + tuple(s for s, _ in LEGAL): (DIST / d).mkdir(parents=True)
    connect = "'self' https://script.google.com https://script.googleusercontent.com" if cfg.get("formEndpoint") else "'self'"
    csp = ("default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src %s; "
           "base-uri 'none'; form-action 'self'; upgrade-insecure-requests" % connect)
    marquee = "".join("<span>PURE SPEED · UNCUT · NO COMEDOWN ·</span>" for _ in range(8))   # eight copies: two identical halves for a seamless loop
    cars = json.loads((ROOT / "src/cars.json").read_text(encoding="utf-8"))
    car_cards = "\n".join(   # the car pictures are silver on white; the name is real text underneath
        '      <li class="car"><figure class="car-photo">%s</figure><h3>%s</h3><a class="car-link" href="#collect" data-popup>GET THE FIRING ORDER</a></li>'
        % (picture(c["img"]), esc(c["name"])) for c in cars)
    # the last card: one orange line in the shape of the 911 (the same measured outline as the hero), to request the next car
    prof = json.loads((ROOT / "src/hero-profile.json").read_text(encoding="utf-8"))
    hs = prof["h_px"]; pw = (len(hs) - 1) * prof["step"]; top = max(hs)
    VW, VH = round(pw / .8), round(pw / .8 / 2); ox = (VW - pw) / 2; base = VH * .86
    pts = " ".join("%s%.1f %.1f" % ("M" if i == 0 else "L", ox + i * prof["step"], base - h) for i, h in enumerate(hs))
    line = '<svg class="car-line" viewBox="0 0 %d %d" role="img" aria-label="One orange line in the shape of a Porsche 911"><path d="%s"/></svg>' % (VW, VH, pts)
    car_cards += '\n      <li class="car car-more"><figure class="car-photo">%s</figure><h3>Another line</h3><a class="car-link" href="#collect" data-popup>REQUEST A CAR</a></li>' % line
    car_cards += '\n      <li class="car car-spacer" aria-hidden="true"></li>' * ((-(len(cars) + 1)) % 3)   # fill the last column so a loop of copies lines up
    strip = ""
    # the phone: mostly cars from the range (white tiles), a few pin pictures (black tiles)
    phone_cars = [c["img"] for c in cars]
    pins = {1: "gallery-1", 5: "piece-911", 9: "gallery-2"}   # tile number -> pin picture; every other tile is a car
    order = [0, 7, 14, 21, 28, 35, 3, 10, 17, 24, 31, 38]
    ci = iter(order); tiles = []
    for t in range(12):
        tiles.append('<div class="pin">%s</div>' % picture(pins[t]) if t in pins else '<div class="car-tile">%s</div>' % picture(phone_cars[next(ci)]))
    phone = "".join(tiles)
    insta = cfg.get("instagramUrl") or "#concours"
    import hashlib   # cache-busting version for css/js so browsers always load the latest
    ver = hashlib.md5(b''.join((ROOT / 'src' / f).read_bytes() for f in ('styles.css', 'app.js', 'motion.js', 'hero-anim.js', 'how.js'))).hexdigest()[:8]
    AST = '<svg class="ast" viewBox="0 0 100 100" aria-hidden="true"><g fill="currentColor"><rect x="40" y="2" width="20" height="96"/><rect x="40" y="2" width="20" height="96" transform="rotate(60 50 50)"/><rect x="40" y="2" width="20" height="96" transform="rotate(120 50 50)"/></g></svg>'
    wall = "".join("<span>FORM</span>%s<span>OBSESSION</span>%s" % (AST, AST) for _ in range(8))   # two identical halves loop seamlessly
    sizes = '<ul class="sizes">' + "".join('<li><p class="size-scale">%s</p><p class="size-dims">%s</p><p class="size-price">%s</p></li>' % (esc(z["scale"]), esc(z["dims"]), esc(z["price"])) for z in cfg.get("sizes", [])) + '</ul>'
    ctx = {
        "wall": wall,
        "wall2": "".join("<span>PURE SPEED</span>%s<span>UNCUT</span>%s" % (AST, AST) for _ in range(8)),
        "bandLine": "<span>We don't stop at beautiful.</span><span>We chase the high.</span>",
        "bandTicker": "".join("<span>We don't stop at beautiful.</span>%s<span>We chase the high.</span>%s" % (AST, AST) for _ in range(6)),
        "ver": ver, "sizes": sizes, "siteUrl": cfg.get("siteUrl", "").rstrip("/"),
        "carStrip": strip, "cars": car_cards, "phoneGrid": phone, "instagramHref": esc(insta),
        "cspMeta": '<meta http-equiv="Content-Security-Policy" content="%s">' % csp,
        "marquee": marquee,
        "marquee2": "".join("<span>PURE SPEED. UNCUT. ·</span>" for _ in range(8)),
        "countryOptions": "".join("<option>%s</option>" % esc(c) for c in countries),
        "consentText": esc(cfg["consentText"]),
        "clientConfig": json.dumps({"formEndpoint": cfg.get("formEndpoint", ""), "consentVersion": cfg["consentVersion"]}).replace("</", "<\\/"),
    }
    ig = '<svg class="ig" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4.2"/><circle cx="17.3" cy="6.7" r="1.1" fill="currentColor" stroke="none"/></svg>'
    ctx["footLinks"] = '<a class="foot-ig" href="%s" target="_blank" rel="noopener" aria-label="Speedformer on Instagram">%s<span>INSTAGRAM</span></a>' % (esc(insta), ig) + "".join('<a href="%s/">%s</a>' % (s, t) for s, t in LEGAL)
    (DIST / "index.html").write_text(render((ROOT / "src/index.template.html").read_text(encoding="utf-8"), ctx), encoding="utf-8")
    shell = (ROOT / "src/legal.template.html").read_text(encoding="utf-8")
    for slug, title in LEGAL:   # privacy, cookie, terms and accessibility pages
        body = (ROOT / "src/legal" / (slug + ".html")).read_text(encoding="utf-8")
        nav = '<a href="../">BACK TO SPEEDFORMER</a>' + "".join('<a href="../%s/">%s</a>' % (s, t) for s, t in LEGAL)
        page = render(shell, dict(ctx, title=title.title(), h1=title, body=body, legalNav=nav))
        (DIST / slug / "index.html").write_text(page, encoding="utf-8")
    for f in ("styles.css", "app.js", "motion.js", "hero-anim.js", "how.js", "forms.json", "hero-profile.json", "favicon.svg"): shutil.copy(ROOT / "src" / f, DIST / f)
    for f in (ROOT / "fonts").glob("*"): shutil.copy(f, DIST / "fonts" / f.name)
    shutil.copy(ROOT / "tokens" / "28-11-2026-speedformer-tokens.css", DIST / "tokens" / "speedformer-tokens.css")
    for f in (ROOT / "assets").glob("*.svg"): shutil.copy(f, DIST / "assets" / f.name)
    for f in (ROOT / "images").glob("*"):   # files only; subfolders (such as renders-placeholder) are not part of the site
        if f.is_file(): shutil.copy(f, DIST / "images" / f.name)
    (DIST / ".nojekyll").write_text("")
    if cfg.get("customDomain"): (DIST / "CNAME").write_text(cfg["customDomain"] + "\n")
    site = cfg.get("siteUrl", "").rstrip("/")
    (DIST / "robots.txt").write_text("User-agent: *\nAllow: /\n" + (("Sitemap: %s/sitemap.xml\n" % site) if site else ""))
    if site: (DIST / "sitemap.xml").write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>%s/</loc></url></urlset>\n' % site)
    if THEME == "silver": apply_silver()
    print("built", DIST)

def check():
    errs = []
    for p in ("index.html", "privacy/index.html", "cookies/index.html", "terms/index.html", "accessibility/index.html", "styles.css", "app.js", "motion.js", "tokens/speedformer-tokens.css", "fonts/fonts.css",
              "assets/speedformer-wordmark-white.svg", "fonts/lexend-giga-variable.woff2"):
        if not (DIST / p).exists(): errs.append("missing " + p)
    page = (DIST / "index.html").read_text(encoding="utf-8")
    if page.count("<h1") != 1: errs.append("expected one h1")
    if re.findall(r"\{\{[^}]*\}\}", page): errs.append("unreplaced placeholders")
    for need in ("250", "PURE SPEED. UNCUT.", "REQUEST AN ALLOCATION", 'id="collect-form"', "GET THE FIRING ORDER", "GRADE A MATERIALS", "DISCREET DELIVERY"):
        if need not in page: errs.append("page lacks " + need)
    for bad in ("gradient(", " style=", "<script>"):
        if bad in page or bad in (DIST / "styles.css").read_text(encoding="utf-8"): errs.append("forbidden: " + bad)
    for m in re.finditer(r'(?:src|href)="([^"#:]+)"', page):
        u = m.group(1).split("?")[0]
        if not u.startswith(("http", "mailto")) and not (DIST / u).exists() and not (DIST / u / "index.html").exists(): errs.append("broken link " + u)
    for w in ("desk", "office", "toy", "gadget", "fidget", "novelty", "elevate", "unleash", "revolutionary"):
        if re.search(r"\b%s\b" % w, re.sub(r"<[^>]+>", " ", page), re.I): errs.append("banned word: " + w)
    if errs: print("CHECK FAILED:\n  " + "\n  ".join(errs)); sys.exit(1)
    print("check ok")

if __name__ == "__main__":
    main()
    if "--check" in sys.argv: check()