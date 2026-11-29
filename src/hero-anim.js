/* Speedformer hero: draws the outline of a car, then vertical lines rise to meet it, then it moves on to the next car.
   Silhouettes come from forms.json (side profiles of real car height maps). Flat colours only.
   Plays when motion is on; otherwise draws one still frame. */
(function () {
  var cv = document.getElementById('hero-canvas');
  if (!cv || !cv.getContext) return;
  var ctx = cv.getContext('2d'), hero = cv.closest('.hero'), label = document.getElementById('hero-car');
  var strap = hero.querySelector('.strap'), cta = hero.querySelector('.hero-cta');
  var animate = document.documentElement.classList.contains('motion');
  var forms = [], W = 0, H = 0, dpr = 1, geo = null;
  var LINE = '#F2F2F2', ORANGE = '#FF5A1F', RULE = '#2A2A2A';
  var D = 3.3;   // seconds per car: draw, rise, hold, fall to black, a beat of black

  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  var easeIO = function (t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
  var easeO = function (t) { return 1 - Math.pow(1 - t, 3); };
  var easeIn = function (t) { return t * t; };
  // time (0..1) at which the orange pen, which eases in and out, reaches a fraction f of the way across
  var penTime = function (f) { return f < .5 ? Math.cbrt(f / 4) : 1 - Math.cbrt(2 * (1 - f)) / 2; };

  function layout() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = cv.clientWidth; H = cv.clientHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var hr = hero.getBoundingClientRect();
    var top = (strap ? strap.getBoundingClientRect().bottom - hr.top : H * .3) + 30;
    var bottom = H - (cta ? cta.getBoundingClientRect().height + 116 : 190);
    var n = W < 700 ? 84 : 150;
    var drawW = Math.min(W * (W < 700 ? .94 : .86), Math.max(240, (bottom - top) / .21));
    var mid = (top + bottom) / 2 + drawW * .105;   // centre the drawing between the title and the button
    geo = { n: n, x0: (W - drawW) / 2, drawW: drawW, base: Math.min(bottom, mid), gap: drawW / n, lw: Math.max(1.6, drawW / n * .36) };
  }

  function heights(f) {   // line heights in px for a form
    var out = [], p = f.p, n = geo.n;
    for (var i = 0; i < n; i++) {
      var pos = (i + .5) / n * (p.length - 1), a = Math.floor(pos), b = Math.min(p.length - 1, a + 1), t = pos - a;
      out.push(Math.max(geo.lw * 1.3, (p[a] * (1 - t) + p[b] * t) * geo.drawW));
    }
    // a gentle smoothing so the line ignores tiny bumps in the source outline but still holds the form (two passes of a 5-point average)
    for (var pass = 0; pass < 2; pass++) {
      var sm = out.slice();
      for (var m = 0; m < n; m++) {
        var l2 = out[Math.max(0, m - 2)], l1 = out[Math.max(0, m - 1)], r1 = out[Math.min(n - 1, m + 1)], r2 = out[Math.min(n - 1, m + 2)];
        sm[m] = (l2 + 4 * l1 + 6 * out[m] + 4 * r1 + r2) / 16;
      }
      out = sm;
    }
    return out;
  }

  function frame(t, prev, cur, still) {
    ctx.clearRect(0, 0, W, H);
    var g = geo, n = g.n, i;
    ctx.fillStyle = 'rgba(0,0,0,0)';
    // rising lines
    ctx.strokeStyle = LINE; ctx.lineWidth = g.lw; ctx.lineCap = 'round';
    var h = [];
    for (i = 0; i < n; i++) {
      // the orange line finishes first; then the white lines come up one at a time, left to right
      var k = still ? 1 : easeO(clamp((t - (.95 + (i / n) * .7)) / .3, 0, 1));
      // after the hold the lines fall back to nothing, left to right, so the screen is black before the next car is drawn
      var fall = still ? 0 : easeIn(clamp((t - 2.15 - (i / n) * .3) / .4, 0, 1));
      var hh = prev[i] + (cur[i] - prev[i]) * k * (1 - fall); h.push(hh);
      if (hh <= prev[i] + .5) continue;
      var x = g.x0 + g.gap * (i + .5);
      ctx.beginPath(); ctx.moveTo(x, g.base - g.lw / 2); ctx.lineTo(x, g.base - hh); ctx.stroke();
    }
    // the outline: drawn first, then fades once the lines have met it
    var drawn = still ? 1 : easeIO(clamp(t / .9, 0, 1)), alpha = still ? 1 : 1 - clamp((t - 2.15) / .6, 0, 1);
    if (alpha > 0) {
      ctx.strokeStyle = ORANGE; ctx.globalAlpha = alpha; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      ctx.beginPath();
      var upto = drawn * (n - 1);
      for (i = 0; i <= Math.floor(upto); i++) { var x2 = g.x0 + g.gap * (i + .5), y2 = g.base - cur[i]; if (i === 0) ctx.moveTo(x2, y2); else ctx.lineTo(x2, y2); }
      var fi = Math.floor(upto), fr = upto - fi;
      if (fi < n - 1 && fr > 0) { var xa = g.x0 + g.gap * (fi + .5), xb = g.x0 + g.gap * (fi + 1.5); ctx.lineTo(xa + (xb - xa) * fr, g.base - (cur[fi] + (cur[fi + 1] - cur[fi]) * fr)); }
      ctx.stroke(); ctx.globalAlpha = 1;
    }
    return h;
  }

  var idx = 0, prev = null, cur = null, t0 = 0, last = null, running = false, visible = true;

  function next(now) {
    var f = forms[idx % forms.length];
    prev = new Array(geo.n).fill(geo.lw * 1.3);   // every car starts from black
    cur = heights(f); t0 = now;
    if (label) label.textContent = f.label;
  }
  function loop(now) {
    if (!running) return;
    requestAnimationFrame(loop);
    if (!visible || document.hidden) { t0 += 16; return; }
    var t = (now - t0) / 1000;
    if (t >= D) { last = cur; idx++; next(now); t = 0; }
    frame(t, prev, cur, false);
  }

  function start() {
    layout();
    if (!animate) {   // one still frame, no movement
      cur = heights(forms[0]); prev = cur; frame(3, prev, cur, true); if (label) label.textContent = forms[0].label; return;
    }
    running = true; next(performance.now()); requestAnimationFrame(loop);
  }

  var rt = 0;
  addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { if (!forms.length) return; layout(); if (!animate) start(); else { cur = heights(forms[idx % forms.length]); last = null; } }, 150); });
  if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { visible = es[0].isIntersecting; }, { threshold: 0 }).observe(hero);

  fetch('forms.json').then(function (r) { return r.json(); }).then(function (j) { forms = j; if (forms.length) start(); }).catch(function () {});
})();