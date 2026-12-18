import { GistError } from "./errors.js";

const SAFE_FORM_BYTES = new Set<number>();
for (const code of "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789*-._") {
  SAFE_FORM_BYTES.add(code.charCodeAt(0));
}

export interface PageLinkOptions {
  method?: string;
  body?: unknown;
  expect?: string;
}

export interface PageLinkTransport {
  followLink(link: string, options?: PageLinkOptions): Promise<unknown>;
}

export function formEncode(value: string): string {
  const encoded: string[] = [];
  for (const byte of Buffer.from(value, "utf8")) {
    if (SAFE_FORM_BYTES.has(byte)) {
      encoded.push(String.fromCharCode(byte));
    } else if (byte === 0x20) {
      encoded.push("+");
    } else {
      encoded.push(`%${byte.toString(16).toUpperCase().padStart(2, "0")}`);
    }
  }
  return encoded.join("");
}

export function encodePathSegment(value: string | number): string {
  return formEncode(String(value)).replaceAll("+", "%20").replaceAll(".", "%2E");
}

export function path(...segments: Array<string | number>): string {
  return `/${segments.map((segment) => encodePathSegment(segment)).join("/")}`;
}

function appendQueryValue(
  key: string,
  value: unknown,
  pairs: string[],
): void {
  if (value === null || value === undefined) {
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      appendQueryValue(key, item, pairs);
    }
    return;
  }
  const text =
    typeof value === "boolean"
      ? value
        ? "true"
        : "false"
      : typeof value === "object"
        ? String(value)
        : String(value);
  pairs.push(`${key}=${formEncode(text)}`);
}

export function encodeQuery(query?: Record<string, unknown> | null): string | null {
  if (query === null || query === undefined) {
    return null;
  }
  if (typeof query !== "object" || Array.isArray(query)) {
    throw new TypeError("query must be an object");
  }
  const pairs: string[] = [];
  for (const [rawKey, value] of Object.entries(query)) {
    if (value === null || value === undefined) {
      continue;
    }
    const key = formEncode(String(rawKey));
    appendQueryValue(key, value, pairs);
  }
  return pairs.length > 0 ? pairs.join("&") : null;
}

export function appendQuery(
  pathValue: string,
  query?: Record<string, unknown> | null,
): string {
  const encoded = encodeQuery(query);
  if (encoded === null) {
    return pathValue;
  }
  const separator = pathValue.includes("?") ? "&" : "?";
  return `${pathValue}${separator}${encoded}`;
}

export function requireId(value: unknown, name = "id"): string {
  if (value === null || value === undefined) {
    throw new TypeError(`${name} is required`);
  }
  if (typeof value !== "string" && typeof value !== "number") {
    throw new TypeError(`${name} must be a string or integer`);
  }
  if (typeof value === "number" && !Number.isInteger(value)) {
    throw new TypeError(`${name} must be a string or integer`);
  }
  const text = String(value);
  if (text.trim() === "") {
    throw new RangeError(`${name} is required`);
  }
  if (text === "." || text === "..") {
    throw new RangeError(`${name} is invalid`);
  }
  return text;
}

export function requireNotBlank<T>(name: string, value: T): T {
  if (value === null || value === undefined) {
    throw new RangeError(`${name} must not be blank`);
  }
  if (typeof value === "string" && value.trim() === "") {
    throw new RangeError(`${name} must not be blank`);
  }
  return value;
}

export function requireExactlyOne(
  names: readonly string[],
  values: Record<string, unknown>,
): Record<string, unknown> {
  for (const name of names) {
    const value = values[name];
    if (value === null || value === undefined) {
      continue;
    }
    if (typeof value === "string" && value.trim() === "") {
      throw new RangeError(`${name} must not be blank`);
    }
  }
  const provided = names.filter(
    (name) => values[name] !== null && values[name] !== undefined,
  );
  if (provided.length !== 1) {
    throw new RangeError(`pass exactly one of ${names.join(" or ")}`);
  }
  return { [provided[0]]: values[provided[0]] };
}

export function rejectLookupParams(
  params: Record<string, unknown> | null | undefined,
  names: readonly string[],
  instead: string,
): void {
  if (params === null || params === undefined) {
    return;
  }
  const given = Object.keys(params).filter((key) => names.includes(key));
  if (given.length > 0) {
    throw new RangeError(`${given.join(" and ")} looks up one record; use ${instead}`);
  }
}

function assertAttributeMap(
  value: Record<string, unknown>,
  label: string,
): void {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new TypeError(`${label} must be an object`);
  }
}

export function mergeAttributes(
  attrs?: Record<string, unknown>,
  overrides?: Record<string, unknown>,
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  if (attrs !== undefined) {
    assertAttributeMap(attrs, "attributes");
    for (const key of Object.keys(attrs)) {
      result[String(key)] = attrs[key];
    }
  }
  if (overrides !== undefined) {
    assertAttributeMap(overrides, "attributes");
    for (const key of Object.keys(overrides)) {
      result[String(key)] = overrides[key];
    }
  }
  return result;
}

export function mergeForced(
  attrs: Record<string, unknown> | undefined,
  forced: Record<string, unknown>,
): Record<string, unknown> {
  return mergeAttributes(attrs, forced);
}

export function unwrap(body: unknown, envelope: string | null | undefined): unknown {
  if (
    envelope !== null &&
    envelope !== undefined &&
    typeof body === "object" &&
    body !== null &&
    !Array.isArray(body) &&
    Object.prototype.hasOwnProperty.call(body, envelope)
  ) {
    return (body as Record<string, unknown>)[envelope];
  }
  return body;
}

export function extractRecords(body: unknown, recordsKey: string): unknown[] {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return [];
  }
  const records = (body as Record<string, unknown>)[recordsKey];
  return Array.isArray(records) ? records.slice() : [];
}

export function extractPages(body: unknown): Record<string, unknown> {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return {};
  }
  const record = body as Record<string, unknown>;
  const pages = record.pages;
  if (typeof pages === "object" && pages !== null && !Array.isArray(pages)) {
    return { ...(pages as Record<string, unknown>) };
  }
  const page = record.page;
  if (typeof page === "object" && page !== null && !Array.isArray(page)) {
    return { ...(page as Record<string, unknown>) };
  }
  return {};
}

function isValidPort(text: string): boolean {
  if (!/^\d+$/.test(text)) {
    return false;
  }
  const port = Number(text);
  return port > 0 && port < 65536;
}

function isValidLinkAuthority(authority: string): boolean {
  if (authority === "") {
    return false;
  }
  let hostPort = authority;
  const at = authority.lastIndexOf("@");
  if (at !== -1) {
    hostPort = authority.slice(at + 1);
  }
  if (hostPort === "") {
    return false;
  }
  if (hostPort.startsWith("[")) {
    const closing = hostPort.indexOf("]");
    if (closing === -1) {
      return false;
    }
    const host = hostPort.slice(1, closing);
    if (host === "") {
      return false;
    }
    const remainder = hostPort.slice(closing + 1);
    if (remainder === "") {
      return true;
    }
    if (!remainder.startsWith(":")) {
      return false;
    }
    return isValidPort(remainder.slice(1));
  }
  if (hostPort.endsWith(":")) {
    return false;
  }
  const colon = hostPort.lastIndexOf(":");
  if (colon === -1) {
    return hostPort.length > 0;
  }
  const host = hostPort.slice(0, colon);
  if (host === "" || host.includes(":")) {
    return false;
  }
  return isValidPort(hostPort.slice(colon + 1));
}

function rejectLink(): never {
  throw new GistError("Invalid pagination link");
}

function basePathOf(baseUrl: string): string {
  try {
    const parsed = new URL(baseUrl);
    return parsed.pathname === "/" ? "" : parsed.pathname.replace(/\/+$/, "");
  } catch {
    return "";
  }
}

export function resolvePaginationLink(baseUrl: string, link: unknown): string {
  if (typeof link !== "string" || link === "") {
    rejectLink();
  }
  if (/[\s\x00-\x1f\x7f\\]/.test(link) || /%(?![0-9A-Fa-f]{2})/.test(link)) {
    rejectLink();
  }

  let rest = link;
  let hasAuthority = false;
  const schemeMatch = /^([A-Za-z][A-Za-z0-9+.-]*):/.exec(rest);
  if (schemeMatch) {
    const scheme = schemeMatch[1].toLowerCase();
    if (scheme !== "http" && scheme !== "https") {
      rejectLink();
    }
    rest = rest.slice(schemeMatch[0].length);
    if (!rest.startsWith("//")) {
      rejectLink();
    }
    rest = rest.slice(2);
    hasAuthority = true;
  } else if (rest.startsWith("//")) {
    rest = rest.slice(2);
    hasAuthority = true;
  }

  if (hasAuthority) {
    const stopMatch = /[/?#]/.exec(rest);
    const authority = stopMatch ? rest.slice(0, stopMatch.index) : rest;
    rest = stopMatch ? rest.slice(stopMatch.index) : "";
    if (!isValidLinkAuthority(authority)) {
      rejectLink();
    }
  }

  const hashIndex = rest.indexOf("#");
  if (hashIndex !== -1) {
    rest = rest.slice(0, hashIndex);
  }
  let pathPart: string;
  let queryPart = "";
  const queryIndex = rest.indexOf("?");
  if (queryIndex !== -1) {
    pathPart = rest.slice(0, queryIndex);
    queryPart = rest.slice(queryIndex + 1);
  } else {
    pathPart = rest;
  }

  const basePath = basePathOf(baseUrl);
  if (basePath !== "") {
    if (pathPart === basePath) {
      pathPart = "/";
    } else if (pathPart.startsWith(`${basePath}/`)) {
      pathPart = pathPart.slice(basePath.length);
    }
  }
  if (pathPart === "") {
    pathPart = "/";
  }
  if (!pathPart.startsWith("/")) {
    pathPart = `/${pathPart}`;
  }
  if (queryPart !== "") {
    pathPart = `${pathPart}?${queryPart}`;
  }
  return pathPart;
}
