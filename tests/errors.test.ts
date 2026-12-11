import { afterEach, describe, expect, it, vi } from "vitest";
import {
  Yonga,
  YongaAPIError,
  YongaAuthError,
  YongaConnectionError,
  YongaForbiddenError,
  YongaNotFoundError,
  YongaQuotaExceededError,
  YongaRateLimitError,
  YongaServerError,
  YongaTimeoutError,
  YongaValidationError,
} from "../src/index.js";
import { type Fixture, fixture, seqFetch } from "./helpers.js";

function client(maxRetries: number, ...items: Array<string | Fixture | Error>) {
  const mock = seqFetch(...items);
  return { yonga: new Yonga({ fetch: mock.fetch, token: "t", maxRetries }), calls: mock.calls };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("error mapping", () => {
  const cases: Array<[string, new (...args: never[]) => YongaAPIError, number, string | null]> = [
    ["errors/401-missing-token", YongaAuthError, 401, null],
    ["errors/403-forbidden", YongaForbiddenError, 403, "ForbiddenError"],
    ["errors/404-station", YongaNotFoundError, 404, "NotFoundError"],
    ["errors/404-route", YongaNotFoundError, 404, null],
    ["errors/422-limit", YongaValidationError, 422, "ValidationError"],
    ["errors/429-quota", YongaQuotaExceededError, 429, "QuotaExceededError"],
    ["errors/429-rate-limit", YongaRateLimitError, 429, "TooManyRequestsError"],
    ["errors/429-cloudflare", YongaRateLimitError, 429, "rate_limited"],
    ["errors/500-server", YongaServerError, 500, "InternalServerError"],
  ];

  for (const [name, cls, status, code] of cases) {
    it(`${name} → ${cls.name}`, async () => {
      const { yonga } = client(0, name);
      const err = await yonga.stations.list().catch((e) => e);
      expect(err).toBeInstanceOf(cls);
      expect(err).toBeInstanceOf(YongaAPIError);
      expect(err.status).toBe(status);
      expect(err.code).toBe(code);
      expect(err.name).toBe(cls.name);
      expect(err.message.length).toBeGreaterThan(0);
    });
  }

  it("401 explains where to get a token", async () => {
    const { yonga } = client(0, "errors/401-missing-token");
    const err = await yonga.stations.list().catch((e) => e);
    expect(err.message).toContain("Valid Access token is Required");
    expect(err.message).toContain("dash.yonga.io");
  });

  it("422 carries per-field details", async () => {
    const { yonga } = client(0, "errors/422-limit");
    const err = await yonga.stations.list({ limit: 500 }).catch((e) => e);
    expect(Object.keys(err.details)).toEqual(["limit"]);
  });

  it("quota errors carry resetsAt, quota and used", async () => {
    const { yonga } = client(0, "errors/429-quota");
    const err = await yonga.stations.list().catch((e) => e);
    expect(err.resetsAt).toBe("2026-12-17T09:00:00Z");
    expect(err.quota).toBe(25000);
    expect(err.used).toBe(25000);
  });

  it("rate-limit errors carry retryAfter from the header", async () => {
    const { yonga } = client(0, "errors/429-rate-limit");
    const err = await yonga.stations.list().catch((e) => e);
    expect(err.retryAfter).toBe(2);
  });
});

describe("retries", () => {
  it("retries a 429 rate limit after Retry-After seconds", async () => {
    vi.useFakeTimers();
    const { yonga, calls } = client(2, "errors/429-rate-limit", "stations/list-full");
    const promise = yonga.stations.list();
    await vi.advanceTimersByTimeAsync(1999);
    expect(calls).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    const page = await promise;
    expect(calls).toHaveLength(2);
    expect(page.data.length).toBeGreaterThan(0);
  });

  it("retries the Cloudflare edge limit too", async () => {
    vi.useFakeTimers();
    const { yonga, calls } = client(1, "errors/429-cloudflare", "stations/list-full");
    const promise = yonga.stations.list();
    await vi.advanceTimersByTimeAsync(10_000);
    await promise;
    expect(calls).toHaveLength(2);
  });

  it("retries 5xx with backoff", async () => {
    vi.useFakeTimers();
    const { yonga, calls } = client(2, "errors/500-server", "errors/500-server", "stations/list-full");
    const promise = yonga.stations.list();
    await vi.advanceTimersByTimeAsync(5_000);
    await promise;
    expect(calls).toHaveLength(3);
  });

  it("gives up after maxRetries", async () => {
    vi.useFakeTimers();
    const { yonga, calls } = client(1, "errors/500-server", "errors/500-server");
    const promise = yonga.stations.list().catch((e) => e);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(await promise).toBeInstanceOf(YongaServerError);
    expect(calls).toHaveLength(2);
  });

  it("never retries a spent quota", async () => {
    const { yonga, calls } = client(2, "errors/429-quota");
    await expect(yonga.stations.list()).rejects.toBeInstanceOf(YongaQuotaExceededError);
    expect(calls).toHaveLength(1);
  });

  it("does not wait out a Retry-After longer than a minute", async () => {
    const long = fixture("errors/429-rate-limit");
    long.headers["retry-after"] = "3600";
    const { yonga, calls } = client(2, long);
    const err = await yonga.stations.list().catch((e) => e);
    expect(err).toBeInstanceOf(YongaRateLimitError);
    expect(err.retryAfter).toBe(3600);
    expect(calls).toHaveLength(1);
  });

  it("never retries 4xx other than 429", async () => {
    for (const name of [
      "errors/401-missing-token",
      "errors/403-forbidden",
      "errors/404-station",
      "errors/422-limit",
    ]) {
      const { yonga, calls } = client(2, name);
      await expect(yonga.stations.list()).rejects.toBeInstanceOf(YongaAPIError);
      expect(calls).toHaveLength(1);
    }
  });

  it("retries network errors and then throws YongaConnectionError", async () => {
    vi.useFakeTimers();
    const { yonga, calls } = client(1, new TypeError("fetch failed"), new TypeError("fetch failed"));
    const promise = yonga.stations.list().catch((e) => e);
    await vi.advanceTimersByTimeAsync(5_000);
    const err = await promise;
    expect(err).toBeInstanceOf(YongaConnectionError);
    expect(err.cause).toBeInstanceOf(TypeError);
    expect(calls).toHaveLength(2);
  });
});

describe("timeouts", () => {
  it("aborts a slow request with YongaTimeoutError", async () => {
    const hang: typeof fetch = (_input, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
      });
    const yonga = new Yonga({ fetch: hang, token: "t", timeoutMs: 20, maxRetries: 0 });
    await expect(yonga.stations.list()).rejects.toBeInstanceOf(YongaTimeoutError);
  });
});
