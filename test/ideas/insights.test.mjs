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

test("RES-397 insights.extract submits confirmed ordered transcript and unwraps the queued extraction without polling [op:insights.extract]", async (t) => {
  const mock = createMockHttp(t);
  const attrs = {
    request_id: "interview-42",
    confirm: true,
    messages: [
      { from: "teammate", text: "We export every Friday." },
      { from: "customer", text: "Need a calendar for me@example.org" },
      { from: "assistant", text: "I can share a sample." },
    ],
  };
  const original = JSON.parse(JSON.stringify(attrs));
  mock.on("POST", "/insights/extractions", {
    status: 200,
    body: { extraction: { status: "queued" } },
  });

  const result = await makeClient().insights.extract(attrs);

  assert.deepEqual(result, { status: "queued" });
  assert.deepEqual(attrs, original);
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "POST");
  assert.equal(request.path, "/insights/extractions");
  assert.equal(request.url, "https://api.getgist.com/insights/extractions");
  assert.equal(request.url.includes("?"), false);
  assert.equal(request.headers.authorization, "Bearer tok");
  assert.equal(request.headers["content-type"], "application/json");
  assert.equal(request.text(), JSON.stringify(original));
  const parsed = JSON.parse(request.text());
  assert.deepEqual(Object.keys(parsed), ["request_id", "confirm", "messages"]);
  assert.equal(parsed.request_id, "interview-42");
  assert.equal(parsed.confirm, true);
  assert.deepEqual(
    parsed.messages.map((message) => [message.from, message.text]),
    [
      ["teammate", "We export every Friday."],
      ["customer", "Need a calendar for me@example.org"],
      ["assistant", "I can share a sample."],
    ],
  );
  assert.equal(mock.requests.filter((entry) => entry.method === "GET").length, 0);
  assert.equal(mock.unexpected.length, 0);
});

test("RES-398 insights.extract keeps confirmation and caller request ID explicit and surfaces errors and retries without leaks", async (t) => {
  const mock = createMockHttp(t);
  const timeout = Object.assign(new Error("timed out"), { code: "ETIMEDOUT" });
  const pauses = [];
  const credential = "secret-extract-token";
  const readonlyToken = "sk-gist-read-only";
  const client = new GistClient({ accessToken: credential });
  const readonly = new GistClient({ accessToken: readonlyToken });
  const retrying = new GistClient({
    accessToken: credential,
    maxRetries: 2,
    pause: (seconds) => pauses.push(seconds),
  });
  const messages = [
    { from: "teammate", text: "We export every Friday." },
    { from: "customer", text: "Private transcript detail for review." },
    { from: "assistant", text: "I can share a sample." },
  ];
  const validAttrs = { request_id: "interview-42", confirm: true, messages };
  const missingConfirm = { request_id: "missing-confirm-42", messages };
  const falseConfirm = {
    request_id: "false-confirm-42",
    confirm: false,
    messages,
  };
  const missingId = { confirm: true, messages };
  const conflictAttrs = {
    request_id: "interview-42",
    confirm: true,
    messages: [{ from: "customer", text: "Different transcript detail." }],
  };
  const retryAttrs = { request_id: "retry-42", confirm: true, messages };
  const failAttrs = { request_id: "fail-42", confirm: true, messages };
  const timeoutAttrs = { request_id: "timeout-42", confirm: true, messages };
  const originalMessages = JSON.parse(JSON.stringify(messages));
  const invalid = {
    errors: [{ code: "invalid_record", message: "Invalid Feedback parameters" }],
  };
  const readOnlyError = {
    errors: [{ code: "action_forbidden", message: "This API key is read only" }],
  };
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
  const rateLimit = { message: "Too many requests" };
  const completed = {
    status: "completed",
    candidates: [{ quote: "Need a calendar" }],
  };
  const unavailable = { status: "error", errors: "Unavailable" };
  const errors = [];
  mock.on("POST", "/insights/extractions", [
    { status: 422, body: invalid },
    { status: 422, body: invalid },
    { status: 422, body: invalid },
    { status: 403, body: readOnlyError },
    { status: 409, body: conflict },
    { status: 429, body: rateLimit },
    { status: 200, body: { extraction: completed } },
    { status: 503, body: unavailable },
    { fail: timeout, phase: "request" },
  ]);

  for (const [attrs, absentKey, check] of [
    [missingConfirm, "confirm", (parsed) => assert.equal(parsed.confirm, undefined)],
    [
      falseConfirm,
      null,
      (parsed) => {
        assert.equal(Object.hasOwn(parsed, "confirm"), true);
        assert.equal(parsed.confirm, false);
      },
    ],
    [missingId, "request_id", (parsed) => assert.equal(parsed.request_id, undefined)],
  ]) {
    const text = JSON.stringify(attrs);
    await rejectsWith(
      () => client.insights.extract(attrs),
      UnprocessableEntityError,
      "Invalid Feedback parameters",
      (error) => {
        errors.push(error);
        assert.equal(error.status, 422);
        assert.equal(error.code, "invalid_record");
      },
    );
    const request = mock.requests.at(-1);
    assert.equal(request.text(), text);
    const parsed = JSON.parse(request.text());
    if (absentKey) assert.equal(Object.hasOwn(parsed, absentKey), false);
    check(parsed);
  }

  await rejectsWith(
    () => readonly.insights.extract(validAttrs),
    PermissionError,
    "This API key is read only",
    (error) => {
      errors.push(error);
      assert.equal(error.status, 403);
      assert.equal(error.code, "action_forbidden");
    },
  );

  await assert.rejects(
    () => retrying.insights.extract(conflictAttrs),
    (error) => {
      assert.equal(error.constructor, ApiError);
      assert.ok(error instanceof ApiError);
      assert.equal(error.status, 409);
      assert.equal(error.code, "not_unique");
      assert.equal(error.errors[0].field, "request_id");
      assert.equal(error.message, "Request already used");
      assert.deepEqual(error.errors, conflict.errors);
      errors.push(error);
      return true;
    },
  );

  const retried = await retrying.insights.extract(retryAttrs);
  assert.deepEqual(retried, completed);
  assert.deepEqual(pauses, [1]);

  await rejectsWith(
    () => retrying.insights.extract(failAttrs),
    ServerError,
    "Unavailable",
    (error) => {
      errors.push(error);
      assert.equal(error.status, 503);
    },
  );
  await assert.rejects(
    () => retrying.insights.extract(timeoutAttrs),
    (error) => {
      assert.ok(error instanceof ConnectionError);
      assert.equal(error.cause, timeout);
      assert.equal(error.message, "read timeout: timed out");
      errors.push(error);
      return true;
    },
  );

  assert.deepEqual(messages, originalMessages);
  assert.equal(mock.requests.length, 9);
  assert.deepEqual(
    mock.requests.map((request) => [request.method, request.path, request.headers.authorization]),
    [
      ["POST", "/insights/extractions", `Bearer ${credential}`],
      ["POST", "/insights/extractions", `Bearer ${credential}`],
      ["POST", "/insights/extractions", `Bearer ${credential}`],
      ["POST", "/insights/extractions", `Bearer ${readonlyToken}`],
      ["POST", "/insights/extractions", `Bearer ${credential}`],
      ["POST", "/insights/extractions", `Bearer ${credential}`],
      ["POST", "/insights/extractions", `Bearer ${credential}`],
      ["POST", "/insights/extractions", `Bearer ${credential}`],
      ["POST", "/insights/extractions", `Bearer ${credential}`],
    ],
  );
  assert.deepEqual(
    mock.requests.map((request) => request.text()),
    [
      JSON.stringify(missingConfirm),
      JSON.stringify(falseConfirm),
      JSON.stringify(missingId),
      JSON.stringify(validAttrs),
      JSON.stringify(conflictAttrs),
      JSON.stringify(retryAttrs),
      JSON.stringify(retryAttrs),
      JSON.stringify(failAttrs),
      JSON.stringify(timeoutAttrs),
    ],
  );
  assert.equal(mock.requests.filter((entry) => entry.text() === JSON.stringify(failAttrs)).length, 1);
  assert.equal(mock.requests.filter((entry) => entry.text() === JSON.stringify(timeoutAttrs)).length, 1);
  for (const request of mock.requests) {
    assert.equal(request.url.includes("?"), false);
    assert.equal(request.headers["content-type"], "application/json");
  }
  assert.equal(mock.requests.filter((entry) => entry.method === "GET").length, 0);

  const diagnostics = [
    inspect(client),
    inspect(client.insights, { depth: null, showHidden: true }),
    inspect(readonly),
    inspect(readonly.insights, { depth: null, showHidden: true }),
    inspect(retrying),
    inspect(retrying.insights, { depth: null, showHidden: true }),
    String(client),
    String(client.insights),
    ...errors.flatMap((error) => [
      String(error),
      error.message,
      error.stack ?? "",
      inspect(error, { depth: null, showHidden: true }),
      JSON.stringify(error),
    ]),
  ];
  const secrets = [
    credential,
    readonlyToken,
    ...messages.map((message) => message.text),
  ];
  for (const diagnostic of diagnostics) {
    for (const secret of secrets) {
      assert.equal(diagnostic.includes(secret), false);
    }
  }
  assert.equal(mock.unexpected.length, 0);
});

test("RES-399 insights.extraction fetches an extraction by opaque request ID in any state and unwraps the extraction envelope [op:insights.extraction]", async (t) => {
  const mock = createMockHttp(t);
  const opaquePath = "/insights/extractions/interview%2F42%20%2B%40%2Ev1";
  const running = { status: "running", candidates: [] };
  const completed = {
    status: "completed",
    candidates: [{ quote: "Need a calendar", from: "customer" }],
  };
  const failed = { status: "failed", error: "outcome_unknown" };
  mock.on("GET", opaquePath, {
    status: 200,
    body: { extraction: running },
  });
  mock.on("GET", "/insights/extractions/interview-42", {
    status: 200,
    body: { extraction: completed },
  });
  mock.on("GET", "/insights/extractions/failed-42", {
    status: 200,
    body: { extraction: failed },
  });
  const client = makeClient();

  assert.deepEqual(await client.insights.extraction("interview/42 +@.v1"), running);
  assert.deepEqual(await client.insights.extraction("interview-42"), completed);
  assert.deepEqual(await client.insights.extraction("failed-42"), failed);

  assert.equal(mock.requests.length, 3);
  assert.deepEqual(
    mock.requests.map((request) => [request.method, request.path]),
    [
      ["GET", opaquePath],
      ["GET", "/insights/extractions/interview-42"],
      ["GET", "/insights/extractions/failed-42"],
    ],
  );
  for (const request of mock.requests) {
    assert.equal(request.url.includes("?"), false);
    assert.equal(request.headers.authorization, "Bearer tok");
    assert.equal("content-type" in request.headers, false);
    assert.equal(request.text(), "");
  }
  assert.equal(mock.requests.filter((entry) => entry.method === "POST").length, 0);
  assert.equal(mock.unexpected.length, 0);
});

test("RES-400 insights.extraction scopes results to the same full key and surfaces permission, missing, validation and retry rules", async (t) => {
  const mock = createMockHttp(t);
  const pauses = [];
  const fullKey = "full-key-one";
  const readonlyToken = "sk-gist-read-only";
  const otherKey = "other-full-key";
  const oauthToken = "oauth-no-extraction";
  const retryKey = "full-key-retry";
  const client = new GistClient({ accessToken: fullKey });
  const readonly = new GistClient({ accessToken: readonlyToken });
  const other = new GistClient({ accessToken: otherKey });
  const oauth = new GistClient({ accessToken: oauthToken });
  const retrying = new GistClient({
    accessToken: retryKey,
    maxRetries: 2,
    pause: (seconds) => pauses.push(seconds),
  });
  const completed = {
    status: "completed",
    candidates: [{ quote: "Need a calendar" }],
  };
  const forbidden = {
    errors: [{ code: "action_forbidden", message: "Feedback access denied" }],
  };
  const missing = {
    errors: [
      {
        code: "not_found",
        field: null,
        value: null,
        message: "Couldn't find Insight_extraction",
      },
    ],
  };
  const invalid = {
    errors: [{ code: "invalid_record", message: "Invalid Feedback parameters" }],
  };
  const unauthorized = {
    errors: [{ code: "authentication_failed", message: "Invalid access token" }],
  };
  const unavailable = { status: "error", errors: "Unavailable" };
  const queued = { status: "queued" };
  const errors = [];
  mock.on("GET", "/insights/extractions/shared-42", [
    { status: 200, body: { extraction: completed } },
    { status: 403, body: forbidden },
    { status: 404, body: missing },
  ]);
  mock.on("GET", "/insights/extractions/bad%2Eid", {
    status: 422,
    body: invalid,
  });
  mock.on("GET", "/insights/extractions/oauth-42", {
    status: 401,
    body: unauthorized,
  });
  mock.on("GET", "/insights/extractions/retry-42", [
    { status: 503, body: unavailable },
    { status: 200, body: { extraction: queued } },
  ]);

  assert.deepEqual(await client.insights.extraction("shared-42"), completed);
  await rejectsWith(
    () => readonly.insights.extraction("shared-42"),
    PermissionError,
    "Feedback access denied",
    (error) => {
      errors.push(error);
      assert.equal(error.status, 403);
      assert.equal(error.code, "action_forbidden");
    },
  );
  await rejectsWith(
    () => other.insights.extraction("shared-42"),
    NotFoundError,
    "Couldn't find Insight_extraction",
    (error) => {
      errors.push(error);
      assert.equal(error.status, 404);
      assert.equal(error.code, "not_found");
    },
  );
  await rejectsWith(
    () => client.insights.extraction("bad.id"),
    UnprocessableEntityError,
    "Invalid Feedback parameters",
    (error) => {
      errors.push(error);
      assert.equal(error.status, 422);
      assert.equal(error.code, "invalid_record");
    },
  );
  await rejectsWith(
    () => oauth.insights.extraction("oauth-42"),
    AuthenticationError,
    "Invalid access token",
    (error) => {
      errors.push(error);
      assert.equal(error.status, 401);
      assert.equal(error.code, "authentication_failed");
    },
  );
  assert.deepEqual(await retrying.insights.extraction("retry-42"), queued);
  assert.equal(pauses.length, 1);
  assert.ok(pauses[0] >= 0.5 && pauses[0] <= 0.625);

  assert.equal(mock.requests.length, 7);
  assert.deepEqual(
    mock.requests.map((request) => [request.method, request.path, request.headers.authorization]),
    [
      ["GET", "/insights/extractions/shared-42", `Bearer ${fullKey}`],
      ["GET", "/insights/extractions/shared-42", `Bearer ${readonlyToken}`],
      ["GET", "/insights/extractions/shared-42", `Bearer ${otherKey}`],
      ["GET", "/insights/extractions/bad%2Eid", `Bearer ${fullKey}`],
      ["GET", "/insights/extractions/oauth-42", `Bearer ${oauthToken}`],
      ["GET", "/insights/extractions/retry-42", `Bearer ${retryKey}`],
      ["GET", "/insights/extractions/retry-42", `Bearer ${retryKey}`],
    ],
  );
  for (const request of mock.requests) {
    assert.equal(request.url.includes("?"), false);
    assert.equal("content-type" in request.headers, false);
    assert.equal(request.text(), "");
  }
  assert.equal(mock.requests.filter((entry) => entry.method === "POST").length, 0);

  const diagnostics = [
    inspect(client),
    inspect(client.insights, { depth: null, showHidden: true }),
    inspect(readonly),
    inspect(readonly.insights, { depth: null, showHidden: true }),
    inspect(other),
    inspect(other.insights, { depth: null, showHidden: true }),
    inspect(oauth),
    inspect(oauth.insights, { depth: null, showHidden: true }),
    inspect(retrying),
    inspect(retrying.insights, { depth: null, showHidden: true }),
    ...errors.flatMap((error) => [
      String(error),
      error.message,
      error.stack ?? "",
      inspect(error, { depth: null, showHidden: true }),
      JSON.stringify(error),
    ]),
  ];
  for (const diagnostic of diagnostics) {
    for (const credential of [
      fullKey,
      readonlyToken,
      otherKey,
      oauthToken,
      retryKey,
    ]) {
      assert.equal(diagnostic.includes(credential), false);
    }
  }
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
    "extract",
    "extraction",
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
  for (const [invalid, ErrorClass, message] of [
    [null, TypeError, "request_id is required"],
    [undefined, TypeError, "request_id is required"],
    ["", RangeError, "request_id is required"],
    [" ", RangeError, "request_id is required"],
    [".", RangeError, "request_id is invalid"],
    ["..", RangeError, "request_id is invalid"],
    [true, TypeError, "request_id must be a string or integer"],
    [1.5, TypeError, "request_id must be a string or integer"],
  ]) {
    await rejectsWith(
      () => client.insights.extraction(invalid),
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
    await rejectsWith(
      () => client.insights.extract(bad),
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
  const extractionUrl = "/insights/extractions/a%2Fb%20%2B%40";
  const extraction = { status: "queued" };
  mock.on("GET", url, { status: 200, body: { insight } });
  mock.on("PATCH", url, {
    status: 200,
    body: { insight },
  });
  mock.on("GET", extractionUrl, {
    status: 200,
    body: { extraction },
  });
  const client = makeClient();

  assert.deepEqual(await client.insights.find("a/b +@"), insight);
  assert.deepEqual(await client.insights.update("a/b +@", { kind: "asked" }), insight);
  assert.deepEqual(await client.insights.extraction("a/b +@"), extraction);

  assert.equal(mock.requests.length, 3);
  assert.deepEqual(
    mock.requests.map((request) => [request.method, request.path, request.text()]),
    [
      ["GET", url, ""],
      ["PATCH", url, JSON.stringify({ kind: "asked" })],
      ["GET", extractionUrl, ""],
    ],
  );
  assert.equal(mock.requests[0].url, `https://api.getgist.com${url}`);
  assert.equal(mock.requests[2].url, `https://api.getgist.com${extractionUrl}`);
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
