export type HeaderValue = string | string[];
export type HttpHeaders = Record<string, HeaderValue>;

export interface ApiErrorResponse {
  status: number;
  headers?: Record<string, unknown> | HttpHeaders | null;
  body?: string | Uint8Array | null;
}

export interface ApiErrorOptions {
  status?: number | null;
  headers?: Record<string, unknown> | HttpHeaders | null;
  body?: string | Uint8Array | null;
  errors?: unknown[] | null;
  code?: unknown;
}

type ErrorClass = new (message?: string | null, options?: ApiErrorOptions) => ApiError;

type PlainObject = Record<string, unknown>;

function isPlainObject(value: unknown): value is PlainObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function scrubString(value: string): string {
  const candidate = value as { toWellFormed?: () => string };
  return typeof candidate.toWellFormed === "function" ? candidate.toWellFormed() : value;
}

function normalizeBody(body: string | Uint8Array | null | undefined): string | null {
  if (body === null || body === undefined) {
    return null;
  }
  if (body instanceof Uint8Array) {
    return scrubString(Buffer.from(body.buffer, body.byteOffset, body.byteLength).toString("utf8"));
  }
  return scrubString(String(body));
}

function normalizeHeaders(
  headers: Record<string, unknown> | HttpHeaders | null | undefined,
): HttpHeaders {
  const result: HttpHeaders = {};
  if (headers === null || headers === undefined) {
    return result;
  }
  for (const [key, value] of Object.entries(headers)) {
    if (value === undefined || value === null) {
      continue;
    }
    result[String(key).toLowerCase()] = Array.isArray(value)
      ? value.map((item) => String(item))
      : String(value);
  }
  return result;
}

function parseJsonBody(body: string | null): unknown {
  if (body === null || body.trim() === "") {
    return null;
  }
  try {
    return JSON.parse(body);
  } catch {
    return null;
  }
}

function usableMessage(value: unknown): string | null {
  if (typeof value !== "string" || value.trim() === "") {
    return null;
  }
  return scrubString(value);
}

function extractErrorDetails(data: unknown): {
  errors: PlainObject[];
  code: unknown;
  message: string | null;
} {
  if (!isPlainObject(data)) {
    return { errors: [], code: null, message: null };
  }

  let errors: PlainObject[] = [];
  let code: unknown = null;
  let message: string | null = null;
  const rawErrors = data.errors;

  if (Array.isArray(rawErrors)) {
    errors = rawErrors.filter(isPlainObject);
    if (errors.length > 0) {
      const first = errors[0];
      const rawCode = first.code;
      code =
        rawCode === undefined
          ? null
          : typeof rawCode === "string"
            ? scrubString(rawCode)
            : rawCode;
      message = usableMessage(first.message);
    } else {
      for (const entry of rawErrors) {
        const candidate = usableMessage(entry);
        if (candidate !== null) {
          message = candidate;
          break;
        }
      }
    }
  } else if (typeof rawErrors === "string" && rawErrors.trim() !== "") {
    message = scrubString(rawErrors);
  }

  if (message === null) {
    message = usableMessage(data.message);
    if (message === null) {
      message = usableMessage(data.error);
    }
  }

  return { errors, code, message };
}

function errorClassFor(status: number): ErrorClass {
  if (status === 400) return BadRequestError;
  if (status === 401) return AuthenticationError;
  if (status === 403) return PermissionError;
  if (status === 404) return NotFoundError;
  if (status === 422) return UnprocessableEntityError;
  if (status === 429) return RateLimitError;
  if (status >= 500 && status <= 599) return ServerError;
  return ApiError;
}

export class GistError extends Error {
  constructor(message = "") {
    super(message);
    this.name = new.target.name;
  }
}

export class ConnectionError extends GistError {
  override readonly cause?: unknown;

  constructor(message = "", cause?: unknown) {
    super(message);
    if (cause !== undefined) {
      this.cause = cause;
    }
  }
}

export class ApiError extends GistError {
  readonly status: number | null;
  readonly headers: HttpHeaders;
  readonly body: string | null;
  readonly errors: PlainObject[];
  readonly code: unknown;

  constructor(message?: string | null, options: ApiErrorOptions = {}) {
    super(
      message === undefined || message === null
        ? ""
        : scrubString(typeof message === "string" ? message : String(message)),
    );
    this.status = options.status ?? null;
    this.headers = normalizeHeaders(options.headers);
    this.body = normalizeBody(options.body);
    this.errors = Array.isArray(options.errors) ? options.errors.filter(isPlainObject) : [];
    this.code =
      options.code === undefined
        ? null
        : typeof options.code === "string"
          ? scrubString(options.code)
          : options.code;
  }

  static fromResponse(response: ApiErrorResponse): ApiError {
    const rawBody = normalizeBody(response.body);
    const details = extractErrorDetails(parseJsonBody(rawBody));
    const status = response.status;
    const ErrorClass = errorClassFor(status);
    return new ErrorClass(details.message ?? `HTTP ${status}`, {
      status,
      headers: response.headers,
      body: rawBody,
      errors: details.errors,
      code: details.code,
    });
  }

  static fromErrorBody(response: ApiErrorResponse): UnprocessableEntityError {
    const rawBody = normalizeBody(response.body);
    const details = extractErrorDetails(parseJsonBody(rawBody));
    const status = response.status;
    return new UnprocessableEntityError(
      details.message ?? `The API returned errors with HTTP ${status}`,
      {
        status,
        headers: response.headers,
        body: rawBody,
        errors: details.errors,
        code: details.code,
      },
    );
  }
}

export class BadRequestError extends ApiError {}
export class AuthenticationError extends ApiError {}
export class PermissionError extends ApiError {}
export class NotFoundError extends ApiError {}
export class UnprocessableEntityError extends ApiError {}

export class RateLimitError extends ApiError {
  readonly limit: number | null;
  readonly resetAt: Date | null;

  constructor(message?: string | null, options: ApiErrorOptions = {}) {
    super(message, options);
    this.limit = parseIntegerHeader(this.headers, "x-ratelimit-limit");
    this.resetAt = parseResetAtHeader(this.headers);
  }
}

export class ServerError extends ApiError {}

function parseIntegerHeader(headers: HttpHeaders, name: string): number | null {
  const value = headers[name];
  if (typeof value !== "string") {
    return null;
  }
  const text = value.trim();
  if (!/^[+-]?\d+$/.test(text)) {
    return null;
  }
  const parsed = Number(text);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

function parseResetAtHeader(headers: HttpHeaders): Date | null {
  const epoch = parseIntegerHeader(headers, "x-ratelimit-reset");
  if (epoch === null) {
    return null;
  }
  const milliseconds = epoch * 1000;
  if (!Number.isFinite(milliseconds) || Math.abs(milliseconds) > 8.64e15) {
    return null;
  }
  const date = new Date(milliseconds);
  return Number.isNaN(date.getTime()) ? null : date;
}
