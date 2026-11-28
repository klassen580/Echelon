# Echelon: notes for Claude

Static web app served by GitHub Pages straight from `main` (`.nojekyll`). **No build step, no bundler, no package.json for the site.** Users run it on phones; API keys live in their browser's localStorage.

## File map
- `index.html`: markup only. No inline app code except the tiny service-worker registration at the bottom.
- `css/app.css`: all styles.
- `js/*.js`: the app, as classic scripts in this exact order (set in `index.html`):
  1. `core.js` (helpers `$`, `esc`, `toast`, `safeURL`, fetch wrapper, settings `S`, tabs, IndexedDB `db`/`dbAll`/`dbPut`)
  2. `library.js` 3. `providers.js` (AI API calls, cost meter) 4. `office.js` 5. `studio.js` (app builder, `md()`, `gate()`)
  6. `workspaces.js` 7. `run.js` (results/history, the run, sync, backup) 8. `tools.js` 9. `boot.js` (version tracker `APP` + start-up calls; must stay last)
- `sw.js`, `version.json`, `manifest.webmanifest`, `icons/`, `watch/cars.json`, `tests/`, `.github/workflows/check.yml`.

## Rules
- **Classic scripts, shared global scope.** Top-level `const`/`let`/`function` in one file are visible to later files. Do not convert to modules or wrap a file in `{ }`/an IIFE. Code that runs at load time may only call functions from the same or earlier files; put new start-up calls in `boot.js`.
- **Generated-HTML templates inside the JS** (apps, quizzes, `SHIM`, probes) contain `<\/script>`, `<title>` etc. Leave those strings alone.
- **Service worker:** when you add, rename or remove any file the page loads, update `CORE` in `sw.js` **and bump `CACHE`** (`echelon-vN` → `echelon-vN+1`). Also bump `CACHE` for any release so old copies are cleared.
- **Versioning:** a release updates both `APP` in `js/boot.js` and `version.json` (same `version`/`build`). The smoke test fails if they differ.
- **Storage is user data.** Never rename or change the format of localStorage keys (`concordium.settings`, `concordium.spend`, `concordium.rules`, `concordium.folders`, `concordium.pick`, `concordium.ws.*`, `concordium.sync*`, …), the IndexedDB database `concordium` (version 4; stores `docs`, `refs`, `runs`, `active`, `images`, `spaces`), or the backup/workspace file formats. Add migrations instead.
- **Security:** anything from AI output, imported files (backups, workspaces, templates, apps), sync or the web goes through `esc()` before `innerHTML`; links through `safeURL()`. Generated apps only ever run in iframes with `sandbox` **without** `allow-same-origin` (see `sealedPage`, `#preview`, `qaRun`, `snapApp`); messages from those frames must be checked with `e.source === frame.contentWindow` and their data validated. Never put API keys in logs, error messages, exports or URLs we create.
- Do not send real requests to AI providers when testing; use Demo mode or the smoke test (it blocks all outside requests).

## Checks
```
node tests/check-sw.js          # every CORE file exists; every local script/style is cached
node tests/smoke.js             # needs playwright + Chromium; boots the app, clicks every tab, fails on any error
```
CI runs both on every push and pull request.
