# Spec 005 – Redigér ur og flyt til arkiv

## Problem
Efter 004 kan samleren tilføje ure fra sitet, men ikke rette dem eller flytte et solgt ur til arkivet
(eller et arkivur tilbage til samlingen) uden Claude Code eller YAML.

## Brugerhistorier
1. Som samler vil jeg trykke "✎ Edit" på et ur (i samlingen eller arkivet) og rette alt: fotos, stamdata,
   rating, noter, specifikationer, links og tekst.
2. Når et ur sælges, vil jeg vælge "In the archive" og gemme – siden, fotos og tekst bliver på sitet.
3. Et ur i arkivet vil jeg kunne flytte tilbage til samlingen (fx Osco) ved at vælge type og rating.
4. Jeg vil kunne fortryde alle ændringer, og knappen skal fortælle, hvad der sker ("Save changes",
   "Move to archive", "Move to collection", "No changes yet").

## Krav
- R1 Samme forbindelse og atomiske commit som 004 ("Ret ur: …", "Arkivér ur: …", "Flyt til samlingen: …").
- R2 Kort og side har hver sine felter: mange sider har mere detaljeret model/år/kaliber end kortet.
  Sidens felter vises separat og følger kortets, så længe de var ens.
- R3 Samlerens data bevares: `top75`, sorteringsår (medmindre året ændres), `source`, linkenes `kind`,
  sidens titel (medmindre den var autogenereret). Ved arkivering flyttes kortets noter til specifikationerne.
- R4 Et ur i samlingen uden side får en side, når det arkiveres.
- R5 Fjernede billeder slettes fra `media/`, medmindre et andet ur eller dokument bruger dem (`shared_media`).
- R6 Er siden ændret et andet sted, siden sitet blev bygget, afbrydes gem uden ændringer.
- R7 Filerne skrives i samme YAML-stil som resten (PyYAML), så diffs kun viser reelle ændringer.

## Ikke i scope
Sletning af ure helt (sker sjældent – gøres via Claude Code).
