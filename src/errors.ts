import type { RateLimit } from "./types.js";

export const REGISTER_URL =
  "https://dash.yonga.io/register?utm_source=github&utm_medium=oss&utm_campaign=yonga-io-js";
export const DOCS_URL = "https://yonga.io/docs/";
export const PRICING_URL = "https://yonga.io/platform/fiyatlandirma/";

/** Base class of every error this library throws. */
export class YongaError extends Error {
  override name = "YongaError";
}

/** The client is misconfigured, e.g. no token. Thrown before any request is sent. */
export class YongaConfigError extends YongaError {
  override name = "YongaConfigError";
}

/** The request never got an HTTP response: DNS, TLS, connection reset. */
export class YongaConnectionError extends YongaError {
  override name = "YongaConnectionError";
}

/** The request took longer than `timeoutMs`. */
export class YongaTimeoutError extends YongaConnectionError {
  override name = "YongaTimeoutError";
}

export interface YongaAPIErrorInit {
  status: number;
  message: string;
  /** `error.name` from the API envelope, e.g. "NotFoundError". */
  code?: string | null;
  details?: Record<string, unknown> | null;
  body?: unknown;
  rateLimit?: RateLimit | null;
  retryAfter?: number | null;
}

/** The API answered with an error status. */
export class YongaAPIError extends YongaError {
  override name = "YongaAPIError";
  readonly status: number;
  readonly code: string | null;
  readonly details: Record<string, unknown>;
  /** The parsed response body, whatever its shape. */
  readonly body: unknown;
  readonly rateLimit: RateLimit | null;

  constructor(init: YongaAPIErrorInit) {
    super(init.message);
    this.status = init.status;
    this.code = init.code ?? null;
    this.details = init.details ?? {};
    this.body = init.body;
    this.rateLimit = init.rateLimit ?? null;
  }
}

/** 401: the token is missing, revoked or unknown. */
export class YongaAuthError extends YongaAPIError {
  override name = "YongaAuthError";
}

/** 403: the token lacks the route's ability, or the account lacks API/MCP access. */
export class YongaForbiddenError extends YongaAPIError {
  override name = "YongaForbiddenError";
}

/** 404: unknown slug, id or route. */
export class YongaNotFoundError extends YongaAPIError {
  override name = "YongaNotFoundError";
}

/** 422: a parameter failed validation. `details` maps each field to its messages. */
export class YongaValidationError extends YongaAPIError {
  override name = "YongaValidationError";
}

/** 429 TooManyRequestsError (or the Cloudflare edge limit): wait `retryAfter` seconds. */
export class YongaRateLimitError extends YongaAPIError {
  override name = "YongaRateLimitError";
  /** Seconds to wait, from `Retry-After` or `details.retry_after`. */
  readonly retryAfter: number | null;

  constructor(init: YongaAPIErrorInit) {
    super(init);
    this.retryAfter = init.retryAfter ?? null;
  }
}

/** 429 QuotaExceededError: the monthly quota is spent. Never retried. */
export class YongaQuotaExceededError extends YongaAPIError {
  override name = "YongaQuotaExceededError";
  /** When the quota renews, as an ISO 8601 string. */
  readonly resetsAt: string | null;
  readonly quota: number | null;
  readonly used: number | null;

  constructor(init: YongaAPIErrorInit) {
    super(init);
    const d = this.details;
    this.resetsAt = typeof d.resets_at === "string" ? d.resets_at : null;
    this.quota = typeof d.quota === "number" ? d.quota : null;
    this.used = typeof d.used === "number" ? d.used : null;
  }
}

/** 5xx: the API failed. Retried up to `maxRetries` before this is thrown. */
export class YongaServerError extends YongaAPIError {
  override name = "YongaServerError";
}

export function missingTokenMessage(registerUrl = REGISTER_URL): string {
  return (
    `No Yonga API token. Create a free account at ${registerUrl} and set YONGA_API_TOKEN ` +
    `(or pass { token }). Docs: ${DOCS_URL}`
  );
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function num(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v))) return Number(v);
  return null;
}

/**
 * Builds the right error class from a non-2xx response. Handles the three body
 * shapes the API sends: the `{ data: null, error }` envelope, the 401
 * `{ meta: { message, status } }` body, the route-fallback `{ message, status }`,
 * plus Cloudflare's rate-limit body in front of the API.
 */
export function errorFromResponse(
  status: number,
  body: unknown,
  headers: { get(name: string): string | null },
  rateLimit: RateLimit | null,
): YongaAPIError {
  let message = `HTTP ${status}`;
  let code: string | null = null;
  let details: Record<string, unknown> = {};

  if (isRecord(body)) {
    if (isRecord(body.error)) {
      const e = body.error;
      if (typeof e.message === "string") message = e.message;
      if (typeof e.name === "string") code = e.name;
      if (isRecord(e.details)) details = e.details;
    } else if (isRecord(body.meta) && typeof body.meta.message === "string") {
      message = body.meta.message;
    } else if (typeof body.message === "string") {
      message = body.message;
    } else if (body.cloudflare_error === true) {
      code = typeof body.error_name === "string" ? body.error_name : "cloudflare";
      message = typeof body.title === "string" ? body.title : message;
      if (body.retry_after !== undefined) details = { retry_after: body.retry_after };
    }
  } else if (typeof body === "string" && body.trim() !== "") {
    message = body.trim().slice(0, 200);
  }

  const init: YongaAPIErrorInit = { status, message, code, details, body, rateLimit };

  switch (status) {
    case 401:
      return new YongaAuthError({
        ...init,
        message: `${message}. Check YONGA_API_TOKEN; create a token at https://dash.yonga.io (account: ${REGISTER_URL}).`,
      });
    case 403:
      return new YongaForbiddenError(init);
    case 404:
      return new YongaNotFoundError(init);
    case 422:
      return new YongaValidationError(init);
    case 429: {
      if (code === "QuotaExceededError") {
        const err = new YongaQuotaExceededError(init);
        return err;
      }
      const retryAfter = num(headers.get("retry-after")) ?? num(details.retry_after);
      return new YongaRateLimitError({ ...init, retryAfter });
    }
    default:
      if (status >= 500) return new YongaServerError(init);
      return new YongaAPIError(init);
  }
}
