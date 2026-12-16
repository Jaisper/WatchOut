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
