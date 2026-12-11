# Changelog

## 0.1.0 (unreleased)

First release. Supports Yonga API 1.1.x.

- `Yonga` client: token from `YONGA_API_TOKEN`, timeouts, retries, custom `fetch`, debug log without the token.
- Stations: `list`, `nearby`, `get` (id, slug or EPDK id), `map`, `slugs`, `groupByNetwork`, `iterate`.
- Networks: `list`, `get`, `pricing`, `stations`, `iterate`.
- Geo: `regions`, `region`, `cities`, `city`, `districts`, `neighborhoods`.
- Events: `stations`, `networks` changelogs.
- `status()`.
- Typed errors for 401, 403, 404, 422, both 429s, 5xx, timeouts and connection failures.
- Helpers: `toCoordinates`, `toBool`, `speedBucket`, `parseRateLimit`.
- `YONGA_TIMEOUT_MS=0` (or `timeoutMs: 0`) means the default timeout.
- `debug: true` logs to stderr.
- `networks.list()` accepts `network_status: "all"`.
