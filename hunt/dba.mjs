#!/usr/bin/env node
// Read-only DBA CLI for /dba-hunt (specs/008). Reuses dba-mcp's own code (search, listing, price check),
// so it works where the dba MCP server is not loaded, e.g. Claude Code cloud sessions.
//   node hunt/dba.mjs search  '{"query":"king seiko","category":"1.71.3945","sort":"PUBLISHED_DESC"}'
//   node hunt/dba.mjs listing 13676418
//   node hunt/dba.mjs price   '{"query":"king seiko 56","mustContain":["56"],"category":"1.71.3945"}'
//   node hunt/dba.mjs filters '{"filter":"category","match":"Ure"}'
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// Node's built-in fetch ignores HTTPS_PROXY unless NODE_USE_ENV_PROXY=1 is set at startup (Node >= 22.21).
if ((process.env.HTTPS_PROXY || process.env.https_proxy) && !process.env.NODE_USE_ENV_PROXY) {
  const r = spawnSync(process.execPath, ['--no-warnings', ...process.argv.slice(1)], { stdio: 'inherit', env: { ...process.env, NODE_USE_ENV_PROXY: '1' } });
  process.exit(r.status ?? 1);
}

const dir = [process.env.DBA_MCP_PATH, '/opt/dba-mcp', join(homedir(), 'dba-mcp')].find((d) => d && existsSync(join(d, 'dist/search.js')));
if (!dir) {
  console.error('dba-mcp not found. Install it (hunt/README.md) or set DBA_MCP_PATH.');
  process.exit(2);
}
const load = (f) => import(pathToFileURL(join(dir, 'dist', f)).href);
const { Http } = await load('http.js');
const { search, renderListing, flattenFilter } = await load('search.js');
const { getItem, renderItem } = await load('item.js');
const { filterComparable, priceStats, renderStats } = await load('price.js');

const [cmd, arg = '{}'] = process.argv.slice(2);
const http = new Http();
const json = () => JSON.parse(arg);

try {
  if (cmd === 'search') {
    const { limit = 50, ...input } = json();
    const r = await search(http, input);
    const shown = r.listings.slice(0, limit);
    console.log(`${r.total} results (page ${r.page} of ${r.lastPage}). Showing ${shown.length}.`);
    for (const l of shown) console.log(renderListing(l));
  } else if (cmd === 'listing') {
    console.log(renderItem(await getItem(http, arg)));
  } else if (cmd === 'filters') {
    const { filter = 'category', match, query } = json();
    const r = await search(http, { query });
    const f = r.filters.find((x) => x.name === filter);
    console.log(f ? flattenFilter(f, match, 80).join('\n') : `No "${filter}" filter returned.`);
  } else if (cmd === 'price') {
    const { pages = 1, mustContain, exclude, dropAccessories = true, ...input } = json();
    const all = [];
    for (let page = 1; page <= pages; page++) {
      const r = await search(http, { ...input, tradeType: input.tradeType ?? 'for_sale', page });
      all.push(...r.listings);
      if (page >= r.lastPage) break;
    }
    const { kept, dropped } = filterComparable(all, { query: input.query, mustContain, exclude, dropAccessories });
    const s = priceStats(kept);
    console.log(s ? `${renderStats(s)}\n(${dropped} left out as accessories or other models)` : `No priced comparable listings (${dropped} left out).`);
    for (const l of kept.slice(0, 8)) console.log(renderListing(l));
  } else {
    console.error('Usage: node hunt/dba.mjs search|listing|price|filters <json or id>');
    process.exit(2);
  }
} catch (e) {
  console.error(`DBA error: ${e.message}`);
  process.exit(1);
}
