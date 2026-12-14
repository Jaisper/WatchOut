# 007 – Claudes rating

## Baggrund
Samlingen havde markeringerne "Gemini 75" / "OpenAI 75" (`top75`) fra WordPress-tiden. Samleren har fået Claude til
at rangere alle 164 ure ("Watchout – rating af 162 ure", Excel, dec. 2026) og ønsker, at den rating erstatter dem.

## Krav
- R1 `top75` fjernes fra data, validering, editor og visning.
- R2 `content/claude-rating.yaml` indeholder pr. ur de felter, der står i Excel-arket:
  - rang, score, historik, sjældenhed og kvalitet;
  - stand (foto), trend 2046, score 2046 og rang 2046;
  - kommentar.
  
  Tallene er ordrette. Kun kommentarerne er oversat til engelsk.
- R3 På ursiden vises en boks "Claude's rating" under samlerens egen rating. Den viser:
  - rang ("#3 of 164") og score /100;
  - søjler for History, Rarity og Quality (0–10);
  - kommentaren;
  - en fold-ud med metoden.
- R4 Oversigten kan sorteres på "Claude rating" (rang 1 først). Tabellen har en sorterbar Claude-kolonne
  (rang + score). Facetten "Claude" (All · Top 25 · Top 50 · Top 75) er ét valg ad gangen i sin egen linje og erstatter "AI Top 75".
- R5 Kort og tabel viser "Claude #N" i stedet for "Gemini 75"/"OpenAI 75".
- R6 Validering:
  - akserne er heltal 0–10;
  - rang er entydig;
  - score = (H×3,5 + S×2,5 + K×2)/0,8.
  
  Ukendte id'er er tilladt, så et ur kan flyttes til arkivet via sitet uden at bryde buildet.
- R7 Ure tilføjet senere (via sitet) har ingen Claude-rating. Så vises boksen ikke, og uret sorteres sidst.

## Ikke med (endnu)
Stand og 2046-trend gemmes, men vises ikke.
