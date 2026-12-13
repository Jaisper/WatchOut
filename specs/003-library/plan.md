# Plan – 003 Library

- Indhold: nye `content/documents.yaml` og `content/redirects.yaml`; serienumre samles i
  `serial-numbers.md`; `other-links.md` omdøbes til `how-a-mechanical-watch-works.md`;
  `the-amazing-accutron`, `how-a-tuning-fork-watch-work`, PDF-indpakninger, Tissot/Omega/Zenith-serienumre
  og `seiko-tree` (kun en iframe – findes under Interactive) slettes og omdirigeres.
- `content.py`: indlæs og validér dokumenter og redirects; `section` udgår; `X.md`-links må pege på en redirect.
- `build.py`: `index.json` får `documents` (med filstørrelse og bagudlinks), `videos` og `redirects`.
- `app.js`: `renderLibrary(tab)`, `#/library/documents/<id>` fremhæver dokumentet, redirects i router,
  palette søger også i dokumenter og videoer.

## Constitution Check
- I Indhold som data ✔ – dokumenter og redirects er YAML; videoer afledes af indholdet.
- II Samlerens stemme ✔ – tekster flyttes ordret; ingen opfundne forfattere.
- III Valideret ✔ – nye regler med tests.
