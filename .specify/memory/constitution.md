# Watch Out – Constitution

Gælder al specifikation, planlægning og implementering i dette repo.

## Kerneprincipper

### I. Indhold som data
Samlingen (`content/collection.yaml`), ur-sider og artikler (`content/pages/*.md`), links
(`content/resources.yaml`) og site-tekster (`content/site.yaml`) er sandheden. Ingen indhold i
JavaScript eller Python. Et nyt ur tilføjes ved at redigere data – aldrig kode.

### II. Samlerens stemme bevares
Tekster, ratings og noter er samlerens egne. Migrering og redigering må rette formatering, men
ikke omskrive indhold, rette ratings eller opfinde fakta (fx manglende modelnavn eller årstal).
Ukendt forbliver tomt.

### III. Valideret før publicering
Alt indhold valideres (`watchout validate`) mod skemaet i `specs/001-wordpress-migration/data-model.md`.
Et ugyldigt build publiceres ikke. Hver regel i validatoren har en test, og validatoren testes for, at
den faktisk fanger fejl.

### IV. Statisk, hurtigt, uden afhængigheder i browseren
Sitet er statiske filer på GitHub Pages: vanilla JS (ES-moduler), én CSS-fil, ingen bundler, ingen
tredjeparts-scripts. Undtagelse (1.1.0): "Add a watch" (`#/add`) kalder api.github.com direkte fra
ejerens egen browser for at committe nyt indhold – der er ingen server. Udvidelse (1.2.0): samme vej må starte
repoets egne GitHub Actions-workflows (`workflow_dispatch`, fx DBA-jagten i specs/009) og læse deres status. Billeder leveres som nedskalerede originaler (≤1400 px) og WebP-thumbnails.

### V. Privatliv og sikkerhed
Ingen tracking, cookies eller analytics. Ejerens GitHub-token (fine-grained, kun dette repo, Contents og evt. Actions)
gemmes kun i browserens localStorage på ejerens enhed og sendes kun til api.github.com. Billeder
skaleres i browseren, før de uploades, så EXIF/GPS aldrig når repoet. YouTube indlæses først ved klik (youtube-nocookie). Al tekst
escapes i frontend via `html```; kun HTML renderet af vores eget build fra repoets Markdown indsættes
rå. Eksterne links åbnes med `rel="noopener"`. Nøgler til tredjeparts-API'er (fx Claude) findes kun som GitHub
Actions-secrets og når aldrig browseren.

### VI. Tilgængelighed og kvalitet i UX
Tastaturnavigation (⌘K/Ctrl K, `/`, ←/→, Esc), synligt fokus, `prefers-reduced-motion`,
lys/mørk tilstand og responsivt layout ned til 360 px. UX-mønstre følger AI-Governance-løsningens
komponentsprog (topbar, KPI'er, filterchips, kort, tabeller, overlays).

### VII. Deterministisk build
Samme indhold giver samme output (testes). Links mellem sider er relative Markdown-links
(`slug.md`, `../../media/...`), så indholdet også kan læses direkte på GitHub.

## Rammer
- Sprog: sitet er på engelsk (som det oprindelige site); specs, CLAUDE.md og commit-beskeder på dansk;
  kode og identifikatorer på engelsk.
- Python ≥ 3.10, få afhængigheder (PyYAML, Markdown, Pillow; BeautifulSoup/markdownify kun til import).
- Hosting: GitHub Pages via GitHub Actions. Ingen server.

## Governance
Constitution går forud for øvrige konventioner. Ændringer kræver begrundelse i PR og versionsbump.

**Version**: 1.2.0 | **Ratified**: 2026-12-13 | **Last Amended**: 2026-12-16 (specs/009: DBA-jagt fra sitet)
