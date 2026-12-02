/* Speedformer: allocation form and first-drop pop-up. No dependencies. */
(function () {
  var cfg = {};
  try { cfg = JSON.parse(document.getElementById('sf-config').textContent); } catch (e) {}
  var loadedAt = Date.now();
  var EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  var params = new URLSearchParams(location.search);
  var joined = false;

  function setErr(id, msg) {
    var el = document.getElementById('e-' + id); if (!el) return;
    el.textContent = msg || '';
    var field = el.closest('.field'); if (field) field.classList.toggle('invalid', !!msg);
    var input = field && field.querySelector('input,select'); if (input) input.setAttribute('aria-invalid', msg ? 'true' : 'false');
  }
  function say(el, msg) { el.textContent = msg; }

  // One place that sends a sign-up. text/plain avoids a CORS pre-flight with a Google Apps Script web app.
  function send(extra) {
    if (!cfg.formEndpoint) return Promise.resolve({ ok: false, error: 'The form is not connected yet. Nothing has been sent.' });
    var payload = {
      consent: true, t: loadedAt, consentVersion: cfg.consentVersion,
      referrer: (document.referrer || '').slice(0, 300), utm_source: (params.get('utm_source') || '').slice(0, 100),
      utm_medium: (params.get('utm_medium') || '').slice(0, 100), utm_campaign: (params.get('utm_campaign') || '').slice(0, 100)
    };
    for (var k in extra) payload[k] = extra[k];
    return fetch(cfg.formEndpoint, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload) })
      .then(function (r) { return r.json(); })
      .catch(function () { return { ok: false, error: 'We could not reach the server. Your details are still here. Please try again.' }; });
  }

  // Main allocation form
  var form = document.getElementById('collect-form');
  if (form) {
    var status = document.getElementById('form-status'), btn = document.getElementById('submit');
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var f = form.elements, bad = 0;
      [['name', f.name.value.trim().length >= 2, 'Please give us your name.'],
       ['email', EMAIL.test(f.email.value.trim()), 'That email address does not look right.'],
       ['country', !!f.country.value, 'Please choose a country.'],
       ['consent', f.consent.checked, 'Please tick the box so we are allowed to contact you.']
      ].forEach(function (c) { setErr(c[0], c[1] ? '' : c[2]); if (!c[1]) bad++; });
      if (bad) { var first = form.querySelector('[aria-invalid="true"]'); if (first) first.focus(); say(status, 'Please check the ' + bad + ' marked field' + (bad > 1 ? 's' : '') + '.'); return; }
      btn.disabled = true; say(status, 'Sending.');
      send({ type: 'allocation', name: f.name.value.trim(), email: f.email.value.trim(), country: f.country.value, website: f.website.value }).then(function (j) {
        btn.disabled = false;
        if (j && j.ok) { joined = true; say(status, ''); form.hidden = true; var s = document.getElementById('success'); s.hidden = false; s.focus(); return; }
        if (j && j.fields) for (var k in j.fields) setErr(k, j.fields[k]);
        say(status, (j && j.error) || 'Something went wrong. Your details are still here. Please try again.');
      });
    });
  }

  // Gallery carousel: arrows, swipe, keyboard, and a gentle auto-advance (only when motion is on; pauses on hover, focus and touch)
  var track = document.getElementById('gallery-track');
  if (track) {
    var slides = track.querySelectorAll('.photo'), count = document.getElementById('carousel-count');
    var step = function () { return track.clientWidth + 16; };   // one page = the six images in view
    var pages = function () { return Math.max(1, Math.round((track.scrollWidth + 16) / step())); };
    var idx = function () { return Math.round(track.scrollLeft / step()); };
    var go = function (i) { var n = pages(); i = (i + n) % n; track.scrollTo({ left: i * step(), behavior: 'smooth' }); };
    document.getElementById('car-prev').addEventListener('click', function () { go(idx() - 1); });
    document.getElementById('car-next').addEventListener('click', function () { go(idx() + 1); });
    track.addEventListener('keydown', function (e) { if (e.key === 'ArrowRight') { e.preventDefault(); go(idx() + 1); } if (e.key === 'ArrowLeft') { e.preventDefault(); go(idx() - 1); } });
    var upd = function () { count.textContent = (Math.min(idx(), pages() - 1) + 1) + ' / ' + pages(); };
    track.addEventListener('scroll', upd, { passive: true }); addEventListener('resize', upd); upd();    var paused = false, timer = null;
    ['mouseenter', 'focusin', 'touchstart'].forEach(function (ev) { track.parentNode.addEventListener(ev, function () { paused = true; }, { passive: true }); });
    ['mouseleave', 'focusout'].forEach(function (ev) { track.parentNode.addEventListener(ev, function () { paused = false; }); });
    timer = setInterval(function () {
      if (paused || !document.documentElement.classList.contains('motion')) return;
      var r = track.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) return;   // only while on screen
      go(idx() + 1);
    }, 4500);
  }

  // Tell me when a new form arrives (+ which car next)
  var af = document.getElementById('alert-form');
  if (af) {
    var as = document.getElementById('alert-status');
    af.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var email = af.elements.email.value.trim();
      if (!EMAIL.test(email)) { say(as, 'That email address does not look right.'); return; }
      say(as, 'Sending.');
      send({ type: 'car-alert', email: email, car: af.elements.car.value.trim(), website: af.elements.website.value }).then(function (j) {
        if (j && j.ok) { say(as, 'Thank you. We will tell you when a new form arrives.'); af.elements.email.value = ''; af.elements.car.value = ''; }
        else say(as, (j && j.error) || 'Something went wrong. Please try again.');
      });
    });
  }

  // Pop-up: appears after 5 seconds, once per visit, never if already signed up or looking at the form
  var dlg = document.getElementById('popup');
  if (dlg && typeof dlg.showModal === 'function') {
    var seen = false; try { seen = sessionStorage.getItem('sf-popup') === '1'; } catch (e) {}
    var pf = document.getElementById('pop-form'), ps = document.getElementById('pop-status');
    var settled = false;
    if (!seen) setTimeout(function tryPop() {
      if (document.documentElement.classList.contains('hero-hold')) { setTimeout(tryPop, 800); return; }   // never over the opening animation
      if (!settled && !document.querySelector('.hero.released')) { setTimeout(tryPop, 500); return; }
      if (!settled) { settled = true; setTimeout(tryPop, 3500); return; }   // a few seconds after the hero lets go
      var r = document.getElementById('collect').getBoundingClientRect();
      var onForm = r.top < innerHeight * .8 && r.bottom > innerHeight * .2;
      if (joined || onForm || document.querySelector('dialog[open]')) return;
      try { sessionStorage.setItem('sf-popup', '1'); } catch (e) {}
      dlg.showModal();
    }, 5000);
    dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
    // Any [data-popup] link (the header call to action) opens the pop-up. Without JavaScript it just goes to the form.
    // The pop-up has two modes. From a car in the vault it says the models are free once you have your Speedformer and asks for name, email and country (sent as an allocation request, to the usual address). Anywhere else it is the short email sign-up.
    var popLabel = document.getElementById('pop-label'), popTitle = document.getElementById('pop-h'), popText = document.getElementById('pop-text');
    var DEF = { label: popLabel.textContent, title: popTitle.textContent, text: popText.innerHTML };
    function popMode(vault, car) {
      if (pf.hidden) return;   // already sent: leave the thank-you showing
      pf.setAttribute('data-mode', vault ? 'vault' : 'default'); pf.setAttribute('data-car', car || '');
      popLabel.textContent = vault ? 'THE VAULT' : DEF.label; popTitle.textContent = vault ? 'DOWNLOAD FREE' : DEF.title;
      if (vault) popText.innerHTML = '<strong>You can download all models for free once you have your Speedformer.</strong> Tell us where to send it and we will be in touch personally.'; else popText.innerHTML = DEF.text;
      Array.prototype.forEach.call(pf.querySelectorAll('.pop-extra'), function (f) { f.hidden = !vault; });
    }
    Array.prototype.forEach.call(document.querySelectorAll('[data-popup]'), function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault(); try { sessionStorage.setItem('sf-popup', '1'); } catch (x) {}
        var vault = a.classList.contains('car-link'), car = vault ? (a.getAttribute('aria-label') || '').replace(/^Get the firing order:\s*/i, '') : '';
        popMode(vault, car); dlg.showModal();
      });
    });
    pf.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var email = pf.elements.email.value.trim(), ok = true, vault = pf.getAttribute('data-mode') === 'vault';
      if (vault) { var nm = pf.elements.name.value.trim(); setErr('pop-name', nm.length >= 2 ? '' : 'Please give us your name.'); if (nm.length < 2) ok = false; setErr('pop-country', pf.elements.country.value ? '' : 'Please choose a country.'); if (!pf.elements.country.value) ok = false; }
      setErr('pop-email', EMAIL.test(email) ? '' : 'That email address does not look right.'); if (!EMAIL.test(email)) ok = false;
      setErr('pop-consent', pf.elements.consent.checked ? '' : 'Please tick the box so we are allowed to contact you.'); if (!pf.elements.consent.checked) ok = false;
      if (!ok) return;
      say(ps, 'Sending.');
      var payload = vault ? { type: 'allocation', name: pf.elements.name.value.trim(), email: email, country: pf.elements.country.value, car: pf.getAttribute('data-car') || '', website: pf.elements.website.value } : { type: 'waitlist', email: email, website: pf.elements.website.value };
      send(payload).then(function (j) {
        if (j && j.ok) {
          joined = true; say(ps, ''); pf.hidden = true; var tk = document.getElementById('pop-tick'); if (tk) tk.removeAttribute('hidden');
          document.getElementById('pop-h').textContent = 'THANK YOU.';
          document.getElementById('pop-text').textContent = 'We have your request. We will be in touch personally.';
        } else say(ps, (j && j.error) || 'Something went wrong. Please try again.');
      });
    });
  }
})();
/* The car library drifts sideways on its own, slowly and in a loop. Hover, touch or the arrows take over; it carries on after a pause.
   A second copy of the cars follows the first, so the end joins the start without a jump. */
(function () {
  function setup() {
  var box = document.getElementById('cars-scroll'); if (!box) return;
  var items = Array.prototype.slice.call(box.children), n = items.length;
  var popups = box.querySelectorAll('[data-popup]');
  var motion = document.documentElement.classList.contains('motion');   // motion.js already leaves it off for visitors who prefer reduced motion
  if (motion) {
    items.forEach(function (li) {   // the copy: hidden from screen readers and the tab key; its links open the same pop-up
      var c = li.cloneNode(true); c.setAttribute('aria-hidden', 'true');
      Array.prototype.forEach.call(c.querySelectorAll('a'), function (a, k) { a.setAttribute('tabindex', '-1'); a.addEventListener('click', function (e) { e.preventDefault(); var o = li.querySelectorAll('a')[k]; if (o) o.click(); }); });
      box.appendChild(c);
    });
  }
  var period = function () { return motion ? box.children[n].offsetLeft - box.children[0].offsetLeft : 0; };
  var pos = 0, lastSet = 0, hold = 0, hover = false, visible = true, last = 0, SPEED = 26;   // pixels a second
  function wrap() { var p = period(); if (p > 0) { while (pos >= p) pos -= p; while (pos < 0) pos += p; } }
  document.querySelectorAll('[data-cars]').forEach(function (b) {
    b.addEventListener('click', function () {
      var d = parseInt(b.getAttribute('data-cars'), 10) * box.clientWidth * .8; hold = 2.5;
      box.scrollBy({ left: d, behavior: motion ? 'smooth' : 'auto' });
    });
  });
  if (!motion) return;
  box.addEventListener('mouseenter', function () { hover = true; }); box.addEventListener('mouseleave', function () { hover = false; });
  box.addEventListener('focusin', function () { hover = true; }); box.addEventListener('focusout', function () { hover = false; });
  ['touchstart', 'wheel', 'pointerdown'].forEach(function (ev) { box.addEventListener(ev, function () { hold = 2.5; }, { passive: true }); });
  box.addEventListener('scroll', function () {   // someone moved it by hand: carry on from where they left it
    if (Math.abs(box.scrollLeft - lastSet) > 2) { pos = box.scrollLeft; hold = 2.5; }
    var p = period(); if (p > 0 && box.scrollLeft >= p) { box.scrollLeft -= p; pos = box.scrollLeft; lastSet = box.scrollLeft; }
  }, { passive: true });
  if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { visible = es[0].isIntersecting; }, { threshold: 0 }).observe(box);
  function tick(now) {
    requestAnimationFrame(tick); var dt = Math.min(.05, (now - last) / 1000); last = now;
    if (!visible || document.hidden) return;
    if (hold > 0) { hold -= dt; if (hold <= 0) pos = box.scrollLeft; return; }
    if (hover) return;
    pos += SPEED * dt; wrap(); box.scrollLeft = pos; lastSet = box.scrollLeft;
  }
  requestAnimationFrame(function (n0) { last = n0; tick(n0); });
  }
  if (document.readyState === 'complete') setup(); else window.addEventListener('load', setup);   // after motion.js has decided whether motion is on
})();
/* Cookie notice (bottom right). This site sets no cookies, so it is a plain notice with one button; the choice is remembered on this device. */
(function () {
  var box = document.getElementById('cookie'), ok = document.getElementById('cookie-ok'); if (!box || !ok) return;
  var done = false; try { done = localStorage.getItem('sf-cookie') === '1'; } catch (e) {}
  if (done) return;
  function show() {
    if (document.documentElement.classList.contains('hero-hold')) { setTimeout(show, 800); return; }   // not over the opening animation
    box.hidden = false; requestAnimationFrame(function () { requestAnimationFrame(function () { box.classList.add('on'); document.documentElement.classList.add('cookie-open'); }); });
  }
  setTimeout(show, 1500);
  ok.addEventListener('click', function () {
    try { localStorage.setItem('sf-cookie', '1'); } catch (e) {}
    box.classList.remove('on'); document.documentElement.classList.remove('cookie-open'); setTimeout(function () { box.hidden = true; }, 500);
  });
})();

/* Every section is exactly one screen below the header, so the snap lands cleanly: the header's real height is measured and shared with the styles */
(function () {
  var h = document.querySelector('.site-header'); if (!h) return;
  function set() { document.documentElement.style.setProperty('--head', h.offsetHeight + 'px'); }
  set(); addEventListener('resize', set); addEventListener('load', set);
  if ('ResizeObserver' in window) new ResizeObserver(set).observe(h);
})();

/* The gallery: six tiles, each one slowly fades to black and returns as a different picture, one after another */
(function () {
  var box = document.getElementById('gallery-tiles'); if (!box) return;
  function setup() {
    if (!document.documentElement.classList.contains('motion')) return;
    var tiles = Array.prototype.slice.call(box.querySelectorAll('.tile')), visible = true;
    if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { visible = es[0].isIntersecting; }).observe(box);
    tiles.forEach(function (t, i) {
      setTimeout(function () { setInterval(function () { if (visible && !document.hidden) t.classList.toggle('alt'); }, 6500); }, 1200 + i * 1100);   // each tile changes every 6.5 seconds, a little after the one before
    });
  }
  if (document.readyState === 'complete') setup(); else addEventListener('load', setup);
})();
/* Yours to Shape on a phone: three dots under the swipeable steps, the lit one follows the swipe, and a tap moves to that step */
(function () {
  function setup() {
    var grid = document.querySelector('.how-grid'); if (!grid) return;
    var cols = grid.querySelectorAll('.how-col'); if (cols.length < 2) return;
    var dots = document.createElement('div'); dots.className = 'how-dots'; dots.setAttribute('role', 'group'); dots.setAttribute('aria-label', 'Steps');
    var btns = Array.prototype.map.call(cols, function (c, i) {
      var b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', 'Show step ' + (i + 1)); dots.appendChild(b);
      b.addEventListener('click', function () { grid.scrollTo({ left: cols[i].offsetLeft - cols[0].offsetLeft, behavior: 'smooth' }); });
      return b;
    });
    grid.parentNode.insertBefore(dots, grid.nextSibling);
    function update() { var w = cols[0].getBoundingClientRect().width + (cols[1].offsetLeft - cols[0].offsetLeft - cols[0].offsetWidth), i = Math.max(0, Math.min(cols.length - 1, Math.round(grid.scrollLeft / Math.max(1, cols[1].offsetLeft - cols[0].offsetLeft)))); btns.forEach(function (b, k) { b.classList.toggle('on', k === i); }); }
    grid.addEventListener('scroll', function () { requestAnimationFrame(update); }, { passive: true }); update();
  }
  if (document.readyState === 'complete') setup(); else addEventListener('load', setup);
})();

/* The Vault on phones: each car slides on its own (see styles.css). Each row moves left by half its width, the length of
   one full set of cars, then repeats; that distance is measured here and written into the row's own slide. */
(function () {
  var mq = window.matchMedia && matchMedia('(max-width: 800px)');
  var sheet = null, rules = {};
  function getSheet() {
    if (sheet) return sheet;
    for (var i = 0; i < document.styleSheets.length; i++) { var s = document.styleSheets[i]; if (s.href && s.href.indexOf('styles.css') > -1) { sheet = s; break; } }
    return sheet;
  }
  function setup() {
    if (!mq || !mq.matches || !document.documentElement.classList.contains('motion')) return;
    var sh = getSheet(); if (!sh) return;
    ['a', 'b', 'c'].forEach(function (k) {
      var row = document.querySelector('.car-row-' + k); if (!row) return;
      var shift = Math.round(row.scrollWidth / 2); if (!shift) return;
      try {
        if (rules[k] != null) { for (var i = sh.cssRules.length - 1; i >= 0; i--) if (sh.cssRules[i].name === 'sfCar-' + k) sh.deleteRule(i); }
        rules[k] = sh.insertRule('@keyframes sfCar-' + k + ' { from { transform: translate3d(0,0,0); } to { transform: translate3d(-' + shift + 'px,0,0); } }', sh.cssRules.length);
      } catch (e) {}
    });
  }
  var t; function later() { clearTimeout(t); t = setTimeout(setup, 250); }
  if (document.readyState === 'complete') setup(); else addEventListener('load', setup);
  addEventListener('resize', later);
})();

/* The Vault's car pictures slide in sideways, so waiting for each one to reach the screen makes them pop in late.
   They are fetched together, in the background, at the visitor's first scroll: several screens before The Vault,
   but not on the opening screen, so the hero loads with nothing competing and a quick look costs no extra data. */
(function () {
  var done = false;
  function go() {
    if (done) return; done = true;
    removeEventListener('scroll', go); removeEventListener('touchstart', go); removeEventListener('keydown', go);
    document.querySelectorAll('img[data-early]').forEach(function (im) { im.loading = 'eager'; });
  }
  if (scrollY > 0) go();
  addEventListener('scroll', go, { passive: true }); addEventListener('touchstart', go, { passive: true }); addEventListener('keydown', go);
})();