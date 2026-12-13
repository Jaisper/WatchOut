# Spec 004 – Tilføj ur fra sitet

## Problem
På WordPress kunne samleren tilføje et nyt ur i browseren: billede, stamdata og fri tekst. I den
statiske udgave kræver det i dag Claude Code (`/add-watch`) eller manuel redigering af YAML. Det skal
igen være nemt – også fra mobilen, lige efter at uret er fotograferet.

## Brugerhistorier
1. Som samler vil jeg åbne "Add a watch", tage/vælge et eller flere billeder, udfylde mærke, model, år,
   kaliber, type, rating, korte noter, detaljer, links og en fri tekst – og trykke Publish.
2. Jeg vil se et live-preview af kortet, som det kommer til at se ud i samlingen, og en tjekliste over
   manglende felter, før jeg publicerer.
3. Jeg vil kunne lukke siden uden at miste det, jeg har skrevet (kladde gemmes lokalt).
4. Efter Publish vil jeg se, hvornår uret er live, og kunne åbne det eller tilføje det næste.
5. Første gang forbinder jeg enheden til GitHub med en guide; andre besøgende kan ikke publicere.

## Krav
- R1 Ingen server: siden skriver direkte til repoet via GitHub API med et fine-grained token
  (kun dette repo, Contents: read/write), gemt i browserens localStorage på ejerens enhed.
- R2 Ét atomisk commit pr. ur: billeder i `media/ÅÅÅÅ/MM/<id>-N.jpg`, `content/pages/<id>.md` og en
  post i `content/collection.yaml` (indsat i alfabetisk orden efter brand og år).
- R3 Billeder skaleres i browseren til ≤1400 px JPEG q0.8; EXIF/GPS fjernes (constitution IV–V).
- R4 Samme regler som validatoren: påkrævet brand, år, kaliber, type, rating og mindst ét billede;
  type og rating fra de kendte lister; links skal være http(s). Intet opfindes – tomme felter udelades.
- R5 `id` = slug af brand + model, unikt i forhold til ure, sider og redirects.
- R6 Status efter publish: commit → build → live (poll af `data/index.json`), med link til GitHub Actions
  hvis det tager for lang tid.
- R7 Tilgængelig: labels på alle felter, tastatur, mobil (≥360 px), lys/mørk.

## Ikke i scope
Redigering og "sælg/arkivér" af eksisterende ure (senere; `/retire-watch` findes).
