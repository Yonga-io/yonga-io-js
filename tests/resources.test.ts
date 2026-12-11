import { describe, expect, it } from "vitest";
import { Yonga, YongaNotFoundError } from "../src/index.js";
import { type Fixture, fixture, query, seqFetch } from "./helpers.js";

function client(...items: Array<string | Fixture | Error>) {
  const mock = seqFetch(...items);
  return { yonga: new Yonga({ fetch: mock.fetch, token: "t", maxRetries: 0 }), calls: mock.calls };
}

describe("stations", () => {
  it("list returns full rows and pagination", async () => {
    const { yonga, calls } = client("stations/list-full");
    const page = await yonga.stations.list({ city: "ankara", limit: 2 });
    expect(calls[0]?.url.pathname).toBe("/api/charging-stations");
    expect(query(calls[0]!)).toEqual({ city: "ankara", limit: "2" });
    expect(page.data).toHaveLength(2);
    const s = page.data[0]!;
    expect(typeof s.station_epdk_id).toBe("string");
    expect(Array.isArray(s.sockets)).toBe(true);
    expect(["AC", "DC"]).toContain(s.sockets[0]?.socket_type);
    expect(page.pagination?.total_results).toBeGreaterThan(0);
  });

  it("list with fields=summary returns slim rows", async () => {
    const { yonga } = client("stations/list-summary");
    const page = await yonga.stations.list({ city: "ankara", limit: 2, fields: "summary" });
    expect(page.data[0]?.sockets_summary.total).toBeTypeOf("number");
    expect(page.data[0]?.is_green_station).toMatch(/^(true|false)$/);
  });

  it("list with a sparse field list returns only those fields", async () => {
    const { yonga } = client("stations/list-sparse");
    const page = await yonga.stations.list({ fields: "id,name,sockets_summary" });
    expect(Object.keys(page.data[0]!).sort()).toEqual(["id", "name", "sockets_summary"]);
  });

  it("nearby defaults to summary rows and sends the coordinates", async () => {
    const { yonga, calls } = client("stations/nearby");
    const page = await yonga.stations.nearby({
      latitude: 41.0369,
      longitude: 28.985,
      radius: 3,
      socket_type: "DC",
    });
    expect(query(calls[0]!)).toEqual({
      fields: "summary",
      latitude: "41.0369",
      longitude: "28.985",
      radius: "3",
      socket_type: "DC",
    });
    expect(page.data[0]?.distance).toBeTypeOf("number");
    expect(page.data[0]?.sockets_summary.total).toBeTypeOf("number");
  });

  it("nearby lets the caller override fields", async () => {
    const { yonga, calls } = client("stations/list-full");
    await yonga.stations.nearby({ latitude: 1, longitude: 2, fields: "full" });
    expect(query(calls[0]!).fields).toBe("full");
  });

  it("nearby keeps summary rows when fields is passed as undefined", async () => {
    const { yonga, calls } = client("stations/nearby");
    await yonga.stations.nearby({ latitude: 1, longitude: 2, fields: undefined });
    expect(query(calls[0]!).fields).toBe("summary");
  });

  it("get fetches one station by slug", async () => {
    const { yonga, calls } = client("stations/get");
    const res = await yonga.stations.get("corumbel-dc");
    expect(calls[0]?.url.pathname).toBe("/api/charging-stations/corumbel-dc");
    expect(res.data.slug).toBe("corumbel-dc");
    expect(res.data.sockets.length).toBeGreaterThan(0);
  });

  it("get resolves an EPDK id with a slash through search, then fetches by id", async () => {
    const { yonga, calls } = client("stations/search-epdk", "stations/get");
    const res = await yonga.stations.get("ŞRJ/18971");
    expect(query(calls[0]!)).toMatchObject({ search_term: "ŞRJ/18971", fields: "id,station_epdk_id" });
    const id = (fixture("stations/search-epdk").body as { data: Array<{ id: number }> }).data[0]!.id;
    expect(calls[1]?.url.pathname).toBe(`/api/charging-stations/${id}`);
    expect(res.data.station_epdk_id).toBe("ŞRJ/18971");
  });

  it("get throws NotFound when an EPDK id has no exact match", async () => {
    const { yonga } = client("stations/search-epdk");
    await expect(yonga.stations.get("ŞRJ/99999999")).rejects.toBeInstanceOf(YongaNotFoundError);
  });

  it("get encodes path segments", async () => {
    const { yonga, calls } = client("stations/get");
    await yonga.stations.get("a b");
    expect(calls[0]?.url.pathname).toBe("/api/charging-stations/a%20b");
  });

  it("map returns pins for a city", async () => {
    const { yonga, calls } = client("stations/map");
    const res = await yonga.stations.map({ city: "bilecik" });
    expect(calls[0]?.url.pathname).toBe("/api/charging-stations/map");
    expect(res.meta.total).toBe(res.data.length);
  });

  it("slugs returns page paths", async () => {
    const { yonga } = client("stations/slugs");
    const res = await yonga.stations.slugs({ city: "bilecik", web_status: "draft" });
    expect(res.data[0]?.yonga_path).toMatch(/^sarj-istasyonlari\//);
  });

  it("groupByNetwork counts stations per operator", async () => {
    const { yonga, calls } = client("stations/group-by-network");
    const res = await yonga.stations.groupByNetwork({ city: "bilecik" });
    expect(query(calls[0]!)).toEqual({ city: "bilecik", group_by: "network" });
    expect(res.meta.group_by).toBe("network");
    expect(res.data[0]?.station_count).toBeTypeOf("number");
  });

  it("iterate walks every page", async () => {
    const base = fixture("stations/list-sparse");
    const body = base.body as { data: unknown[]; meta: { pagination: Record<string, number> } };
    const page = (n: number): Fixture => ({
      ...base,
      body: {
        ...body,
        meta: { ...body.meta, pagination: { page: n, limit: 2, total_pages: 2, total_results: 4 } },
      },
    });
    const { yonga, calls } = client(page(1), page(2));
    const rows = [];
    for await (const row of yonga.stations.iterate({ fields: "id,name", limit: 2 })) rows.push(row);
    expect(rows).toHaveLength(4);
    expect(calls.map((c) => query(c).page)).toEqual([undefined, "2"]);
  });

  it("iterate stops after the last page", async () => {
    const { yonga, calls } = client("stations/list-last-page");
    const rows = [];
    for await (const row of yonga.stations.iterate({ city: "bilecik", fields: "id,name", limit: 100 }))
      rows.push(row);
    expect(rows.length).toBeGreaterThan(0);
    expect(calls).toHaveLength(1);
  });
});

describe("networks", () => {
  it("list, get, pricing and stations hit the right paths", async () => {
    const { yonga, calls } = client("networks/list", "networks/get", "networks/pricing", "networks/stations");
    const list = await yonga.networks.list({ limit: 2 });
    const zes = await yonga.networks.get("zes");
    const pricing = await yonga.networks.pricing("zes");
    const stations = await yonga.networks.stations("zes", { limit: 2, fields: "summary" });
    expect(calls.map((c) => c.url.pathname)).toEqual([
      "/api/charging-networks",
      "/api/charging-networks/zes",
      "/api/charging-networks/zes/pricing",
      "/api/charging-networks/zes/stations",
    ]);
    expect(list.data[0]?.total_sockets).toBeTypeOf("number");
    expect(zes.data.slug).toBe("zes");
    expect(pricing.data.hasPrices).toBeTypeOf("boolean");
    expect(stations.data[0]?.network?.slug).toBe("zes");
  });
});

describe("geo", () => {
  it("covers regions, cities, districts and neighbourhoods", async () => {
    const { yonga, calls } = client(
      "geo/regions",
      "geo/region",
      "geo/cities",
      "geo/city",
      "geo/districts",
      "geo/neighborhoods",
    );
    const regions = await yonga.geo.regions();
    const marmara = await yonga.geo.region("marmara");
    const cities = await yonga.geo.cities({ limit: 3 });
    const ankara = await yonga.geo.city("ankara");
    const districts = await yonga.geo.districts("ankara", { limit: 3 });
    const mahalles = await yonga.geo.neighborhoods("ankara", "cankaya", { limit: 3 });
    expect(calls.map((c) => c.url.pathname)).toEqual([
      "/api/regions",
      "/api/regions/marmara",
      "/api/cities",
      "/api/cities/ankara",
      "/api/cities/ankara/districts",
      "/api/cities/ankara/districts/cankaya",
    ]);
    expect(regions.data.length).toBe(7);
    expect(marmara.data.top_networks.length).toBeGreaterThan(0);
    expect(cities.data[0]?.plaka_id).toBe("01");
    expect(ankara.data.total_stations).toBeGreaterThan(0);
    expect(districts.data[0]?.coordinates?.lat).toBeTypeOf("number");
    expect(mahalles.data[0]?.mahalle_name).toBeTypeOf("string");
  });
});

describe("events", () => {
  it("returns both changelogs", async () => {
    const { yonga, calls } = client("events/stations", "events/networks");
    const stations = await yonga.events.stations({ days: 7 });
    const networks = await yonga.events.networks({ days: 30 });
    expect(calls.map((c) => [c.url.pathname, query(c).days])).toEqual([
      ["/api/events/stations-changelog", "7"],
      ["/api/events/networks-changelog", "30"],
    ]);
    expect(stations.meta.added_count).toBe(stations.data.added_stations.length);
    expect(Array.isArray(networks.data.removed_networks)).toBe(true);
  });
});
