# 006 – Library efter emne

## Problem
Library (specs/003) var delt efter filtype: Guides, Documents, Videos, Interactive, Links. Samleren oplevede den som
rodet og svær at bruge:
- Guide-kortene viste blinde tekstuddrag. De importerede guides er mest lister af videoer og links, så uddragene
  blev til fragmenter som "This golden old'ie explain things well…".
- En PDF om Omega, en video om tuning-fork-uret og et link til en Seiko-side lå i tre forskellige faner, selv om
  de handler om det samme.
- Tips og projekter lå i `site.yaml` og links i `resources.yaml`, adskilt fra resten.

## Løsning
Library ordnes efter **emne** – det, man leder efter – i stedet for filtype.

- `#/library` er en forside med:
  - en søgning på tværs af alt i Library;
  - et kort pr. emne med ikon, tekst og indhold (fx "1 guide · 4 videos · 2 PDFs · 2 links");
  - "Videos from the collection": videoer fra ur-sider, som ikke hører til et emne.
- `#/library/<emne>` er en emneside med emne-piller øverst og sektionerne Guides, Interactive, Videos, Documents,
  Tips og Links.
- Guide-kort viser et ærligt resumé. Det er første rigtige prosa-afsnit (mindst 80 tegn), hvis der er et; ellers
  listen af det, guiden dækker (videoernes og linkenes titler). Kortet viser også antal videoer, links og billeder.
- Et emnes videoer er dets egne plus dem i emnets guides.
- `#/library/doc/<id>` åbner emnet med dokumentet og fremhæver det.
- Gamle adresser virker stadig: `#/library/guides|documents|videos|links` går til `#/library`,
  `#/library/interactive` til `#/library/seiko`, og `#/library/documents/<id>` til dokumentet.

## Indhold
`content/library.yaml` erstatter `resources.yaml` og `site.yaml`'s `tips`/`projects`. Teksterne er flyttet uændret.
Emnernes korte beskrivelser er nye; de beskriver kun indholdet og opfinder ingen fakta om ure.

## Accept
- Hver PDF og hver artikel står i mindst ét emne. Det valideres.
- Emnets guides skal være artikler, dokumenter skal findes, links skal være http(s), og id'er skal være slugs.
  Det valideres.
- Alle gamle redirects løser op.
- Ingen konsolfejl på desktop og iPad.
