# Feature 001 – Migrering fra WordPress

**Status**: Implementeret · **Dato**: 2026-12-13

## Baggrund
Watch Out kørte på WordPress (watchout.onlinewebshop.net) med TablePress-tabellen “Watch list”
som samlingens oversigt, én side pr. ur og en række artikler, PDF'er og linksider. Indholdet var låst
i en database, svært at versionere og ikke til at arbejde med i Claude Code.

## Brugerhistorier
1. **Som samler** vil jeg have hele samlingen som én læsbar YAML-fil, så jeg kan tilføje og rette
   ure i en editor eller ved at bede Claude Code om det.
2. **Som samler** vil jeg have hver ur-side og artikel som Markdown med specifikationer i front matter,
   så tekst og data er adskilt og kan valideres.
3. **Som læser** vil jeg ikke miste noget: alle ure, billeder, PDF'er, videoer og links skal med.
4. **Som vedligeholder** vil jeg kunne genkøre migreringen fra det levende site, indtil WordPress lukkes.

## Krav
- FR-1: Alle rækker i “Watch list” migreres til `content/collection.yaml` med brand, model, noter,
  år (som skrevet + sorterbart årti), kaliber, type, rating, AI Top 75-markeringer, billede og side.
- FR-2: Alle sider med en specifikationstabel (Brand/Model/Year/Caliber/Details/Links/Search) bliver
  `kind: watch`; øvrige bliver `kind: article` med en `section`.
- FR-3: Ure med side, men uden række i samlingen, er tidligere ejede og vises i Arkivet.
- FR-4: Billeder og PDF'er hentes til `media/ÅÅÅÅ/MM/`; billeder nedskaleres til ≤1400 px.
- FR-5: Interne links omskrives til relative Markdown-links; links til upload-filer til `../../media/`.
- FR-6: YouTube, PDF-embeds og iframes bliver selvstændige links, som buildet gør til rige blokke.
- FR-7: Linksider (markeder, links, mærkeoversigter) samles i `content/resources.yaml`.
- FR-8: WordPress-skabeloner, testsider og forældede kopier migreres ikke (liste i `SKIP`).
- FR-9: Filer, der også mangler (404) på det gamle site, fjernes fra indholdet i stedet for at give brudte billeder.

## Uden for scope
- Kommentarer, kontaktformular og “API Watch”-siden (eksternt brand-API).
- Omskrivning eller oversættelse af tekster (constitution II).

## Acceptkriterier
- `watchout validate` giver ingen fejl; `pytest` er grøn.
- 163 ure i samlingen, 200 ur-sider, 20 artikler ved migreringen 2026-12-13.
- Ingen henvisninger til `onlinewebshop.net` i brødtekst eller links (testes).
