#!/usr/bin/env node
// Records the shared fixture set from the live Yonga API.
//
//   YONGA_API_TOKEN=... node scripts/record-fixtures.mjs
//
// About 22 requests, which count against the account's monthly quota.
// Fixtures live in fixtures/ and are the canonical set: yonga-py copies them
// with its scripts/sync-fixtures.sh. Only rate-limit headers are kept; the
// token never reaches a fixture file.
//
// 403 and 429 cannot be triggered safely, so fixtures/errors/ also holds
// hand-written files (marked "recorded": false) that this script leaves alone.
// errors/429-cloudflare.json is a real response from the Cloudflare rate limit
// in front of dash.yonga.io (more than 10 /api requests per 10 s per IP); it is
// not re-recorded either.
//
// Pass fixture names to record only those: node scripts/record-fixtures.mjs geo/city
// Requests are paced at about one a second to stay under that Cloudflare rule.

import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const BASE = process.env.YONGA_API_BASE_URL ?? "https://dash.yonga.io/api";
const TOKEN = process.env.YONGA_API_TOKEN;
if (!TOKEN) {
  console.error("Set YONGA_API_TOKEN first.");
  process.exit(1);
}

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "fixtures");
const KEEP_HEADERS = ["x-ratelimit-limit", "x-ratelimit-remaining", "retry-after", "content-type"];

/** [fixture name, path, query, auth?] */
const CASES = [
  ["status", "/status", {}, false],

  ["stations/list-full", "/charging-stations", { limit: 2, city: "ankara" }],
  ["stations/list-summary", "/charging-stations", { limit: 2, city: "ankara", fields: "summary" }],
  [
    "stations/list-sparse",
    "/charging-stations",
    { limit: 2, city: "ankara", fields: "id,name,sockets_summary" },
  ],
  [
    "stations/nearby",
    "/charging-stations",
    { latitude: 41.0369, longitude: 28.985, radius: 3, socket_type: "DC", limit: 2, fields: "summary" },
  ],
  ["stations/group-by-network", "/charging-stations", { city: "bilecik", group_by: "network" }],
  [
    "stations/list-last-page",
    "/charging-stations",
    { city: "bilecik", limit: 100, page: 1, fields: "id,name" },
  ],
  ["stations/get", "/charging-stations/corumbel-dc", {}],
  [
    "stations/search-epdk",
    "/charging-stations",
    { search_term: "ŞRJ/18971", fields: "id,slug,station_epdk_id", limit: 2 },
  ],
  ["stations/map", "/charging-stations/map", { city: "bilecik" }],
  ["stations/slugs", "/charging-stations/slugs", { city: "bilecik", web_status: "draft" }],

  ["networks/list", "/charging-networks", { limit: 2 }],
  ["networks/get", "/charging-networks/zes", {}],
  ["networks/pricing", "/charging-networks/zes/pricing", {}],
  ["networks/stations", "/charging-networks/zes/stations", { limit: 2, fields: "summary" }],

  ["geo/regions", "/regions", {}],
  ["geo/region", "/regions/marmara", {}],
  ["geo/cities", "/cities", { limit: 3 }],
  ["geo/city", "/cities/ankara", {}],
  ["geo/districts", "/cities/ankara/districts", { limit: 3 }],
  ["geo/neighborhoods", "/cities/ankara/districts/cankaya", { limit: 3 }],

  ["events/stations", "/events/stations-changelog", { days: 7 }],
  ["events/networks", "/events/networks-changelog", { days: 30 }],

  ["errors/401-missing-token", "/charging-stations", { limit: 1 }, false],
  ["errors/404-station", "/charging-stations/no-such-station-xyz", {}],
  ["errors/404-route", "/no-such-endpoint", {}],
  ["errors/422-limit", "/charging-stations", { limit: 500 }],
];

const only = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

for (const [name, path, query, auth = true] of CASES) {
  if (only.length && !only.includes(name)) continue;
  await sleep(1100);
  const url = new URL(BASE + path);
  for (const [k, v] of Object.entries(query)) url.searchParams.set(k, String(v));
  const res = await fetch(url, {
    headers: { Accept: "application/json", ...(auth ? { Authorization: `Bearer ${TOKEN}` } : {}) },
  });
  const headers = {};
  for (const h of KEEP_HEADERS) {
    const v = res.headers.get(h);
    if (v !== null) headers[h] = v;
  }
  const text = await res.text();
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    body = text;
  }
  const fixture = {
    recorded: true,
    request: { method: "GET", path, query, auth },
    status: res.status,
    headers,
    body,
  };
  const file = join(ROOT, `${name}.json`);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, `${JSON.stringify(fixture, null, 2)}\n`);
  console.log(`${String(res.status).padEnd(4)} ${name}`);
}
