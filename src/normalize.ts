// Helpers that turn the API's raw values into plain JS values.
// Responses are never rewritten: call these where you need numbers or booleans.

import type { RateLimit } from "./types.js";

export type SpeedBucket = "ultra_fast" | "very_fast" | "fast" | "slow";

export interface Coordinates {
  latitude: number;
  longitude: number;
}

function toNumber(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string" || v.trim() === "") return null;
  const n = Number(v.trim().replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

/**
 * Reads a row's coordinates as numbers. Works on station rows (string
 * `latitude`/`longitude`) and geo rows (`coordinates: { lat, lng }`).
 * Returns null when either value is missing or not a number.
 */
export function toCoordinates(row: {
  latitude?: unknown;
  longitude?: unknown;
  coordinates?: { lat?: unknown; lng?: unknown } | null;
}): Coordinates | null {
  const latitude = toNumber(row.latitude ?? row.coordinates?.lat);
  const longitude = toNumber(row.longitude ?? row.coordinates?.lng);
  if (latitude === null || longitude === null) return null;
  return { latitude, longitude };
}

/** "true" → true, "false" → false. Real booleans pass through; anything else is null. */
export function toBool(value: unknown): boolean | null {
  if (typeof value === "boolean") return value;
  if (value === "true" || value === "1" || value === 1) return true;
  if (value === "false" || value === "0" || value === 0) return false;
  return null;
}

/**
 * The speed bucket a socket's power falls in, as used by `sockets_summary`:
 * ultra_fast ≥ 200 kW, very_fast 100–199, fast 23–99, slow 3–22.
 * Returns null below 3 kW or for a non-number.
 */
export function speedBucket(powerKw: unknown): SpeedBucket | null {
  const kw = toNumber(powerKw);
  if (kw === null || kw < 3) return null;
  if (kw >= 200) return "ultra_fast";
  if (kw >= 100) return "very_fast";
  if (kw >= 23) return "fast";
  return "slow";
}

/** Reads `X-RateLimit-Limit` / `X-RateLimit-Remaining`. Null when the response has neither. */
export function parseRateLimit(headers: { get(name: string): string | null }): RateLimit | null {
  const limit = toNumber(headers.get("x-ratelimit-limit"));
  const remaining = toNumber(headers.get("x-ratelimit-remaining"));
  if (limit === null || remaining === null) return null;
  return { limit, remaining };
}
