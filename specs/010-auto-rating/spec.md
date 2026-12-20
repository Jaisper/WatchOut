# 010 – Automatisk Claude-rating af nye ure

## Baggrund
Når samleren opretter et ur på sitet (specs/004), har det ingen Claude-rating (specs/007), før nogen beder Claude om det.
Den 2026-12-20 stoppede det også udgivelsen (rettet: et ur må mangle rating). Samleren vil have, at nye ure
automatisk får en rating.

## Krav
- R1 Når `content/collection.yaml` ændres på `main`, finder GitHub Actions-workflowet `claude-rating.yml` ure uden rating.
  Er der ingen, stopper jobbet straks.
- R2 Claude Code kører `/rate-watch` med samme metode som specs/007: H/S/K 0–10, stand fra fotoet, kalibrering mod
  sammenlignelige ure, kvalitetsgulve og familie-regler. Noten er 1–2 linjer på engelsk. Ingen opfundne fakta.
- R3 Posten får `review: auto` (sitet viser "Automatic first rating"). Rang og score beregnes deterministisk af
  `python -m watchout rerank`, ikke af modellen. Ved samme score beholder eksisterende ure deres plads.
- R4 Sikkerhed som specs/009 R6: agenten får kun Read/Edit/Glob/Grep, ingen shell og ingen git-credentials. Jobbet
  afviser ændringer uden for `content/claude-rating.yaml`, validerer og tester før commit og committer selv
  ("Claude-rating: <id> (automatisk)"). Derefter startes `pages.yml`.
- R5 Mangler secret (`CLAUDE_CODE_OAUTH_TOKEN` eller `ANTHROPIC_API_KEY`), giver jobbet en advarsel, ikke en fejl.
  Uret står på sitet uden rating.
- R6 En automatisk rating er en første vurdering. Samleren kan bede Claude om en grundigere vurdering, som så sætter
  `review: individual`.

## Ikke med
- Ny vurdering, når et eksisterende ur redigeres.
