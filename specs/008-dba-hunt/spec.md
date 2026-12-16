# 008 – DBA-jæger (agent)

## Baggrund
Samleren vil have en agent, der finder ure til salg på DBA.dk, som ville komme ind i top 50 af samlingen efter
Claudes rating (specs/007). Integrationen bygger på [thrugz/dba-mcp](https://github.com/thrugz/dba-mcp). Den aktivt
vedligeholdte udgave er [thrugz/dk-mcp](https://github.com/thrugz/dk-mcp), som har samme værktøjsnavne.

## Krav
- R1 Agenten startes af samleren med `/dba-hunt [fokus] [maks. pris]` i Claude Code, med DBA-MCP'en installeret.
  Den kører kun, når samleren beder om det: ingen baggrunds-polling eller planlagt scraping. DBA forbyder
  systematisk dataindsamling, og dba-mcp er bygget efter det.
- R2 Tærsklen er scoren for rang 50 i `content/claude-rating.yaml`. Den læses ved hver kørsel og hardcodes ikke,
  så den følger listen. Et fund skal score **over** tærsklen for at kunne fortrænge nr. 50.
- R3 Søgningerne ligger som data i `hunt/searches.yaml`. Det er en liste af søgninger med begrundelse, så samleren
  kan rette dem uden at ændre kommandoen. Desuden skannes de nyeste opslag i DBA's ur-kategori bredt, så agenten
  også fanger det uventede.
- R4 Kandidater vurderes med **samme metode** som Claudes rating: historik, sjældenhed og kvalitet (0–10),
  score = (H×3,5 + S×2,5 + K×2)/0,8. Hver akse forankres i 1–2 sammenlignelige ure i samlingen.
  Usikkerhed angives som `confidence` (high/medium/low).
- R5 Agenten opfinder ikke fakta. Kan den ikke se kaliber eller reference i annoncen eller på billederne, siger den
  det og sænker confidence. Mods, frankenwatches, redials og mismatch trækker kvaliteten ned (metodens egen regel).
- R6 Dubletter: har samlingen allerede samme reference eller kaliber, markeres fundet som "dublet". Sjældenhed
  giver ikke ekstra point for ure, samleren allerede ejer.
- R7 Pris: til hvert fund laves et `dba_price_check` med `mustContain`, så rapporten viser udbudsprisen over for
  median og spænd på DBA. Det er en indikation, ikke en værdiansættelse.
- R8 Rapporten ligger i chatten og i `hunt/reports/ÅÅÅÅ-MM-DD.md`, med fundene sorteret efter estimeret score.
  For hvert fund vises estimeret rang ("ville blive #N"), H/S/K, en kort begrundelse, pris over for median,
  røde flag og et link.
  Fund under tærsklen opsummeres kun på én linje hver.
- R9 Allerede sete opslag (id + pris) huskes i `hunt/seen.json` (committes fra specs/009). Næste kørsel fremhæver nye opslag
  og prisfald.
- R10 Agenten skriver aldrig til `content/`. Køber samleren et ur, bruges `/add-watch` som hidtil.
  Agenten kontakter aldrig sælgere. Et udkast til en besked er tilladt, men samleren sender den selv.

## Ikke med (endnu)
- Andre markedspladser (GulogGratis via dk-mcp, Chrono24, eBay).
- En visning af fundene på sitet.
