import type { Yonga } from "../client.js";
import type { YongaResponse } from "../pagination.js";
import type { ChangelogMeta, ChangelogParams, NetworksChangelog, StationsChangelog } from "../types.js";

/** Changelogs of what was added or deactivated in the last N days. Needs the `stats:read` ability. */
export class Events {
  readonly #client: Yonga;

  constructor(client: Yonga) {
    this.#client = client;
  }

  /** `GET /events/stations-changelog`. Default window: 30 days. */
  stations(params: ChangelogParams = {}): Promise<YongaResponse<StationsChangelog, ChangelogMeta>> {
    return this.#client.request("/events/stations-changelog", { ...params });
  }

  /** `GET /events/networks-changelog`. Default window: 30 days. */
  networks(params: ChangelogParams = {}): Promise<YongaResponse<NetworksChangelog, ChangelogMeta>> {
    return this.#client.request("/events/networks-changelog", { ...params });
  }
}
