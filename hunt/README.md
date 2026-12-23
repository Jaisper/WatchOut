# DBA-jæger

`/dba-hunt` i Claude Code finder ure på DBA.dk, der ville komme i top 50 efter Claudes rating.
Se `specs/008-dba-hunt/spec.md`.

## Installation (én gang, på din egen maskine)
Søgning kræver intet DBA-login. Kræver Node.js 22.13+.

```sh
git clone https://github.com/thrugz/dba-mcp.git ~/dba-mcp
cd ~/dba-mcp && npm install && npm run build
claude mcp add dba -- node ~/dba-mcp/dist/index.js     # read-only er nok
```

Den aktivt vedligeholdte udgave er [dk-mcp](https://github.com/thrugz/dk-mcp) (DBA + 22 andre danske tjenester).
Den har samme værktøjsnavne og virker også.

## Fra sitet (specs/009)
Library › **Buying & DBA hunt** → **DBA hunt** → *Run hunt* (valgfrit fokus og maks. pris). Knappen ses kun på enheder,
der er forbundet til GitHub (samme token som *Add a watch*). Jobbet kører `/dba-hunt` på GitHubs runner, tager ca. 10–20 min,
committer `hunt/` til `main` og genudgiver sitet. Resultatet vises så under emnets links.

Opsætning (én gang):
1. **Claude-nøgle som repo-secret** (GitHub → repoet → Settings → Secrets and variables → Actions → New repository secret):
   - `CLAUDE_CODE_OAUTH_TOKEN`: kør `claude setup-token` på din maskine, så bruges dit Claude-abonnement, **eller**
   - `ANTHROPIC_API_KEY`: en API-nøgle fra console.anthropic.com (betales pr. forbrug).
2. **Tokenet på sitet skal kunne starte Actions**: GitHub → Settings → Developer settings → Fine-grained tokens →
   Watch Out-tokenet → Permissions → **Actions: Read and write** (ud over Contents). Sitet siger til, hvis det mangler.

Jobbet kan også startes under repoets **Actions → DBA-jagt → Run workflow**. Agenten har kun fil- og DBA-værktøjer
(ingen shell, ingen push-adgang), og jobbet afviser ændringer uden for `hunt/`.
Kan DBA ikke nås fra GitHubs servere, fejler jobbet ved første søgning. Så må jagten køre lokalt eller i skymiljøet.

## Fra iPad/mobil (Claude Code i skyen)
1. Åbn Claude Code (claude.ai/code eller Claude-appen) og start en ny session på repoet **Jaisper/WatchOut**
   med miljøet **WatchOut**.
2. Skriv `/dba-hunt`.

I skyen indlæses MCP-serveren ikke (den kræver godkendelse), så agenten bruger `hunt/dba.mjs` – en lille
read-only-CLI oven på dba-mcp's egen kode – via Bash.

Miljøet **WatchOut** er et personligt skymiljø. Det må nå `www.dba.dk` og `images.dbastatic.dk` (billeder), og dets opsætningsscript installerer dba-mcp
i `/opt/dba-mcp` og registrerer det med `NODE_USE_ENV_PROXY=1`, så Node går gennem skyens proxy.
Bed agenten committe `hunt/` bagefter, så kørsler på sitet kan se, hvad der allerede er set.

## Brug
```text
/dba-hunt                       # alle søgeprofiler + bred skanning af nyeste ure
/dba-hunt hi-beat               # kun hi-beat-profilerne
/dba-hunt "seiko 6139" 8000     # én søgning, maks. 8.000 kr.
```

- Søgningerne ligger i `searches.yaml`. Ret dem frit.
- Rapporterne ligger i `reports/`.
- `seen.json` husker sete opslag og committes (specs/009), så sitet og lokale kørsler deler den.
- `results.json` er seneste resultat i struktureret form. Sitet viser den.
- Kører kun, når du beder om det – ingen planlagt scraping (DBA's vilkår).
