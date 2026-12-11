import { describe, expect, it } from "vitest";
import { parseRateLimit, speedBucket, toBool, toCoordinates } from "../src/index.js";

describe("toCoordinates", () => {
  it("parses string coordinates on station rows", () => {
    expect(toCoordinates({ latitude: "41.03619400", longitude: "28.98627800" })).toEqual({
      latitude: 41.036194,
      longitude: 28.986278,
    });
  });
  it("reads geo coordinates", () => {
    expect(toCoordinates({ coordinates: { lat: 39.9, lng: 32.8 } })).toEqual({
      latitude: 39.9,
      longitude: 32.8,
    });
  });
  it("accepts comma decimals", () => {
    expect(toCoordinates({ latitude: "39,9387", longitude: "32,85" })).toEqual({
      latitude: 39.9387,
      longitude: 32.85,
    });
  });
  it("returns null when a value is missing", () => {
    expect(toCoordinates({ latitude: null, longitude: "28.9" })).toBeNull();
    expect(toCoordinates({ latitude: "", longitude: "" })).toBeNull();
  });
});

describe("toBool", () => {
  it("maps the API's boolean strings", () => {
    expect(toBool("true")).toBe(true);
    expect(toBool("false")).toBe(false);
    expect(toBool(true)).toBe(true);
    expect(toBool(null)).toBeNull();
    expect(toBool("yes")).toBeNull();
  });
});

describe("speedBucket", () => {
  it.each([
    [350, "ultra_fast"],
    [200, "ultra_fast"],
    [199, "very_fast"],
    [100, "very_fast"],
    [99, "fast"],
    [23, "fast"],
    [22, "slow"],
    [3, "slow"],
    [2, null],
    ["150", "very_fast"],
    [null, null],
  ])("%s kW → %s", (kw, bucket) => {
    expect(speedBucket(kw)).toBe(bucket);
  });
});

describe("parseRateLimit", () => {
  it("reads both headers", () => {
    const h = new Headers({ "x-ratelimit-limit": "60", "x-ratelimit-remaining": "12" });
    expect(parseRateLimit(h)).toEqual({ limit: 60, remaining: 12 });
  });
  it("is null without them", () => {
    expect(parseRateLimit(new Headers())).toBeNull();
  });
});
