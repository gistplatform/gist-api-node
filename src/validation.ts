export const DEFAULT_BASE_URL = "https://api.getgist.com";

const BASE_URL_ERROR = "baseUrl must be an http(s) URL";
const BASE_URL_UNSAFE_ERROR = "baseUrl must be an http(s) URL without credentials, query or fragment";
const TOKEN_REQUIRED_ERROR = "accessToken is required";
const TOKEN_INVALID_ERROR = "accessToken contains invalid characters";

function isValidPort(text: string): boolean {
  if (!/^\d+$/.test(text)) {
    return false;
  }
  const port = Number(text);
  return port > 0 && port < 65536;
}

function hasValidAuthority(authority: string): boolean {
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

export function normalizeToken(accessToken: unknown): string {
  if (accessToken === undefined || accessToken === null) {
    throw new TypeError(TOKEN_REQUIRED_ERROR);
  }
  if (typeof accessToken !== "string") {
    throw new TypeError("accessToken must be a string");
  }
  const trimmed = accessToken.trim();
  const token = trimmed.replace(/^bearer\s+/i, "").trim();
  if (token === "") {
    throw new TypeError(TOKEN_REQUIRED_ERROR);
  }
  for (const character of token) {
    const code = character.codePointAt(0) ?? 0;
    if (code < 0x21 || code > 0x7e) {
      throw new TypeError(TOKEN_INVALID_ERROR);
    }
  }
  return token;
}

export function normalizeBaseUrl(baseUrl: unknown): string {
  if (baseUrl === undefined) {
    return DEFAULT_BASE_URL;
  }
  if (typeof baseUrl !== "string") {
    throw new TypeError("baseUrl must be a string");
  }
  const url = baseUrl.replace(/\/+$/, "");
  if (
    url === "" ||
    /[\s\x00-\x1f\x7f\\]/.test(url) ||
    /%(?![0-9A-Fa-f]{2})/.test(url)
  ) {
    throw new TypeError(BASE_URL_ERROR);
  }
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new TypeError(BASE_URL_ERROR);
  }
  if (
    (parsed.protocol !== "http:" && parsed.protocol !== "https:") ||
    parsed.hostname === ""
  ) {
    throw new TypeError(BASE_URL_ERROR);
  }
  const schemeEnd = url.indexOf("://");
  if (schemeEnd === -1) {
    throw new TypeError(BASE_URL_ERROR);
  }
  const remainder = url.slice(schemeEnd + 3);
  const authorityMatch = /^[^/?#]*/.exec(remainder);
  const authority = authorityMatch ? authorityMatch[0] : "";
  if (!hasValidAuthority(authority)) {
    throw new TypeError(BASE_URL_ERROR);
  }
  if (authority.includes("@") || url.includes("?") || url.includes("#")) {
    throw new TypeError(BASE_URL_UNSAFE_ERROR);
  }
  return url;
}

export function validateMaxRetries(value: unknown): number {
  if (value === undefined) {
    return 2;
  }
  if (typeof value !== "number" || Number.isNaN(value)) {
    throw new TypeError("maxRetries must be a non-negative integer");
  }
  if (!Number.isInteger(value) || value < 0) {
    throw new RangeError("maxRetries must be a non-negative integer");
  }
  return value;
}

export function validateTimeout(name: string, value: unknown, defaultValue: number): number {
  if (value === undefined) {
    return defaultValue;
  }
  if (typeof value !== "number" || Number.isNaN(value)) {
    throw new TypeError(`${name} must be a positive number`);
  }
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${name} must be a positive number`);
  }
  // Larger delays overflow Node timers and fire after one millisecond.
  if (value > 2_147_483_647 / 1000) {
    throw new RangeError(`${name} exceeds the Node timer limit`);
  }
  return value;
}
