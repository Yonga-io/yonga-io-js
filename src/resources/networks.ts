import type { Yonga } from "../client.js";
import type { Page, YongaResponse } from "../pagination.js";
import type {
  Network,
  NetworkListParams,
  NetworkPricing,
  StationFull,
  StationListParams,
  StationSparse,
  StationSummary,
} from "../types.js";

const seg = (v: string | number) => encodeURIComponent(String(v));

export class Networks {
  readonly #client: Yonga;

  constructor(client: Yonga) {
    this.#client = client;
  }

  /** `GET /charging-networks`: list and search operators. `search_term` is accent-insensitive. */
  list(params: NetworkListParams = {}): Promise<Page<Network>> {
    return this.#client.page("/charging-networks", { ...params });
  }

  /** Every network, across all pages. */
  async *iterate(params: NetworkListParams = {}): AsyncGenerator<Network, void, undefined> {
    yield* await this.list(params);
  }

  /** `GET /charging-networks/{id|slug}`. */
  get(slug: string | number): Promise<YongaResponse<Network, Record<string, unknown>>> {
    return this.#client.request(`/charging-networks/${seg(slug)}`);
  }

  /** `GET /charging-networks/{slug}/pricing`: tariffs only. */
  pricing(slug: string | number): Promise<YongaResponse<NetworkPricing, Record<string, unknown>>> {
    return this.#client.request(`/charging-networks/${seg(slug)}/pricing`);
  }

  /** `GET /charging-networks/{slug}/stations`: one network's stations. Same parameters as `stations.list()`. */
  stations(
    slug: string | number,
    params: StationListParams & { fields: "summary" },
  ): Promise<Page<StationSummary>>;
  stations(
    slug: string | number,
    params?: StationListParams & { fields?: "full" },
  ): Promise<Page<StationFull>>;
  stations(slug: string | number, params: StationListParams): Promise<Page<StationSparse>>;
  stations(
    slug: string | number,
    params: StationListParams = {},
  ): Promise<Page<StationFull | StationSummary | StationSparse>> {
    return this.#client.page(`/charging-networks/${seg(slug)}/stations`, { ...params });
  }
}
