# Parity checklist: yonga-js ↔ yonga-py

Both clients must behave the same. Casing follows each language; everything else matches. Check every item before a release of either package.

## Names

| Concept | yonga-js | yonga-py |
|---|---|---|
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
- [ ] Config: `YONGA_API_TOKEN`, `YONGA_API_BASE_URL`, `YONGA_TIMEOUT_MS` (15000), `YONGA_MAX_RETRIES` (2). Explicit options win.
- [ ] Missing token: `YongaConfigError` at the first authenticated request, never in the constructor; `status()` works without a token. The message links register and docs.
- [ ] Retries: 429 rate limit (Yonga or Cloudflare body), 5xx and network errors; wait `Retry-After`, else exponential backoff with jitter (0.5 s × 2ⁿ, max 8 s). Never retry `QuotaExceededError` or a `Retry-After` above 60 s, nor other 4xx.
- [ ] `stations.nearby()` defaults to `fields=summary`; `stations.list()` sends no `fields`.
- [ ] `stations.get()` with a `/` in the id resolves through `search_term` (exact, case-insensitive `station_epdk_id` match), then gets by id; no match is `YongaNotFoundError`.
- [ ] Responses are never rewritten: coordinates stay strings, booleans stay "true"/"false".
- [ ] `None`/`undefined` query values are dropped; booleans are sent as `true`/`false`.
- [ ] Path segments are URL-encoded.
- [ ] Debug logging never includes the token.
- [ ] `Page.has_next_page` is false when `meta.pagination` is missing, on the last page, or when a page is empty.

## Fixtures

- [ ] `yonga-io-py/fixtures` matches `yonga-js/fixtures` (`scripts/sync-fixtures.sh --check` in yonga-py CI).
- [ ] Both suites cover every file in `fixtures/errors/`.
- [ ] Both READMEs carry the same examples.
