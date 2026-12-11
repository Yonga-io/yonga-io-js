import {
  errorFromResponse,
  missingTokenMessage,
  YongaConfigError,
  YongaConnectionError,
  YongaError,
  YongaRateLimitError,
  YongaServerError,
  YongaTimeoutError,
} from "./errors.js";
import { parseRateLimit } from "./normalize.js";
import { Page, type YongaResponse } from "./pagination.js";
import { Events } from "./resources/events.js";
import { Geo } from "./resources/geo.js";
import { Networks } from "./resources/networks.js";
import { Stations } from "./resources/stations.js";
import type { ListMeta, Query, Status } from "./types.js";
import { VERSION } from "./version.js";

export const DEFAULT_BASE_URL = "https://dash.yonga.io/api";
export const DEFAULT_TIMEOUT_MS = 15_000;
export const DEFAULT_MAX_RETRIES = 2;
/** A `Retry-After` longer than this is not waited out; the error is thrown instead. */
export const MAX_RETRY_DELAY_MS = 60_000;

export interface YongaOptions {
  /** Bearer token. Default: `YONGA_API_TOKEN`. */
  token?: string;
  /** Default: `YONGA_API_BASE_URL`, else https://dash.yonga.io/api */
  baseUrl?: string;
  /** Per-request timeout. Default: `YONGA_TIMEOUT_MS`, else 15000. */
  timeoutMs?: number;
  /** Retries on 429 rate limits, 5xx and network errors. Default: `YONGA_MAX_RETRIES`, else 2. */
  maxRetries?: number;
  /** A custom `fetch`, e.g. for proxies or tests. Default: the global `fetch`. */
  fetch?: typeof fetch;
  /** Extra headers on every request. */
  headers?: Record<string, string>;
  /** Log one line per request (method, URL, status, time). Never logs the token. */
  debug?: boolean | ((line: string) => void);
}

export interface RequestOptions {
  /** Send the bearer token. Only `/status` is public. Default true. */
  auth?: boolean;
}

type Env = Record<string, string | undefined>;

function readEnv(): Env {
  const proc = (globalThis as { process?: { env?: Env } }).process;
  return proc?.env ?? {};
}

function envInt(value: string | undefined): number | undefined {
  if (value === undefined || value.trim() === "") return undefined;
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 ? n : undefined;
}

/** A timeout of 0 would abort every request, so 0 (or anything not positive) means "use the default". */
function positive(n: number | undefined): number | undefined {
  return n !== undefined && Number.isFinite(n) && n > 0 ? n : undefined;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function backoffMs(attempt: number): number {
  const base = Math.min(8_000, 500 * 2 ** attempt);
  return base / 2 + Math.random() * (base / 2);
}

function buildQuery(query: Query | undefined): string {
  if (!query) return "";
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null) continue;
    params.set(key, String(value));
  }
  const s = params.toString();
  return s ? `?${s}` : "";
}

/**
 * Client for the Yonga REST API.
 *
 * ```ts
 * const yonga = new Yonga(); // reads YONGA_API_TOKEN
 * const { data } = await yonga.stations.nearby({ latitude: 41.0082, longitude: 28.9784, radius: 3 });
 * ```
 */
export class Yonga {
  readonly baseUrl: string;
  readonly timeoutMs: number;
  readonly maxRetries: number;

  readonly stations: Stations;
  readonly networks: Networks;
  readonly geo: Geo;
  readonly events: Events;

  readonly #token: string | undefined;
  readonly #fetch: typeof fetch;
  readonly #headers: Record<string, string>;
  readonly #log: ((line: string) => void) | null;

  constructor(options: YongaOptions = {}) {
    const env = readEnv();
    this.#token = options.token ?? (env.YONGA_API_TOKEN?.trim() || undefined);
    this.baseUrl = (options.baseUrl ?? env.YONGA_API_BASE_URL ?? DEFAULT_BASE_URL).replace(/\/+$/, "");
    this.timeoutMs =
      positive(options.timeoutMs) ?? positive(envInt(env.YONGA_TIMEOUT_MS)) ?? DEFAULT_TIMEOUT_MS;
    this.maxRetries = options.maxRetries ?? envInt(env.YONGA_MAX_RETRIES) ?? DEFAULT_MAX_RETRIES;

    const f = options.fetch ?? globalThis.fetch;
    if (typeof f !== "function") {
      throw new YongaConfigError("No fetch implementation found. Use Node 20+ or pass { fetch }.");
    }
    this.#fetch = f;
    this.#headers = options.headers ?? {};
    this.#log =
      options.debug === true
        ? (line) => console.error(line)
        : typeof options.debug === "function"
          ? options.debug
          : null;

    this.stations = new Stations(this);
    this.networks = new Networks(this);
    this.geo = new Geo(this);
    this.events = new Events(this);
  }

  /** `GET /status`: public health check. Needs no token and does not count against the quota. */
  async status(): Promise<Status> {
    const res = await this.request<unknown, unknown>("/status", undefined, { auth: false });
    return res.data as Status;
  }

  /**
   * Sends a GET request and returns the parsed envelope. Resources call this;
   * use it directly for endpoints this library does not wrap yet.
   */
  async request<T, M = ListMeta>(
    path: string,
    query?: Query,
    options: RequestOptions = {},
  ): Promise<YongaResponse<T, M>> {
    const auth = options.auth ?? true;
    if (auth && !this.#token) throw new YongaConfigError(missingTokenMessage());

    const url = `${this.baseUrl}${path}${buildQuery(query)}`;
    const headers: Record<string, string> = {
      Accept: "application/json",
      "User-Agent": `yonga-js/${VERSION}`,
      ...this.#headers,
    };
    if (auth && this.#token) headers.Authorization = `Bearer ${this.#token}`;

    for (let attempt = 0; ; attempt++) {
      const started = Date.now();
      let res: Response;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.timeoutMs);
      try {
        res = await this.#fetch(url, { method: "GET", headers, signal: controller.signal });
      } catch (cause) {
        clearTimeout(timer);
        const err = controller.signal.aborted
          ? new YongaTimeoutError(`GET ${url} timed out after ${this.timeoutMs} ms`, { cause })
          : new YongaConnectionError(`GET ${url} failed: ${(cause as Error)?.message ?? cause}`, { cause });
        this.#log?.(`[yonga] GET ${url} -> ${err.name} (${Date.now() - started} ms)`);
        if (attempt < this.maxRetries) {
          await sleep(backoffMs(attempt));
          continue;
        }
        throw err;
      }

      let body: unknown;
      try {
        const text = await res.text();
        try {
          body = text === "" ? null : JSON.parse(text);
        } catch {
          body = text;
        }
      } catch (cause) {
        throw new YongaConnectionError(`GET ${url}: could not read the response body`, { cause });
      } finally {
        clearTimeout(timer);
      }
      this.#log?.(`[yonga] GET ${url} -> ${res.status} (${Date.now() - started} ms)`);

      const rateLimit = parseRateLimit(res.headers);

      if (res.ok) {
        if (body === null || typeof body !== "object") {
          throw new YongaError(`GET ${url}: expected a JSON body, got ${typeof body}`);
        }
        const envelope = body as { data?: unknown; meta?: unknown };
        // /status has no envelope: return the whole body as data.
        const data = "data" in envelope ? envelope.data : body;
        const meta = "data" in envelope ? (envelope.meta ?? {}) : {};
        return { data: data as T, meta: meta as M, rateLimit, status: res.status };
      }

      const err = errorFromResponse(res.status, body, res.headers, rateLimit);
      const retryable = err instanceof YongaRateLimitError || err instanceof YongaServerError;
      if (retryable && attempt < this.maxRetries) {
        const wait =
          err instanceof YongaRateLimitError && err.retryAfter !== null
            ? err.retryAfter * 1000
            : backoffMs(attempt);
        if (wait <= MAX_RETRY_DELAY_MS) {
          await sleep(wait);
          continue;
        }
      }
      throw err;
    }
  }

  /** @internal Wraps a list request in a `Page` that can fetch its neighbours. */
  async page<T>(path: string, query: Query = {}): Promise<Page<T>> {
    const fetchPage = (page: number): Promise<Page<T>> => this.page<T>(path, { ...query, page });
    const res = await this.request<T[], ListMeta>(path, query);
    return new Page<T>(res, fetchPage);
  }
}
