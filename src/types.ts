// Response and parameter types for the Yonga REST API (v1.1.x).
// Written by hand against recorded responses in fixtures/. Values keep the
// API's own types: station coordinates are strings and booleans are the
// strings "true" / "false". Use the helpers in normalize.ts to convert them.

/** The API sends booleans on station rows as the strings "true" / "false". */
export type BoolString = "true" | "false";

/** Station or network status. */
export type ActiveStatus = "active" | "inactive";
/** Network list filter: `all` returns active and inactive networks. */
export type NetworkStatusFilter = ActiveStatus | "all";

/** Editorial state of a station's public page. */
export type WebStatus = "published" | "draft" | "review";

export interface NamedRef {
  name: string;
  slug: string;
}

export interface LatLng {
  lat: number;
  lng: number;
}

export interface Bounds {
  northeast: LatLng;
  southwest: LatLng;
}

/** Socket counts by power: ultra_fast ≥ 200 kW, very_fast 100–199, fast 23–99, slow 3–22. */
export interface SocketsSummary {
  total: number;
  ultra_fast: number;
  very_fast: number;
  fast: number;
  slow: number;
}

// ── Stations ────────────────────────────────────────────────────────────────

/** A station row with `fields=summary`, and the default for `stations.nearby()`. */
export interface StationSummary {
  id: number;
  name: string;
  slug: string;
  /** Decimal degrees as a string, e.g. "41.03619400". */
  latitude: string | null;
  longitude: string | null;
  /** Kilometres from the query point; null unless latitude/longitude were sent. */
  distance: number | null;
  network: NamedRef | null;
  city: NamedRef | null;
  district: { name: string; slug?: string } | null;
  is_green_station: BoolString;
  yonga_url: string | null;
  map_url: string | null;
  sockets_summary: SocketsSummary;
}

export interface Socket {
  id: number;
  socket_number: string;
  socket_type: "AC" | "DC";
  /** e.g. "DC_CCS", "AC_TYPE2", "DC_CHADEMO". */
  socket_standard: string;
  power_kw: number;
  /** Registry status. Not live occupancy. */
  status: string;
  web_status?: string;
  error_message?: string | null;
  created_at: string;
  updated_at: string;
}

export interface StationNetwork {
  id: number;
  name: string;
  slug: string;
  company_name: string | null;
  phone: string | null;
  email: string | null;
  website_url: string | null;
}

export interface StationCity {
  id: number;
  name: string;
  slug: string;
  plaka?: string;
  tkgm_id?: string;
  osm_relation_id?: string;
  latitude?: number;
  longitude?: number;
}

/** A full station: the default list row (`fields=full`) and the detail response. */
export interface StationFull {
  id: number;
  /** EPDK registry id, e.g. "ŞRJ/18971". */
  station_epdk_id: string;
  /** Normalised EPDK id, e.g. "srj18971". */
  epdk_id: string;
  name: string;
  slug: string;
  network: StationNetwork | null;
  city: StationCity | null;
  district: { id: number; name: string; slug?: string } | null;
  mahalle: { id: number; name: string } | null;
  address: string | null;
  latitude: string | null;
  longitude: string | null;
  /** Detail response only. */
  coordinates?: LatLng | null;
  google_place_id?: string | null;
  phone: string | null;
  email?: string | null;
  service_type: "public" | "private";
  /** Deprecated by the API: read `service_type`. */
  is_public?: BoolString;
  is_green_station: BoolString;
  notes: string | null;
  station_status: ActiveStatus;
  /** Detail response only. */
  web_status?: WebStatus;
  yonga_url: string | null;
  map_url: string | null;
  error_message?: string | null;
  sockets: Socket[];
  distance?: number | null;
  created_at: string;
  updated_at: string;
}

/** A row from a sparse `fields` list: only the named fields are present. */
export type StationSparse = Partial<StationFull> & Partial<StationSummary> & { id?: number };

/** `GET /charging-stations/map`: one map pin. Public-access stations only. */
export interface MapPin {
  id: number;
  slug: string;
  name: string;
  latitude: string | null;
  longitude: string | null;
  network: NamedRef | null;
  sockets_summary: SocketsSummary;
}

/** `GET /charging-stations/slugs`: one station page. */
export interface StationSlug {
  slug: string;
  city_slug: string;
  network_slug: string;
  yonga_path: string;
  yonga_url: string;
  created_at: string;
  updated_at: string;
}

/** `group_by=network`: one row per operator. */
export interface NetworkStationCount {
  network: { id: number; name: string; slug: string; yonga_url?: string | null };
  station_count: number;
}

// ── Networks ────────────────────────────────────────────────────────────────

export interface Network {
  id: number;
  name: string;
  slug: string;
  company_name: string | null;
  description: string | null;
  type?: string | null;
  network_status: ActiveStatus;
  phone: string | null;
  email: string | null;
  logo_url: string | null;
  linkedin_url?: string | null;
  website_url: string | null;
  yonga_url: string | null;
  pricing_url?: string | null;
  app_url_ios: string | null;
  app_url_android: string | null;
  app_url_huawei?: string | null;
  address_street?: string | null;
  /** AC tariff as a string, e.g. "10.99" (TRY per kWh). */
  fiyat_ac: string | null;
  fiyat_dc_fast: string | null;
  fiyat_dc_ultra_fast: string | null;
  /** Tariff note, ending with the date it was last checked. */
  fiyat_desc: string | null;
  data_status?: string;
  error_message?: string | null;
  total_stations: number;
  total_sockets: number;
  /** @deprecated Legacy duplicate of `total_sockets`. */
  totalSockets?: number;
  total_ac_sockets: number;
  total_dc_sockets: number;
  total_power_kw: number;
  created_at: string;
  updated_at: string;
  published_at?: string | null;
}

export interface NetworkPricing {
  id: number;
  name: string;
  slug: string;
  yonga_url: string | null;
  fiyat_ac: string | null;
  fiyat_dc_fast: string | null;
  fiyat_dc_ultra_fast: string | null;
  fiyat_desc: string | null;
  hasPrices: boolean;
}

// ── Geography ───────────────────────────────────────────────────────────────

export interface TopNetwork {
  network: { id: number; name: string; slug: string };
  station_count: number;
}

export interface ChargingTotals {
  total_stations: number;
  total_networks: number;
  total_ac_sockets: number;
  total_dc_sockets: number;
  total_power_kw: number;
  top_networks: TopNetwork[];
}

/** GeoJSON geometry, or a bare coordinate array on some mahalle rows. Only with `populate=polygon`. */
export type Polygon = { type: string; coordinates: unknown } | unknown[] | null;

export interface Region {
  id: number;
  name: string;
  slug: string;
  cities_count?: number;
  coordinates: LatLng | null;
  bounds: Bounds | null;
  cities: City[] | null;
}

export interface RegionDetail extends Region, ChargingTotals {
  polygon: Polygon;
}

export interface City {
  id: number;
  name: string;
  slug: string;
  plaka_id: string;
  tkgm_id: number | string | null;
  osm_relation_id: number | string | null;
  coordinates: LatLng | null;
  bounds: Bounds | null;
  polygon: Polygon;
  created_at?: string;
  updated_at?: string;
}

export interface CityDetail extends City, ChargingTotals {
  districts: District[] | null;
}

export interface District {
  id: number;
  tkgm_id: number | string | null;
  name: string;
  slug: string;
  coordinates: LatLng | null;
  polygon: Polygon;
}

export interface Neighborhood {
  id: number;
  name: string;
  mahalle_name: string;
  slug: string;
  tkgm_id: string | null;
  osm_relation_id: string | null;
  polygon: Polygon;
}

// ── Events ──────────────────────────────────────────────────────────────────

export interface StationChange {
  id: number;
  station_epdk_id: string;
  name: string;
  slug: string;
  network_name?: string | null;
  network_slug?: string | null;
  created_at: string;
  updated_at: string;
}

export interface StationsChangelog {
  added_stations: StationChange[];
  removed_stations: StationChange[];
}

export interface NetworkChange {
  id: number;
  name: string;
  slug: string;
  company_name: string | null;
  type?: string | null;
  network_status?: ActiveStatus;
  created_at: string;
  updated_at: string;
}

export interface NetworksChangelog {
  added_networks: NetworkChange[];
  removed_networks: NetworkChange[];
}

// ── Envelope ────────────────────────────────────────────────────────────────

export interface Pagination {
  page: number;
  limit: number;
  total_pages: number;
  total_results: number;
}

export interface SearchFilters {
  latitude: number | null;
  longitude: number | null;
  radius: number | null;
  search_term: string | null;
}

export interface ListMeta {
  pagination?: Pagination;
  filters?: SearchFilters;
  polygon_detail?: "full" | "simplified" | null;
  [key: string]: unknown;
}

export interface GroupByMeta {
  group_by: "network";
  total_groups: number;
  total_results: number;
  filters?: SearchFilters;
}

export interface ChangelogMeta {
  days: number;
  added_count: number;
  removed_count: number;
}

export interface Status {
  status: number;
  message: string;
  version: string;
  timestamp: string;
}

/** Rate-limit headers of the response. Quota usage is not sent in headers. */
export interface RateLimit {
  limit: number;
  remaining: number;
}

// ── Parameters ──────────────────────────────────────────────────────────────

/** `full` (REST default), `summary`, or a comma-separated sparse list such as "id,name,sockets_summary". */
export type FieldsParam = "full" | "summary" | (string & {});

export interface PageParams {
  page?: number;
  /** Max 100 for stations, networks, regions and cities; 200 for districts and mahalles. */
  limit?: number;
}

export interface StationFilters {
  city?: string;
  district?: string;
  network?: string;
  connector_type?: "CCS2" | "Type2" | "CHAdeMO" | (string & {});
  socket_type?: "AC" | "DC";
  power_min?: number;
  power_max?: number;
  /** Min 3 characters. Accent-insensitive; every whitespace-separated token must match. */
  search_term?: string;
  service_type?: "public" | "private";
  is_green_station?: boolean;
  station_status?: ActiveStatus;
  web_status?: WebStatus;
}

export interface StationListParams extends StationFilters, PageParams {
  fields?: FieldsParam;
  latitude?: number;
  longitude?: number;
  /** Kilometres, 0.1–200, default 10. */
  radius?: number;
}

export interface NearbyParams extends Omit<StationListParams, "latitude" | "longitude"> {
  latitude: number;
  longitude: number;
}

export interface MapParams {
  city: string;
  network?: string;
}

export interface SlugsParams {
  city?: string;
  /** Default `published`. */
  web_status?: WebStatus;
}

export interface NetworkListParams extends PageParams {
  search_term?: string;
  network?: string;
  network_status?: NetworkStatusFilter;
  type?: string;
  hasPrices?: boolean;
}

export interface PolygonParams {
  /** Comma-separated relations, e.g. "polygon" or "districts,polygon". */
  populate?: string;
  polygon_detail?: "simplified" | "full";
}

export interface GeoListParams extends PageParams, PolygonParams {
  search?: string;
}

export interface ChangelogParams {
  /** Look-back window in days. Default 30. */
  days?: number;
}

/** Any query value the client can serialise. */
export type QueryValue = string | number | boolean | null | undefined;
export type Query = Record<string, QueryValue>;
