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
- R4 Oversigten kan sorteres på "Claude rating" (rang 1 først) – i sorteringsmenuen og med knappen
  "Claude: Sort by Claude rating" i filterlinjen (slår sorteringen til/fra). Tabellen har en sorterbar Claude-kolonne
  (rang + score). Top 25/50/75-filtre udgik efter samlerens ønske – én funktion er nok.
- R5 Kort og tabel viser "Claude #N" i stedet for "Gemini 75"/"OpenAI 75".
- R6 Validering:
  - akserne er heltal 0–10;
  - rang er entydig;
  - score = (H×3,5 + S×2,5 + K×2)/0,8.
  
  Ukendte id'er er tilladt, så et ur kan flyttes til arkivet via sitet uden at bryde buildet.
- R7 Ure tilføjet senere (via sitet) har ingen Claude-rating. Så vises boksen ikke, og uret sorteres sidst.

## Ikke med (endnu)
Stand og 2046-trend gemmes, men vises ikke.

## 2026-review
Samleren sendte "WatchOut AI Fuld Rangering 2026" – en reviewet liste:
- Top 50 er dybdegennemgået; de øvrige 114 har fået en første challenge.
- Kun historik, sjældenhed og kvalitet indgår i scoren. Trend 2046 udgik.

Ændringer på sitet:
- `claude-rating.yaml` bygger nu på reviewet.
- Claude har lagt tre egne justeringer ovenpå (står i filens hoved):
  - Silverwave historik 8;
  - Marinemaster SBDX001 historik 7;
  - Casio GA-2100 historik 3.
- Rangen er genberegnet ud fra scoren.
- Kommentarer, som reviewet ikke kunne dokumentere, er rettet eller fjernet. Eksempler:
  - "Seiko's first diver";
  - "World first";
  - Angelus' påstand er præciseret.
- Boksen viser reviewniveau og sikkerhed ("In-depth review · high confidence").

## Fuldt review 2026
Samleren sendte "WatchOut Fuld Grundigt Review 2026":
- Top 50 er beholdt fra dybdegennemgangen.
- De øvrige 114 har fået et individuelt desk-review, primært nedjusteringer af sjældenhed uden dokumentation.

Claude har revideret oven på reviewet (står i filens hoved):
- Silverwave H8 og Marinemaster H7 er fastholdt.
- Omega cal. 266 er sat til 4/3/6.
- Tissot Seastar 1957 får K6, som reviewets egen tekst anbefaler.
- Fungerende standardværker får et kvalitetsgulv, hvor reviewets tekst selv kalder K for lav:
  - NH34/35/36/38: 4;
  - ETA 2824 og Miyota 9015/90S5: 5;
  - ETA 2893-2: 6.
- DS-4-noten "last in-house" er fjernet.

Reviewniveauet hedder nu `deep` eller `individual`.

## Perplexity-review med begrundelser (2026-12-14)

40 ure havde individuelle begrundelser, 124 kun regelbaserede skabeloner.
Overtaget:
- Seiko R-100 6/6/7: kal. 1944 er et 36.000 vph hi-beat-værk i dameformat (1967). Det støttes af samlerens egen note.
  Perplexity foreslog 7/6/8; "verdens første" er ikke verificeret, derfor lidt lavere.
- Omega Constellation (C-shape, kal. 564) H8→7: ikke pie-pan-udgaven.

Afvist:
- Den generelle nedskrivning: den ændrer skalaen, ikke rækkefølgen.
- Skabelonbegrundelser, der modsiger tidligere begrundede valg (Cronos, Samurai, Bell-matic, 6309 tropical, kvalitetsgulve).
- Ejeroplysninger om stand og funktion. Stand indgår ikke i scoren.

## Korte begrundelser (2026-12-15)

Alle 164 ure har nu en note på 1–2 linjer, der forklarer placeringen (top 50 først, resten bagefter). Noterne bygger kun på kendte fakta og samlerens egne noter.

## Eksternt review – Astra (2026-12-20)

Overtaget:
- Familiehistorik giver ikke H10 til et senere eksemplar: Pogue (6139-6002) og Speedmaster (2015, kal. 1861) får H9.
- Lord Marvel 1976 får H8: et sent eksemplar af værket fra 1967.
- DS 1959 Pat. pending får S8: den tidligste variant.
- Omega f300 ændres fra 8/7/8 til 7/5/8. Den egen note sagde "made in large numbers", så S7 var inkonsistent.
- R-100 får H7, og Bell-matic-familien H6.
- Dokumenteret oplag tæller som sjældenhed: Archimede 87/90 får S7, Seals 35/100 S6.
- Vostok Amphibian ændres fra 4/2/3 til 5/2/4.
- Tropical får H4, og noten er rettet. Uret er en 37 mm Seiko 5 og ikke en Turtle-dykker. S6 for skiven er bevaret efter samlerens ønske.
- Samme værk 919-1 giver samme kvalitet: DS-3 og DS tonneau får K7 som Argonaut 285.
- Noten på DS 1964 er rettet til "the collector's first DS".

Afvist eller udskudt:
- Ny vægtning, så rækkefølgen forbliver sammenlignelig.
- Lighed mellem 45-7000 og 45-8000. Reviewet byggede på en side, der ikke findes; 45-7000 er introduktionsudgaven fra 1968.
- Seikomatic- og digital-revurderinger: kræver en egen analyse.
- Originalitet som ny parameter: afventer samlerens ønske.

## Ensretning inden for delsamlingerne (2026-12-21)

Samlerens ønske: Claude-ratings inden for de store delsamlinger (Omega, Tissot, Certina, Seiko) skal stå "snorlige".

Regler:
- Samme kaliber/familie giver samme kvalitet (K). Mods og ure med dokumenterede fejl er undtaget.
- Historik og sjældenhed afviger kun, når urets side giver en grund (reference, materiale, lanceringsår, variant).

Ændret:
- Omega 2497-3 (265) 6/5/8 og cal. 266 6/4/8 i stedet for #24 mod #117.
- Constellation 1011 S4.
- Tissot: Lisboa 1935 5/5/6, Seastar 1957 5/4/7 og Seastar Automatic S4. 782/781 K6.
- Certina: DS 1960 H6, DS-2 fra 1968 H5. 25-66/25-651 K7.
- Seiko: 6139 K8, 6309/6119 K5.

Tilføjet samme dag: Seiko SD-skiver (Special Dial med indekser i guld/hvidguld) giver S+1 (Silverwave, Seikomatic 603, Selfdater).

Tilføjet: Certina DS 1964 og 1966 er samme model og værk og står begge 5/5/7; "samlerens første DS" er personlig proveniens og scorer ikke.
