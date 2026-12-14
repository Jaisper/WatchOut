# Datamodel

Valideres af `src/watchout/content.py` (`validate()`); hver regel har en test.

## `content/collection.yaml`
```yaml
rating_legend: {+A: …, A: …, B: …, C: …}   # præcis disse fire nøgler
watches:
- id: certina-alarm            # slug, unik, stabil (bruges i URL'en #/w/<id>)
  brand: Certina               # påkrævet
  model: Alarm                 # valgfri (tom hvis ukendt – opfind ikke)
  notes: [In amazing condition]  # valgfri, korte linjer vist som punkter
  year: '1973'                 # påkrævet, som samleren skriver det ("1960's", "1976+", "202x")
  year_sort: 1973              # sorterbart år; årti for "1960's" = 1960
  year_approx: false
  caliber: Cal 681             # påkrævet
  type: Automatic              # en af TYPES
  rating: +A                   # +A | A | B | C
  image: media/2026/12/x.jpg   # påkrævet, skal findes
  page: certina-alarm          # valgfri; skal være en side med kind: watch
```
`TYPES = Automatic, Manual, Electric, Tuning Fork, Quartz, Kinetic, Eco-Drive, Spring Drive, Digital`.
Ny type kræver ændring i `content.py` + en farve i `site/app.css` (`--t-<Navn>`).

## `content/pages/<slug>.md`
YAML front matter + Markdown. Filnavnet er sidens slug.
```yaml
title: Certina Alarm
kind: watch | article
specs:                      # kun watch; brand påkrævet
  brand: Certina
  model: Alarm
  year: 1973-77
  caliber: Cal 681 (AS 5008)
  details: Size 39/14/20 (w/h/lug mm) · …   # " · " adskiller linjer
links:                      # http(s), #/p/<slug>, #/library/… eller media/…
- {label: …, url: …, kind: reference | search}   # kind valgfri
images: [media/…]           # kun watch; galleri, første billede er hovedbillede
source: {wordpress_id: 7125, url: …, modified: '2026-12-13'}  # sporbarhed til migreringen
```
Artikler (`kind: article`) vises som Guides i Library-emnerne (specs/006). Brødtekst: relative links `andet-slug.md`
(må pege på en redirect) og `../../media/…`. Et link alene i et afsnit bliver i buildet
til en rig blok: YouTube → klik-for-at-afspille, `.pdf` → dokumentkort med forhåndsvisning,
`jaisper.github.io` → indlejret, øvrige → linkkort.

## `content/claude-rating.yaml` (specs/007)
`method: {history|rarity|quality|condition|trend_2046: {weight, text}}`,
`watches: [{id, rank, score, history, rarity, quality, condition?, trend_2046?, score_2046?, rank_2046?, note?}]`.
Claudes rating fra samlerens Excel (erstatter `top75`). score = (history×3,5 + rarity×2,5 + quality×2)/0,8.

## `content/library.yaml` (specs/006)
`topics: [{id, title, icon, text, guides?[artikel-slug], documents?[dokument-id], videos?[YouTube-id],
interactive?[{title, text, url}], tips?[{title, text, steps?[]}], links?[{name, url, note?}]}]`.
`icon` er `hourglass|gear|hash|wrench|tag|book` eller op til 3 tegn. Hver PDF og hver artikel skal stå i mindst ét emne.
Emnets videoer = `videos` + videoerne i emnets guides; øvrige videoer fra ur-sider vises på Library-forsiden.

## `content/site.yaml`
`title, repo (ejer/repo, som Add a watch skriver til), tagline, intro` (`sections` udgik i specs/003; `tips`/`projects` flyttede til library.yaml i specs/006)

## `content/documents.yaml` (specs/003)
`categories: [{id, title}]`, `documents: [{id, title, file: media/….pdf, category, brand?, author?, page?, note?}]`.
Alle PDF'er i `media/` står her og vises i deres Library-emne (`#/library/doc/<id>` åbner emnet med dokumentet fremhævet).
`note` er samlerens egen tekst (Markdown); `author` kun hvis den står i kilden.

## `content/redirects.yaml` (specs/003)
`gammel-slug: '#/p/<slug>' | '#/library' | '#/library/<emne>' | '#/library/doc/<id>'` – holder gamle links i live.
En slug må ikke både være en side og en redirect. Videoer i Library udtrækkes automatisk af siderne.

## Afledte regler
- Et ur er **i samlingen**, hvis det står i `collection.yaml`; en `kind: watch`-side uden række er **i arkivet**.
- Sælges et ur: fjern rækken i `collection.yaml` – siden bliver automatisk i Arkivet.
- Alle filer i `media/` skal bruges af indholdet (testes – ingen forældreløse filer).
