# 013 – Installér som app (som Festival)

## Baggrund
Samleren vil kunne gemme Watch Out som app på hjemmeskærmen, ligesom Festival-sitet. Watch Out havde et manifest,
men ingen knap, ingen service worker og ingen Apple-tags. Derfor tilbød Android sjældent installation, og
brugeren skulle selv finde menupunktet.

## Brugerhistorier
1. På Android/Chrome/Edge kan jeg trykke **Install app** på forsiden og få browserens egen installationsdialog.
2. På iPhone/iPad viser samme knap vejen: Del → "Føj til hjemmeskærm".
3. Når sitet allerede kører som app, vises knappen ikke.
4. Appen åbner i fuld skærm med Watch Out-navn og -ikon og viser altid seneste version (ingen gammel cache).

## Krav
- Knap i forsidens hero og i footeren; skjult i standalone-tilstand.
- `sw.js`: netværk først, cache kun som reserve uden net. Må aldrig levere en forældet side, når der er net,
  så auto-opdateringen virker uændret. `?live=`-tjekket går altid til nettet.
- Apple-meta: `apple-mobile-web-app-capable`, `-title`, `-status-bar-style`.
- Manifest med `id` og `lang`.
- Ingen tredjeparts-scripts (constitution IV–V).
