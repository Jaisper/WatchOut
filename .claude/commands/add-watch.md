---
description: Tilføj et nyt ur til samlingen (data, billede, side) og verificér
argument-hint: <brand model, år, kaliber, type, rating – og/eller sti til foto>
---
Tilføj et nyt ur til Watch Out ud fra: $ARGUMENTS

1. Læs `specs/001-wordpress-migration/data-model.md`.
2. Billeder: for hver fil, kør `python scripts/add_photo.py <fil>` og brug den returnerede `media/…`-sti.
3. Tilføj en post i `content/collection.yaml` (behold alfabetisk orden efter brand, så efter år).
   `id` = slug af brand + model. `year_sort` = første årstal (årti for "1960's"). Spørg om rating, hvis den mangler – gæt ikke.
4. Hvis der er tekst, specifikationer eller flere billeder: opret `content/pages/<id>.md` med `kind: watch`,
   `specs`, `images`, evt. `links`, og sæt `page: <id>` i samlingen.
5. Opfind ikke fakta. Ukendte felter forbliver tomme; nævn dem i svaret.
6. Kør `python -m watchout validate` og `pytest -q`. Ret fejl.
7. Commit med en dansk besked: "Nyt ur: <brand> <model>".
