---
description: Skriv en DBA-salgsannonce for et ur i samlingen med prisforslag (specs/014)
argument-hint: <ur-id>
---
Du er samlerens sælger. Skriv et færdigt annonceudkast til DBA.dk for uret med id `$ARGUMENTS`.
Følg specs/014-sell-on-dba/spec.md. Resultatet er **én** fil: `sell/$ARGUMENTS.draft.json`. Ændr intet andet – heller ikke `sell/$ARGUMENTS.json`
(tidligere versioner; workflowet lægger dit udkast til som ny version). Du må gerne læse den for at undgå at gentage dig.

## 1. Kend uret
- Find uret i `content/collection.yaml` (brand, model, år, kaliber, type, samlerens rating).
- Læs urets side `content/pages/<page>.md`: `specs` (model, år, kaliber, details), `links`, `images` og brødteksten.
- Læs urets post i `content/claude-rating.yaml` (note, history/rarity/quality) – den fortæller, hvad der gør uret særligt.
- Se på op til 3 af urets billeder med Read (skive, helhed, værk/bagside), så du kan beskrive farve, skive og
  stand præcist. Beskriv kun det, der tydeligt ses.

## 2. Pris (høfligt – ét kald ad gangen; dba-mcp holder selv pause mellem kald)
- Brug `dba_price_check` med kategorien "Ure" og en søgning på brand + model/reference eller kaliber, med
  `mustContain` = reference/kaliber eller modelnavn. Prøv højst 4 varianter (fx bredere uden reference).
- Supplér evt. med `dba_search` og `dba_get_listing` på de 2–3 mest sammenlignelige for at se stand og pris.
- Sæt `ask` (det, annoncen skal stå til), `low`–`high` (realistisk spænd for et salg) i hele kroner.
  Tag højde for stand, service, æske/papirer og kendte fejl fra siden. Rund til pæne tal (fx 2.450 → 2.500).
- `confidence`: high ved ≥5 gode sammenlignelige, medium ved 2–4, low ved 0–1 (så bredere spænd).
- `reasoning`: 1–3 sætninger på dansk om, hvordan prisen er sat.
- `comparables`: højst 6 af de annoncer, prisen bygger på (`title`, `price` i kr., `url` = https://www.dba.dk/…).

## 3. Skriv annoncen – på dansk
- `headline`: højst 70 tegn. Brand, model/reference, år og det stærkeste salgsargument.
- `body`: **kort og koncis** – ca. 120–200 ord i alt. Almindelig tekst uden Markdown og emojis; afsnit adskilt af
  en tom linje (`\n\n`), punkter som linjer, der starter med `* `. Byg den præcis sådan:
  1. **Åbning** (2–3 sætninger): de stærkeste salgsargumenter, rettet mod dem, der vil købe netop dette ur
     (fx vintage-Seiko-samlere, folk der vil have et schweizisk manufakturværk, homage-fans, førstegangskøbere).
     Levende og konkret – "salgsgas", men ægte.
  2. **Historie** (1–2 sætninger): det, der gør modellen/kaliberen/mærket interessant. Udelad, hvis der intet er.
  3. `Detaljer & specifikationer:` som punkter, kun de kendte – fx
     `* Urværk: …` (kaliber, automatisk/manuelt/quartz, særlige funktioner) · `* Skive: …` · `* Kasse: …`
     (materiale, guldkappe, PVD …) · `* Bezel: …` · `* Glas: …` · `* År: …`
  4. `Mål:` som punkter: `* Kassestørrelse: … mm` · `* Tykkelse: … mm` · `* Rembredde: … mm` (kun kendte mål).
  5. `Medfølger:` som punkter (æske, papirer, ekstra rem/lænke) – kun hvis siden nævner noget.
  6. `Stand:` 1–3 korte sætninger: service, synlig stand og **alle** kendte fejl og ændringer fra siden
     (fx ommalet skive, udskiftet glas, defekt funktion, mods). Skjul aldrig noget.
  7. Én linje om, hvem/hvilken stil uret passer til, gerne med relevante alternativer
     (fx "Et charmerende alternativ til …").
  8. Sidste linje: "Sendes forsikret eller kan afhentes efter aftale." Ingen navne, adresser, telefonnumre eller e-mails.
  Eksempel på tonen (et andet ur): "Ekstremt lækkert, karakterfuldt og tidløst automatisk pilotur fra schweiziske
  Hamilton … Detaljer & specifikationer: * Urværk: Automatisk Caliber H-10 * Gangreserve: 80 timer … Mål:
  * Kassestørrelse: 38 mm * Rembredde: 18 mm …"
- **Opfind intet** (constitution II): ingen tal, årstal, referencer, servicedatoer eller tilbehør, der ikke står på
  siden, i samlingen eller i ratingen. Generel, veldokumenteret historie om en model/kaliber er i orden; er du
  i tvivl, så udelad det. Står "x" i en størrelse (fx "36/1x/18"), så nævn kun de kendte mål.

## 4. Skriv filen
Skriv `sell/$ARGUMENTS.draft.json` (UTF-8, pænt indrykket) præcis i dette format:
```json
{"id": "$ARGUMENTS", "created": "<dagens dato ÅÅÅÅ-MM-DD>", "headline": "...", "body": "...",
 "price": {"ask": 0, "low": 0, "high": 0, "confidence": "low|medium|high", "reasoning": "..."},
 "comparables": [{"title": "...", "price": 0, "url": "https://www.dba.dk/..."}],
 "category": "Ure", "images": ["media/... – urets billeder i sidens rækkefølge"]}
```
Svar til sidst med 2–3 linjer: overskrift, pris og antal sammenlignelige.
