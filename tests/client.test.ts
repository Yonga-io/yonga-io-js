import { afterEach, describe, expect, it, vi } from "vitest";
import { Yonga, YongaConfigError } from "../src/index.js";
import { seqFetch } from "./helpers.js";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("configuration", () => {
  it("fails at the first request with a helpful message when no token is set", async () => {
    vi.stubEnv("YONGA_API_TOKEN", "");
    const { fetch, calls } = seqFetch();
    const yonga = new Yonga({ fetch });
    const err = await yonga.stations.list().catch((e) => e);
    expect(err).toBeInstanceOf(YongaConfigError);
    expect(err.message).toContain("https://dash.yonga.io/register");
    expect(err.message).toContain("YONGA_API_TOKEN");
    expect(err.message).toContain("https://yonga.io/docs/");
    expect(calls).toHaveLength(0);
  });

  it("calls /status without a token", async () => {
    vi.stubEnv("YONGA_API_TOKEN", "");
    const { fetch, calls } = seqFetch("status");
    const status = await new Yonga({ fetch }).status();
    expect(status.version).toMatch(/^1\.1\./);
    expect(calls[0]?.headers.Authorization).toBeUndefined();
    expect(calls[0]?.url.pathname).toBe("/api/status");
  });

  it("reads token, base URL, timeout and retries from the environment", async () => {
    vi.stubEnv("YONGA_API_TOKEN", "env-token");
    vi.stubEnv("YONGA_API_BASE_URL", "https://dash.example.test/api/");
    vi.stubEnv("YONGA_TIMEOUT_MS", "5000");
    vi.stubEnv("YONGA_MAX_RETRIES", "0");
    const { fetch, calls } = seqFetch("stations/list-full");
    const yonga = new Yonga({ fetch });
    expect(yonga.timeoutMs).toBe(5000);
    expect(yonga.maxRetries).toBe(0);
    await yonga.stations.list({ limit: 2 });
    expect(`${calls[0]!.url.origin}${calls[0]!.url.pathname}`).toBe(
      "https://dash.example.test/api/charging-stations",
    );
    expect(calls[0]?.headers.Authorization).toBe("Bearer env-token");
  });

  it("treats a timeout of 0 as the default instead of aborting every request", async () => {
    vi.stubEnv("YONGA_TIMEOUT_MS", "0");
    expect(new Yonga({ token: "t" }).timeoutMs).toBe(15_000);
    expect(new Yonga({ token: "t", timeoutMs: 0 }).timeoutMs).toBe(15_000);
  });

  it("prefers explicit options over the environment", async () => {
    vi.stubEnv("YONGA_API_TOKEN", "env-token");
    const { fetch, calls } = seqFetch("stations/list-full");
    await new Yonga({ fetch, token: "explicit" }).stations.list();
    expect(calls[0]?.headers.Authorization).toBe("Bearer explicit");
  });

  it("sends a User-Agent and custom headers", async () => {
    const { fetch, calls } = seqFetch("stations/list-full");
    await new Yonga({ fetch, token: "t", headers: { "X-Trace": "1" } }).stations.list();
    expect(calls[0]?.headers["User-Agent"]).toMatch(/^yonga-js\//);
    expect(calls[0]?.headers["X-Trace"]).toBe("1");
  });

  it("never writes the token to the debug log", async () => {
    const lines: string[] = [];
    const { fetch } = seqFetch("stations/list-full");
    await new Yonga({ fetch, token: "secret-token-123", debug: (l) => lines.push(l) }).stations.list();
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain("GET https://dash.yonga.io/api/charging-stations -> 200");
    expect(lines.join("\n")).not.toContain("secret-token-123");
  });

  it("drops undefined and null query values and serialises booleans", async () => {
    const { fetch, calls } = seqFetch("stations/list-full");
    await new Yonga({ fetch, token: "t" }).stations.list({
      city: undefined,
      is_green_station: true,
      limit: 2,
    });
    expect(Object.fromEntries(calls[0]!.url.searchParams)).toEqual({ is_green_station: "true", limit: "2" });
  });

  it("exposes rate-limit headers on responses", async () => {
    const { fetch } = seqFetch("stations/list-full");
    const page = await new Yonga({ fetch, token: "t" }).stations.list();
    expect(page.rateLimit).toEqual({ limit: 1000, remaining: 999 });
  });
});
