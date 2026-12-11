# Parity checklist: yonga-js ↔ yonga-py

Both clients must behave the same. Casing follows each language; everything else matches. Check every item before a release of either package.

## Names

| Concept | yonga-js | yonga-py |
|---|---|---|
| Package / import | npm `yonga-js`, `import { Yonga } from "yonga-js"` | PyPI `yonga-py`, `from yonga_io import Yonga` (the module is `yonga_io`: PyPI `yonga` is an unrelated project with a `yonga` module) |
| Client | `new Yonga(opts)` | `Yonga(...)`, `AsyncYonga(...)` |
| Health | `status()` | `status()` |
| Stations | `stations.list / nearby / get / map / slugs / groupByNetwork / iterate` | `stations.list / nearby / get / map / slugs / group_by_network / iterate` |
| Networks | `networks.list / get / pricing / stations / iterate` | same |
| Geo | `geo.regions / region / cities / city / districts / neighborhoods` | same |
| Events | `events.stations / networks` | same |
| Page | `data, meta, pagination, rateLimit, hasNextPage(), nextPage()`, `for await` | `data, meta, pagination, rate_limit, has_next_page(), next_page()`, `for` / `async for` |
| Helpers | `toCoordinates, toBool, speedBucket, parseRateLimit` | `to_coordinates, to_bool, speed_bucket, parse_rate_limit` |

## Errors

Same class names in both: `YongaError`, `YongaConfigError`, `YongaConnectionError`, `YongaTimeoutError`, `YongaAPIError`, `YongaAuthError`, `YongaForbiddenError`, `YongaNotFoundError`, `YongaValidationError`, `YongaRateLimitError`, `YongaQuotaExceededError`, `YongaServerError`.

One deliberate difference: yonga-py validates responses with pydantic and raises `YongaResponseError` (with the raw `body`) when the API returns a shape it can't parse. yonga-js does no runtime validation, so it has no such class; its types describe the documented shape.

| Field | yonga-js | yonga-py |
|---|---|---|
| HTTP status | `status` | `status` |
| API `error.name` | `code` | `code` |
| Details | `details` | `details` |
| Raw body | `body` | `body` |
| Rate-limit headers | `rateLimit` | `rate_limit` |
| Seconds to wait | `retryAfter` | `retry_after` |
| Quota renewal | `resetsAt`, `quota`, `used` | `resets_at`, `quota`, `used` |

## Behaviour

- [ ] Parameters use the API's snake_case names in both (`socket_type`, `power_min`, `search_term`).
- [ ] Config: `YONGA_API_TOKEN`, `YONGA_API_BASE_URL`, `YONGA_TIMEOUT_MS` (15000; 0 or an invalid value means the default), `YONGA_MAX_RETRIES` (2). Explicit options win.
- [ ] Missing token: `YongaConfigError` at the first authenticated request, never in the constructor; `status()` works without a token. The message links register and docs.
- [ ] Retries: 429 rate limit (Yonga or Cloudflare body), 5xx and network errors; wait `Retry-After`, else exponential backoff with jitter (0.5 s × 2ⁿ, max 8 s). Never retry `QuotaExceededError` or a `Retry-After` above 60 s, nor other 4xx.
- [ ] `stations.nearby()` defaults to `fields=summary`; `stations.list()` sends no `fields`.
- [ ] `stations.get()` with a `/` in the id resolves through `search_term` (exact `station_epdk_id` match after Turkish upper-casing, so `i` → `İ` and `ı` → `I`), then gets by id; no match is `YongaNotFoundError`.
- [ ] Responses are never rewritten: coordinates stay strings, booleans stay "true"/"false".
- [ ] `None`/`undefined` query values are dropped; booleans are sent as `true`/`false`.
- [ ] Path segments are URL-encoded.
- [ ] Debug logging goes to stderr and never includes the token.
- [ ] `stations.nearby()` keeps `fields=summary` when `fields` is passed as `undefined` / `None`.
- [ ] `networks.list(network_status=...)` accepts `active`, `inactive` and `all`.
- [ ] `Page.has_next_page` is false when `meta.pagination` is missing, on the last page, or when a page is empty.

## Fixtures

- [ ] `yonga-io-py/fixtures` matches `yonga-js/fixtures` (`scripts/sync-fixtures.sh --check` in yonga-py CI).
- [ ] Both suites cover every file in `fixtures/errors/`.
- [ ] Both READMEs carry the same examples.
