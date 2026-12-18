# StackPilot

An AI tool navigator that plans, vets and learns. Free to build, host and distribute.

Describe what you want to build. StackPilot plans the steps, picks tools for each step within your budget and skill level, and shows a data-safety trust score based on each tool's public policy.

**Status:** Stage 0 (app shell). See the roadmap in the app.

## Run locally
```
python -m http.server 8000
```
Open http://localhost:8000

## Releasing a change
1. Edit files, then bump `VERSION` in `sw.js`.
2. Commit and push to `main`. GitHub Pages redeploys. Installed apps show "New version available" on next open.

## Structure
`index.html`, `css/`, `js/` (engine modules), `data/` (tools.json, flows.json), `sw.js`, `manifest.json`, `android/` (Capacitor, Stage 10), `.github/workflows/`.
