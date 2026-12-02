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

def picture(name, early=False):
    """<picture> with WebP and JPEG from images/. Falls back to a labelled neutral panel if the image does not exist yet.
    early=True: fetched straight away but behind everything else (for small pictures that slide in sideways, which lazy loading would only fetch at the last moment)."""
    s = images[name]
    d = ROOT / "images"
    if not (d / (name + ".jpg")).exists():
        return '<div class="slot slot-light" role="img" aria-label="Image to come"><span class="slot-label">[IMAGE: %s]</span></div>' % name.upper()
    load = 'loading="eager" fetchpriority="high"' if s.get("eager") else 'loading="lazy" fetchpriority="low" decoding="async" data-early' if early else 'loading="lazy" decoding="async"'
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
def minify_css(css):
    """Strips comments and extra whitespace. Nothing else is changed, so the page looks exactly the same."""
    css = re.sub(r"/\*.*?\*/", "", css, flags=re.S)
    css = re.sub(r"\s+", " ", css)
    css = re.sub(r"\s*([{};])\s*", r"\1", css)
    css = re.sub(r";}", "}", css)
    return css.strip() + "\n"
def slim_svg(svg):
    """A smaller copy of an SVG for the site. The master files keep their full detail, and the shape is the same.
    Each point is kept to a tenth of a unit (far below a pixel, even on a phone screen) and written as a short step from
    the point before it rather than as a full position. Steps are measured between the rounded points, so the small
    roundings never add up along the outline. Paths that use anything other than M, L, Q and Z are left as they are."""
    def fmt(v):
        s = ("%.1f" % v).rstrip("0").rstrip(".")
        if s in ("-0", ""): s = "0"
        return "." + s[2:] if s.startswith("0.") else "-." + s[3:] if s.startswith("-0.") else s
    def join(nums):   # numbers separated only where the browser needs it
        out = ""
        for n in nums:
            if out and not n.startswith("-") and not (n.startswith(".") and "." in out.rsplit(" ", 1)[-1].lstrip("-").split("-")[-1]): out += " "
            out += n
        return out
    def path(m):
        d = m.group(2)
        if re.search(r"[^MLQZmlqz0-9.,\s-]", d) or re.search(r"[mlqz]", d): return m.group(0)
        toks = re.findall(r"[MLQZ]|-?\d*\.?\d+", d)
        out, i, cur, start, cmd = [], 0, (0, 0), (0, 0), None
        r = lambda v: round(float(v) * 10)   # tenths, as whole numbers, so the steps are exact
        while i < len(toks):
            t = toks[i]
            if t in "MLQZ": cmd = t; i += 1
            if cmd == "Z": out.append("z"); cur = start; cmd = None; continue
            n = 2 if cmd in "ML" else 4
            pts = [r(x) for x in toks[i:i + n]]; i += n
            steps = []
            for k in range(0, n, 2): steps += [fmt((pts[k] - cur[0]) / 10), fmt((pts[k + 1] - cur[1]) / 10)]
            out.append(cmd.lower() + join(steps))
            cur = (pts[-2], pts[-1])
            if cmd == "M": start = cur; cmd = "L"   # numbers straight after a move are lines
        return m.group(1) + "".join(out) + m.group(3)
    return re.sub(r'(\sd=")([^"]*)(")', path, svg)
def hero_preload():
    """Tells the browser to fetch the hero picture straight away, in the right size."""
    s = images["hero-art"]; w = s.get("widths") or []
    if len(w) < 2: return ""
    ss = ", ".join("images/hero-art%s.webp %dw" % ("" if x == w[-1] else "-%d" % x, x) for x in w)
    return '<link rel="preload" as="image" type="image/webp" imagesrcset="%s" imagesizes="100vw" fetchpriority="high">' % ss
def main():
    DIST.mkdir(exist_ok=True)
    for old in DIST.iterdir(): shutil.rmtree(old) if old.is_dir() else old.unlink()   # clear contents, keep the folder (a preview server may be using it)
    for d in ("assets", "fonts", "tokens", "images") + tuple(s for s, _ in LEGAL): (DIST / d).mkdir(parents=True)
    connect = "'self' https://script.google.com https://script.googleusercontent.com" if cfg.get("formEndpoint") else "'self'"
    csp = ("default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src %s; "
           "base-uri 'none'; form-action 'self'; upgrade-insecure-requests" % connect)
    marquee = "".join("<span>PURE SPEED · UNCUT · NO COMEDOWN ·</span>" for _ in range(8))   # eight copies: two identical halves for a seamless loop
    cars = json.loads((ROOT / "src/cars.json").read_text(encoding="utf-8"))
    car_items = [   # the car pictures are silver on white; the name is real text underneath
        '<li class="car"><figure class="car-photo">%s</figure><a class="car-link" href="#collect" data-popup aria-label="Get the firing order: %s"><svg class="dl" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M8 2v8M4.5 6.8 8 10.3l3.5-3.5M2.5 13.5h11"/></svg><span>%s</span></a></li>'
        % (picture(c["img"], early=True), esc(c["name"]), esc(c["name"])) for c in cars]
    # the last card: one orange line in the shape of the 911 (the same measured outline as the hero), to request the next car
    prof = json.loads((ROOT / "src/hero-profile.json").read_text(encoding="utf-8"))
    hs = prof["h_px"]; pw = (len(hs) - 1) * prof["step"]; top = max(hs)
    VW, VH = round(pw / .8), round(pw / .8 / 2); ox = (VW - pw) / 2; base = VH * .86
    pts = " ".join("%s%.1f %.1f" % ("M" if i == 0 else "L", ox + i * prof["step"], base - h) for i, h in enumerate(hs))
    line = '<svg class="car-line" viewBox="0 0 %d %d" role="img" aria-label="One orange line in the shape of a Porsche 911"><path d="%s"/></svg>' % (VW, VH, pts)
    car_items.append('<li class="car car-more"><figure class="car-photo car-plus-box" aria-hidden="true"><span class="car-plus">+</span></figure><p class="car-note">More coming soon</p></li>')
    # three rows of cars, each drifting sideways at its own speed like the word wall; each row is its own list, repeated once so the loop joins up
    def hide(li): return li.replace('<li class="car', '<li aria-hidden="true" class="car', 1).replace('<a class="car-link"', '<a tabindex="-1" class="car-link"')
    rows = [car_items[r::3] for r in range(3)]
    car_cards = "\n".join('      <div class="car-row-wrap"><ul class="car-row car-row-%s">%s%s</ul></div>' % ("abc"[r], "".join(rows[r]), "".join(hide(x) for x in rows[r])) for r in range(3))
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
    HOT = AST.replace('class="ast"', 'class="ast hot"')
    def wall_row(a, b, hot):   # two identical halves so it loops seamlessly; one or two of the asterisks in each half are orange
        out, k = [], 0
        for _ in range(8):
            for w in (a, b): out.append("<span>%s</span>%s" % (w, HOT if (k % 8) in hot else AST)); k += 1
        return "".join(out)
    wall = wall_row("FORM", "OBSESSION", set())
    # the price table: one column per size (scale and dimensions at the top), one row per material
    szs, mats = cfg.get("sizes", []), cfg.get("materials", [])
    head = '<tr><th scope="col" class="pt-corner"><span class="sr">Material</span></th>' + "".join('<th scope="col"><span class="size-scale">%s</span><span class="size-dims">%s</span></th>' % (esc(z["scale"].replace(" SCALE", "")), esc(z["dims"].replace(" mm", ""))) for z in szs) + '</tr>'
    body = "".join('<tr><th scope="row" class="pt-mat">%s</th>%s</tr>' % (esc(m["name"]), "".join('<td>%s</td>' % esc(p) for p in m["prices"])) for m in mats)
    sizes = '<table class="price-table"><caption class="sr">Prices by material and size. Sizes in millimetres.</caption><thead>%s</thead><tbody>%s</tbody></table>' % (head, body)
    ctx = {
        "wall": wall,
        "wallA": wall_row("FORM", "OBSESSION", {1, 6}), "wallB": wall_row("PURE SPEED", "UNCUT", {3}), "wallC": wall_row("FORM", "OBSESSION", {4, 7}), "wallD": wall_row("PURE SPEED", "UNCUT", {5}),
        "wall2": "".join("<span>PURE SPEED</span>%s<span>UNCUT</span>%s" % (AST, AST) for _ in range(8)),
        "bandLine": "<span>We don't stop at beautiful.</span><span>We chase the high.</span>",
        "bandTicker": "".join("<span>We don't stop at beautiful.</span>%s<span>We chase the high.</span>%s" % (AST, AST) for _ in range(6)),
        "ver": ver, "sizes": sizes, "siteUrl": cfg.get("siteUrl", "").rstrip("/"),
        "carStrip": strip, "heroPreload": hero_preload(), "cars": car_cards, "phoneGrid": phone, "instagramHref": esc(insta),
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
    for f in ("app.js", "motion.js", "hero-anim.js", "how.js", "forms.json", "hero-profile.json", "favicon.svg"): shutil.copy(ROOT / "src" / f, DIST / f)
    (DIST / "styles.css").write_text(minify_css((ROOT / "src" / "styles.css").read_text(encoding="utf-8")), encoding="utf-8")   # the readable file stays in src/; the site gets the small one
    for f in (ROOT / "fonts").glob("*"): shutil.copy(f, DIST / "fonts" / f.name)
    shutil.copy(ROOT / "tokens" / "28-11-2026-speedformer-tokens.css", DIST / "tokens" / "speedformer-tokens.css")
    for f in (ROOT / "assets").glob("*.svg"): (DIST / "assets" / f.name).write_text(slim_svg(f.read_text(encoding="utf-8")), encoding="utf-8")   # the masters in assets/ are never touched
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
    for need in ("250", "PURE SPEED. UNCUT.", "REQUEST AN ALLOCATION", 'id="collect-form"', "Get the firing order", "UTOMOTIVE", "DISCREET DELIVERY"):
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