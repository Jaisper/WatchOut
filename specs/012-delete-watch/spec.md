# 012 – Slet et ur fra sitet

## Baggrund
Samleren kan oprette, rette og arkivere ure på sitet (specs/004–005), men ikke fjerne en fejloprettelse eller en dublet.

## Krav
- R1 Redigeringssiden (`#/edit/<slug>`) har nederst kortet "Delete this watch". Det henviser til arkivet for solgte ure.
- R2 Sletning kræver en bekræftelse, der siger præcist, hvad der fjernes.
- R3 Ét atomisk commit ("Slet ur: … (via sitet)") fjerner:
  - posten i `collection.yaml`;
  - `content/pages/<slug>.md`;
  - urets billeder, medmindre andre sider eller dokumenter bruger dem (`shared_media`);
  - posten i `claude-rating.yaml`, hvor de efterfølgende ure rykker én plads op.
- R4 Gamle links holdes i live: `redirects.yaml` får `<slug>: '#/'`. `#/w/<id>` og `#/p/<slug>` sender til samlingen.
  `#/` og `#/archive` er gyldige redirect-mål.
- R5 Git-historikken bevarer alt, så et slettet ur kan gendannes.
