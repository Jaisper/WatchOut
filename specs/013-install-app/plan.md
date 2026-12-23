# Plan – 013

- `site/sw.js` (ny): GET på egen origin → fetch; ok svar lægges i cache `wo-v1`; ved netfejl → cache.
- `site/app.js`: registrér `sw.js`; fang `beforeinstallprompt`; `data-action="install"` → `prompt()` eller vejledning.
- `site/index.html`: Apple-meta + footer-knap. Hero-knap i `renderCollection`.
- `site/manifest.webmanifest`: `id`, `lang`, `purpose: any`.
- `src/watchout/build.py`: kopiér `sw.js`.

## Constitution Check
- Statisk site uden bundler/tredjepart: ✔ (egen lille service worker).
- Indhold urørt: ✔
