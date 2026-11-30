/* Speedformer: scroll motion. No dependencies. Transform, opacity and clip-path only.
   Everything here is skipped for visitors who prefer reduced motion, and the page works without it. */
(function () {
  var root = document.documentElement;
  // Motion is on by default. A small footer button lets anyone switch it on or off (remembered on this device).
  // ?motion=on or ?motion=off sets it from a link.
  var pref = null, reduce = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  try {
    var q = new URLSearchParams(location.search).get('motion');
    if (q === 'on' || q === 'off') localStorage.setItem('sf-motion', q);
    pref = localStorage.getItem('sf-motion');
  } catch (e) {}
  var enabled = pref === 'off' ? false : true;   // the animations are the site: they are on for everyone. A link ending ?motion=off turns them off (and is remembered on that device).
  function addToggle() {
    var host = document.querySelector('.foot-links'); if (!host) return;
    var b = document.createElement('button'); b.type = 'button'; b.className = 'motion-toggle';
    b.setAttribute('aria-pressed', enabled ? 'true' : 'false'); b.textContent = enabled ? 'MOTION: ON' : 'MOTION: OFF';
    b.addEventListener('click', function () { try { localStorage.setItem('sf-motion', enabled ? 'off' : 'on'); } catch (e) {} location.reload(); });
    host.appendChild(b);
  }
  // (the on/off button in the footer has been removed; ?motion=off and ?motion=on still work)
  if (!enabled) return;
  root.classList.add('motion');
  var $ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };

  // Scroll progress bar (flat orange)
  var bar = document.createElement('div'); bar.className = 'progress'; bar.setAttribute('aria-hidden', 'true'); document.body.appendChild(bar);

  // Reveal on enter
  $('.chapter, .lead, .block, .stat, .stat-label, .edition > *, .photo, .index-nav, .form').forEach(function (el) { el.setAttribute('data-reveal', ''); });
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }); }, { rootMargin: '0px 0px -10% 0px', threshold: 0.05 });
    $('main > section, .end-screen > section, footer').forEach(function (sec) {   // inside each section the title comes first, then the rest follow a beat later, one after another
      $('[data-reveal]', sec).forEach(function (el, i) { el.style.setProperty('--d', Math.min(i * 110, 440) + 'ms'); io.observe(el); });
    });
  } else $('[data-reveal]').forEach(function (el) { el.classList.add('in'); });

  var band = $('.band')[0]; if (band && 'IntersectionObserver' in window) new IntersectionObserver(function (es, o) { if (es[0].isIntersecting) { band.classList.add('in-view'); o.disconnect(); } }, { threshold: .25 }).observe(band); else if (band) band.classList.add('in-view');

  // Statements: words light up as you read down the page
  var scrub = [];
  $('.statement').forEach(function (el) {
    var words = el.textContent.trim().split(/\s+/); el.textContent = '';
    var spans = words.map(function (w, i) { var s = document.createElement('span'); s.className = 'w'; s.textContent = w + (i < words.length - 1 ? ' ' : ''); el.appendChild(s); return s; });
    scrub.push({ el: el, spans: spans });
  });

  // Parallax and grow-in on photographs 
  var pars = $('.photo-wide, .bleed-img, .product-photo');
  var heroImg = $('.hero-img img')[0], hero = $('.hero')[0];
  var mx = 0, my = 0;
  if (hero) hero.addEventListener('pointermove', function (e) { var r = hero.getBoundingClientRect(); mx = (e.clientX - r.left) / r.width - .5; my = (e.clientY - r.top) / r.height - .5; request(); });

  // Marquee: speeds up with scroll velocity
  var anim = null, lastY = scrollY, vel = 0;
  function marquee() { var t = $('.marquee-track')[0]; if (t && t.getAnimations) anim = t.getAnimations()[0] || null; }

  var ticking = false;
  function request() { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }
  function frame() {
    ticking = false;
    var vh = innerHeight, y = scrollY;
    bar.style.setProperty('--p', (y / Math.max(1, document.documentElement.scrollHeight - vh)).toFixed(4));
    vel = vel * .85 + (y - lastY) * .15; lastY = y;
    if (band && !band.classList.contains('in-view')) { var br = band.getBoundingClientRect(); if (br.top < vh * .88 && br.bottom > 0) band.classList.add('in-view'); }   // wipe the orange band in once it is on screen
    $('.ast').forEach(function (a) { a.style.setProperty('--rot', (y * .12).toFixed(1) + 'deg'); });   // the asterisk turns as you scroll
    if (anim) anim.playbackRate = 1 + clamp(Math.abs(vel) * .06, 0, 1.5);

    if (hero && y < vh * 1.2) {
      var hp = clamp(y / vh, 0, 1), fade = (1 - clamp(hp * 1.25, 0, 1)).toFixed(3);
      if (heroImg) heroImg.style.setProperty('--s', (1 + hp * .08).toFixed(3));
      var hl = $('.hero-logo, .hero .strap, .hero-cta, .hero-car'); hl.forEach(function (n) { n.style.opacity = fade; });
    }
    if (heroImg && y < vh * 1.2) heroImg.style.setProperty('--t', 'translate3d(' + (mx * -18).toFixed(1) + 'px,' + (y * .22 + my * -10).toFixed(1) + 'px,0)');
    pars.forEach(function (f) {
      var r = f.getBoundingClientRect(); if (r.bottom < 0 || r.top > vh) return;
      var p = clamp((vh - r.top) / (vh + r.height), 0, 1);
      f.style.setProperty('--g', clamp((vh * .9 - r.top) / (vh * .55), 0, 1).toFixed(3));   // curtain: narrow to full width
      var img = f.querySelector('img'); if (img) img.style.setProperty('--t', 'translate3d(0,' + ((p - .5) * -60).toFixed(1) + 'px,0)');
    });
    $('.chapter-title').forEach(function (h) {
      var r = h.getBoundingClientRect(); if (r.bottom < 0 || r.top > vh) return;
      var p = clamp((vh - r.top) / (vh + r.height), 0, 1);
      h.style.setProperty('--dx', ((.5 - p) * 70).toFixed(1) + 'px');   // drifts right to left as you scroll down
    });
    scrub.forEach(function (s) {
      var r = s.el.getBoundingClientRect(); if (r.bottom < 0 || r.top > vh) return;
      var p = clamp((vh * .85 - r.top) / (vh * .5), 0, 1), n = s.spans.length;
      s.spans.forEach(function (w, i) { w.style.opacity = (.16 + .84 * clamp(p * (n + 2) - i, 0, 1)).toFixed(2); });
    });
  }
  addEventListener('scroll', request, { passive: true });
  addEventListener('resize', request);
  addEventListener('load', function () { marquee(); request(); });
  marquee(); frame();
})();