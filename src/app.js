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
    if (!seen) setTimeout(function () {
      var r = document.getElementById('collect').getBoundingClientRect();
      var onForm = r.top < innerHeight * .8 && r.bottom > innerHeight * .2;
      if (joined || onForm || document.querySelector('dialog[open]')) return;
      try { sessionStorage.setItem('sf-popup', '1'); } catch (e) {}
      dlg.showModal();
    }, 5000);
    dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
    // Any [data-popup] link (the header call to action) opens the pop-up. Without JavaScript it just goes to the form.
    Array.prototype.forEach.call(document.querySelectorAll('[data-popup]'), function (a) { a.addEventListener('click', function (e) { e.preventDefault(); try { sessionStorage.setItem('sf-popup', '1'); } catch (x) {} dlg.showModal(); }); });
    pf.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var email = pf.elements.email.value.trim(), ok = true;
      setErr('pop-email', EMAIL.test(email) ? '' : 'That email address does not look right.'); if (!EMAIL.test(email)) ok = false;
      setErr('pop-consent', pf.elements.consent.checked ? '' : 'Please tick the box so we are allowed to contact you.'); if (!pf.elements.consent.checked) ok = false;
      if (!ok) return;
      say(ps, 'Sending.');
      send({ type: 'waitlist', email: email, website: pf.elements.website.value }).then(function (j) {
        if (j && j.ok) {
          joined = true; say(ps, ''); pf.hidden = true;
          document.getElementById('pop-h').textContent = 'THANK YOU.';
          document.getElementById('pop-text').textContent = 'We have your request. We will be in touch personally.';
        } else say(ps, (j && j.error) || 'Something went wrong. Please try again.');
      });
    });
  }
})();