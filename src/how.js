/* Speedformer: "How it works". Four short line animations drawn on a canvas, in the same white and orange line style as the hero.
   1 THE GRID, 2 THE TOOL, 3 THE FIRING ORDER, 4 THE FORM. No dependencies. Flat colours only.
   Animated when motion is on; otherwise the four steps are shown as still frames. */
(function () {
  var sec = document.getElementById('how'); if (!sec) return;
  var host = sec.querySelector('[data-how]'), list = sec.querySelector('.how-list'); if (!host) return;
  var slots = host.querySelectorAll('[data-how-slot]');
  var animate = document.documentElement.classList.contains('motion');
  var LW = 800, LH = 520, LINE = '#111111', DIM = '#D4D4D4', DIM2 = '#9A9A9A', ORANGE = '#FF5A1F'   // black line work on the white section;
  var STEPS = [
    { n: '01', name: 'THE FIRING ORDER', cap: 'The tool is cold, heavy and yours. The blueprint shows the way.', dur: 4 },
    { n: '02', name: 'THE RISE', cap: 'Steady hands. The form follows your pace.', dur: 4.5 },
    { n: '03', name: 'THE FORM', cap: 'Timeless beauty, for a moment or a lifetime.', dur: 7 }
  ];
  var cs = getComputedStyle(document.documentElement);
  var MONO = (cs.getPropertyValue('--sf-font-mono') || 'monospace').trim(), DISP = (cs.getPropertyValue('--sf-font-display') || 'sans-serif').trim();
  var form = null;   // the car profile for step 4 (from forms.json)

  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  var rng = function (p, a, b) { return clamp((p - a) / (b - a), 0, 1); };
  var easeIO = function (t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
  var easeO = function (t) { return 1 - Math.pow(1 - t, 3); };
  var LET = 'ABCDEFGHI';
  var REFS = ['C3 / B4', 'C4 / B4', 'D1 / B4'];
  function ref(i) { if (i < REFS.length) return REFS[i]; return LET[(i * 5 + 2) % 9] + (1 + (i * 7 + 2) % 9) + ' / ' + LET[(i * 2 + 1) % 9] + (1 + (i * 4) % 9); }
  function cellOf(r) { return { c: LET.indexOf(r.charAt(0)), n: parseInt(r.charAt(1), 10) }; }

  // geometry (logical units, 800 x 520)
  var BX = 40, BY = 110, COLS = 22, ROWS = 15, SP = 20, BW = COLS * SP, BH = ROWS * SP;   // top-down block
  var CARD = { x: 526, y: 84, w: 250, h: 392 }, GX = 552, GY = 100, CELL = 22;           // reference card and its grid
  var SX = 90, SW = 620;                                                                   // side view span
  var HI = 8;                                                                              // the highlighted bore / pin column
  var N_RAISE = 66;                                                                        // pins raised in step 3

  function rectP(c, x, y, w, h, k) {   // a rectangle drawn along its edge, k = 0..1
    if (k <= 0) return; var L = 2 * (w + h) * k, pts = [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]], acc = 0;
    c.beginPath(); c.moveTo(x, y);
    for (var i = 0; i < 4; i++) { var a = pts[i], b = pts[i + 1], len = (i % 2 ? h : w); if (L <= acc) break; var f = Math.min(1, (L - acc) / len); c.lineTo(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f); acc += len; }
    c.stroke();
  }
  function setFont(c, px, S, face, w) { c.font = (w || 400) + ' ' + (px / S) + 'px ' + face; }

  // ---- shared pieces -------------------------------------------------------------------------
  function topView(c, S, o) {
    var lw = 1.5 / S, i, r, col;
    c.lineWidth = lw; c.strokeStyle = LINE; c.globalAlpha *= 1; rectP(c, BX, BY, BW, BH, o.block);
    for (col = 0; col < COLS; col++) {
      var a = rng(o.pins, col / COLS * .6, col / COLS * .6 + .4); if (a <= 0) continue;
      for (r = 0; r < ROWS; r++) {
        var k = r * COLS + col, x = BX + SP / 2 + col * SP, y = BY + SP / 2 + r * SP, raised = k < o.raised;
        c.globalAlpha = o.alpha * a;
        if (raised) { c.fillStyle = LINE; c.beginPath(); c.arc(x, y, 6.2, 0, 7); c.fill(); }
        else { c.strokeStyle = DIM2; c.lineWidth = 1 / S; c.beginPath(); c.arc(x, y, 6.2, 0, 7); c.stroke(); }
      }
    }
    c.globalAlpha = o.alpha;
    if (o.hiPin) {   // the pin we are talking about: orange, with a ring that pulses
      var hx = BX + SP / 2 + o.hiPin.c * SP, hy = BY + SP / 2 + o.hiPin.r * SP;
      c.fillStyle = ORANGE; c.beginPath(); c.arc(hx, hy, 7.2, 0, 7); c.fill();
      if (o.pulse != null) { c.strokeStyle = ORANGE; c.lineWidth = 1.6 / S; c.globalAlpha = o.alpha * (1 - o.pulse); c.beginPath(); c.arc(hx, hy, 8 + o.pulse * 22, 0, 7); c.stroke(); c.globalAlpha = o.alpha; }
    }
  }
  function card(c, S, o) {
    var i, lw = 1.5 / S, fs = clamp(LW * S / 62, 8.5, 16);
    c.strokeStyle = LINE; c.lineWidth = lw; rectP(c, CARD.x, CARD.y, CARD.w, CARD.h, o.card);
    var g = rng(o.card, .5, 1); if (g <= 0) return;
    c.globalAlpha = o.alpha * g;
    c.strokeStyle = DIM2; c.lineWidth = 1 / S; c.beginPath();
    for (i = 0; i <= 9; i++) { c.moveTo(GX + i * CELL, GY); c.lineTo(GX + i * CELL, GY + 9 * CELL); c.moveTo(GX, GY + i * CELL); c.lineTo(GX + 9 * CELL, GY + i * CELL); }
    c.stroke();
    if (o.cell) { c.fillStyle = ORANGE; c.fillRect(GX + o.cell.c * CELL + 1, GY + (9 - o.cell.n) * CELL + 1, CELL - 2, CELL - 2); }
    setFont(c, fs, S, MONO, 500); c.fillStyle = LINE; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    for (i = 0; i < 9; i++) c.fillText(LET.charAt(i), GX + i * CELL + CELL / 2, GY + 9 * CELL + fs * 1.5 / S);
    c.textAlign = 'right'; c.textBaseline = 'middle';
    for (i = 0; i < 9; i++) c.fillText(String(i + 1), GX - 8, GY + (8 - i) * CELL + CELL / 2);
    // the firing order list
    c.textAlign = 'left'; c.textBaseline = 'alphabetic'; setFont(c, fs * .85, S, MONO, 400); c.fillStyle = DIM2;
    c.fillText('FIRING ORDER', CARD.x + 24, 356);
    setFont(c, fs * 1.1, S, MONO, 500);
    var start = Math.max(0, o.cur - 1);   // a short window of the list: done (white), current (orange), still to come (grey)
    for (i = 0; i < 4; i++) {
      var idx = start + i, col = idx < o.cur ? LINE : idx === o.cur ? LINE : DIM2;
      c.fillStyle = col; c.fillText(ref(idx), CARD.x + 24, 386 + i * 26);
    }
    c.globalAlpha = o.alpha;
  }

  // ---- the four scenes -------------------------------------------------------------------------
  function scene1(c, S, p, al) {
    var hot = rng(p, .66, 1), pulse = hot > 0 ? ((hot * 3) % 1) : null;
    c.globalAlpha = al;
    var o = { alpha: al, block: easeIO(rng(p, 0, .3)), pins: rng(p, .12, .5), card: rng(p, .3, .7), raised: 0, cur: 0, hot: hot > 0,
      cell: hot > 0 ? cellOf(ref(0)) : null, hiPin: hot > 0 ? { c: HI, r: 6 } : null, pulse: pulse };
    topView(c, S, o); card(c, S, o);
  }
  function scene2(c, S, p, al) {
    var i, bx = SX, by = 150, bh = 210, ink = al, lw = 1.5 / S;
    c.globalAlpha = al; c.strokeStyle = LINE; c.lineWidth = lw;
    rectP(c, bx, by, SW, bh, 1);   // the block and its bores are already there; only the tool moves
    var bores = 1, step = SW / COLS;
    c.strokeStyle = DIM2; c.lineWidth = 1 / S;
    for (i = 0; i < COLS; i++) { if (i === HI) continue; var a = rng(bores, i / COLS * .6, i / COLS * .6 + .4); if (a <= 0) continue; var x = bx + step * (i + .5); c.globalAlpha = al * a; c.beginPath(); c.moveTo(x, by + 6); c.lineTo(x, by + bh - 6); c.stroke(); }
    c.globalAlpha = al;
    var x0 = bx + step * (HI + .5);
    // the highlighted bore (a pair of lines)
    c.strokeStyle = LINE; c.lineWidth = 1.2 / S; c.beginPath(); c.moveTo(x0 - 5, by + 6); c.lineTo(x0 - 5, by + bh); c.moveTo(x0 + 5, by + 6); c.lineTo(x0 + 5, by + bh); c.stroke();
    // the tool: the tip rises from below the block, then slides up the bore
    var up1 = easeO(rng(p, .04, .3)), up2 = easeIO(rng(p, .3, .85)), tipY = 600 - (600 - (by + bh + 14)) * up1;
    tipY = tipY - (by + bh + 14 - (by + 22)) * up2;
    var ROD = 250, kx = x0, ky = tipY + ROD;
    var lift = up2, pinLen = 52, pinTop = Math.min(by + 6, tipY - pinLen), pinH = tipY - pinTop;
    // pin (orange), riding on the tip
    if (up1 > 0) { c.fillStyle = ORANGE; c.fillRect(x0 - 3.5, pinTop, 7, Math.max(0, pinH)); }
    // the rod with its graduated ticks, 0 to 90
    if (up1 > 0) {
      c.strokeStyle = LINE; c.lineWidth = 2 / S; c.beginPath(); c.moveTo(x0, tipY); c.lineTo(x0, ky); c.stroke();
      c.strokeStyle = ORANGE; c.lineWidth = 3 / S; c.beginPath(); c.moveTo(x0, tipY); c.lineTo(x0, tipY + 16); c.stroke();
      var fs = clamp(LW * S / 66, 8.5, 14); setFont(c, fs, S, MONO, 400); c.textAlign = 'right'; c.textBaseline = 'middle'; c.fillStyle = LINE;
      for (i = 0; i < 10; i++) {
        var ty = tipY + 24 + i * 15; if (ty > ky - 36) break;
        c.strokeStyle = LINE; c.lineWidth = 1 / S; c.beginPath(); c.moveTo(x0 - (i % 3 === 0 ? 14 : 8), ty); c.lineTo(x0, ty); c.stroke();
        if (i % 3 === 0) c.fillText(String(i * 10), x0 - 20, ty);
      }
      // the gear knob: a ring with teeth that turns as the tool rises
      var ang = (600 - tipY) * .035; c.strokeStyle = LINE; c.lineWidth = 1.5 / S;
      c.beginPath(); c.arc(kx, ky + 28, 26, 0, 7); c.stroke(); c.beginPath(); c.arc(kx, ky + 28, 11, 0, 7); c.stroke();
      c.beginPath(); for (i = 0; i < 12; i++) { var an = ang + i * Math.PI / 6; c.moveTo(kx + Math.cos(an) * 26, ky + 28 + Math.sin(an) * 26); c.lineTo(kx + Math.cos(an) * 33, ky + 28 + Math.sin(an) * 33); } c.stroke();
    }
  }
  function scene3(c, S, p, al) {
    var w = Math.pow(rng(p, .1, .92), 1.25), cnt = Math.floor(w * N_RAISE), cur = Math.min(N_RAISE - 1, cnt);
    var k = cnt, cx = k % COLS, cr = Math.floor(k / COLS), cellRef = cellOf(ref(Math.min(cnt, 60)));
    c.globalAlpha = al;
    var o = { alpha: al, block: 1, pins: 1, card: 1, raised: cnt, cur: cnt, hot: w < 1, cell: w < 1 ? cellRef : null, hiPin: w < 1 ? { c: cx, r: cr } : null, pulse: null };
    topView(c, S, o); card(c, S, o);
  }
  function scene4(c, S, p, al) {
    var bx = SX, by = 400, bh = 44, n = 88, lw = 1.5 / S, i, step = SW / n, base = by;
    c.globalAlpha = al; c.strokeStyle = LINE; c.lineWidth = lw; rectP(c, bx, by, SW, bh, easeIO(rng(p, 0, .1)));
    if (!form) return;
    var P = form.p.slice().reverse(), hts = [];   // mirrored so the car faces the same way as in the hero render
    for (i = 0; i < n; i++) { var pos = (i + .5) / n * (P.length - 1), a = Math.floor(pos), b = Math.min(P.length - 1, a + 1), t = pos - a; hts.push(Math.max(3, (P[a] * (1 - t) + P[b] * t) * SW)); }
    c.strokeStyle = LINE; c.lineWidth = Math.max(1.6 / S, step * .36); c.lineCap = 'round';
    for (i = 0; i < n; i++) {
      var k = easeO(rng(p, .08 + i / n * .36, .08 + i / n * .36 + .16)); if (k <= 0) continue;
      var x = bx + step * (i + .5); c.beginPath(); c.moveTo(x, base - 1); c.lineTo(x, base - hts[i] * k); c.stroke();
    }
    var d = easeIO(rng(p, .52, .7));   // the single orange line along the roofline
    if (d > 0) {
      c.strokeStyle = ORANGE; c.lineWidth = 2.4 / S; c.lineJoin = 'round'; c.beginPath(); var upto = d * (n - 1);
      for (i = 0; i <= Math.floor(upto); i++) { var xx = bx + step * (i + .5), yy = base - hts[i]; if (i === 0) c.moveTo(xx, yy); else c.lineTo(xx, yy); }
      var fi = Math.floor(upto), fr = upto - fi; if (fi < n - 1 && fr > 0) c.lineTo(bx + step * (fi + .5) + step * fr, base - (hts[fi] + (hts[fi + 1] - hts[fi]) * fr));
      c.stroke();
    }
    var ta = rng(p, .72, .84);
    if (ta > 0) {
      c.globalAlpha = al * ta; c.fillStyle = LINE; c.textAlign = 'center'; c.textBaseline = 'middle';
      var fs = clamp(LW * S / 38, 12, 22); setFont(c, fs, S, DISP, 400); try { c.letterSpacing = (fs * .3) + 'px'; } catch (e) {}
      c.fillText('PURE SPEED.', LW / 2, 118);
      c.fillText('UNCUT.', LW / 2, 118 + fs * 1.9 / S);
      c.fillStyle = ORANGE; c.fillRect(LW / 2 - 28, 118 + fs * 2.9 / S, 56, 4);   // an orange bar, not orange type, on white
      try { c.letterSpacing = '0px'; } catch (e) {}
    }
  }
  var SCENES = [scene1, scene2, scene4];   // scene3 (the firing order) is no longer used

  function size(cv) {
    var w = Math.max(280, cv.clientWidth), dpr = Math.min(window.devicePixelRatio || 1, innerWidth < 800 || (navigator.hardwareConcurrency || 8) <= 4 ? 1.5 : 2), S = w / LW;
    cv.width = Math.round(w * dpr); cv.height = Math.round(w * LH / LW * dpr);
    var c = cv.getContext('2d'); c.setTransform(dpr * S, 0, 0, dpr * S, 0, 0); return { c: c, S: S };
  }
  function draw(cv, ctxInfo, step, p, al) {
    var c = ctxInfo.c; c.clearRect(0, 0, LW, LH);
    c.save(); c.lineCap = 'round'; SCENES[step](c, ctxInfo.S, p, al); c.restore();
  }

  // ---- still frames (reduced motion) ----------------------------------------------------------------
  function stills() {
    STEPS.forEach(function (s, i) {
      var fig = document.createElement('figure'); fig.className = 'how-frame';
      var cv = document.createElement('canvas'); cv.className = 'how-canvas'; cv.setAttribute('aria-hidden', 'true');
      var fc = document.createElement('figcaption'); fc.innerHTML = '<span class="how-n">' + s.n + '</span> ' + s.name + '<br><em>' + s.cap + '</em>';
      fig.appendChild(cv); fig.appendChild(fc); (slots[i] || host).appendChild(fig);
    });
    function paint() { host.querySelectorAll('canvas').forEach(function (cv, i) { var info = size(cv); var c = info.c; c.clearRect(0, 0, LW, LH); c.save(); c.lineCap = 'round'; SCENES[i](c, info.S, 1, 1); c.restore(); }); }
    paint(); addEventListener('resize', paint);
  }

  // ---- the animated version -----------------------------------------------------------------------------
  // Wide screens: three panels side by side, played in order. Phones: the panels are stacked, so each one starts the moment it
  // scrolls into view and plays on its own, so there is never an empty panel to scroll past.
  var rev = 0;   // bumped when the fonts or the car outline arrive, so finished panels redraw once
  function animated() {
    var stacked = window.matchMedia && matchMedia('(max-width: 800px)').matches;
    var panels = STEPS.map(function (s, i) {
      var fig = document.createElement('figure'); fig.className = 'how-frame';
      var cv = document.createElement('canvas'); cv.className = 'how-canvas'; cv.setAttribute('aria-hidden', 'true');
      var head = document.createElement('button'); head.type = 'button'; head.className = 'how-head';
      head.innerHTML = '<span class="how-n">' + s.n + '</span> ' + s.name; head.setAttribute('aria-label', 'Replay step ' + s.n + ': ' + s.name);
      head.addEventListener('click', function () { jump(i); });
      var cap = document.createElement('p'); cap.className = 'how-cap'; cap.textContent = s.cap;
      fig.appendChild(cv); fig.appendChild(head); fig.appendChild(cap); (slots[i] || host).appendChild(fig);
      return { fig: fig, cv: cv, info: size(cv), key: '', t: 0, vis: false, started: false };
    });
    function paintPanel(pn, i, p, fade) {   // only redraws when something changed
      var k = p.toFixed(3) + '|' + fade.toFixed(2) + '|' + rev; if (k === pn.key) return; pn.key = k; draw(pn.cv, pn.info, i, p, fade);
    }
    var last = 0, paused = false, T = 0, starts = [], total = 0, LOW = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4;
    // the three panels start a little apart (0, 1.2 and 2.4 seconds) and overlap, so none of them waits long with nothing to show
    STEPS.forEach(function (s, i) { starts.push(i * 1.2); total = Math.max(total, i * 1.2 + s.dur); }); total += .6;
    var jump = function (i) { if (stacked) { panels[i].t = 0; panels[i].vis = true; } else T = starts[i] + .001; };
    addEventListener('resize', function () { panels.forEach(function (pn) { pn.info = size(pn.cv); pn.key = ''; }); });
    var seqVisible = false, seqStarted = false;
    if ('IntersectionObserver' in window) {
      // phones: the steps sit side by side in a swipe row, so the next one peeks in at the edge. A step only counts as seen when
      // most of it is on screen, so it never plays out unseen at the edge, and it plays again each time it is swiped back into view.
      if (stacked) panels.forEach(function (pn) { new IntersectionObserver(function (es) { var v = es[0].isIntersecting && es[0].intersectionRatio >= .55; if (v && !pn.vis) { pn.t = 0; pn.started = true; } pn.vis = v; }, { threshold: [0, .55, .8] }).observe(pn.fig); });
      else new IntersectionObserver(function (es) { var v = es[0].isIntersecting; if (v && !seqStarted) { T = 0; seqStarted = true; } seqVisible = v; }, { threshold: .05 }).observe(host);
    } else { seqVisible = true; panels.forEach(function (pn) { pn.vis = true; pn.started = true; }); }
    panels.forEach(function (pn, i) { paintPanel(pn, i, 0, 1); });   // first paint straight away
    function loop(now) {
      requestAnimationFrame(loop);
      var el = now - last; if (LOW && el < 30) return;   // older phones: about 30 frames a second is plenty, and saves the battery
      var dt = Math.min(.05, el / 1000); last = now;
      if (document.hidden) return;
      if (stacked) {   // each panel plays once as it comes into view, a little faster than on a wide screen, then holds its last frame
        panels.forEach(function (pn, i) {
          if (pn.started && pn.vis && pn.t < STEPS[i].dur) pn.t += dt * 1.3;
          if (pn.started) paintPanel(pn, i, Math.min(1, pn.t / STEPS[i].dur), 1);
          pn.fig.classList.toggle('on', pn.vis && pn.t < STEPS[i].dur);
        });
        return;
      }
      if (!seqVisible) return;
      if (!paused) T = (T + dt) % total;
      var fade = clamp((total - T) / .5, 0, 1);
      panels.forEach(function (pn, i) {
        var tin = T - starts[i], on = tin >= 0 && tin < STEPS[i].dur;
        pn.fig.classList.toggle('on', on);
        if (tin < 0) { if (pn.key !== 'blank|' + rev) { pn.key = 'blank|' + rev; pn.info.c.clearRect(0, 0, LW, LH); } return; }
        paintPanel(pn, i, Math.min(1, tin / STEPS[i].dur), fade);
      });
    }
    requestAnimationFrame(function (n) { last = n; loop(n); });
  }
  function start() {
    if (list) list.classList.add('sr');   // the text alternative stays for screen readers
    sec.classList.add('how-js');
    if (animate) animated(); else stills();
  }
  // Start straight away. The car outline (for step 3) and the fonts arrive in the background and trigger a redraw.
  start();
  fetch('forms.json').then(function (r) { return r.json(); }).then(function (j) { form = j[0]; rev++; }).catch(function () {});
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { rev++; });
})();