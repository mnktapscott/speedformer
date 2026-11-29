# Speedformer website

One chaptered page. Plain HTML, CSS and a little JavaScript, assembled by `build.py` (Python 3, nothing to install). Free to host on GitHub Pages. Read `CLAUDE.md` and `brand/` first.

## Run it on your computer

```
python build.py --check          # builds ./dist and checks it
cd dist
python -m http.server 8801       # then open http://localhost:8801
```

## Where things live

| What | Where |
|---|---|
| Page copy and structure | `src/index.template.html` |
| Styling (uses the brand tokens) | `src/styles.css`, `tokens/` |
| Form behaviour | `src/app.js` |
| Scroll motion (switches off for reduced-motion visitors) | `src/motion.js` and the Motion section of `src/styles.css` |
| Master logos (never edit) | `assets/` |
| Self-hosted fonts (SIL Open Font Licence) | `fonts/` |
| Form receiver and thank-you email | `apps-script/Code.gs` |
| Settings (form URL, domain, consent wording) | `site.config.json` |

Placeholders such as `[XX]`, `[TOTAL]` and `[ALLOCATION TERMS]` are kept visible on purpose. Image slots are neutral panels until photography arrives.

## Go live on GitHub Pages (free)

1. Create a free GitHub account and a new repository.
2. Upload this folder's contents (not `dist/`). With no Git installed, use GitHub Desktop or the repository's **Add file > Upload files**.
3. **Settings > Pages > Build and deployment > Source: GitHub Actions.** The workflow in `.github/workflows/pages.yml` builds and publishes on every push to `main`. The site appears at `https://USERNAME.github.io/REPO/`. All links are relative, so it works at that address.
4. Later, with a domain: put it in `site.config.json` as `customDomain`, push, then in **Settings > Pages > Custom domain** enter it and add the DNS records GitHub lists.

## Make the form save to a Google Sheet and send the confirmation email

1. Create a Google Sheet. Copy the long ID from its address.
2. **Extensions > Apps Script.** Paste in `apps-script/Code.gs`. Set `SHEET_ID` at the top. Optional: `REPLY_TO`, `SITE_URL`, `INSTAGRAM_URL`.
   Then **Project settings (gear) > Script properties > Add**: name NOTIFY_EMAIL, value the address that should receive a message for every sign-up. It is kept here and not in the code, so it never appears in the public repository.
3. **Deploy > New deployment > Web app.** Execute as **Me**, access **Anyone**. Authorise. Copy the web-app URL.
4. Put the URL in `site.config.json` as `"formEndpoint"`. Push to GitHub.
5. Submit the form on the live site. Check the new row and the email (look in spam once).

Notes:
- Emails go from the Google account that owns the script (about 100 a day on a personal Gmail, about 1,500 on Workspace). After editing `Code.gs`, use **Deploy > Manage deployments > Edit > New version**.
- Keep `CONSENT_VERSION` in `Code.gs` equal to `consentVersion` in `site.config.json`.
- Until `formEndpoint` is set, the form validates and then says it is not connected. Nothing is sent.

## Before launch

- Fill the `[BRACKETED]` placeholders when the decisions are made (edition size, total, allocation terms).
- Confirm the meta description (marked [CONFIRM] in the brief).
- Legal review of `src/privacy.template.html` (a draft with its own placeholders).
- Add photography to the image slots.
