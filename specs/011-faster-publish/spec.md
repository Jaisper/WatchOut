# 011 – Hurtigere udgivelse af indholdsændringer

## Baggrund
Et nyt eller rettet ur fra sitet tog cirka 2 minutter at udgive. Heraf brugte pytest 60 sekunder og thumbnails cirka 15.

## Krav
- R1 `pages.yml` springer pytest over, når pushet kun ændrer `content/`, `media/` eller `hunt/`. Det afgøres ud fra alle
  commits i pushet. `watchout validate` kører altid, så datafejl stoppes stadig. Ved kodeændringer kører alle tests som før.
- R2 Thumbnails genbruges mellem kørsler (actions/cache). Gyldigheden afgøres af sha1 af originalen i
  `media/thumbs/.manifest.json`, ikke af mtime, som altid er ny efter et checkout.
- R3 Sitet siger "usually about a minute".
