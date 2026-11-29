/**
 * Speedformer: allocation form receiver. Paste into a Google Apps Script project (see README).
 * Runs as YOU. Writes one row per request to your Google Sheet and emails the person a confirmation.
 * Nothing secret is in the website; it only knows this script's public web-app URL.
 */

// ---- Settings: change these ----
var SHEET_ID = '';   // optional. Leave empty to only send emails. Add a Google Sheet's ID here later to also keep a list.
var SHEET_TAB = 'Allocation requests';
var BRAND = 'Speedformer';
var SITE_URL = '';             // e.g. https://yourdomain.com. Leave empty until the domain is decided.
var INSTAGRAM_URL = '';        // optional. Leave empty to leave it out of the email.
var REPLY_TO = '';             // optional: an address people can reply to. Replies are how they withdraw.
var CONSENT_VERSION = '2026-11-29-v1';   // must match site.config.json
var SEND_EMAILS = true;
// ---------------------------------

var MIN_SUBMIT_MS = 3000;
var MAX_AGE_MS = 24 * 60 * 60 * 1000;
var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
var HEADERS = ['timestamp', 'name', 'email', 'country', 'consent text version', 'consent timestamp', 'referrer', 'utm_source', 'utm_medium', 'utm_campaign', 'record type', 'car suggestion'];

function clean_(v, max) {
  var s = (typeof v === 'string' ? v : '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, max);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;   // stop spreadsheet formulas
  return s;
}
function json_(obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); }

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    var body;
    try { body = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: 'Bad request.' }); }
    if (!body || typeof body !== 'object') return json_({ ok: false, error: 'Bad request.' });
    if (body.website) return json_({ ok: true });   // honeypot: pretend success, store nothing

    var fields = {};
    var type = body.type === 'waitlist' ? 'waitlist' : body.type === 'car-alert' ? 'car-alert' : 'allocation';   // pop-up and alerts are email only
    var name = clean_(body.name, 120), email = clean_(body.email, 200), country = clean_(body.country, 80);
    if (type === 'allocation' && name.length < 2) fields.name = 'Please give us your name.';
    if (!EMAIL_RE.test(email) || email.charAt(0) === "'") fields.email = 'That email address does not look right.';
    if (type === 'allocation' && !country) fields.country = 'Please choose a country.';
    if (body.consent !== true) fields.consent = 'Please tick the box so we are allowed to contact you.';
    if (body.consentVersion !== CONSENT_VERSION) return json_({ ok: false, error: 'This page is out of date. Please reload it and try again.' });

    var now = Date.now(), t = Number(body.t);
    if (!isFinite(t) || now - t > MAX_AGE_MS || t > now + 60000) return json_({ ok: false, error: 'Please reload the page and try again.' });
    if (now - t < MIN_SUBMIT_MS) return json_({ ok: false, error: 'Please try again in a moment.' });
    if (Object.keys(fields).length) return json_({ ok: false, error: 'Please check the form.', fields: fields });

    var iso = new Date(now).toISOString();
    var ss = null, already = false;
    if (SHEET_ID && SHEET_ID.indexOf('PASTE_') !== 0) {   // the sheet is optional: without it, you just get the emails
      ss = SpreadsheetApp.openById(SHEET_ID);
      var sheet = ss.getSheetByName(SHEET_TAB) || ss.insertSheet(SHEET_TAB);
      if (sheet.getLastRow() === 0) sheet.appendRow(HEADERS);
      if (sheet.getLastRow() > 1) {   // same email already on the sheet: keep the row, skip a second thank-you
        var emails = sheet.getRange(2, 3, sheet.getLastRow() - 1, 1).getValues();
        for (var i = 0; i < emails.length; i++) if (String(emails[i][0]).toLowerCase() === email.toLowerCase()) { already = true; break; }
      }
      sheet.appendRow([iso, name, email, country, CONSENT_VERSION, iso,
        clean_(body.referrer, 300), clean_(body.utm_source, 100), clean_(body.utm_medium, 100), clean_(body.utm_campaign, 100), type, clean_(body.car, 60)]);
    }

    try { notifyOwner_(type, name, email, country, clean_(body.car, 60), clean_(body.referrer, 300), [clean_(body.utm_source, 100), clean_(body.utm_medium, 100), clean_(body.utm_campaign, 100)], already, ss ? ss.getUrl() : '', iso); } catch (err) { console.error('owner email failed: ' + err); }
    if (SEND_EMAILS && !already) { try { sendThanks_(type, name, email); } catch (err) { console.error('email failed: ' + err); } }
    return json_({ ok: true });
  } catch (err) {
    console.error(err);
    return json_({ ok: false, error: 'We could not save that just now. Your details are still on the page. Please try again.' });
  } finally { try { lock.releaseLock(); } catch (x) {} }
}

// Tells YOU about every submission. The address is kept in the script's own settings (Project Settings, Script properties,
// name NOTIFY_EMAIL), not in this file, so it is never in the public code. Replying to that email replies to the customer.
function notifyOwner_(type, name, email, country, car, referrer, utm, already, sheetUrl, iso) {
  var to = PropertiesService.getScriptProperties().getProperty('NOTIFY_EMAIL');
  if (!to) return;
  var label = type === 'car-alert' ? 'New car alert request' : type === 'waitlist' ? 'Pop-up sign-up' : 'Allocation request';
  var lines = [label, '',
    'Email: ' + email,
    name ? 'Name: ' + name : '',
    country ? 'Country: ' + country : '',
    car ? 'Car they would like to see: ' + car : '',
    '',
    'Time: ' + iso,
    referrer ? 'Came from: ' + referrer : '',
    (utm[0] || utm[1] || utm[2]) ? 'Campaign: ' + utm.join(' / ') : '',
    already ? 'Note: this email address was already on the sheet.' : '',
    '',
    sheetUrl ? 'Sheet: ' + sheetUrl : ''
  ].filter(function (l, i, a) { return l !== '' || (a[i - 1] !== '' && i > 0); });
  MailApp.sendEmail({ to: to, subject: 'Speedformer: ' + label + ' (' + email + ')', body: lines.join('\n'), replyTo: email, name: BRAND + ' website' });
}
function doGet() { return json_({ ok: true, service: BRAND }); }

function esc_(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

// Voice: short, confident, no exclamation marks. States nothing we have not decided (no dates, prices or numbers).
function sendThanks_(type, name, email) {
  var first = name ? name.split(/\s+/)[0] : '';
  var lines = [
    first ? 'Thank you, ' + first + '.' : 'Thank you.',
    type === 'car-alert' ? 'We will tell you when a new form arrives.' : 'We have your request. We will be in touch personally.',
    'Perfect form. Yours alone.'
  ];
  var extra = [];
  if (INSTAGRAM_URL) extra.push('Instagram: ' + INSTAGRAM_URL);
  if (SITE_URL) extra.push('Website: ' + SITE_URL);
  var text = lines.join('\n\n') + (extra.length ? '\n\n' + extra.join('\n') : '') +
    '\n\nTo withdraw your request at any time, reply to this email.\n\n' + BRAND.toUpperCase() + '\nPURE SPEED. UNCUT.';
  var html = '<div style="font-family:Helvetica,Arial,sans-serif;max-width:560px;margin:0 auto;color:#111111;line-height:1.6">' +
    '<p style="font-size:14px;letter-spacing:.3em;margin:0 0 28px">' + esc_(BRAND.toUpperCase()) + '</p>' +
    lines.map(function (l, i) { return '<p style="' + (i === 2 ? 'font-size:20px;margin:28px 0' : 'margin:0 0 16px') + '">' + esc_(l) + '</p>'; }).join('') +
    (INSTAGRAM_URL ? '<p><a href="' + esc_(INSTAGRAM_URL) + '" style="color:#111111">Instagram</a></p>' : '') +
    '<p style="color:#555555;font-size:13px;margin-top:32px">To withdraw your request at any time, reply to this email.</p>' +
    '<p style="font-size:12px;letter-spacing:.3em;color:#111111;border-top:4px solid #FF5A1F;padding-top:16px;display:inline-block">PURE SPEED. UNCUT.</p></div>';
  var opts = { to: email, subject: type === 'car-alert' ? 'New forms, as they arrive' : 'Your allocation request', body: text, htmlBody: html, name: BRAND };
  if (REPLY_TO) opts.replyTo = REPLY_TO;
  MailApp.sendEmail(opts);
}
