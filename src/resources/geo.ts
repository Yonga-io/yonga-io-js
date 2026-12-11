import type { Yonga } from "../client.js";
import type { Page, YongaResponse } from "../pagination.js";
import type {
  City,
  CityDetail,
  District,
  GeoListParams,
  Neighborhood,
  PolygonParams,
  Region,
  RegionDetail,
} from "../types.js";

const seg = (v: string | number) => encodeURIComponent(String(v));

type DetailMeta = { polygon_detail: "full" | "simplified" | null };

/** Turkey's geography: regions (bölge) → cities (il) → districts (ilçe) → neighbourhoods (mahalle). */
export class Geo {
  readonly #client: Yonga;

  constructor(client: Yonga) {
    this.#client = client;
  }

  /** `GET /regions`: the 7 regions. */
  regions(params: GeoListParams = {}): Promise<Page<Region>> {
    return this.#client.page("/regions", { ...params });
  }

  /** `GET /regions/{slug}`: one region with charging totals and `top_networks`. */
  region(
    slug: string | number,
    params: PolygonParams = {},
  ): Promise<YongaResponse<RegionDetail, DetailMeta>> {
    return this.#client.request(`/regions/${seg(slug)}`, { ...params });
  }

  /** `GET /cities`: the 81 cities (il). */
  cities(params: GeoListParams = {}): Promise<Page<City>> {
    return this.#client.page("/cities", { ...params });
  }

  /** `GET /cities/{slug|plaka|tkgm_id|id}`: one city with charging totals and `top_networks`. */
  city(slug: string | number, params: PolygonParams = {}): Promise<YongaResponse<CityDetail, DetailMeta>> {
    return this.#client.request(`/cities/${seg(slug)}`, { ...params });
  }

  /** `GET /cities/{city}/districts`: a city's districts (ilçe). */
  districts(city: string | number, params: GeoListParams = {}): Promise<Page<District>> {
    return this.#client.page(`/cities/${seg(city)}/districts`, { ...params });
  }

  /** `GET /cities/{city}/districts/{district}`: a district's neighbourhoods (mahalle). */
  neighborhoods(
    city: string | number,
    district: string | number,
    params: GeoListParams = {},
  ): Promise<Page<Neighborhood>> {
    return this.#client.page(`/cities/${seg(city)}/districts/${seg(district)}`, { ...params });
  }
}
