# Plan – 005 Redigér ur

- `site/add.js` bliver fælles editor: `renderAdd` og `renderEdit(slug)`; statusvalg (samling/arkiv),
  sidens egne felter, YAML-emitter i PyYAML-stil, `replaceEntry`/`removeEntry`/`insertEntry` på tekst,
  sletning af ubrugte billeder og konfliktcheck mod den aktuelle fil på GitHub. "Live" = ny build-version.
- `site/app.js`: rute `#/edit/<slug>`, "✎ Edit" på ur- og arkivsider for forbundne enheder.
- `build.py`: `md` (rå Markdown) i `data/pages/<slug>.json`; `shared_media` i `index.json`.

## Constitution Check
- I ✔ data i samme filer. II ✔ intet omskrives automatisk; noter flyttes ordret ved arkivering.
- III ✔ CI validerer hvert commit; røgtest anvender editorens commits på en kopi og kører `validate`.
- IV/V ✔ som 004 (1.1.0). VI ✔ samme komponenter, tastatur og mobil.
