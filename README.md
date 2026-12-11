# yonga-js

Typed client for the [Yonga.io](https://yonga.io) REST API: Turkey's 16,000+ EV charging stations, 180+ charging networks, and its provinces, districts and neighbourhoods.

- Types for every parameter and response field
- Pagination with `for await`
- Typed errors, and automatic retries on rate limits using `Retry-After`
- No runtime dependencies. Runs on Node 20+, Bun, Deno and edge runtimes

> Use it from a server. A token in browser code is visible to everyone.

## 1. Install

```sh
npm i yonga-js
```

## 2. Get a token

1. Create a free account at [dash.yonga.io/register](https://dash.yonga.io/register?utm_source=github&utm_medium=oss&utm_campaign=yonga-io-js) and confirm your email.
2. Sign in at [dash.yonga.io](https://dash.yonga.io). On the home page, under **API Anahtarlarım** (your API keys, [dash.yonga.io/#api-anahtarlari](https://dash.yonga.io/#api-anahtarlari)), create a token.
3. `export YONGA_API_TOKEN="your-token"`

The same token works for the REST API and the [Yonga MCP server](https://github.com/Yonga-io/yonga-io-mcp-quickstart).

## 3. Quick start

```ts
import { Yonga } from "yonga-js";

const yonga = new Yonga(); // reads YONGA_API_TOKEN
const { data } = await yonga.stations.nearby({ latitude: 41.0082, longitude: 28.9784, radius: 3, socket_type: "DC" });
console.log(data.map((s) => [s.name, s.distance, s.sockets_summary.total]));
```

## 4. Resources

### Stations

```ts
// Search and filter. Rows are full by default; fields: "summary" or a sparse list makes them smaller.
const page = await yonga.stations.list({ city: "ankara", connector_type: "CCS2", power_min: 150, fields: "summary" });
console.log(page.pagination?.total_results);

// One station by id, slug or EPDK id, with every socket
const { data: station } = await yonga.stations.get("ŞRJ/18971");

// Station counts per operator, in one request
const { data: operators } = await yonga.stations.groupByNetwork({ city: "izmir" });

// Every map pin of a city (unpaginated, public-access stations only)
const { data: pins } = await yonga.stations.map({ city: "bilecik" });

// Stations that have a page on yonga.io
const { data: pages } = await yonga.stations.slugs({ city: "bilecik" });
```

`stations.nearby()` defaults to `fields: "summary"`; `stations.list()` keeps the API default, `full`.

An EPDK id with a slash, such as `ŞRJ/18971`, can't go in a REST path, so `stations.get()` looks it up with a search first: that takes two requests.

### Networks

```ts
const { data: networks } = await yonga.networks.list({ search_term: "sarj" }); // accent-insensitive
const { data: zes } = await yonga.networks.get("zes");
const { data: tariffs } = await yonga.networks.pricing("zes"); // fiyat_ac, fiyat_dc_fast, fiyat_dc_ultra_fast, fiyat_desc
const zesStations = await yonga.networks.stations("zes", { city: "ankara", fields: "summary" });
```

### Geography

```ts
const { data: regions } = await yonga.geo.regions(); // 7 bölge
const { data: cities } = await yonga.geo.cities({ limit: 100 }); // 81 il
const { data: ankara } = await yonga.geo.city("ankara"); // totals and top_networks
const { data: districts } = await yonga.geo.districts("ankara"); // ilçe
const { data: mahalles } = await yonga.geo.neighborhoods("ankara", "cankaya"); // mahalle
const { data: outline } = await yonga.geo.city("izmir", { populate: "polygon" }); // simplified GeoJSON
```

### Events

```ts
const { data, meta } = await yonga.events.stations({ days: 7 }); // added_stations, removed_stations
await yonga.events.networks({ days: 30 });
```

The changelogs need the `stats:read` ability on your token.

### Status

```ts
await yonga.status(); // { status: 200, message, version: "1.1.8", timestamp }. No token needed.
```

## 5. Pagination

List methods return a `Page`. It has `data`, `meta`, `pagination` and `rateLimit`, and it can fetch the next page:

```ts
let page = await yonga.stations.list({ city: "bursa", limit: 100, fields: "summary" });
while (page) {
  console.log(page.data.length);
  page = await page.nextPage(); // null after the last page
}

// Or let the library walk the pages: one request per page
for await (const s of yonga.stations.iterate({ city: "bursa", limit: 100, fields: "summary" })) {
  console.log(s.name);
}
```

Paging costs one request per page against your quota. For counts, read `page.pagination.total_results` or use `groupByNetwork()`.

## 6. Errors and retries

Every error extends `YongaError`. API errors extend `YongaAPIError` and carry `status`, `code` (the API's `error.name`), `message`, `details`, `body` and `rateLimit`.

| Class | When |
|---|---|
| `YongaConfigError` | No token. Thrown before any request, with a link to register |
| `YongaAuthError` | 401: token missing, revoked or unknown |
| `YongaForbiddenError` | 403: the token lacks the ability, or the account lacks API access |
| `YongaNotFoundError` | 404: unknown slug, id or route |
| `YongaValidationError` | 422: bad parameter; `details` maps each field to its messages |
| `YongaRateLimitError` | 429 rate limit; `retryAfter` in seconds |
| `YongaQuotaExceededError` | 429 monthly quota spent; `resetsAt`, `quota`, `used` |
| `YongaServerError` | 5xx |
| `YongaConnectionError`, `YongaTimeoutError` | No response, or slower than `timeoutMs` |

Rate limits (429 `TooManyRequestsError`, and the edge limit in front of the API), 5xx and network errors are retried up to `maxRetries` times. A 429 waits for `Retry-After`; everything else backs off exponentially. A spent quota is never retried, and neither is a `Retry-After` longer than a minute.

```ts
import { YongaNotFoundError, YongaQuotaExceededError } from "yonga-js";

try {
  await yonga.networks.get("neva");
} catch (err) {
  if (err instanceof YongaNotFoundError) {
    const { data } = await yonga.networks.list({ search_term: "neva" }); // → neva-sarj
  } else if (err instanceof YongaQuotaExceededError) {
    console.log("Quota renews at", err.resetsAt);
  } else throw err;
}
```

## 7. Configuration

```ts
new Yonga({
  token: "…", // default: YONGA_API_TOKEN
  baseUrl: "https://dash.yonga.io/api", // default: YONGA_API_BASE_URL
  timeoutMs: 15_000, // default: YONGA_TIMEOUT_MS; 0 or invalid means the default
  maxRetries: 2, // default: YONGA_MAX_RETRIES
  fetch: customFetch, // e.g. a proxy-aware fetch
  headers: { "X-Request-Id": "…" },
  debug: true, // one line per request to stderr; never logs the token
});
```

Debug lines include the full query string, so in a bot or app they contain your users' coordinates. Keep `debug` off in production, or pass a function that drops them.

On Cloudflare Workers, Deno and other runtimes without `process.env`, pass the token yourself:

```ts
export default {
  async fetch(request: Request, env: { YONGA_API_TOKEN: string }) {
    const yonga = new Yonga({ token: env.YONGA_API_TOKEN });
    // …
  },
};
```

## 8. Types and raw values

Responses keep the API's own values, so what you read matches the [API docs](https://yonga.io/docs/):

- Station `latitude` / `longitude` are strings such as `"41.03619400"`.
- `is_green_station` and `is_public` are the strings `"true"` / `"false"`.

Helpers convert them where you need to:

```ts
import { speedBucket, toBool, toCoordinates } from "yonga-js";

toCoordinates(station); // { latitude: 41.036194, longitude: 28.986278 } or null
toBool(station.is_green_station); // true / false / null
speedBucket(socket.power_kw); // "ultra_fast" (≥200 kW) | "very_fast" (100–199) | "fast" (23–99) | "slow" (3–22) | null
```

All response and parameter types are exported: `StationSummary`, `StationFull`, `Socket`, `Network`, `CityDetail`, `Page`, and more.

A socket's `status` is the registry state, not live availability. Data comes from the EPDK registry and is updated daily.

`client.request(path, query)` calls any endpoint this library doesn't wrap yet and returns the same `{ data, meta, rateLimit, status }`.

## 9. Limits

Quota and rate limits are per account and shared by every token, the REST API and the MCP server. Every response's `rateLimit` shows the current window. Plans: [yonga.io/platform/fiyatlandirma](https://yonga.io/platform/fiyatlandirma/).

## 10. Using an AI assistant instead

To ask questions in Claude, Cursor or VS Code rather than write code, connect the Yonga MCP server: [yonga-io-mcp-quickstart](https://github.com/Yonga-io/yonga-io-mcp-quickstart).

The Python client with the same methods: [yonga-io-py](https://github.com/Yonga-io/yonga-io-py).

## 11. License and contributing

MIT. See [LICENSE](LICENSE) and [CHANGELOG.md](CHANGELOG.md).

```sh
npm install
npm test          # unit tests against recorded fixtures, no token needed
npm run lint
npm run typecheck
npm run build
```

`fixtures/` holds recorded API responses shared with yonga-py. See [fixtures/README.md](fixtures/README.md) and [PARITY.md](PARITY.md).

Supported API version: 1.1.x (`yonga.status()` reports it).
