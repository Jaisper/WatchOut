# 014 – Sælg på DBA

## Baggrund
Samleren vil kunne sætte et ur til salg på DBA.dk direkte fra urets side. Claude skal skrive annoncen:
en overskrift, en fyldig brødtekst med detaljer, historie og "salgsgas", og et bud på salgspris.
Urets billeder skal med.

## Afgrænsning
DBA har ingen åben API til at oprette annoncer. Oprettelse kræver samlerens eget login (MitID), og
automatiseret oprettelse via en bot er i strid med DBA's vilkår (jf. specs/008 R1). Featuren laver derfor et
**færdigt annonceudkast**, som samleren indsætter på DBA med få tryk. Sitet logger aldrig ind på DBA.

## Brugerhistorier
1. På et urs side (kun ejeren) trykker jeg **Sell on DBA** og kommer til urets salgsside.
2. Jeg trykker **Write the ad**. Et job på GitHub (Claude) skriver annoncen på dansk på et par minutter, og jeg
   kan følge status.
3. Jeg får: overskrift og brødtekst med **Kopiér**-knapper, et prisforslag (pris + spænd) med begrundelse og
   de sammenlignelige DBA-annoncer, prisen bygger på, og urets billeder.
4. På iPad/iPhone gemmer **Save photos** billederne i Fotos (deleark). Ellers kan jeg hente dem enkeltvis.
5. **Open DBA** åbner DBA's "opret annonce", hvor jeg indsætter tekst, pris og billeder.
6. Kommer jeg tilbage senere, ligger udkastet der stadig, og jeg kan få det skrevet igen.

## Krav
- R1 Annoncen er på **dansk** (DBA er dansk); sitets egen tekst forbliver engelsk.
- R2 **Opfind intet** (constitution II): kun fakta fra urets side, samlingen og Claude-ratingen; historie kun,
  når den står på siden eller er veldokumenteret om modellen/kaliberen. Ukendt = udelades.
- R3 **Ærlighed**: kendte fejl og ændringer på siden (fx ommalet skive, defekt funktion, udskiftede dele)
  skal med i brødteksten. Salgsgas må ikke skjule dem.
- R4 Prisforslag bygger på `dba_price_check`/`dba_search` (aktive DBA-annoncer). Få eller ingen
  sammenlignelige → bredere spænd og lav sikkerhed, sagt ligeud.
- R5 Ingen personlige oplysninger (navn, adresse, telefon) i annoncen.
- R6 Udkastet gemmes i `sell/<id>.json` i repoet; jobbet må kun ændre den fil.
- R7 Kun på forespørgsel – ingen tidsplan (DBA's vilkår).
- R8 Overskrift højst 70 tegn.
- R9 Brødteksten er kort og koncis (ca. 120–200 ord): salgsargumenter til det relevante publikum, så fakta i
  punktlister (Detaljer & specifikationer, Mål, Medfølger), stand og en linje om stil/alternativer (samlerens ønske 2026-12-27).
- R10 Annoncer gemmes med versioner i `sell/<id>.json` (`{id, versions}`). Claude skriver kun `sell/<id>.draft.json`;
  workflowet lægger det til som ny version. Samleren kan rette overskrift, tekst og pris på sitet og gemme som ny version
  (`source: edited`, egen pris i `ask`). Ingen version overskrives. Ændringer i `sell/` udgiver ikke sitet (paths-ignore).
