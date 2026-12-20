---
description: Giv nye ure i samlingen en første Claude-rating (specs/010)
argument-hint: "[id …] (tom = alle ure uden rating)"
---
Giv en første Claude-rating til ure, der står i `content/collection.yaml` men mangler i `content/claude-rating.yaml`.
Ure: $ARGUMENTS (tom = alle ure uden rating – find dem ved at sammenligne id'erne i de to filer).

1. Læs `method` øverst i `content/claude-rating.yaml` og `specs/007-claude-rating/spec.md` (skala, kvalitetsgulve,
   familie-varianter, homage/mod). Læs kommentarerne øverst i filen: de er tidligere begrundede beslutninger.
2. For hvert ur: læs posten i `collection.yaml` (mærke, model, år, kaliber, type, noter), siden i
   `content/pages/<page>.md`, hvis den findes, og se på billederne (Read på `media/…`).
3. Kalibrér mod de eksisterende ratings: find 3–5 sammenlignelige ure i `claude-rating.yaml` (samme kaliber, familie,
   mærke eller æra), og placér det nye ur konsistent med dem. Samme værk giver som udgangspunkt samme kvalitet.
4. Sæt history, rarity, quality (heltal 0–10) og condition (fra fotoet, 0–10, tæller ikke med i scoren).
   Brug samlerens egne noter. Opfind aldrig fakta: hvis noget er usikkert, så vær forsigtig i tallene og sæt
   `confidence: low`.
5. Tilføj posten **sidst** i `watches` i `content/claude-rating.yaml` med præcis disse felter:
   `id`, `history`, `rarity`, `quality`, `condition`, `confidence` (high/medium/low), `review: auto` og
   `note` – 1–2 korte linjer på engelsk, der forklarer placeringen, i samme stil som de andre noter.
   Udelad `rank` og `score`: de beregnes bagefter af `python -m watchout rerank`.
6. Ret ikke andre ure, ikke andre filer og ikke samlerens ratings eller tekster.
7. Afslut med én linje pr. ur: id, H/R/Q og de sammenlignelige ure, du kalibrerede mod.
