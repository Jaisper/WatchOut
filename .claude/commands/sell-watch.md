---
description: Skriv en DBA-salgsannonce for et ur i samlingen med prisforslag (specs/014)
argument-hint: <ur-id>
---
Du er samlerens sælger. Skriv et færdigt annonceudkast til DBA.dk for uret med id `$ARGUMENTS`.
Følg specs/014-sell-on-dba/spec.md. Resultatet er **én** fil: `sell/$ARGUMENTS.json`. Ændr intet andet.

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
- `body`: 150–300 ord, afsnit adskilt af en tom linje (`\n\n`), almindelig tekst (ingen Markdown, ingen emojis):
  1. Åbning med det, der gør netop dette ur attraktivt (salgsgas – men ægte).
  2. Lidt historie om modellen/kaliberen/mærket – kort og konkret.
  3. Detaljer: kaliber og funktion, størrelse (mm), materiale, år, service, æske/papirer – det, der står på siden.
  4. Stand og ærlige forbehold: **alle** kendte fejl og ændringer fra siden (fx ommalet skive, udskiftet glas,
     defekt funktion, mods) skal med. Skjul aldrig noget.
  5. Afslutning: "Sendes forsikret eller kan afhentes efter aftale." Ingen navne, adresser, telefonnumre eller e-mails.
- **Opfind intet** (constitution II): ingen tal, årstal, referencer, servicedatoer eller tilbehør, der ikke står på
  siden, i samlingen eller i ratingen. Generel, veldokumenteret historie om en model/kaliber er i orden; er du
  i tvivl, så udelad det. Står "x" i en størrelse (fx "36/1x/18"), så nævn kun de kendte mål.

## 4. Skriv filen
Skriv `sell/$ARGUMENTS.json` (UTF-8, pænt indrykket) præcis i dette format:
```json
{"id": "$ARGUMENTS", "created": "<dagens dato ÅÅÅÅ-MM-DD>", "headline": "...", "body": "...",
 "price": {"ask": 0, "low": 0, "high": 0, "confidence": "low|medium|high", "reasoning": "..."},
 "comparables": [{"title": "...", "price": 0, "url": "https://www.dba.dk/..."}],
 "category": "Ure", "images": ["media/... – urets billeder i sidens rækkefølge"]}
```
Svar til sidst med 2–3 linjer: overskrift, pris og antal sammenlignelige.
