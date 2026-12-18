import { inspect } from "node:util";
import { extractPages, extractRecords } from "./helpers.js";
import type { PageLinkTransport } from "./helpers.js";

export interface PageOptions {
  method?: string;
  body?: unknown;
}

function cloneRequestBody(value: unknown): unknown {
  if (value === null || value === undefined) {
    return null;
  }
  return structuredClone(value);
}

export class Page<T = Record<string, unknown>> {
  readonly #transport: PageLinkTransport;
  readonly #recordsKey: string;
  readonly #method: string;
  readonly #requestBody: unknown;
  readonly #records: T[];
  readonly #pages: Record<string, unknown>;

  constructor(
    transport: PageLinkTransport,
    body: unknown,
    recordsKey: string,
    options: PageOptions = {},
  ) {
    if (transport === null || transport === undefined || typeof transport.followLink !== "function") {
      throw new TypeError("transport must provide followLink");
    }
    if (typeof recordsKey !== "string") {
      throw new TypeError("recordsKey must be a string");
    }
    const method = options.method ?? "GET";
    if (typeof method !== "string") {
      throw new TypeError("method must be a string");
    }
    this.#transport = transport;
    this.#recordsKey = recordsKey;
    this.#method = method.toUpperCase();
    this.#requestBody = cloneRequestBody(options.body);
    this.#records = extractRecords(body, recordsKey) as T[];
    this.#pages = extractPages(body);
  }

  get records(): T[] {
    return this.#records.slice();
  }

  get length(): number {
    return this.#records.length;
  }

  get pages(): Record<string, unknown> {
    return { ...this.#pages };
  }

  hasNextPage(): boolean {
    return this.#nextLink() !== null;
  }

  [Symbol.iterator](): Iterator<T> {
    return this.#records[Symbol.iterator]();
  }

  async nextPage(): Promise<Page<T> | null> {
    const link = this.#nextLink();
    if (link === null) {
      return null;
    }
    return await this.#fetchPage(link);
  }

  async *autoPagingIter(): AsyncGenerator<T, void, void> {
    let page: Page<T> = this;
    const seen = new Set<string>();
    while (true) {
      for (const record of page.#records) {
        yield record;
      }
      const link = page.#nextLink();
      if (link === null || seen.has(link)) {
        return;
      }
      seen.add(link);
      page = await page.#fetchPage(link);
    }
  }

  #nextLink(): string | null {
    const next = this.#pages.next;
    return typeof next === "string" && next !== "" ? next : null;
  }

  async #fetchPage(link: string): Promise<Page<T>> {
    const body = await this.#transport.followLink(link, {
      method: this.#method,
      body: this.#requestBody,
      expect: this.#recordsKey,
    });
    return new Page<T>(this.#transport, body, this.#recordsKey, {
      method: this.#method,
      body: this.#requestBody,
    });
  }

  [inspect.custom](): string {
    return `Page(size=${this.#records.length}, next_page=${this.hasNextPage()})`;
  }

  toString(): string {
    return this[inspect.custom]();
  }
}
