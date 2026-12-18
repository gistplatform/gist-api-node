import http from "node:http";
import https from "node:https";
import type {
  ClientRequest,
  IncomingHttpHeaders,
  IncomingMessage,
  RequestOptions as NodeRequestOptions,
} from "node:http";
import type { Socket } from "node:net";
import { inspect } from "node:util";
import { ApiError, ConnectionError, RateLimitError } from "./errors.js";
import type { HttpHeaders } from "./errors.js";
import { appendQuery, resolvePaginationLink } from "./helpers.js";
import type { PageLinkOptions, PageLinkTransport } from "./helpers.js";
import {
  normalizeBaseUrl,
  normalizeToken,
  validateMaxRetries,
  validateTimeout,
} from "./validation.js";
import { VERSION } from "./version.js";

const RETRYABLE_GET_STATUSES = new Set([502, 503, 504]);
const METHODS = new Set(["GET", "POST", "PATCH", "DELETE"]);

export interface TransportOptions {
  accessToken: string;
  baseUrl?: string;
  openTimeout?: number;
  readTimeout?: number;
  maxRetries?: number;
  pause?: (seconds: number) => void | Promise<void>;
  clock?: () => number;
  uniform?: (low: number, high: number) => number;
}

export interface RequestOptions {
  query?: Record<string, unknown> | null;
  body?: unknown;
  expect?: string;
  content?: Uint8Array;
  contentType?: string;
}

interface PreparedRequest {
  method: string;
  fullPath: string;
  headers: Record<string, string>;
  payload: Buffer | undefined;
  expect: string | null;
}

interface RawResponse {
  status: number;
  headers: HttpHeaders;
  body: string;
}

type FailurePhase = "connect" | "tls" | "request";
type FailureKind =
  | "connect"
  | "connect_timeout"
  | "tls"
  | "read_timeout"
  | "host_unreachable"
  | "request";

interface FailureData {
  phase: FailurePhase;
  kind: FailureKind;
  cause: unknown;
}

class TransportFailure extends Error {
  readonly failure: FailureData;

  constructor(failure: FailureData) {
    super("transport failure");
    this.failure = failure;
  }
}

function normalizeMethod(method: unknown): string {
  if (typeof method !== "string") {
    throw new TypeError("method must be a string");
  }
  const normalized = method.toUpperCase();
  if (!METHODS.has(normalized)) {
    throw new RangeError(`unsupported HTTP method: ${String(method)}`);
  }
  return normalized;
}

function normalizeResponseHeaders(headers: IncomingHttpHeaders): HttpHeaders {
  const result: HttpHeaders = {};
  for (const [key, value] of Object.entries(headers)) {
    if (value === undefined) {
      continue;
    }
    result[key.toLowerCase()] = Array.isArray(value)
      ? value.map((item) => String(item))
      : String(value);
  }
  return result;
}

function hasErrorBody(data: unknown, expect: string | null): boolean {
  if (
    expect === null ||
    typeof data !== "object" ||
    data === null ||
    Array.isArray(data)
  ) {
    return false;
  }
  if (Object.prototype.hasOwnProperty.call(data, expect)) {
    return false;
  }
  const errors = (data as Record<string, unknown>).errors;
  if (typeof errors === "string") {
    return errors.trim() !== "";
  }
  if (Array.isArray(errors)) {
    return errors.length > 0;
  }
  if (typeof errors === "object" && errors !== null) {
    return Object.keys(errors).length > 0;
  }
  return false;
}

function decodeResponse(
  status: number,
  headers: HttpHeaders,
  body: string,
  expect: string | null,
): unknown {
  if (status < 200 || status > 299) {
    throw ApiError.fromResponse({ status, headers, body });
  }
  let data: unknown;
  if (body.trim() === "") {
    data = null;
  } else {
    try {
      data = JSON.parse(body);
    } catch {
      throw new ApiError(`Invalid JSON in response (HTTP ${status})`, {
        status,
        headers,
        body,
      });
    }
  }
  if (hasErrorBody(data, expect)) {
    throw ApiError.fromErrorBody({ status, headers, body });
  }
  return data;
}

const TLS_MESSAGE_MARKERS = [
  "certificate verify failed",
  "certificate_verify_failed",
  "certificate",
  "self signed",
  "self-signed",
  "unable to verify",
  "wrong version number",
  "ssl error",
  "tls error",
  "sslerror",
  "tlserror",
  "[ssl",
  "ssl:",
  "ssl_connect",
  "ssl_error",
  "openssl",
  "tls handshake",
  "ssl handshake",
  "handshake failure",
];

function isTlsCause(code: string, lowerName: string, lowerMessage: string): boolean {
  if (
    code.startsWith("ERR_TLS_") ||
    code.startsWith("ERR_SSL_") ||
    code.startsWith("CERT_") ||
    code === "DEPTH_ZERO_SELF_SIGNED_CERT" ||
    code === "SELF_SIGNED_CERT_IN_CHAIN" ||
    code === "UNABLE_TO_VERIFY_LEAF_SIGNATURE" ||
    code === "ERR_TLS_CERT_ALTNAME_INVALID"
  ) {
    return true;
  }
  if (lowerName.includes("ssl") || lowerName.includes("tls")) {
    return true;
  }
  return TLS_MESSAGE_MARKERS.some((marker) => lowerMessage.includes(marker));
}

function classifyFailure(error: unknown, connected: boolean): FailureData {
  const cause = error instanceof Error ? error : new Error(String(error));
  const withCode = cause as Error & { code?: unknown };
  const code = typeof withCode.code === "string" ? withCode.code : "";
  const constructorName =
    typeof cause.constructor === "function" && cause.constructor.name
      ? cause.constructor.name
      : "Error";
  const names = `${cause.name} ${constructorName}`.toLowerCase();
  const message = typeof cause.message === "string" ? cause.message : "";
  const lowerMessage = message.toLowerCase();

  const isTimeout =
    code === "ETIMEDOUT" ||
    code === "ESOCKETTIMEDOUT" ||
    names.includes("timeout");
  if (isTimeout) {
    if (names.includes("readtimeout") || names.includes("read timeout")) {
      return { phase: "request", kind: "read_timeout", cause };
    }
    if (names.includes("connecttimeout") || names.includes("connect timeout")) {
      return { phase: "connect", kind: "connect_timeout", cause };
    }
    return connected
      ? { phase: "request", kind: "read_timeout", cause }
      : { phase: "connect", kind: "connect_timeout", cause };
  }

  if (isTlsCause(code, names, lowerMessage)) {
    return connected
      ? { phase: "request", kind: "request", cause }
      : { phase: "tls", kind: "tls", cause };
  }

  const hostUnreachable =
    code === "EHOSTUNREACH" ||
    code === "ENETUNREACH" ||
    lowerMessage.includes("host unreachable") ||
    lowerMessage.includes("no route to host");
  if (hostUnreachable) {
    return connected
      ? { phase: "request", kind: "host_unreachable", cause }
      : { phase: "connect", kind: "connect", cause };
  }

  return connected
    ? { phase: "request", kind: "request", cause }
    : { phase: "connect", kind: "connect", cause };
}

function formatConnectionError(failure: FailureData): string {
  const cause = failure.cause;
  const message =
    cause instanceof Error ? cause.message : String(cause);
  if (failure.kind === "tls") {
    return `TLS error: ${message}`;
  }
  if (failure.kind === "read_timeout") {
    return `read timeout: ${message}`;
  }
  if (failure.kind === "host_unreachable") {
    return `host unreachable error: ${message}`;
  }
  const name =
    cause instanceof Error
      ? cause.constructor?.name || cause.name || "Error"
      : "Error";
  return `${name}: ${message}`;
}

function shouldRetryApiError(method: string, error: ApiError): boolean {
  if (error.status === 429) {
    return true;
  }
  return method === "GET" && error.status !== null && RETRYABLE_GET_STATUSES.has(error.status);
}

function shouldRetryFailure(method: string, failure: FailureData): boolean {
  if (failure.phase === "connect") {
    return true;
  }
  if (failure.phase === "tls") {
    return false;
  }
  return method === "GET";
}

export class Transport implements PageLinkTransport {
  readonly #token: string;
  readonly #baseUrl: string;
  readonly #protocol: "http:" | "https:";
  readonly #hostname: string;
  readonly #port: number | undefined;
  readonly #basePath: string;
  readonly #openTimeout: number;
  readonly #readTimeout: number;
  readonly #maxRetries: number;
  readonly #pause: ((seconds: number) => void | Promise<void>) | undefined;
  readonly #clock: () => number;
  readonly #uniform: (low: number, high: number) => number;

  constructor(options: TransportOptions) {
    this.#token = normalizeToken(options.accessToken);
    this.#baseUrl = normalizeBaseUrl(options.baseUrl);
    this.#maxRetries = validateMaxRetries(options.maxRetries);
    this.#openTimeout = validateTimeout("openTimeout", options.openTimeout, 5);
    this.#readTimeout = validateTimeout("readTimeout", options.readTimeout, 30);
    this.#pause = options.pause;
    this.#clock = options.clock ?? (() => Date.now() / 1000);
    this.#uniform =
      options.uniform ?? ((low, high) => low + Math.random() * (high - low));
    const parsed = new URL(this.#baseUrl);
    this.#protocol = parsed.protocol === "https:" ? "https:" : "http:";
    this.#hostname = parsed.hostname.replace(/^\[|\]$/g, "");
    this.#port = parsed.port === "" ? undefined : Number(parsed.port);
    this.#basePath =
      parsed.pathname === "/" ? "" : parsed.pathname.replace(/\/+$/, "");
  }

  get baseUrl(): string {
    return this.#baseUrl;
  }

  [inspect.custom](): string {
    return `Transport(baseUrl=${JSON.stringify(this.#baseUrl)})`;
  }

  toString(): string {
    return `Transport(baseUrl=${JSON.stringify(this.#baseUrl)})`;
  }

  async request(
    method: string,
    path: string,
    options: RequestOptions = {},
  ): Promise<unknown> {
    const prepared = this.#prepareRequest(method, path, options);
    let attempt = 0;
    while (true) {
      try {
        const raw = await this.#sendOnce(prepared);
        return decodeResponse(raw.status, raw.headers, raw.body, prepared.expect);
      } catch (error) {
        if (error instanceof ApiError) {
          if (shouldRetryApiError(prepared.method, error) && attempt < this.#maxRetries) {
            await this.#sleep(this.#apiRetryDelay(error, attempt));
            attempt += 1;
            continue;
          }
          throw error;
        }
        const failure =
          error instanceof TransportFailure
            ? error.failure
            : classifyFailure(error, false);
        if (shouldRetryFailure(prepared.method, failure) && attempt < this.#maxRetries) {
          await this.#sleep(this.#backoffDelay(attempt));
          attempt += 1;
          continue;
        }
        throw new ConnectionError(formatConnectionError(failure), failure.cause);
      }
    }
  }

  async followLink(link: string, options: PageLinkOptions = {}): Promise<unknown> {
    const relativePath = resolvePaginationLink(this.#baseUrl, link);
    return await this.request(options.method ?? "GET", relativePath, {
      body: options.body,
      expect: options.expect,
    });
  }

  async getLink(
    link: string,
    options: { expect?: string } = {},
  ): Promise<unknown> {
    return await this.followLink(link, { method: "GET", expect: options.expect });
  }

  #prepareRequest(method: string, path: string, options: RequestOptions): PreparedRequest {
    const normalizedMethod = normalizeMethod(method);
    if (typeof path !== "string") {
      throw new TypeError("path must be a string");
    }
    const normalizedPath = path.startsWith("/") ? path : `/${path}`;
    if (
      options.query !== undefined &&
      options.query !== null &&
      (typeof options.query !== "object" || Array.isArray(options.query))
    ) {
      throw new TypeError("query must be an object");
    }
    if (
      options.expect !== undefined &&
      options.expect !== null &&
      typeof options.expect !== "string"
    ) {
      throw new TypeError("expect must be a string");
    }
    const hasBody = options.body !== undefined && options.body !== null;
    const hasContent = options.content !== undefined && options.content !== null;
    if (hasBody && hasContent) {
      throw new RangeError("body must be null when content is given");
    }
    if (options.contentType !== undefined && typeof options.contentType !== "string") {
      throw new TypeError("contentType must be a string");
    }
    if (
      typeof options.contentType === "string" &&
      /[\r\n]/.test(options.contentType)
    ) {
      throw new RangeError("contentType contains invalid characters");
    }
    if (options.contentType !== undefined && !hasContent) {
      throw new RangeError("contentType requires content");
    }

    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.#token}`,
      Accept: "application/json",
      "User-Agent": `gist-api-node/${VERSION} node/${process.version}`,
    };
    let payload: Buffer | undefined;
    if (hasContent) {
      if (!(options.content instanceof Uint8Array)) {
        throw new TypeError("content must be bytes");
      }
      payload = Buffer.from(
        options.content.buffer,
        options.content.byteOffset,
        options.content.byteLength,
      );
      if (options.contentType !== undefined) {
        headers["Content-Type"] = options.contentType;
      }
      headers["Content-Length"] = String(payload.byteLength);
    } else if (hasBody) {
      const serialized = JSON.stringify(options.body);
      if (serialized === undefined) {
        throw new TypeError("body must be JSON serializable");
      }
      payload = Buffer.from(serialized, "utf8");
      headers["Content-Type"] = "application/json";
      headers["Content-Length"] = String(payload.byteLength);
    }

    const pathWithQuery = appendQuery(normalizedPath, options.query ?? null);
    return {
      method: normalizedMethod,
      fullPath: `${this.#basePath}${pathWithQuery}`,
      headers,
      payload,
      expect: options.expect ?? null,
    };
  }

  #sendOnce(prepared: PreparedRequest): Promise<RawResponse> {
    const requestFn = this.#protocol === "https:" ? https.request : http.request;
    const options: NodeRequestOptions = {
      protocol: this.#protocol,
      hostname: this.#hostname,
      ...(this.#port === undefined ? {} : { port: this.#port }),
      path: prepared.fullPath,
      method: prepared.method,
      headers: prepared.headers,
      agent: false,
    };

    return new Promise<RawResponse>((resolve, reject) => {
      let settled = false;
      let connected = false;
      let openTimer: ReturnType<typeof setTimeout> | undefined;
      let readTimer: ReturnType<typeof setTimeout> | undefined;
      let req: ClientRequest | undefined;

      const clearTimer = (timer: ReturnType<typeof setTimeout> | undefined) => {
        if (timer !== undefined) {
          clearTimeout(timer);
        }
      };
      const clearTimers = () => {
        clearTimer(openTimer);
        clearTimer(readTimer);
        openTimer = undefined;
        readTimer = undefined;
      };
      const timeoutCause = () => {
        const error = new Error("timed out");
        (error as Error & { code?: string }).code = "ETIMEDOUT";
        return error;
      };
      const rejectFailure = (failure: FailureData) => {
        if (settled) {
          return;
        }
        settled = true;
        clearTimers();
        reject(new TransportFailure(failure));
      };
      const rejectError = (error: unknown) => {
        if (settled) {
          return;
        }
        const failure =
          error instanceof TransportFailure
            ? error.failure
            : classifyFailure(error, connected);
        rejectFailure(failure);
      };
      const armOpenTimer = () => {
        openTimer = setTimeout(() => {
          if (settled) {
            return;
          }
          const failure: FailureData = {
            phase: "connect",
            kind: "connect_timeout",
            cause: timeoutCause(),
          };
          try {
            req?.destroy();
          } catch {
            // Ignore teardown errors after timing out.
          }
          rejectFailure(failure);
        }, this.#openTimeout * 1000);
      };
      const armReadTimer = () => {
        clearTimer(readTimer);
        readTimer = setTimeout(() => {
          if (settled) {
            return;
          }
          const failure: FailureData = {
            phase: "request",
            kind: "read_timeout",
            cause: timeoutCause(),
          };
          try {
            req?.destroy();
          } catch {
            // Ignore teardown errors after timing out.
          }
          rejectFailure(failure);
        }, this.#readTimeout * 1000);
      };

      const onResponse = (res: IncomingMessage) => {
        if (settled) {
          res.resume?.();
          return;
        }
        connected = true;
        clearTimer(openTimer);
        openTimer = undefined;
        armReadTimer();
        const responseHeaders = normalizeResponseHeaders(res.headers);
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer | string) => {
          if (settled) {
            return;
          }
          armReadTimer();
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        });
        res.on("end", () => {
          if (settled) {
            return;
          }
          settled = true;
          clearTimers();
          resolve({
            status: res.statusCode ?? 0,
            headers: responseHeaders,
            body: Buffer.concat(chunks).toString("utf8"),
          });
        });
        res.on("error", (error: unknown) => {
          rejectError(error);
        });
        res.on("aborted", () => {
          if (settled) {
            return;
          }
          const error = new Error("response aborted");
          (error as Error & { code?: string }).code = "ECONNRESET";
          rejectError(error);
        });
        res.on("close", () => {
          if (settled) {
            return;
          }
          if (!res.complete) {
            const error = new Error("connection closed before response completed");
            (error as Error & { code?: string }).code = "ECONNRESET";
            rejectError(error);
          }
        });
      };

      try {
        req = requestFn(options, onResponse);
      } catch (error) {
        rejectError(error);
        return;
      }

      req.on("socket", (socket: Socket) => {
        if (settled) {
          return;
        }
        const eventName = this.#protocol === "https:" ? "secureConnect" : "connect";
        const onConnected = () => {
          if (settled || connected) {
            return;
          }
          connected = true;
          clearTimer(openTimer);
          openTimer = undefined;
          armReadTimer();
        };
        socket.once(eventName, onConnected);
        socket.once("error", (error: unknown) => {
          rejectError(error);
        });
      });
      req.on("error", (error: unknown) => {
        rejectError(error);
      });
      armOpenTimer();
      if (prepared.payload === undefined) {
        req.end();
      } else {
        req.end(prepared.payload);
      }
    });
  }

  #sleep(seconds: number): Promise<void> | void {
    if (this.#pause !== undefined) {
      return Promise.resolve(this.#pause(seconds));
    }
    return new Promise<void>((resolve) => {
      setTimeout(resolve, seconds * 1000);
    });
  }

  #backoffDelay(attempt: number): number {
    const base = Math.min(0.5 * 2 ** attempt, 10);
    const jitter = this.#uniform(0, 0.25);
    return Math.min(base * (1 + jitter), 10);
  }

  #apiRetryDelay(error: ApiError, attempt: number): number {
    if (error.status === 429) {
      const fallback = Math.min(2 ** attempt, 10);
      const resetAt =
        error instanceof RateLimitError
          ? error.resetAt
          : (error as ApiError & { resetAt?: Date | null }).resetAt ?? null;
      if (resetAt instanceof Date && !Number.isNaN(resetAt.getTime())) {
        const delay = resetAt.getTime() / 1000 - this.#clock();
        if (delay > 0) {
          return Math.min(delay, 10);
        }
      }
      return fallback;
    }
    return this.#backoffDelay(attempt);
  }
}
