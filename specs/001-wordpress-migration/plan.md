# Plan – 001 Migrering fra WordPress

## Teknisk tilgang
- Kilde: WordPress REST API (`/wp-json/wp/v2/pages` og `/media`, 100 pr. side). Et plugin skriver
  fejlsøgningsoutput foran JSON'en på første side; importeren skærer det væk.
- `scripts/import_wordpress.py` (BeautifulSoup + markdownify + Pillow) er idempotent og cacher API-svar i
  `.cache/wp/` (gitignored). Den overskriver `content/pages/`, `collection.yaml` og `resources.yaml`;
  `site.yaml` skrives kun, hvis den ikke findes (redigeres i hånden).
- Medier: URL'er i alle størrelser (`-768x1024`, `-scaled`, `-e123…`) slås op i mediebiblioteket og hentes
  som original, nedskaleret til ≤1400 px, JPEG q80. Fallback til den refererede URL.

## Constitution Check
- I Indhold som data ✔ – alt indhold ender i `content/`.
- II Samlerens stemme ✔ – tekst konverteres 1:1; manglende modelnavn forbliver tomt.
- III Valideret ✔ – `content.validate()` + tests.
- VII Relative links ✔ – indhold kan læses på GitHub.

## Risici
- Repoets størrelse (~100 MB, heraf ~45 MB PDF'er). Acceptabelt for GitHub (<1 GB, alle filer <50 MB).
  Kan flyttes til Git LFS senere uden at ændre indholdsformatet.
- Efter migreringen er `content/` sandheden: genkørsel af importen overskriver manuelle rettelser i sider
  og samling. Importen bør derfor ikke køres efter første manuelle redigering (se tasks T-09).
