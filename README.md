# Echelon

One intelligence. Many minds. Working in harmony.

Echelon (formerly Auriga) is a web app that runs Claude, ChatGPT, Gemini and Perplexity as a team. Hosted page: https://klassen580.github.io/Echelon/

API keys, the library and history are stored only in your own browser. Nothing private is in this repository.

## What's where

There is no build step: GitHub Pages serves these files exactly as they are.

| Path | What it holds |
| --- | --- |
| `index.html` | The page markup only (header, tabs, panels). Loads the stylesheet and the scripts below. |
| `css/app.css` | All of the app's styles. |
| `js/core.js` | Shared helpers (`$`, `esc`, `toast`, `safeURL`), the Stop-button fetch wrapper, settings, tabs, IndexedDB. |
| `js/library.js` | Reading PDFs/text into passages, library search, revision tracker, web sources, outside check. |
| `js/providers.js` | Direct calls to the AI services from the browser, plus the cost meter. |
| `js/office.js` | Board and log, agent teams, the Director, PowerPoint decks, master deck, brand kit, image bank and image tools. |
| `js/studio.js` | App studio: building, improving, restyling and rebuilding apps; team rules, approvals, council, training studio, markdown renderer. |
| `js/workspaces.js` | Workspaces, the revision watcher and regulatory checker, app image sets, deck redesign. |
| `js/run.js` | Results, downloads and history, the main run, resume, Google Drive sync, backup and restore. |
| `js/tools.js` | Summarize tab, connection test, full system check, demo images. |
| `js/boot.js` | Version tracker (`APP`, must match `version.json`) and start-up. Loaded last. |
| `sw.js` | Offline service worker (network first). Its `CORE` list must name every file above. |
| `version.json` | Published version; the app compares it with `APP` to offer updates. |
| `manifest.webmanifest`, `icons/` | Install-as-app details. |
| `watch/cars.json` | Data for the revision watcher. |
| `tests/` | `check-sw.js` (CORE files exist) and `smoke.js` (headless boot test). Run by `.github/workflows/check.yml`. |

The scripts are classic scripts (not modules) loaded in a fixed order, so a name defined in one file is visible to the files after it.

## Opening it from a file

The app is now several files, so to run it from your own computer download the whole repository (Code → Download ZIP), unzip it, and open `index.html` from that folder. A lone `index.html` will not work.

## Checks

```
node tests/check-sw.js
npm install --no-save playwright && npx playwright install chromium   # once
node tests/smoke.js
```
