import assert from "node:assert/strict";
import test from "node:test";
import {
  ConnectionError,
  GistClient,
  Page,
  PermissionError,
  UnprocessableEntityError,
} from "@gistplatform/gist-api";
import { createMockHttp } from "../helpers/mock-http.mjs";

function makeClient() {
  return new GistClient({ accessToken: "tok" });
}

async function rejectsWith(factory, ErrorClass, message) {
  await assert.rejects(factory, (error) => {
    assert.ok(error instanceof ErrorClass);
    assert.equal(error.message, message);
    return true;
  });
}

test("RES-325 help_center.contents requests home items with query params and returns an items Page [op:help_center.contents]", async (t) => {
  const mock = createMockHttp(t);
  const url = "https://api.getgist.com/help_center/contents?language=en&page=1&per_page=20";
  const page = { first: url, last: url };
  const items = [
    { type: "collection", id: 42, name: "Guides", position: 1 },
    { type: "collection", id: 57, name: "Help", position: 2 },
  ];
  mock.on("GET", "/help_center/contents?language=en&page=1&per_page=20", {
    status: 200,
    body: { items, page },
  });

  const list = await makeClient().helpCenter.contents({
    language: "en",
    page: 1,
    per_page: 20,
  });

  assert.ok(list instanceof Page);
  assert.deepEqual(list.records, items);
  assert.deepEqual(list.pages, page);
  assert.equal(list.hasNextPage(), false);
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "GET");
  assert.equal(request.path, "/help_center/contents?language=en&page=1&per_page=20");
  assert.equal(request.headers.authorization, "Bearer tok");
  assert.equal("content-type" in request.headers, false);
  assert.equal(mock.unexpected.length, 0);
});

test("RES-326 help_center.contents returns an empty Page for an empty home", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/help_center/contents", {
    status: 200,
    body: { items: [], page: {} },
  });

  const list = await makeClient().helpCenter.contents();

  assert.ok(list instanceof Page);
  assert.deepEqual(list.records, []);
  assert.equal(list.length, 0);
  assert.deepEqual(list.pages, {});
  assert.equal(list.hasNextPage(), false);
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "GET");
  assert.equal(request.path, "/help_center/contents");
  assert.equal(request.headers.authorization, "Bearer tok");
  assert.equal("content-type" in request.headers, false);
  assert.equal(mock.unexpected.length, 0);
});

test("RES-327 help_center.update_contents patches JSON and returns the whole success body [op:help_center.update_contents]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("PATCH", "/help_center/contents", {
    status: 200,
    body: { success: true },
  });
  const attrs = { order: ["collection_42", "collection_57"] };

  const result = await makeClient().helpCenter.updateContents(attrs);

  assert.deepEqual(result, { success: true });
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "PATCH");
  assert.equal(request.path, "/help_center/contents");
  assert.equal(request.text(), JSON.stringify(attrs));
  assert.equal(request.headers["content-type"], "application/json");
  assert.equal(request.headers.authorization, "Bearer tok");
  assert.equal(mock.unexpected.length, 0);
});

test("RES-328 help_center.update_contents orders and removes home collections and rejects articles", async (t) => {
  const mock = createMockHttp(t);
  const errorBody = { message: "Only collections can be removed or placed on home" };
  mock.on("PATCH", "/help_center/contents", [
    { status: 200, body: { success: true } },
    { status: 200, body: { success: true } },
    { status: 422, body: errorBody },
  ]);
  const client = makeClient();

  assert.deepEqual(
    await client.helpCenter.updateContents({
      order: ["collection_42", "collection_57"],
    }),
    { success: true },
  );
  assert.deepEqual(
    await client.helpCenter.updateContents({ remove: ["collection_57"] }),
    { success: true },
  );
  await assert.rejects(
    () => client.helpCenter.updateContents({ order: ["article_7"] }),
    (error) => {
      assert.ok(error instanceof UnprocessableEntityError);
      assert.equal(error.status, 422);
      assert.equal(error.message, "Only collections can be removed or placed on home");
      assert.equal(error.body, JSON.stringify(errorBody));
      return true;
    },
  );
  assert.equal(mock.requests.length, 3);
  assert.deepEqual(
    mock.requests.map((request) => [request.method, request.path, request.text()]),
    [
      [
        "PATCH",
        "/help_center/contents",
        JSON.stringify({ order: ["collection_42", "collection_57"] }),
      ],
      ["PATCH", "/help_center/contents", JSON.stringify({ remove: ["collection_57"] })],
      ["PATCH", "/help_center/contents", JSON.stringify({ order: ["article_7"] })],
    ],
  );
  for (const request of mock.requests) {
    assert.equal(request.headers["content-type"], "application/json");
    assert.equal(request.headers.authorization, "Bearer tok");
  }
  assert.equal(mock.unexpected.length, 0);
});

test("helpCenter.updateContents raises UnprocessableEntityError for mixed operations", async (t) => {
  const mock = createMockHttp(t);
  const payload = { order: ["collection_42"], move: ["collection_57"] };
  const message =
    "Supply one array of order, move or remove and optional position for move only";
  mock.on("PATCH", "/help_center/contents", {
    status: 422,
    body: { message },
  });

  await assert.rejects(
    () => makeClient().helpCenter.updateContents(payload),
    (error) => {
      assert.ok(error instanceof UnprocessableEntityError);
      assert.equal(error.status, 422);
      assert.equal(error.message, message);
      assert.equal(error.body, JSON.stringify({ message }));
      return true;
    },
  );
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "PATCH");
  assert.equal(request.path, "/help_center/contents");
  assert.equal(request.text(), JSON.stringify(payload));
  assert.equal(request.headers["content-type"], "application/json");
  assert.equal(mock.unexpected.length, 0);
});

test("helpCenter.updateContents raises PermissionError for a read-only key", async (t) => {
  const mock = createMockHttp(t);
  const errors = [
    {
      code: "action_forbidden",
      message: "This API key is read only",
    },
  ];
  mock.on("PATCH", "/help_center/contents", {
    status: 403,
    body: { errors },
  });

  await assert.rejects(
    () => makeClient().helpCenter.updateContents({ order: ["collection_42"] }),
    (error) => {
      assert.ok(error instanceof PermissionError);
      assert.equal(error.status, 403);
      assert.equal(error.code, "action_forbidden");
      assert.equal(error.message, "This API key is read only");
      assert.deepEqual(error.errors, errors);
      return true;
    },
  );
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.requests[0].method, "PATCH");
  assert.equal(mock.requests[0].path, "/help_center/contents");
  assert.equal(mock.unexpected.length, 0);
});

test("helpCenter.updateContents does not retry after a lost response", async (t) => {
  const mock = createMockHttp(t);
  const timeout = Object.assign(new Error("timed out"), { code: "ETIMEDOUT" });
  const pauses = [];
  const client = new GistClient({
    accessToken: "tok",
    maxRetries: 2,
    pause: (seconds) => pauses.push(seconds),
  });
  mock.on("PATCH", "/help_center/contents", () => ({
    fail: timeout,
    phase: "request",
  }));

  await assert.rejects(
    () => client.helpCenter.updateContents({ order: ["collection_42"] }),
    (error) => {
      assert.ok(error instanceof ConnectionError);
      assert.equal(error.cause, timeout);
      assert.equal(error.message, "read timeout: timed out");
      return true;
    },
  );
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.requests[0].method, "PATCH");
  assert.equal(mock.requests[0].path, "/help_center/contents");
  assert.deepEqual(pauses, []);
  assert.equal(mock.unexpected.length, 0);
});

test("helpCenter.updateContents rejects non-object attributes before I/O", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();
  await rejectsWith(
    () => client.helpCenter.updateContents("bad"),
    TypeError,
    "attributes must be an object",
  );
  await rejectsWith(
    () => client.helpCenter.updateContents(null),
    TypeError,
    "attributes must be an object",
  );
  assert.equal(mock.requests.length, 0);
  assert.equal(mock.unexpected.length, 0);
});

test("helpCenter.updateContents raises on an HTTP 200 errors body without success", async (t) => {
  const mock = createMockHttp(t);
  mock.on("PATCH", "/help_center/contents", {
    status: 200,
    body: { errors: ["x"] },
  });
  await rejectsWith(
    () => makeClient().helpCenter.updateContents({ order: ["collection_42"] }),
    UnprocessableEntityError,
    "x",
  );
  assert.equal(mock.requests.length, 1);
});
