# Feature 002 – Samlingen som oplevelse

**Status**: Implementeret · **Dato**: 2026-12-13

## Mål
Løfte sitet fra en lang WordPress-tabel til en hurtig, udforskende oplevelse på niveau med
AI-Governance-løsningen: et overblik, der svarer på spørgsmål med det samme, og detaljer ét klik væk.

## Brugerhistorier
1. **Overblik**: Forsiden viser samlingen i tal (ure, mærker, ældste årti, mesterværker, kalibre). (“Watch of the day” er
   fjernet 2026-12-21 for at give mere plads.)
2. **Find**: Jeg kan søge og filtrere på rating, bevægelsestype, årti, mærke og AI Top 75 med
   facetter, der viser antal og deaktiveres, når de ikke giver resultater. Filtre ligger i URL'en, så
   en visning kan deles.
3. **Sammenlign**: Jeg kan skifte mellem gitter og sorterbar tabel.
4. **Fordyb**: Et ur har galleri med lightbox, rating-kort, specifikationer, noter, links og hele
   samlerens tekst – plus “Mere fra mærket” og “Samme kaliber, andre mærker”.
5. **Bladre**: ←/→ går til forrige/næste ur i den aktuelle sortering.
6. **Tidslinje**: Samlingen pr. årti med fordeling af bevægelsestyper.
7. **Mærker**: Mærkeoversigt med antal, største mærker og bevægelsestyper som søjler.
8. **Viden**: Artikler grupperet i sektioner, interaktive projekter (Seiko tree, Seiko calibers),
   samlerens råd om dato-indstilling, Arkiv og Links.
9. **Søg overalt**: ⌘K/Ctrl K (eller `/`) åbner en kommandopalette på tværs af ure, mærker, kalibre,
   artikler, arkiv og navigation.
10. **Komfort**: Lys/mørk tilstand (husker valget), mobil-layout, print uden navigation.

## Ikke-funktionelle krav
- Første visning henter kun `index.json` (~200 KB) + thumbnails; sidetekster hentes ved behov.
- Ingen tredjeparts-scripts; YouTube først ved klik.
- Fungerer på GitHub Pages uden serverkonfiguration (hash-routing).

## Acceptkriterier
- Alle ruter renderer uden konsolfejl (Playwright-røgtest, se plan).
- `tests/test_build.py` grøn: alle sider renderet, interne links og mediefiler findes, eksterne links
  har `rel="noopener"`, intet `<script>` i indhold, deterministisk build.
