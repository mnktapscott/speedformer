/* Speedformer hero. A loop, about ten seconds:
     (black, or the last car still fading out) -> an orange line draws the Porsche's profile -> white lines rise, one per pin -> the profile render fades in behind,
     dim and flat -> the white lines fade -> the orange line fades, and the car comes up at full contrast -> everything fades out -> again.
   The line drawing sits exactly on the pins of the render: positions and heights are measured from the picture (hero-profile.json).
   Without motion the render is simply shown at full contrast. Flat colours only. */
(function () {
  var cv = document.getElementById('hero-canvas');
  if (!cv || !cv.getContext) return;
  var ctx = cv.getContext('2d'), hero = cv.closest('.hero'), img = hero.querySelector('.hero-img img');
  var animate = document.documentElement.classList.contains('motion');
  var LINE = '#F2F2F2', ORANGE = '#FF5A1F';

  // the timeline, in seconds
  var CYCLE = 8.8;                                  // the next round starts while the picture is still fading out, so it never goes fully black
  var OUTLINE_FROM = 0.0, OUTLINE_TO = 1.9;        // the orange line draws
  var LINES_FROM = 1.8, LINES_SPREAD = 1.4;        // the white lines rise, left to right
  var BG_IN = 3.4, BG_OUT = 8.6;                   // the picture fades in (dim), later fades out
  var LINES_OUT = 4.6, ORANGE_OUT = 5.6;           // the white lines fade, then the orange line fades
  var REVEAL = 5.6, CARRY = 1.8;                   // the picture comes up to full contrast; the next round keeps it that way while it fades out, until it is invisible

  var LOW = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4;
  var RELEASE = 7.2;                                // the page is held still until the first round has played out (the car is fully up by now)
  var root = document.documentElement, held = false, released = false;
  function release() {   // lets the page scroll, and shows the scroll cue
    if (released) return; released = true; held = false; root.classList.remove('hero-hold'); hero.classList.add('released');
    try { sessionStorage.setItem('sf-held', '1'); } catch (e) {}
  }
  var prof = null, W = 0, H = 0, dpr = 1, geo = null, T = 0, last = 0, visible = true, running = false;
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  var easeIO = function (t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
  var easeO = function (t) { return 1 - Math.pow(1 - t, 3); };

  function stage(t) {   // classes on the hero drive the picture's fades (see styles.css)
    hero.classList.toggle('bg-in', t >= BG_IN && t < BG_OUT);
    hero.classList.toggle('revealed', t >= REVEAL || t < CARRY);
  }

  // where the render sits on screen (it fills the hero, cropped to fit, centred), so the drawing lands exactly on its pins
  function layout() {
    dpr = Math.min(window.devicePixelRatio || 1, LOW ? 1.5 : 2);
    W = cv.clientWidth; H = cv.clientHeight; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!prof) return;
    var k = (W < 800 ? Math.min : Math.max)(W / prof.w, H / prof.h), ox = (W - prof.w * k) / 2, oy = (H - prof.h * k) * (W < 800 ? .34 : .5);   // on a phone the picture sits a little above the middle, clear of the button (the same 34% is set in the styles)
    var xs = [], hs = [];
    for (var i = 0; i < prof.cols.length; i++) { xs.push(ox + prof.cols[i][0] * k); hs.push(prof.cols[i][1] * k); }
    geo = { xs: xs, hs: hs, n: xs.length, base: oy + prof.base * k, lw: Math.max(3, prof.pitch * k * .62), k: k, ox: ox };   // a line is as thick as a pin
  }

  function frame(t) {
    ctx.clearRect(0, 0, W, H);
    var g = geo, i;
    var linesA = t < LINES_OUT ? 1 : 1 - clamp((t - LINES_OUT) / 1.0, 0, 1);
    var orangeA = t < ORANGE_OUT ? 1 : 1 - clamp((t - ORANGE_OUT) / 1.0, 0, 1);
    if (linesA > 0 && t > LINES_FROM) {
      ctx.globalAlpha = linesA; ctx.lineCap = 'butt'; ctx.strokeStyle = LINE; ctx.lineWidth = g.lw;
      for (i = 0; i < g.n; i++) {   // one white line per pin, rising one after another
        var k = easeO(clamp((t - (LINES_FROM + (i / g.n) * LINES_SPREAD)) / .4, 0, 1)), hh = g.hs[i] * k;
        if (hh < 1) continue;
        ctx.beginPath(); ctx.moveTo(g.xs[i], g.base); ctx.lineTo(g.xs[i], g.base - hh); ctx.stroke();
      }
    }
    var drawn = easeIO(clamp((t - OUTLINE_FROM) / (OUTLINE_TO - OUTLINE_FROM), 0, 1));   // the orange line, one smooth curve
    if (drawn > 0 && orangeA > 0) {
      ctx.globalAlpha = orangeA; ctx.strokeStyle = ORANGE; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.beginPath();
      var L = prof.h_px.length, upto = drawn * (L - 1), n = Math.floor(upto);
      for (i = 0; i <= n; i++) { var x2 = g.ox + (prof.x0 + i * prof.step) * g.k, y2 = g.base - prof.h_px[i] * g.k; if (i === 0) ctx.moveTo(x2, y2); else ctx.lineTo(x2, y2); }
      var fr = upto - n; if (n < L - 1 && fr > 0) ctx.lineTo(g.ox + (prof.x0 + (n + fr) * prof.step) * g.k, g.base - (prof.h_px[n] + (prof.h_px[n + 1] - prof.h_px[n]) * fr) * g.k);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function loop(now) {
    requestAnimationFrame(loop);
    var el = now - last; if (LOW && el < 30) return;   // older phones: about 30 frames a second is plenty
    var dt = Math.min(.05, el / 1000); last = now;
    if (!visible || document.hidden || !geo) return;   // pauses while the hero is off screen
    T += dt; if (T >= CYCLE) T = 0;
    stage(T); frame(T);
    if (!released && T >= RELEASE) release();
  }

  function start() {
    layout();
    if (!animate || !geo) { hero.classList.add('bg-in', 'revealed'); return; }   // no motion: the render at full contrast
    var still = /[?&]hero_t=([\d.]+)/.exec(location.search);   // ?hero_t=3.1 shows one frame of the sequence, for checking
    if (still) { hero.classList.add('still'); T = parseFloat(still[1]); stage(T); frame(T); return; }
    var seen = false; try { seen = sessionStorage.getItem('sf-held') === '1'; } catch (e) {}
    if (!seen && !location.hash && (window.scrollY || 0) < 4) {   // first visit only: hold the page still while the hero plays once
      held = true; root.classList.add('hero-hold');
      setTimeout(release, (RELEASE + 2.5) * 1000);   // a safety net: it always lets go
      addEventListener('keydown', release, { once: true });   // keyboard users are never held
      addEventListener('hashchange', release, { once: true });
    } else setTimeout(release, RELEASE * 1000);
    requestAnimationFrame(function (n) { last = n; loop(n); });
  }

  var rt = 0;
  addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(layout, 150); });
  if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { visible = es[0].isIntersecting; }, { threshold: 0 }).observe(hero);

  function go() { fetch('hero-profile.json').then(function (r) { return r.json(); }).then(function (j) { prof = j; start(); }).catch(function () { hero.classList.add('bg-in', 'revealed'); }); }
  if (img && !img.complete) { img.addEventListener('load', go, { once: true }); img.addEventListener('error', go, { once: true }); } else go();
})();
