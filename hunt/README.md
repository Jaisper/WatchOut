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

## Fra iPad/mobil (Claude Code i skyen)
1. Åbn Claude Code (claude.ai/code eller Claude-appen) og start en ny session på repoet **Jaisper/WatchOut**
   med miljøet **WatchOut**.
2. Skriv `/dba-hunt`.

I skyen indlæses MCP-serveren ikke (den kræver godkendelse), så agenten bruger `hunt/dba.mjs` – en lille
read-only-CLI oven på dba-mcp's egen kode – via Bash.

Miljøet **WatchOut** er et personligt skymiljø. Det må nå `www.dba.dk` og `images.dbastatic.dk` (billeder), og dets opsætningsscript installerer dba-mcp
i `/opt/dba-mcp` og registrerer det med `NODE_USE_ENV_PROXY=1`, så Node går gennem skyens proxy.
`seen.json` overlever ikke mellem skysessioner. Vil du huske sete opslag, så bed agenten committe rapporten.

## Brug
```text
/dba-hunt                       # alle søgeprofiler + bred skanning af nyeste ure
/dba-hunt hi-beat               # kun hi-beat-profilerne
/dba-hunt "seiko 6139" 8000     # én søgning, maks. 8.000 kr.
```

- Søgningerne ligger i `searches.yaml`. Ret dem frit.
- Rapporterne ligger i `reports/`.
- `seen.json` husker sete opslag og er git-ignoreret.
- Kører kun, når du beder om det – ingen planlagt scraping (DBA's vilkår).
