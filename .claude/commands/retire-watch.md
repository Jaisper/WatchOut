---
description: Flyt et ur fra samlingen til Arkivet (solgt, byttet, givet væk)
argument-hint: <id eller brand/model> [årsag]
---
Flyt uret $ARGUMENTS fra samlingen til Arkivet.

1. Find posten i `content/collection.yaml` (spørg, hvis flere matcher).
2. Hvis uret ikke har en side, så opret `content/pages/<id>.md` (`kind: watch`) ud fra postens data og billede,
   så det ikke forsvinder fra sitet.
3. Tilføj evt. årsag/dato som en linje i sidens `specs.details`, hvis brugeren har givet den.
4. Fjern posten fra `collection.yaml`. Siden vises nu automatisk i Arkivet.
5. Kør `python -m watchout validate` og `pytest -q`, og commit: "Arkiveret: <brand> <model>".
