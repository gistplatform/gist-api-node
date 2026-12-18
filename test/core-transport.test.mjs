import { createRequire } from "node:module";
import assert from "node:assert/strict";
import test from "node:test";
import { inspect } from "node:util";
import {
  ApiError,
  ConnectionError,
  GistError,
  NotFoundError,
  ServerError,
} from "@gistplatform/gist-api";
import {
  appendQuery,
  encodePathSegment,
  encodeQuery,
  extractPages,
  extractRecords,
  formEncode,
  mergeAttributes,
  mergeForced,
  path,
  rejectLookupParams,
  requireExactlyOne,
  requireId,
  requireNotBlank,
  resolvePaginationLink,
  unwrap,
} from "../dist/esm/helpers.js";
import { Transport } from "../dist/esm/transport.js";
import { createMockHttp } from "./helpers/mock-http.mjs";

const { version } = createRequire(import.meta.url)("@gistplatform/gist-api/package.json");
const USER_AGENT = `gist-api-node/${version} node/${process.version}`;

function makeTransport(options = {}) {
  return new Transport({
    accessToken: "tok",
    baseUrl: "https://api.getgist.com",
    openTimeout: 5,
    readTimeout: 30,
    maxRetries: 2,
    ...options,
  });
}

function pauseRecorder() {
  const pauses = [];
  return {
    pauses,
    pause(seconds) {
      pauses.push(seconds);
    },
  };
}

function timeoutError(message = "timed out") {
  const error = new Error(message);
  error.code = "ETIMEDOUT";
  return error;
}

function hostUnreachableError(message = "host unreachable") {
  const error = new Error(message);
  error.code = "EHOSTUNREACH";
  return error;
}

function tlsError(message, code = "ERR_TLS_CERT_ALTNAME_INVALID") {
  const error = new Error(message);
  error.code = code;
  return error;
}

test("CORE-092 transport representation hides the access token", () => {
  const transport = makeTransport({
    accessToken: "tok",
    baseUrl: "https://api.getgist.com",
    openTimeout: 5,
    readTimeout: 30,
    maxRetries: 2,
  });
  for (const text of [inspect(transport), String(transport)]) {
    assert.ok(text.includes("https://api.getgist.com"));
    assert.ok(!text.includes("tok"));
  }
});

test("CORE-093 transport request sends standard headers and no Content-Type on GET", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/teams", { status: 200, body: { teams: [] } });
  const transport = makeTransport();
  assert.deepEqual(await transport.request("GET", "/teams"), { teams: [] });
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "GET");
  assert.equal(request.url, "https://api.getgist.com/teams");
  assert.equal(request.headers.authorization, "Bearer tok");
  assert.equal(request.headers.accept, "application/json");
  assert.equal(request.headers["user-agent"], USER_AGENT);
  assert.equal("content-type" in request.headers, false);
});

test("CORE-094 transport request drops null query values", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/contacts?page=2&per_page=10", { status: 200, body: {} });
  const transport = makeTransport();
  const result = await transport.request("GET", "/contacts", {
    query: { page: 2, per_page: 10, skip: null },
  });
  assert.deepEqual(result, {});
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.requests[0].path, "/contacts?page=2&per_page=10");
});

test("CORE-095 transport request form-encodes special query characters and shared helpers match", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/contacts?email=a%2Bb%40example.com", { status: 200, body: {} });
  const transport = makeTransport();
  assert.deepEqual(
    await transport.request("GET", "/contacts", { query: { email: "a+b@example.com" } }),
    {},
  );
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.requests[0].path, "/contacts?email=a%2Bb%40example.com");

  assert.equal(
    encodeQuery({
      page: 2,
      enabled: false,
      count: 0,
      skip: null,
      email: "a+b@example.com",
      tags: ["x y", "z"],
      tilde: "a~b",
    }),
    "page=2&enabled=false&count=0&email=a%2Bb%40example.com&tags=x+y&tags=z&tilde=a%7Eb",
  );
  assert.equal(appendQuery("/contacts?status=active", { page: 2, q: null }), "/contacts?status=active&page=2");
  assert.equal(appendQuery("/contacts", { skip: null }), "/contacts");
  assert.equal(appendQuery("/contacts", {}), "/contacts");
  assert.equal(encodePathSegment("a.b c/d+e@f~g*h"), "a%2Eb%20c%2Fd%2Be%40f%7Eg*h");
  assert.equal(encodePathSegment("é"), "%C3%A9");
  assert.equal(path("teams", "a.b/c d"), "/teams/a%2Eb%2Fc%20d");
  assert.equal(formEncode("a b+c@d~e*f"), "a+b%2Bc%40d%7Ee*f");

  assert.equal(requireId(5), "5");
  assert.equal(requireId("abc", "contactId"), "abc");
  for (const value of [null, undefined, "", "   "]) {
    assert.throws(() => requireId(value), { message: "id is required" });
  }
  assert.throws(() => requireId(undefined, "contactId"), { message: "contactId is required" });
  for (const value of [".", ".."]) {
    assert.throws(() => requireId(value), { message: "id is invalid" });
  }
  for (const value of [1.5, true, [], {}]) {
    assert.throws(() => requireId(value), TypeError);
  }

  assert.equal(requireNotBlank("user_id", 13), 13);
  assert.throws(() => requireNotBlank("user_id", "  "), RangeError);
  assert.throws(() => requireNotBlank("user_id", null), { message: "user_id must not be blank" });

  assert.deepEqual(requireExactlyOne(["email", "user_id"], { email: "a@example.com", user_id: null }), {
    email: "a@example.com",
  });
  assert.deepEqual(requireExactlyOne(["user_id", "email"], { email: null, user_id: 42 }), {
    user_id: 42,
  });
  assert.throws(
    () => requireExactlyOne(["email", "user_id"], { email: null, user_id: null }),
    { message: "pass exactly one of email or user_id" },
  );
  assert.throws(
    () => requireExactlyOne(["email", "user_id"], { email: "a@example.com", user_id: 42 }),
    { message: "pass exactly one of email or user_id" },
  );
  assert.throws(
    () => requireExactlyOne(["email", "user_id"], { email: " ", user_id: null }),
    { message: "email must not be blank" },
  );

  assert.throws(
    () => rejectLookupParams({ external_id: "x" }, ["external_id", "domain"], "companies.find_by"),
    { message: "external_id looks up one record; use companies.find_by" },
  );
  assert.throws(
    () =>
      rejectLookupParams(
        { external_id: "x", domain: "y" },
        ["external_id", "domain"],
        "companies.find_by",
      ),
    { message: "external_id and domain looks up one record; use companies.find_by" },
  );
  assert.doesNotThrow(() => rejectLookupParams({ page: 2 }, ["external_id", "domain"], "companies.find_by"));

  const sender = { id: 1, name: "Ada" };
  const attrs = { from: sender, name: "Original", 3: "three", from_: "literal" };
  assert.deepEqual(mergeAttributes(attrs, { name: "Winner" }), {
    from: sender,
    name: "Winner",
    "3": "three",
    from_: "literal",
  });
  assert.deepEqual(attrs, { from: sender, name: "Original", 3: "three", from_: "literal" });
  assert.deepEqual(mergeAttributes({ a: 1 }, { a: null }), { a: null });
  assert.throws(() => mergeAttributes(["not-a-map"], {}), TypeError);
  const forced = mergeForced({ id: 999, name: "X" }, { id: 7, assignee_id: null });
  assert.deepEqual(forced, { id: 7, name: "X", assignee_id: null });
  assert.ok(Object.prototype.hasOwnProperty.call(forced, "assignee_id"));
  assert.equal(forced.assignee_id, null);

  assert.deepEqual(unwrap({ team: { id: 1 } }, "team"), { id: 1 });
  assert.deepEqual(unwrap({ id: 1 }, "team"), { id: 1 });
  assert.equal(unwrap({ team: null }, "team"), null);
  assert.deepEqual(unwrap([1], "team"), [1]);
  assert.equal(unwrap(null, "team"), null);

  const recordsSource = { teams: [{ id: 1 }] };
  const records = extractRecords(recordsSource, "teams");
  records.push({ id: 2 });
  assert.deepEqual(recordsSource.teams, [{ id: 1 }]);
  assert.deepEqual(extractRecords({ teams: {} }, "teams"), []);
  assert.deepEqual(extractRecords(null, "teams"), []);
  assert.deepEqual(extractPages({ pages: { next: "x" }, page: { next: "y" } }), { next: "x" });
  assert.deepEqual(extractPages({ pages: null, page: { next: "y" } }), { next: "y" });
  assert.deepEqual(extractPages({}), {});
});

test("CORE-096 transport request merges new query parameters with query in path", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/contacts?status=active&page=2", { status: 200, body: {} });
  const transport = makeTransport();
  const result = await transport.request("GET", "/contacts?status=active", {
    query: { page: 2, q: null },
  });
  assert.deepEqual(result, {});
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.requests[0].path, "/contacts?status=active&page=2");
});

test("CORE-097 transport request sends JSON body with Content-Type on POST and parses response", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/contacts", { status: 201, body: { contact: { id: 7 } } });
  const transport = makeTransport();
  const result = await transport.request("POST", "/contacts", {
    body: { email: "a@example.com" },
  });
  assert.deepEqual(result, { contact: { id: 7 } });
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "POST");
  assert.equal(request.path, "/contacts");
  assert.equal(request.headers["content-type"], "application/json");
  assert.deepEqual(request.json(), { email: "a@example.com" });
});

test("CORE-098 transport request sends JSON body on PATCH", async (t) => {
  const mock = createMockHttp(t);
  mock.on("PATCH", "/contacts/7", { status: 200, body: { contact: { id: 7 } } });
  const transport = makeTransport();
  const result = await transport.request("PATCH", "/contacts/7", { body: { name: "Ada" } });
  assert.deepEqual(result, { contact: { id: 7 } });
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "PATCH");
  assert.equal(request.headers["content-type"], "application/json");
  assert.deepEqual(request.json(), { name: "Ada" });
});

test("CORE-099 transport request sends JSON body on DELETE and returns null for empty response", async (t) => {
  const mock = createMockHttp(t);
  mock.on("DELETE", "/contacts", { status: 200, body: "" });
  const transport = makeTransport();
  const result = await transport.request("DELETE", "/contacts", { body: { ids: [1, 2] } });
  assert.equal(result, null);
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "DELETE");
  assert.equal(request.headers["content-type"], "application/json");
  assert.deepEqual(request.json(), { ids: [1, 2] });
});

test("CORE-100 transport request returns null for empty or whitespace-only 2xx bodies", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/empty", { status: 200, body: "" });
  mock.on("GET", "/blank", { status: 204, body: " \n " });
  const transport = makeTransport();
  assert.equal(await transport.request("GET", "/empty"), null);
  assert.equal(await transport.request("GET", "/blank"), null);
});

test("CORE-101 transport request raises ApiError for invalid JSON in 2xx response", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/html", { status: 200, body: "<html>", headers: { "X-Trace": "abc" } });
  const { pauses, pause } = pauseRecorder();
  const transport = makeTransport({ pause });
  await assert.rejects(
    () => transport.request("GET", "/html"),
    (error) => {
      assert.equal(error.constructor, ApiError);
      assert.equal(error.message, "Invalid JSON in response (HTTP 200)");
      assert.equal(error.status, 200);
      assert.equal(error.headers["x-trace"], "abc");
      assert.equal(error.body, "<html>");
      assert.deepEqual(error.errors, []);
      assert.equal(error.code, null);
      return true;
    },
  );
  assert.equal(mock.requests.length, 1);
  assert.deepEqual(pauses, []);
});

test("CORE-102 transport request raises mapped error for non-2xx response", async (t) => {
  const mock = createMockHttp(t);
  const errors = [{ code: "not_found", message: "Team not found", field: null, value: null }];
  mock.on("GET", "/teams/9", { status: 404, body: { errors } });
  const { pauses, pause } = pauseRecorder();
  const transport = makeTransport({ pause });
  await assert.rejects(
    () => transport.request("GET", "/teams/9"),
    (error) => {
      assert.ok(error instanceof NotFoundError);
      assert.equal(error.status, 404);
      assert.equal(error.code, "not_found");
      assert.equal(error.message, "Team not found");
      assert.deepEqual(error.errors, errors);
      return true;
    },
  );
  assert.equal(mock.requests.length, 1);
  assert.deepEqual(pauses, []);
});

test("CORE-103 get_link requests foreign-host link against base_url only and resolves links safely", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/teams?page=2", { status: 200, body: { teams: [{ id: 2 }] } });
  const transport = makeTransport();
  const result = await transport.getLink("https://evil.example/teams?page=2");
  assert.deepEqual(result, { teams: [{ id: 2 }] });
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.requests[0].url, "https://api.getgist.com/teams?page=2");

  const base = "https://api.getgist.com";
  assert.equal(resolvePaginationLink(base, "https://evil.example/teams?page=2"), "/teams?page=2");
  assert.equal(resolvePaginationLink(base, "@evil.com/x"), "/@evil.com/x");
  assert.equal(resolvePaginationLink(base, ".evil.com/x"), "/.evil.com/x");
  assert.equal(resolvePaginationLink(base, "evil"), "/evil");
  assert.equal(resolvePaginationLink(base, "x/../@evil.com"), "/x/../@evil.com");
  assert.equal(resolvePaginationLink(base, "//evil.com/x"), "/x");
  assert.equal(resolvePaginationLink(base, "https://evil.com/teams?page=2"), "/teams?page=2");
  assert.equal(
    resolvePaginationLink(base, "https://evil.example/teams?starting_after=abc&order_by=updated_at"),
    "/teams?starting_after=abc&order_by=updated_at",
  );
  for (const link of [
    "mailto:x",
    "evil.com:80/x",
    "ftp://api.getgist.com/teams",
    "http://exa mple.com/teams",
    "http://evil.example:bad/x",
    "http:///teams",
  ]) {
    assert.throws(
      () => resolvePaginationLink(base, link),
      (error) => {
        assert.ok(error instanceof GistError);
        assert.ok(!(error instanceof ApiError));
        assert.ok(error.message.includes("Invalid pagination link"));
        return true;
      },
    );
  }
});

test("CORE-104 get_link strips base_url path prefix from link path", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/api/teams?page=2", { status: 200, body: { teams: [{ id: 2 }] } });
  const transport = makeTransport({ baseUrl: "https://x.test/api" });
  const result = await transport.getLink("https://x.test/api/teams?page=2");
  assert.deepEqual(result, { teams: [{ id: 2 }] });
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.requests[0].url, "https://x.test/api/teams?page=2");

  assert.equal(
    resolvePaginationLink("https://x.test/api", "https://x.test/api/teams?page=2"),
    "/teams?page=2",
  );
  assert.equal(resolvePaginationLink("https://x.test/api", "/api"), "/");
});

test("CORE-105 page request sends JSON body with POST", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/conversations/search?page=2", {
    status: 200,
    body: { conversations: [] },
  });
  const transport = makeTransport();
  const result = await transport.followLink(
    "https://api.getgist.com/conversations/search?page=2",
    { method: "POST", body: { filter_query: [] }, expect: "conversations" },
  );
  assert.deepEqual(result, { conversations: [] });
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "POST");
  assert.equal(request.path, "/conversations/search?page=2");
  assert.equal(request.headers["content-type"], "application/json");
  assert.deepEqual(request.json(), { filter_query: [] });
});

test("CORE-106 POST retries a 429 after one pause", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/contacts", [
    { status: 429, body: { message: "Slow down" } },
    { status: 200, body: { ok: true } },
  ]);
  const { pauses, pause } = pauseRecorder();
  const transport = makeTransport({ pause, maxRetries: 2 });
  const body = { email: "a@example.com" };
  const result = await transport.request("POST", "/contacts", { body });
  assert.deepEqual(result, { ok: true });
  assert.deepEqual(pauses, [1]);
  assert.equal(mock.requests.length, 2);
  for (const request of mock.requests) {
    assert.equal(request.method, "POST");
    assert.deepEqual(request.json(), body);
  }
});

test("CORE-107 429 with ratelimit reset waits until reset_at", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/contacts", [
    { status: 429, body: { message: "Slow down" }, headers: { "X-RateLimit-Reset": "1005" } },
    { status: 200, body: {} },
  ]);
  const { pauses, pause } = pauseRecorder();
  const transport = makeTransport({ pause, clock: () => 1000 });
  assert.deepEqual(await transport.request("GET", "/contacts"), {});
  assert.equal(pauses.length, 1);
  assert.ok(Math.abs(pauses[0] - 5.0) <= 1.0);
});

test("CORE-108 429 reset wait is clamped to at most ten seconds", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/contacts", [
    { status: 429, body: { message: "Slow down" }, headers: { "X-RateLimit-Reset": "1060" } },
    { status: 200, body: {} },
  ]);
  const { pauses, pause } = pauseRecorder();
  const transport = makeTransport({ pause, clock: () => 1000 });
  assert.deepEqual(await transport.request("GET", "/contacts"), {});
  assert.deepEqual(pauses, [10]);
});

test("CORE-109 429 reset in the past uses headerless fallback", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/contacts", [
    { status: 429, body: { message: "Slow down" }, headers: { "X-RateLimit-Reset": "970" } },
    { status: 200, body: {} },
  ]);
  const { pauses, pause } = pauseRecorder();
  const transport = makeTransport({ pause, clock: () => 1000 });
  assert.deepEqual(await transport.request("GET", "/contacts"), {});
  assert.deepEqual(pauses, [1]);
});

test("CORE-110 connection backoff is capped at ten seconds", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/teams", () => ({
    fail: timeoutError(),
    phase: "connect",
  }));
  const { pauses, pause } = pauseRecorder();
  const transport = makeTransport({
    pause,
    maxRetries: 6,
    uniform: () => 0.0,
  });
  await assert.rejects(() => transport.request("GET", "/teams"), ConnectionError);
  assert.equal(mock.requests.length, 7);
  assert.equal(pauses.length, 6);
  assert.ok(pauses.every((seconds) => seconds <= 10));
  assert.equal(pauses.at(-1), 10);
});

test("CORE-111 429 without reset uses exponential backoff", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/contacts", [
    { status: 429, body: { message: "Slow down" } },
    { status: 429, body: { message: "Slow down" } },
    { status: 200, body: {} },
  ]);
  const { pauses, pause } = pauseRecorder();
  const transport = makeTransport({ pause, maxRetries: 2 });
  assert.deepEqual(await transport.request("GET", "/contacts"), {});
  assert.deepEqual(pauses, [1, 2]);
  assert.equal(mock.requests.length, 3);
});

test("CORE-112 GET retries 503 and succeeds", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/teams", [
    { status: 503, body: { status: "error", errors: "Unavailable" } },
    { status: 200, body: { teams: [] } },
  ]);
  const { pauses, pause } = pauseRecorder();
  const transport = makeTransport({ pause, uniform: () => 0.1 });
  assert.deepEqual(await transport.request("GET", "/teams"), { teams: [] });
  assert.equal(mock.requests.length, 2);
  assert.equal(pauses.length, 1);
  assert.ok(pauses[0] >= 0.5 && pauses[0] <= 0.625);
});

test("CORE-113 GET retries 502, 503 and 504 with the same backoff", async (t) => {
  const mock = createMockHttp(t);
  for (const status of [502, 503, 504]) {
    mock.on("GET", `/retry-${status}`, [
      { status, body: "" },
      { status: 200, body: {} },
    ]);
  }
  const { pauses, pause } = pauseRecorder();
  const transport = makeTransport({ pause, uniform: () => 0.125 });
  for (const status of [502, 503, 504]) {
    assert.deepEqual(await transport.request("GET", `/retry-${status}`), {});
  }
  assert.equal(pauses.length, 3);
  assert.ok(pauses.every((seconds) => seconds >= 0.5 && seconds <= 0.625));
});

test("CORE-114 POST does not retry a 503", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/contacts", {
    status: 503,
    body: { status: "error", errors: "Unavailable" },
  });
  const { pauses, pause } = pauseRecorder();
  const transport = makeTransport({ pause });
  await assert.rejects(
    () => transport.request("POST", "/contacts", { body: {} }),
    (error) => {
      assert.ok(error instanceof ServerError);
      assert.equal(error.status, 503);
      assert.equal(error.message, "Unavailable");
      return true;
    },
  );
  assert.deepEqual(pauses, []);
  assert.equal(mock.requests.length, 1);
});

test("CORE-115 GET retries read timeout and succeeds", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/teams", [
    { fail: timeoutError(), phase: "request" },
    { status: 200, body: { teams: [] } },
  ]);
  const { pauses, pause } = pauseRecorder();
  const transport = makeTransport({ pause, uniform: () => 0.1 });
  assert.deepEqual(await transport.request("GET", "/teams"), { teams: [] });
  assert.equal(mock.requests.length, 2);
  assert.equal(pauses.length, 1);
  assert.ok(pauses[0] >= 0.5 && pauses[0] <= 0.625);
});

test("CORE-116 POST raises ConnectionError immediately for read timeout", async (t) => {
  const mock = createMockHttp(t);
  const timeout = timeoutError("timed out");
  mock.on("POST", "/contacts", () => ({ fail: timeout, phase: "request" }));
  const { pauses, pause } = pauseRecorder();
  const transport = makeTransport({ pause });
  await assert.rejects(
    () => transport.request("POST", "/contacts", { body: {} }),
    (error) => {
      assert.ok(error instanceof ConnectionError);
      assert.equal(error.cause, timeout);
      assert.equal(error.message, "read timeout: timed out");
      return true;
    },
  );
  assert.deepEqual(pauses, []);
  assert.equal(mock.requests.length, 1);
});

test("CORE-117 POST retries connection timeout during connect", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/contacts", [
    { fail: timeoutError(), phase: "connect" },
    { status: 200, body: { ok: true } },
  ]);
  const { pauses, pause } = pauseRecorder();
  const transport = makeTransport({ pause, uniform: () => 0.1 });
  assert.deepEqual(await transport.request("POST", "/contacts", { body: {} }), { ok: true });
  assert.equal(mock.requests.length, 2);
  assert.equal(pauses.length, 1);
  assert.ok(pauses[0] >= 0.5 && pauses[0] <= 0.625);
});

test("CORE-118 SSL certificate verification failure during connect is not retried", async (t) => {
  const mock = createMockHttp(t);
  const cause = tlsError("certificate verify failed");
  mock.on("GET", "/teams", () => ({ fail: cause, phase: "connect" }));
  const { pauses, pause } = pauseRecorder();
  const transport = makeTransport({ pause });
  await assert.rejects(
    () => transport.request("GET", "/teams"),
    (error) => {
      assert.ok(error instanceof ConnectionError);
      assert.equal(error.cause, cause);
      assert.equal(error.message, "TLS error: certificate verify failed");
      return true;
    },
  );
  assert.deepEqual(pauses, []);
  assert.equal(mock.requests.length, 1);
});

test("CORE-119 POST retries connect-phase host unreachable error", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/contacts", [
    { fail: hostUnreachableError(), phase: "connect" },
    { status: 200, body: { ok: true } },
  ]);
  const { pauses, pause } = pauseRecorder();
  const transport = makeTransport({ pause, uniform: () => 0.1 });
  assert.deepEqual(await transport.request("POST", "/contacts", { body: {} }), { ok: true });
  assert.equal(mock.requests.length, 2);
  assert.equal(pauses.length, 1);
  assert.ok(pauses[0] >= 0.5 && pauses[0] <= 0.625);
});

test("CORE-120 POST raises ConnectionError immediately for request-phase host unreachable error", async (t) => {
  const mock = createMockHttp(t);
  const cause = hostUnreachableError("host unreachable error");
  mock.on("POST", "/contacts", () => ({ fail: cause, phase: "request" }));
  const { pauses, pause } = pauseRecorder();
  const transport = makeTransport({ pause });
  await assert.rejects(
    () => transport.request("POST", "/contacts", { body: {} }),
    (error) => {
      assert.ok(error instanceof ConnectionError);
      assert.equal(error.cause, cause);
      assert.equal(error.message, "host unreachable error: host unreachable error");
      return true;
    },
  );
  assert.deepEqual(pauses, []);
  assert.equal(mock.requests.length, 1);
});

test("CORE-121 malformed HTTP response error during request is wrapped as ConnectionError", async (t) => {
  const mock = createMockHttp(t);
  const cause = new Error("bad response");
  cause.code = "HPE_INVALID_CONSTANT";
  mock.on("POST", "/contacts", () => ({ fail: cause, phase: "request" }));
  const { pauses, pause } = pauseRecorder();
  const transport = makeTransport({ pause });
  await assert.rejects(
    () => transport.request("POST", "/contacts", { body: {} }),
    (error) => {
      assert.ok(error instanceof ConnectionError);
      assert.equal(error.cause, cause);
      assert.ok(error.message.includes("bad response"));
      return true;
    },
  );
  assert.deepEqual(pauses, []);
  assert.equal(mock.requests.length, 1);
});

test("CORE-122 decompression error during request is wrapped as ConnectionError", async (t) => {
  const mock = createMockHttp(t);
  const cause = new Error("data error");
  cause.code = "Z_DATA_ERROR";
  mock.on("POST", "/contacts", () => ({ fail: cause, phase: "request" }));
  const { pauses, pause } = pauseRecorder();
  const transport = makeTransport({ pause });
  await assert.rejects(
    () => transport.request("POST", "/contacts", { body: {} }),
    (error) => {
      assert.ok(error instanceof ConnectionError);
      assert.equal(error.cause, cause);
      return true;
    },
  );
  assert.deepEqual(pauses, []);
  assert.equal(mock.requests.length, 1);
});

test("CORE-123 binary 2xx body with invalid UTF-8 bytes is scrubbed", async (t) => {
  const mock = createMockHttp(t);
  const raw = Buffer.concat([
    Buffer.from('{"teams":[{"name":"a'),
    Buffer.from([0xff]),
    Buffer.from('b"}]}'),
  ]);
  mock.on("GET", "/teams", { status: 200, body: raw });
  const transport = makeTransport();
  const result = await transport.request("GET", "/teams");
  assert.equal(result.teams[0].name, "a\uFFFDb");
  assert.equal(result.teams[0].name.toWellFormed(), result.teams[0].name);
});

test("CORE-124 failure closing connection does not discard response", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/contacts", {
    status: 201,
    body: { contact: { id: 1 } },
    teardownError: new Error("closed stream"),
  });
  const transport = makeTransport();
  assert.deepEqual(await transport.request("POST", "/contacts", { body: {} }), {
    contact: { id: 1 },
  });
  assert.equal(mock.requests.length, 1);
});

test("CORE-125 GET retries TLS error during request", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/teams", [
    { fail: tlsError("unexpected eof"), phase: "request" },
    { status: 200, body: { teams: [] } },
  ]);
  const { pauses, pause } = pauseRecorder();
  const transport = makeTransport({ pause, uniform: () => 0.1 });
  assert.deepEqual(await transport.request("GET", "/teams"), { teams: [] });
  assert.equal(mock.requests.length, 2);
  assert.equal(pauses.length, 1);
});

test("CORE-126 max_retries 0 never pauses or retries", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/teams", { status: 503, body: "" });
  const { pauses, pause } = pauseRecorder();
  const transport = makeTransport({ pause, maxRetries: 0 });
  await assert.rejects(() => transport.request("GET", "/teams"), ServerError);
  assert.deepEqual(pauses, []);
  assert.equal(mock.requests.length, 1);
});

test("CORE-127 exhausted retries raise last error after max_retries plus one requests", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/teams", () => ({
    status: 503,
    body: { status: "error", errors: "Still unavailable" },
  }));
  const { pauses, pause } = pauseRecorder();
  const transport = makeTransport({ pause, maxRetries: 2 });
  await assert.rejects(
    () => transport.request("GET", "/teams"),
    (error) => {
      assert.ok(error instanceof ServerError);
      assert.equal(error.message, "Still unavailable");
      return true;
    },
  );
  assert.equal(pauses.length, 2);
  assert.equal(mock.requests.length, 3);
});

test("CORE-128 exhausted retries wrap last network error", async (t) => {
  const mock = createMockHttp(t);
  const causes = [];
  mock.on("GET", "/teams", () => {
    const cause = timeoutError();
    causes.push(cause);
    return { fail: cause, phase: "request" };
  });
  const { pauses, pause } = pauseRecorder();
  const transport = makeTransport({ pause, maxRetries: 2 });
  await assert.rejects(
    () => transport.request("GET", "/teams"),
    (error) => {
      assert.ok(error instanceof ConnectionError);
      assert.equal(error.cause, causes.at(-1));
      return true;
    },
  );
  assert.equal(causes.length, 3);
  assert.equal(pauses.length, 2);
});

test("CORE-129 GET does not retry a 500", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/teams", { status: 500, body: { error: "Something went wrong" } });
  const { pauses, pause } = pauseRecorder();
  const transport = makeTransport({ pause });
  await assert.rejects(
    () => transport.request("GET", "/teams"),
    (error) => {
      assert.ok(error instanceof ServerError);
      assert.equal(error.message, "Something went wrong");
      return true;
    },
  );
  assert.deepEqual(pauses, []);
  assert.equal(mock.requests.length, 1);
});

test("CORE-130 timeout is wrapped as ConnectionError with cause", async (t) => {
  const mock = createMockHttp(t);
  const cause = timeoutError();
  mock.on("GET", "/teams", () => ({ fail: cause, phase: "connect" }));
  const { pauses, pause } = pauseRecorder();
  const transport = makeTransport({ pause, maxRetries: 2, uniform: () => 0 });
  await assert.rejects(
    () => transport.request("GET", "/teams"),
    (error) => {
      assert.ok(error instanceof ConnectionError);
      assert.equal(error.cause, cause);
      return true;
    },
  );
  assert.equal(pauses.length, 2);
  assert.equal(mock.requests.length, 3);
});

test("attribute merging preserves arbitrary JSON property names as own values", async () => {
  const { mergeAttributes } = await import("../dist/esm/helpers.js");
  const attrs = JSON.parse('{"__proto__":{"id":2},"constructor":"custom"}');
  const result = mergeAttributes(attrs);
  assert.deepEqual(result, attrs);
  assert.equal(result.id, undefined);
});
