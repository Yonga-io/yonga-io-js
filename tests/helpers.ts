import { readFileSync } from "node:fs";
import { join } from "node:path";

export interface Fixture {
  recorded: boolean;
  request: { method: string; path: string; query: Record<string, unknown>; auth: boolean };
  status: number;
  headers: Record<string, string>;
  body: unknown;
}

const ROOT = join(import.meta.dirname, "..", "fixtures");

export function fixture(name: string): Fixture {
  return JSON.parse(readFileSync(join(ROOT, `${name}.json`), "utf8")) as Fixture;
}

export function toResponse(f: Pick<Fixture, "status" | "headers" | "body">): Response {
  const body = typeof f.body === "string" ? f.body : JSON.stringify(f.body);
  return new Response(body, { status: f.status, headers: f.headers });
}

export interface Call {
  url: URL;
  headers: Record<string, string>;
}

/** A fetch that answers with the given fixtures (or responses) in order and records each call. */
export function seqFetch(...items: Array<string | Fixture | Error>) {
  const calls: Call[] = [];
  const queue = [...items];
  const fn = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    calls.push({ url: new URL(String(input)), headers: { ...(init?.headers as Record<string, string>) } });
    const next = queue.shift();
    if (next === undefined) throw new Error(`Unexpected request: ${String(input)}`);
    if (next instanceof Error) throw next;
    return toResponse(typeof next === "string" ? fixture(next) : next);
  };
  return { fetch: fn as typeof fetch, calls };
}

/** Query string of a recorded call as a plain object. */
export function query(call: Call): Record<string, string> {
  return Object.fromEntries(call.url.searchParams.entries());
}
