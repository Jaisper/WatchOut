# Feature 003 – Library i stedet for Knowledge

**Status**: Implementeret · **Dato**: 2026-12-13

## Problem
Knowledge-delen arvede WordPress-menuen 1:1. Af 20 “artikler” var kun to egentlige tekster, og de var
99,4 % identiske (“Tuning Fork Watches” / “The Amazing Accutron”). Otte sider var blot indpakning af én
PDF, seks sider delte serienumre op (to viste samme billede), og videoer og PDF'er på ursiderne var
umulige at finde. Links lå i en separat menu, og “Brand directories” kolliderede med samlingens Brands.

## Brugerhistorier
1. **Som læser** vil jeg finde viden efter *hvad det er* – guide, dokument, video, værktøj, link –
   ikke efter hvor det lå i den gamle menu.
2. **Som læser** vil jeg se alle PDF'er på én hylde, filtrere på kategori og forhåndsvise dem.
3. **Som læser** vil jeg se alle videoer fra hele sitet ét sted med samlerens kommentar.
4. **Som læser** vil jeg have serienumre for alle mærker samlet på én side.
5. **Som besøgende med et gammelt link** vil jeg lande det rigtige sted (omdirigering).

## Krav
- FR-1: Topmenu: Collection · Timeline · Brands · Library · Archive. `#/knowledge` og `#/links` omdirigeres.
- FR-2: Library har faner: Guides, Documents, Videos, Interactive, Links – med antal og fælles søgefelt.
- FR-3: `content/documents.yaml` beskriver hver PDF (titel, kategori, mærke, forfatter hvis kendt,
  note, evt. ur-side). Kun forfattere, der står i kilden, angives (constitution II).
- FR-4: Videoer udtrækkes automatisk af buildet fra alle sider; billedteksten er afsnittet før linket.
- FR-5: Indpakningssider og dubletter fjernes; `content/redirects.yaml` fører gamle slugs videre.
  Tekst flyttes ordret.
- FR-6: Ingen vidensektioner (`section`) længere – en `kind: article` er en guide.

## Acceptkriterier
- Validatoren fanger ukendte kategorier, manglende filer, redirects til ukendte mål og redirects,
  der skygger for en eksisterende side.
- Alle gamle slugs fra Knowledge fører til et gyldigt mål (testes).
- Alle PDF'er i `media/` er enten i `documents.yaml` eller brugt i en side.
