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
  top75: [Gemini, OpenAI]      # delmængde af TOP75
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
Artikler (`kind: article`) vises som Guides i Library. Brødtekst: relative links `andet-slug.md`
(må pege på en redirect) og `../../media/…`. Et link alene i et afsnit bliver i buildet
til en rig blok: YouTube → klik-for-at-afspille, `.pdf` → dokumentkort med forhåndsvisning,
`jaisper.github.io` → indlejret, øvrige → linkkort.

## `content/resources.yaml`
`groups: [{id, title, items: [{name, url, note?}]}]`

## `content/site.yaml`
`title, repo (ejer/repo, som Add a watch skriver til), tagline, intro, tips[{title, text, steps[]}], projects[{title, text, url}]` (`sections` udgik i specs/003)

## `content/documents.yaml` (specs/003)
`categories: [{id, title}]`, `documents: [{id, title, file: media/….pdf, category, brand?, author?, page?, note?}]`.
Alle PDF'er i `media/` står her og vises under Library → Documents (`#/library/documents/<id>`).
`note` er samlerens egen tekst (Markdown); `author` kun hvis den står i kilden.

## `content/redirects.yaml` (specs/003)
`gammel-slug: '#/p/<slug>' | '#/library/<fane>' | '#/library/documents/<id>'` – holder gamle links i live.
En slug må ikke både være en side og en redirect. Videoer i Library udtrækkes automatisk af siderne.

## Afledte regler
- Et ur er **i samlingen**, hvis det står i `collection.yaml`; en `kind: watch`-side uden række er **i arkivet**.
- Sælges et ur: fjern rækken i `collection.yaml` – siden bliver automatisk i Arkivet.
- Alle filer i `media/` skal bruges af indholdet (testes – ingen forældreløse filer).
