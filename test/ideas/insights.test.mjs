import assert from "node:assert/strict";
import test from "node:test";
import { inspect } from "node:util";
import {
  ApiError,
  AuthenticationError,
  ConnectionError,
  GistClient,
  NotFoundError,
  Page,
  PermissionError,
  ServerError,
  UnprocessableEntityError,
} from "@gistplatform/gist-api";
import { createMockHttp } from "../helpers/mock-http.mjs";

function makeClient(options = {}) {
  return new GistClient({ accessToken: "tok", ...options });
}

async function rejectsWith(factory, ErrorClass, message, check) {
  await assert.rejects(factory, (error) => {
    assert.ok(error instanceof ErrorClass);
    assert.equal(error.message, message);
    if (check) check(error);
    return true;
  });
}

const insight = {
  id: 42,
  origin: "external",
  quote: "Export all results",
  kind: "asked",
  said_at: "2026-12-01T09:00:00.000Z",
  source_name: "Requests",
  source_url: "https://example.org/cases/12",
  external_id: "case-12",
  conversation_id: null,
  message_id: null,
  quote_start: null,
  quote_length: null,
  idea_id: 7,
  contact_id: 9,
  found_by_ai: false,
};
const nativeInsight = {
  id: 43,
  origin: "gist",
  quote: "Export",
  kind: "asked",
  said_at: "2026-12-02T10:00:00.000Z",
  source_name: null,
  source_url: null,
  external_id: null,
  conversation_id: 42,
  message_id: 7,
  quote_start: 0,
  quote_length: 6,
  idea_id: 7,
  contact_id: 9,
  found_by_ai: false,
};
const secondInsight = {
  ...insight,
  id: 44,
  quote: "Export selected rows",
};

test("RES-389 insights.list sends filters and paging and returns an insights Page [op:insights.list]", async (t) => {
  const mock = createMockHttp(t);
  const path =
    "/insights?q=Export+report&origin=external&source_name=Support+call&kind=asked&idea_id=7&page=2&per_page=20";
  const url = `https://api.getgist.com${path}`;
  const pages = { first: url, last: url };
  mock.on("GET", path, {
    status: 200,
    body: { insights: [insight], total_count: 1, pages },
  });

  const list = await makeClient().insights.list({
    q: "Export report",
    origin: "external",
    source_name: "Support call",
    kind: "asked",
    idea_id: 7,
    page: 2,
    per_page: 20,
  });

  assert.ok(list instanceof Page);
  assert.deepEqual(list.records, [insight]);
  assert.deepEqual(list.pages, pages);
  assert.equal(list.hasNextPage(), false);
  assert.equal(list.total_count, undefined);
  assert.equal("total_count" in list, false);
  assert.equal(await list.nextPage(), null);
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "GET");
  assert.equal(request.path, path);
  assert.equal(request.url, url);
  assert.equal(request.headers.authorization, "Bearer tok");
  assert.equal("content-type" in request.headers, false);
  assert.equal(mock.unexpected.length, 0);
});

test("RES-390 insights.list applies date filters across nextPage and keeps total_count on the wire", async (t) => {
  const mock = createMockHttp(t);
  const firstPath = "/insights?from=2026-01-01&to=2026-02-01&page=1&per_page=1";
  const nextPath = "/insights?from=2026-01-01&to=2026-02-01&page=2&per_page=1";
  const firstUrl = `https://api.getgist.com${firstPath}`;
  const nextUrl = `https://api.getgist.com${nextPath}`;
  const pages = { first: firstUrl, next: nextUrl, last: nextUrl };
  mock.on("GET", firstPath, {
    status: 200,
    body: { insights: [insight], total_count: 2, pages },
  });
  mock.on("GET", nextPath, {
    status: 200,
    body: { insights: [secondInsight], total_count: 2, pages: {} },
  });

  const firstPage = await makeClient().insights.list({
    from: "2026-01-01",
    to: "2026-02-01",
    page: 1,
    per_page: 1,
  });

  assert.ok(firstPage instanceof Page);
  assert.deepEqual(firstPage.records, [insight]);
  assert.deepEqual(firstPage.pages, pages);
  assert.equal(firstPage.hasNextPage(), true);
  assert.equal(firstPage.total_count, undefined);
  assert.equal("total_count" in firstPage, false);
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.requests[0].path, firstPath);

  const lastPage = await firstPage.nextPage();

  assert.ok(lastPage instanceof Page);
  assert.deepEqual(lastPage.records, [secondInsight]);
  assert.deepEqual(lastPage.pages, {});
  assert.equal(lastPage.hasNextPage(), false);
  assert.equal(lastPage.total_count, undefined);
  assert.equal(await lastPage.nextPage(), null);
  assert.equal(mock.requests.length, 2);
  assert.deepEqual(
    mock.requests.map((request) => [request.method, request.path]),
    [
      ["GET", firstPath],
      ["GET", nextPath],
    ],
  );
  for (const request of mock.requests) {
    assert.equal(request.headers.authorization, "Bearer tok");
    assert.equal("content-type" in request.headers, false);
  }
  assert.equal(mock.requests.filter((request) => request.path === firstPath).length, 1);
  assert.equal(mock.requests.filter((request) => request.path === nextPath).length, 1);
  assert.equal(mock.unexpected.length, 0);
});

test("RES-391 insights.find fetches an insight by id and unwraps the insight envelope [op:insights.find]", async (t) => {
  const mock = createMockHttp(t);
  const url = "/insights/42";
  mock.on("GET", url, {
    status: 200,
    body: { insight, extra: "ignored" },
  });

  const result = await makeClient().insights.find(42);

  assert.deepEqual(result, insight);
  assert.equal(result.idea_id, 7);
  assert.equal(result.contact_id, 9);
  assert.equal(result.found_by_ai, false);
  assert.equal(result.source_url, "https://example.org/cases/12");
  assert.equal(result.conversation_id, null);
  assert.equal(result.message_id, null);
  assert.equal(result.quote_start, null);
  assert.equal(result.quote_length, null);
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "GET");
  assert.equal(request.path, url);
  assert.equal(request.headers.authorization, "Bearer tok");
  assert.equal("content-type" in request.headers, false);
  assert.equal(mock.unexpected.length, 0);
});

test("RES-392 insights.find allows read-only keys and surfaces permission denial", async (t) => {
  const mock = createMockHttp(t);
  const readonly = new GistClient({ accessToken: "sk-gist-read-only" });
  const oauth = new GistClient({ accessToken: "oauth-no-insights" });
  const forbidden = {
    errors: [{ code: "action_forbidden", message: "Feedback access denied" }],
  };
  mock.on("GET", "/insights/42", {
    status: 200,
    body: { insight },
  });
  mock.on("GET", "/insights/43", {
    status: 403,
    body: forbidden,
  });

  assert.deepEqual(await readonly.insights.find(42), insight);
  await rejectsWith(
    () => oauth.insights.find(43),
    PermissionError,
    "Feedback access denied",
    (error) => {
      assert.equal(error.status, 403);
      assert.equal(error.code, "action_forbidden");
    },
  );

  assert.equal(mock.requests.length, 2);
  assert.deepEqual(
    mock.requests.map((request) => [request.method, request.path, request.headers.authorization]),
    [
      ["GET", "/insights/42", "Bearer sk-gist-read-only"],
      ["GET", "/insights/43", "Bearer oauth-no-insights"],
    ],
  );
  for (const request of mock.requests) {
    assert.equal("content-type" in request.headers, false);
  }
  assert.equal(mock.unexpected.length, 0);
});

test("RES-393 insights.create captures external evidence and unwraps the insight envelope [op:insights.create]", async (t) => {
  const mock = createMockHttp(t);
  const attrs = {
    origin: "external",
    kind: "asked",
    quote: "Export all results",
    said_at: "2026-12-01T09:00:00Z",
    source_name: "Requests",
    source_url: "https://example.org/cases/12",
    external_id: "case-12",
    idea_id: 7,
    contact_id: 9,
    request_id: "case-12",
  };
  const original = { ...attrs };
  mock.on("POST", "/insights", {
    status: 200,
    body: { insight },
  });

  const result = await makeClient().insights.create(attrs);

  assert.deepEqual(result, insight);
  assert.deepEqual(attrs, original);
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "POST");
  assert.equal(request.path, "/insights");
  assert.equal(request.headers.authorization, "Bearer tok");
  assert.equal(request.headers["content-type"], "application/json");
  assert.equal(request.text(), JSON.stringify(attrs));
  assert.equal(request.url.includes("?"), false);
  assert.equal(mock.requests.filter((entry) => entry.method === "GET").length, 0);
  assert.equal(mock.unexpected.length, 0);
});

test("RES-394 insights.create captures a Gist quote with zero offsets and surfaces disabled external capture and request_id conflicts", async (t) => {
  const mock = createMockHttp(t);
  const gistAttrs = {
    origin: "gist",
    conversation_id: 42,
    message_id: 7,
    quote: "Export",
    quote_start: 0,
    quote_length: 6,
    kind: "asked",
    idea_id: 7,
    request_id: "gist-1",
  };
  const conflictAttrs = { ...gistAttrs, kind: "struggled" };
  const disabledAttrs = {
    origin: "external",
    kind: "asked",
    quote: "Export",
    said_at: "2026-12-01T09:00:00Z",
    request_id: "disabled-1",
  };
  const gistOriginal = { ...gistAttrs };
  const conflictOriginal = { ...conflictAttrs };
  const disabledOriginal = { ...disabledAttrs };
  const conflict = {
    errors: [
      {
        code: "not_unique",
        field: "request_id",
        value: null,
        message: "Request already used",
      },
    ],
  };
  const disabled = {
    errors: [
      {
        code: "not_found",
        field: null,
        value: null,
        message: "Couldn't find Insight",
      },
    ],
  };
  mock.on("POST", "/insights", [
    { status: 200, body: { insight: nativeInsight } },
    { status: 409, body: conflict },
    { status: 404, body: disabled },
  ]);
  const client = makeClient();
  const retrying = makeClient({ maxRetries: 2 });

  const result = await client.insights.create(gistAttrs);

  assert.deepEqual(result, nativeInsight);
  assert.equal(result.quote, "Export");
  assert.equal(result.quote_start, 0);
  assert.equal(result.quote_length, 6);
  assert.deepEqual(gistAttrs, gistOriginal);

  await assert.rejects(
    () => retrying.insights.create(conflictAttrs),
    (error) => {
      assert.equal(error.constructor, ApiError);
      assert.ok(error instanceof ApiError);
      assert.equal(error.status, 409);
      assert.equal(error.code, "not_unique");
      assert.equal(error.message, "Request already used");
      assert.deepEqual(error.errors, conflict.errors);
      return true;
    },
  );
  assert.deepEqual(conflictAttrs, conflictOriginal);

  await rejectsWith(
    () => client.insights.create(disabledAttrs),
    NotFoundError,
    "Couldn't find Insight",
    (error) => {
      assert.equal(error.status, 404);
      assert.equal(error.code, "not_found");
    },
  );
  assert.deepEqual(disabledAttrs, disabledOriginal);

  assert.equal(mock.requests.length, 3);
  assert.deepEqual(
    mock.requests.map((request) => [request.method, request.path]),
    [
      ["POST", "/insights"],
      ["POST", "/insights"],
      ["POST", "/insights"],
    ],
  );
  assert.deepEqual(
    mock.requests.map((request) => request.text()),
    [JSON.stringify(gistAttrs), JSON.stringify(conflictAttrs), JSON.stringify(disabledAttrs)],
  );
  for (const request of mock.requests) {
    assert.equal(request.headers.authorization, "Bearer tok");
    assert.equal(request.headers["content-type"], "application/json");
    assert.equal(request.url.includes("?"), false);
  }
  assert.equal(mock.requests.filter((entry) => entry.method === "GET").length, 0);
  assert.equal(mock.unexpected.length, 0);
});

test("RES-395 insights.update patches external insight fields and unwraps the insight envelope [op:insights.update]", async (t) => {
  const mock = createMockHttp(t);
  const attrs = {
    kind: "struggled",
    quote: "Export all rows",
    said_at: "2026-12-02T10:00:00Z",
    source_name: "Support call",
    source_url: "https://example.org/cases/13",
    external_id: "case-13",
    contact_id: 9,
    idea_id: 8,
  };
  const original = { ...attrs };
  const updated = {
    ...insight,
    kind: "struggled",
    quote: "Export all rows",
    said_at: "2026-12-02T10:00:00.000Z",
    source_name: "Support call",
    source_url: "https://example.org/cases/13",
    external_id: "case-13",
    contact_id: 9,
    idea_id: 8,
  };
  mock.on("PATCH", "/insights/42", {
    status: 200,
    body: { insight: updated },
  });

  const result = await makeClient().insights.update(42, attrs);

  assert.deepEqual(result, updated);
  assert.deepEqual(attrs, original);
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "PATCH");
  assert.equal(request.path, "/insights/42");
  assert.equal(request.headers.authorization, "Bearer tok");
  assert.equal(request.headers["content-type"], "application/json");
  assert.equal(request.text(), JSON.stringify(attrs));
  assert.equal(request.url.includes("?"), false);
  assert.equal(mock.requests.filter((entry) => entry.method === "GET").length, 0);
  assert.equal(mock.unexpected.length, 0);
});

test("RES-396 insights.update preserves explicit null idea and source URL", async (t) => {
  const mock = createMockHttp(t);
  const attrs = { idea_id: null, source_url: null };
  const cleared = { ...insight, idea_id: null, source_url: null };
  mock.on("PATCH", "/insights/42", {
    status: 200,
    body: { insight: cleared },
  });

  const result = await makeClient().insights.update(42, attrs);

  assert.deepEqual(result, cleared);
  assert.equal(result.idea_id, null);
  assert.equal(result.source_url, null);
  assert.deepEqual(attrs, { idea_id: null, source_url: null });
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "PATCH");
  assert.equal(request.path, "/insights/42");
  assert.equal(request.headers.authorization, "Bearer tok");
  assert.equal(request.headers["content-type"], "application/json");
  assert.equal(request.text(), '{"idea_id":null,"source_url":null}');
  const parsed = JSON.parse(request.text());
  assert.equal(Object.hasOwn(parsed, "idea_id"), true);
  assert.equal(parsed.idea_id, null);
  assert.equal(Object.hasOwn(parsed, "source_url"), true);
  assert.equal(parsed.source_url, null);
  assert.equal(request.url.includes("?"), false);
  assert.equal(mock.requests.filter((entry) => entry.method === "GET").length, 0);
  assert.equal(mock.unexpected.length, 0);
});

test("insights resource is stable and rejects invalid ids and non-object attributes before I/O", async (t) => {
  const mock = createMockHttp(t);
  const token = "secret-insights-token";
  const client = new GistClient({ accessToken: token });

  assert.equal(client.insights, client.insights);
  assert.equal(typeof client.insights, "object");
  assert.notEqual(client.insights, null);
  assert.notEqual(client.insights, client);
  assert.equal(Object.getPrototypeOf(client.insights), Object.prototype);
  assert.deepEqual(Object.keys(client.insights).sort(), [
    "create",
    "find",
    "list",
    "update",
  ]);
  assert.equal(client.insights.accessToken, undefined);
  assert.equal(client.insights.token, undefined);
  assert.equal("transport" in client.insights, false);
  for (const text of [
    inspect(client.insights),
    inspect(client.insights, { depth: null, showHidden: true }),
    String(client.insights),
    JSON.stringify(client.insights),
  ]) {
    assert.equal(text.includes(token), false);
  }

  for (const [invalid, ErrorClass, message] of [
    [null, TypeError, "id is required"],
    [undefined, TypeError, "id is required"],
    ["", RangeError, "id is required"],
    [" ", RangeError, "id is required"],
    [".", RangeError, "id is invalid"],
    ["..", RangeError, "id is invalid"],
    [true, TypeError, "id must be a string or integer"],
    [1.5, TypeError, "id must be a string or integer"],
  ]) {
    await rejectsWith(() => client.insights.find(invalid), ErrorClass, message);
    await rejectsWith(
      () => client.insights.update(invalid, { kind: "asked" }),
      ErrorClass,
      message,
    );
  }
  for (const bad of ["bad", null, []]) {
    await rejectsWith(
      () => client.insights.create(bad),
      TypeError,
      "attributes must be an object",
    );
    await rejectsWith(
      () => client.insights.update(42, bad),
      TypeError,
      "attributes must be an object",
    );
  }
  await rejectsWith(
    () => client.insights.update(".", "bad"),
    RangeError,
    "id is invalid",
  );
  assert.equal(mock.requests.length, 0);
  assert.equal(mock.unexpected.length, 0);
});

test("insights percent-encodes path segments once", async (t) => {
  const mock = createMockHttp(t);
  const url = "/insights/a%2Fb%20%2B%40";
  mock.on("GET", url, { status: 200, body: { insight } });
  mock.on("PATCH", url, {
    status: 200,
    body: { insight },
  });
  const client = makeClient();

  assert.deepEqual(await client.insights.find("a/b +@"), insight);
  assert.deepEqual(await client.insights.update("a/b +@", { kind: "asked" }), insight);

  assert.equal(mock.requests.length, 2);
  assert.deepEqual(
    mock.requests.map((request) => [request.method, request.path, request.text()]),
    [
      ["GET", url, ""],
      ["PATCH", url, JSON.stringify({ kind: "asked" })],
    ],
  );
  assert.equal(mock.requests[0].url, `https://api.getgist.com${url}`);
  assert.equal(mock.unexpected.length, 0);
});

test("insights map authentication, read-only, permission, validation, not-found and HTTP 200 failures", async (t) => {
  const mock = createMockHttp(t);
  const readonly = new GistClient({ accessToken: "sk-gist-read-only" });
  const oauthRead = new GistClient({ accessToken: "oauth-read-insights" });
  const oauthNo = new GistClient({ accessToken: "oauth-no-insights" });
  const authError = {
    errors: [
      {
        code: "authentication_failed",
        message: "Access token is missing in the request",
      },
    ],
  };
  const readOnlyError = {
    errors: [{ code: "action_forbidden", message: "This API key is read only" }],
  };
  const forbidden = {
    errors: [{ code: "action_forbidden", message: "Feedback access denied" }],
  };
  const notFound = {
    errors: [
      {
        code: "not_found",
        field: null,
        value: null,
        message: "Couldn't find Insight",
      },
    ],
  };
  const invalid = {
    errors: [{ code: "invalid_record", message: "Invalid Feedback parameters" }],
  };
  const sharedErrors = {
    errors: ["Something went wrong. Please try again later."],
  };
  const createPayload = {
    origin: "external",
    kind: "asked",
    quote: "Export",
    said_at: "2026-12-01T09:00:00Z",
  };
  const nestedPayload = { ...createPayload, metadata: { private: true } };
  const updatePayload = { source_url: null };
  const invalidUpdatePayload = { origin: "gist" };
  const createOriginal = { ...nestedPayload };
  mock.on("GET", "/insights", { status: 401, body: authError });
  mock.on("GET", "/insights?page=0", { status: 422, body: invalid });
  mock.on("GET", "/insights?q=error200", { status: 200, body: sharedErrors });
  mock.on("GET", "/insights/43", { status: 403, body: forbidden });
  mock.on("GET", "/insights/44", { status: 404, body: notFound });
  mock.on("GET", "/insights/46", { status: 200, body: sharedErrors });
  mock.on("POST", "/insights", (record) => {
    if (record.headers.authorization === "Bearer sk-gist-read-only") {
      return { status: 403, body: readOnlyError };
    }
    if (record.headers.authorization === "Bearer oauth-read-insights") {
      return { status: 403, body: forbidden };
    }
    return { status: 422, body: invalid };
  });
  mock.on("PATCH", "/insights/42", { status: 403, body: readOnlyError });
  mock.on("PATCH", "/insights/45", { status: 422, body: invalid });
  mock.on("PATCH", "/insights/47", { status: 403, body: forbidden });

  await rejectsWith(
    () => makeClient().insights.list(),
    AuthenticationError,
    "Access token is missing in the request",
    (error) => {
      assert.equal(error.status, 401);
      assert.equal(error.code, "authentication_failed");
    },
  );
  await rejectsWith(
    () => readonly.insights.create(createPayload),
    PermissionError,
    "This API key is read only",
    (error) => {
      assert.equal(error.status, 403);
      assert.equal(error.code, "action_forbidden");
    },
  );
  await rejectsWith(
    () => readonly.insights.update(42, updatePayload),
    PermissionError,
    "This API key is read only",
    (error) => {
      assert.equal(error.status, 403);
      assert.equal(error.code, "action_forbidden");
    },
  );
  await rejectsWith(
    () => oauthRead.insights.create(createPayload),
    PermissionError,
    "Feedback access denied",
    (error) => {
      assert.equal(error.status, 403);
      assert.equal(error.code, "action_forbidden");
    },
  );
  await rejectsWith(
    () => oauthRead.insights.update(47, updatePayload),
    PermissionError,
    "Feedback access denied",
    (error) => {
      assert.equal(error.status, 403);
      assert.equal(error.code, "action_forbidden");
    },
  );
  await rejectsWith(
    () => oauthNo.insights.find(43),
    PermissionError,
    "Feedback access denied",
    (error) => {
      assert.equal(error.status, 403);
      assert.equal(error.code, "action_forbidden");
    },
  );
  await rejectsWith(
    () => makeClient().insights.find(44),
    NotFoundError,
    "Couldn't find Insight",
    (error) => {
      assert.equal(error.status, 404);
      assert.equal(error.code, "not_found");
    },
  );
  await rejectsWith(
    () => makeClient().insights.list({ page: 0 }),
    UnprocessableEntityError,
    "Invalid Feedback parameters",
    (error) => {
      assert.equal(error.status, 422);
      assert.equal(error.code, "invalid_record");
    },
  );
  await rejectsWith(
    () => makeClient().insights.create(nestedPayload),
    UnprocessableEntityError,
    "Invalid Feedback parameters",
    (error) => {
      assert.equal(error.status, 422);
      assert.equal(error.code, "invalid_record");
    },
  );
  assert.deepEqual(nestedPayload, createOriginal);
  await rejectsWith(
    () => makeClient().insights.update(45, invalidUpdatePayload),
    UnprocessableEntityError,
    "Invalid Feedback parameters",
    (error) => {
      assert.equal(error.status, 422);
      assert.equal(error.code, "invalid_record");
    },
  );
  await rejectsWith(
    () => makeClient().insights.list({ q: "error200" }),
    UnprocessableEntityError,
    "Something went wrong. Please try again later.",
    (error) => {
      assert.equal(error.status, 200);
    },
  );
  await rejectsWith(
    () => makeClient().insights.find(46),
    UnprocessableEntityError,
    "Something went wrong. Please try again later.",
    (error) => {
      assert.equal(error.status, 200);
    },
  );

  assert.equal(mock.requests.length, 12);
  assert.deepEqual(
    mock.requests.map((request) => [request.method, request.path, request.text()]),
    [
      ["GET", "/insights", ""],
      ["POST", "/insights", JSON.stringify(createPayload)],
      ["PATCH", "/insights/42", JSON.stringify(updatePayload)],
      ["POST", "/insights", JSON.stringify(createPayload)],
      ["PATCH", "/insights/47", JSON.stringify(updatePayload)],
      ["GET", "/insights/43", ""],
      ["GET", "/insights/44", ""],
      ["GET", "/insights?page=0", ""],
      ["POST", "/insights", JSON.stringify(nestedPayload)],
      ["PATCH", "/insights/45", JSON.stringify(invalidUpdatePayload)],
      ["GET", "/insights?q=error200", ""],
      ["GET", "/insights/46", ""],
    ],
  );
  assert.deepEqual(
    mock.requests.map((request) => request.headers.authorization),
    [
      "Bearer tok",
      "Bearer sk-gist-read-only",
      "Bearer sk-gist-read-only",
      "Bearer oauth-read-insights",
      "Bearer oauth-read-insights",
      "Bearer oauth-no-insights",
      "Bearer tok",
      "Bearer tok",
      "Bearer tok",
      "Bearer tok",
      "Bearer tok",
      "Bearer tok",
    ],
  );
  for (const request of mock.requests) {
    if (request.method === "GET") {
      assert.equal("content-type" in request.headers, false);
    } else {
      assert.equal(request.headers["content-type"], "application/json");
    }
  }
  assert.equal(mock.unexpected.length, 0);
});

test("insights retry GET list and 429 writes without replaying ambiguous writes", async (t) => {
  const mock = createMockHttp(t);
  const timeout = Object.assign(new Error("timed out"), { code: "ETIMEDOUT" });
  const pauses = [];
  const retrying = makeClient({
    maxRetries: 2,
    pause: (seconds) => pauses.push(seconds),
  });
  const rateLimit = { message: "Too many requests" };
  const unavailable = { status: "error", errors: "Unavailable" };
  const retryCreatePayload = {
    origin: "external",
    kind: "asked",
    quote: "Export",
    said_at: "2026-12-01T09:00:00Z",
    request_id: "retry-1",
  };
  const failedCreatePayload = {
    ...retryCreatePayload,
    request_id: "fail-1",
    quote: "Lost",
  };
  const updatePayload = { idea_id: null, source_url: null };
  const timeoutPayload = { kind: "struggled" };
  const cleared = { ...insight, idea_id: null, source_url: null };
  mock.on("GET", "/insights?q=retry", [
    { status: 503, body: unavailable },
    {
      status: 200,
      body: { insights: [insight], total_count: 1, pages: {} },
    },
  ]);
  mock.on("POST", "/insights", [
    { status: 429, body: rateLimit },
    { status: 200, body: { insight } },
    { status: 503, body: unavailable },
  ]);
  mock.on("PATCH", "/insights/42", [
    { status: 429, body: rateLimit },
    { status: 200, body: { insight: cleared } },
  ]);
  mock.on("PATCH", "/insights/43", {
    fail: timeout,
    phase: "request",
  });

  const list = await retrying.insights.list({ q: "retry" });

  assert.deepEqual(list.records, [insight]);
  assert.deepEqual(await retrying.insights.create(retryCreatePayload), insight);
  assert.deepEqual(await retrying.insights.update(42, updatePayload), cleared);
  await rejectsWith(
    () => retrying.insights.create(failedCreatePayload),
    ServerError,
    "Unavailable",
    (error) => {
      assert.equal(error.status, 503);
    },
  );
  await assert.rejects(
    () => retrying.insights.update(43, timeoutPayload),
    (error) => {
      assert.ok(error instanceof ConnectionError);
      assert.equal(error.cause, timeout);
      assert.equal(error.message, "read timeout: timed out");
      return true;
    },
  );

  assert.equal(mock.requests.length, 8);
  assert.deepEqual(
    mock.requests.map((request) => [request.method, request.path, request.text()]),
    [
      ["GET", "/insights?q=retry", ""],
      ["GET", "/insights?q=retry", ""],
      ["POST", "/insights", JSON.stringify(retryCreatePayload)],
      ["POST", "/insights", JSON.stringify(retryCreatePayload)],
      ["PATCH", "/insights/42", JSON.stringify(updatePayload)],
      ["PATCH", "/insights/42", JSON.stringify(updatePayload)],
      ["POST", "/insights", JSON.stringify(failedCreatePayload)],
      ["PATCH", "/insights/43", JSON.stringify(timeoutPayload)],
    ],
  );
  for (const request of mock.requests) {
    assert.equal(request.headers.authorization, "Bearer tok");
  }
  assert.equal(pauses.length, 3);
  assert.ok(pauses[0] >= 0.5 && pauses[0] <= 0.625);
  assert.deepEqual(pauses.slice(1), [1, 1]);
  assert.equal(mock.requests.filter((entry) => entry.method === "GET").length, 2);
  assert.equal(mock.unexpected.length, 0);
});
