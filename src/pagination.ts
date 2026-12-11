import type { ListMeta, Pagination, RateLimit } from "./types.js";

/** A response from the API: the envelope's `data` and `meta`, plus the rate-limit headers. */
export interface YongaResponse<T, M = ListMeta> {
  data: T;
  meta: M;
  /** `X-RateLimit-Limit` / `X-RateLimit-Remaining` of this response, when sent. */
  rateLimit: RateLimit | null;
  status: number;
}

/**
 * One page of a paginated listing. `for await (const row of page)` walks this
 * page and every page after it, fetching them as needed.
 */
export class Page<T> implements YongaResponse<T[], ListMeta> {
  readonly data: T[];
  readonly meta: ListMeta;
  readonly rateLimit: RateLimit | null;
  readonly status: number;
  readonly #fetchPage: (page: number) => Promise<Page<T>>;

  constructor(response: YongaResponse<T[], ListMeta>, fetchPage: (page: number) => Promise<Page<T>>) {
    this.data = response.data;
    this.meta = response.meta ?? {};
    this.rateLimit = response.rateLimit;
    this.status = response.status;
    this.#fetchPage = fetchPage;
  }

  get pagination(): Pagination | null {
    return this.meta.pagination ?? null;
  }

  hasNextPage(): boolean {
    const p = this.pagination;
    return p !== null && p.page < p.total_pages && this.data.length > 0;
  }

  /** Fetches the next page, or returns null on the last one. */
  async nextPage(): Promise<Page<T> | null> {
    const p = this.pagination;
    if (!p || !this.hasNextPage()) return null;
    return this.#fetchPage(p.page + 1);
  }

  /** Yields every row from this page onwards, one request per page. */
  async *[Symbol.asyncIterator](): AsyncGenerator<T, void, undefined> {
    let page: Page<T> | null = this;
    while (page) {
      yield* page.data;
      page = await page.nextPage();
    }
  }
}
