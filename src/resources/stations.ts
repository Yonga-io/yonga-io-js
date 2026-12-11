import type { Yonga } from "../client.js";
import { YongaNotFoundError } from "../errors.js";
import type { Page, YongaResponse } from "../pagination.js";
import type {
  GroupByMeta,
  MapParams,
  MapPin,
  NearbyParams,
  NetworkStationCount,
  SlugsParams,
  StationFilters,
  StationFull,
  StationListParams,
  StationSlug,
  StationSparse,
  StationSummary,
  WebStatus,
} from "../types.js";

const seg = (v: string | number) => encodeURIComponent(String(v));

export class Stations {
  readonly #client: Yonga;

  constructor(client: Yonga) {
    this.#client = client;
  }

  /**
   * `GET /charging-stations`: search and filter stations.
   * Rows are full by default (`fields=full`); pass `fields: "summary"` for slim rows
   * or a sparse list such as `"id,name,sockets_summary"`.
   */
  list(params: StationListParams & { fields: "summary" }): Promise<Page<StationSummary>>;
  list(params?: StationListParams & { fields?: "full" }): Promise<Page<StationFull>>;
  list(params: StationListParams): Promise<Page<StationSparse>>;
  list(params: StationListParams = {}): Promise<Page<StationFull | StationSummary | StationSparse>> {
    return this.#client.page("/charging-stations", { ...params });
  }

  /**
   * Stations near a point, nearest first, with `distance` in km.
   * Unlike `list()`, rows default to `fields=summary`. `radius` is in km (default 10, max 200).
   */
  nearby(params: NearbyParams & { fields?: "summary" }): Promise<Page<StationSummary>>;
  nearby(params: NearbyParams & { fields: "full" }): Promise<Page<StationFull>>;
  nearby(params: NearbyParams): Promise<Page<StationSparse>>;
  nearby(params: NearbyParams): Promise<Page<StationFull | StationSummary | StationSparse>> {
    const { fields = "summary", ...rest } = params;
    return this.#client.page("/charging-stations", { ...rest, fields });
  }

  /**
   * Every row of a listing, across all pages. One request per page.
   * Prefer `meta.pagination.total_results` or `groupByNetwork()` when you only need counts.
   */
  iterate(params: StationListParams & { fields: "summary" }): AsyncGenerator<StationSummary, void, undefined>;
  iterate(params?: StationListParams & { fields?: "full" }): AsyncGenerator<StationFull, void, undefined>;
  iterate(params: StationListParams): AsyncGenerator<StationSparse, void, undefined>;
  async *iterate(
    params: StationListParams = {},
  ): AsyncGenerator<StationFull | StationSummary | StationSparse, void, undefined> {
    yield* await this.list(params as StationListParams & { fields?: "full" });
  }

  /**
   * `GET /charging-stations/{id|slug|EPDK id}`: one station with every socket.
   *
   * The REST route cannot take an EPDK id that contains a slash (e.g. `ŞRJ/18971`),
   * so such ids are resolved with a `search_term` lookup first: two requests.
   */
  async get(idOrSlug: string | number): Promise<YongaResponse<StationFull, Record<string, unknown>>> {
    let key: string | number = idOrSlug;
    if (typeof idOrSlug === "string" && idOrSlug.includes("/")) {
      const hits = await this.list({ search_term: idOrSlug, fields: "id,station_epdk_id", limit: 10 });
      const wanted = idOrSlug.trim().toLocaleUpperCase("tr");
      const match = hits.data.find((r) => r.station_epdk_id?.toLocaleUpperCase("tr") === wanted);
      if (!match?.id) {
        throw new YongaNotFoundError({
          status: 404,
          code: "NotFoundError",
          message: "Charging station not found",
          details: { slug: idOrSlug },
          rateLimit: hits.rateLimit,
        });
      }
      key = match.id;
    }
    return this.#client.request(`/charging-stations/${seg(key)}`);
  }

  /** `GET /charging-stations/map`: every map pin of one city, unpaginated. Public-access stations only. */
  map(params: MapParams): Promise<YongaResponse<MapPin[], { total: number; city: string }>> {
    return this.#client.request("/charging-stations/map", { ...params });
  }

  /** `GET /charging-stations/slugs`: stations with a page on yonga.io (default `web_status=published`). */
  slugs(
    params: SlugsParams = {},
  ): Promise<YongaResponse<StationSlug[], { total: number; web_status: WebStatus }>> {
    return this.#client.request("/charging-stations/slugs", { ...params });
  }

  /** `group_by=network`: station counts per operator for the same filters, in one request. */
  groupByNetwork(
    params: StationFilters & { latitude?: number; longitude?: number; radius?: number } = {},
  ): Promise<YongaResponse<NetworkStationCount[], GroupByMeta>> {
    return this.#client.request("/charging-stations", { ...params, group_by: "network" });
  }
}
