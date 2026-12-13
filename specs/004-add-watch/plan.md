# Plan – 004 Tilføj ur

- `site/add.js` (nyt ES-modul, indlæses kun på `#/add`): formular, kladde, billedskalering (canvas),
  YAML/Markdown-generering, GitHub Git Data API (ref → blobs → tree → commit → ref), poll til live.
  Får app.js' hjælpere ind som parameter, så der ikke opstår to modul-instanser.
- `site/app.js`: rute `add`, "+ Add watch" i samlingens værktøjslinje når enheden er forbundet,
  palette-punkt og footer-link.
- `site/app.css`: formular-komponenter (felter, dropzone, rating-valg, preview, trin).
- `content/site.yaml`: `repo: Jaisper/WatchOut` (hvilket repo der skrives til).
- `build.py`: kopiér `add.js` og medtag den i build-versionen.
- Constitution 1.1.0: IV/V præciseres – eneste eksterne kald er api.github.com fra ejerens egen browser
  på `#/add`, med et token der aldrig forlader enheden.

## Constitution Check
- I Indhold som data ✔ – siden skriver de samme YAML/Markdown-filer; ingen indhold i kode.
- II Samlerens stemme ✔ – kun det indtastede gemmes; tomme felter udelades.
- III Valideret ✔ – klientvalidering spejler validatoren; CI validerer igen, og et ugyldigt build publiceres ikke.
- IV/V ✔ (efter 1.1.0) – ingen tredjeparts-scripts; token kun lokalt; GPS fjernes fra billeder.
- VI ✔ – labels, tastatur, mobil først.
