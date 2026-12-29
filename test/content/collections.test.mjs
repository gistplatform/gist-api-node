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

test("RES-034 collections.list requests query params and returns a Page [op:collections.list]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/collections?page=2&per_page=10", {
    status: 200,
    body: {
      collections: [{ id: 1, slug_id: "getting-started" }],
      page: {},
    },
  });
  const list = await makeClient().collections.list({ page: 2, per_page: 10 });
  assert.ok(list instanceof Page);
  assert.deepEqual(list.records, [{ id: 1, slug_id: "getting-started" }]);
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.requests[0].method, "GET");
  assert.equal(mock.requests[0].path, "/collections?page=2&per_page=10");
});

test("RES-035 collections.find fetches a collection by slug_id and unwraps the collection envelope [op:collections.find]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/collections/getting-started", {
    status: 200,
    body: { collection: { id: 1, slug_id: "getting-started" } },
  });
  const collection = await makeClient().collections.find("getting-started");
  assert.deepEqual(collection, { id: 1, slug_id: "getting-started" });
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.requests[0].method, "GET");
  assert.equal(mock.requests[0].path, "/collections/getting-started");
});

test("RES-036 collections.find rejects null and dot ids before I/O", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();
  await rejectsWith(() => client.collections.find(null), TypeError, "id is required");
  await rejectsWith(() => client.collections.find("."), RangeError, "id is invalid");
  assert.equal(mock.requests.length, 0);
});

test("RES-037 collections.create posts keyword attributes and unwraps the collection envelope [op:collections.create]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/collections", {
    status: 201,
    body: { collection: { id: 1, name: "Getting started" } },
  });
  const attrs = { translations: { en: { name: "Getting started" } } };
  const collection = await makeClient().collections.create(attrs);
  assert.deepEqual(collection, { id: 1, name: "Getting started" });
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "POST");
  assert.equal(request.path, "/collections");
  assert.equal(request.text(), JSON.stringify(attrs));
  assert.equal(request.headers["content-type"], "application/json");
});

test("RES-038 collections.create raises on an HTTP 200 errors body", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/collections", { status: 200, body: { errors: ["x"] } });
  await rejectsWith(
    () => makeClient().collections.create({ translations: { en: { name: "Getting started" } } }),
    UnprocessableEntityError,
    "x",
  );
  assert.equal(mock.requests.length, 1);
});

test("RES-039 collections.update patches keyword attributes and unwraps the collection envelope [op:collections.update]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("PATCH", "/collections/getting-started", {
    status: 200,
    body: { collection: { id: 1, name: "Updated" } },
  });
  const attrs = { name: "Updated" };
  const collection = await makeClient().collections.update("getting-started", attrs);
  assert.deepEqual(collection, { id: 1, name: "Updated" });
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "PATCH");
  assert.equal(request.path, "/collections/getting-started");
  assert.equal(request.text(), JSON.stringify(attrs));
});

test("RES-040 collections.update rejects null and dot ids before I/O", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();
  await rejectsWith(
    () => client.collections.update(null, { name: "Updated" }),
    TypeError,
    "id is required",
  );
  await rejectsWith(
    () => client.collections.update(".", { name: "Updated" }),
    RangeError,
    "id is invalid",
  );
  assert.equal(mock.requests.length, 0);
});

test("RES-041 collections.update raises on an HTTP 200 errors body", async (t) => {
  const mock = createMockHttp(t);
  mock.on("PATCH", "/collections/getting-started", {
    status: 200,
    body: { errors: ["x"] },
  });
  await rejectsWith(
    () => makeClient().collections.update("getting-started", { name: "Updated" }),
    UnprocessableEntityError,
    "x",
  );
  assert.equal(mock.requests.length, 1);
});

test("RES-042 collections.delete deletes a collection and returns the whole body [op:collections.delete]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("DELETE", "/collections/getting-started", {
    status: 200,
    body: { message: "Collection deleted successfully." },
  });
  const result = await makeClient().collections.delete("getting-started");
  assert.deepEqual(result, { message: "Collection deleted successfully." });
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "DELETE");
  assert.equal(request.path, "/collections/getting-started");
  assert.equal(request.body.length, 0);
  assert.equal("content-type" in request.headers, false);
});

test("RES-043 collections.delete rejects null and dot ids before I/O", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();
  await rejectsWith(() => client.collections.delete(null), TypeError, "id is required");
  await rejectsWith(() => client.collections.delete("."), RangeError, "id is invalid");
  assert.equal(mock.requests.length, 0);
});

test("RES-044 collections.delete raises on an HTTP 200 errors body", async (t) => {
  const mock = createMockHttp(t);
  const message = "Something went wrong. Please try again later.";
  mock.on("DELETE", "/collections/getting-started", {
    status: 200,
    body: { errors: [message] },
  });
  await rejectsWith(
    () => makeClient().collections.delete("getting-started"),
    UnprocessableEntityError,
    message,
  );
  assert.equal(mock.requests.length, 1);
});

test("RES-321 collections.contents requests contents with query params and returns an items Page [op:collections.contents]", async (t) => {
  const mock = createMockHttp(t);
  const url = "https://api.getgist.com/collections/42/contents?language=en&page=2&per_page=10";
  const page = { first: url, last: url };
  const items = [
    {
      type: "article",
      id: 7,
      title: "Reset",
      language: "en",
      status: "published",
      position: 1,
    },
    { type: "collection", id: 8, name: "Guides", position: 2 },
  ];
  mock.on("GET", "/collections/42/contents?language=en&page=2&per_page=10", {
    status: 200,
    body: { items, page },
  });

  const list = await makeClient().collections.contents("42", {
    language: "en",
    page: 2,
    per_page: 10,
  });

  assert.ok(list instanceof Page);
  assert.deepEqual(list.records, items);
  assert.deepEqual(list.pages, page);
  assert.equal(list.hasNextPage(), false);
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "GET");
  assert.equal(request.path, "/collections/42/contents?language=en&page=2&per_page=10");
  assert.equal(request.headers.authorization, "Bearer tok");
  assert.equal("content-type" in request.headers, false);
  assert.equal(mock.unexpected.length, 0);
});

test("RES-322 collections.contents preserves language when following page.next", async (t) => {
  const mock = createMockHttp(t);
  const firstPath = "/collections/42/contents?language=en&page=1&per_page=1";
  const nextPath = "/collections/42/contents?language=en&page=2&per_page=1";
  const nextUrl = `https://api.getgist.com${nextPath}`;
  const firstItem = {
    type: "article",
    id: 7,
    title: "Reset",
    language: "en",
    status: "published",
    position: 1,
  };
  const secondItem = {
    type: "article",
    id: 9,
    title: "Billing",
    language: "en",
    status: "draft",
    position: 2,
  };
  mock.on("GET", firstPath, {
    status: 200,
    body: { items: [firstItem], page: { next: nextUrl } },
  });
  mock.on("GET", nextPath, {
    status: 200,
    body: { items: [secondItem], page: {} },
  });

  const firstPage = await makeClient().collections.contents("42", {
    language: "en",
    page: 1,
    per_page: 1,
  });

  assert.ok(firstPage instanceof Page);
  assert.deepEqual(firstPage.records, [firstItem]);
  assert.deepEqual(firstPage.pages, { next: nextUrl });
  assert.equal(firstPage.hasNextPage(), true);

  const secondPage = await firstPage.nextPage();

  assert.ok(secondPage instanceof Page);
  assert.deepEqual(secondPage.records, [secondItem]);
  assert.equal(secondPage.hasNextPage(), false);
  assert.equal(mock.requests.length, 2);
  assert.deepEqual(
    mock.requests.map((request) => [request.method, request.path]),
    [
      ["GET", firstPath],
      ["GET", nextPath],
    ],
  );
  assert.equal(mock.unexpected.length, 0);
});

test("RES-323 collections.update_contents patches JSON and returns the whole success body [op:collections.update_contents]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("PATCH", "/collections/42/contents", {
    status: 200,
    body: { success: true },
  });
  const attrs = { order: ["article_7", "collection_8"] };

  const result = await makeClient().collections.updateContents("42", attrs);

  assert.deepEqual(result, { success: true });
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "PATCH");
  assert.equal(request.path, "/collections/42/contents");
  assert.equal(request.text(), JSON.stringify(attrs));
  assert.equal(request.headers["content-type"], "application/json");
  assert.equal(request.headers.authorization, "Bearer tok");
  assert.equal(mock.unexpected.length, 0);
});

test("RES-324 collections.update_contents moves mixed item shapes with position", async (t) => {
  const mock = createMockHttp(t);
  mock.on("PATCH", "/collections/42/contents", {
    status: 200,
    body: { success: true },
  });
  const entries = ["article_7", { type: "collection", id: 8 }];

  const result = await makeClient().collections.updateContents("42", {
    move: entries,
    position: 1,
  });

  assert.deepEqual(result, { success: true });
  assert.deepEqual(entries, ["article_7", { type: "collection", id: 8 }]);
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "PATCH");
  assert.equal(request.path, "/collections/42/contents");
  assert.equal(
    request.text(),
    JSON.stringify({ move: ["article_7", { type: "collection", id: 8 }], position: 1 }),
  );
  assert.equal(request.headers["content-type"], "application/json");
  assert.equal(request.headers.authorization, "Bearer tok");
  assert.equal(mock.unexpected.length, 0);
});

test("collections rejects invalid ids and attributes before I/O", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();
  for (const [invalid, ErrorClass, message] of [
    [null, TypeError, "collection_id is required"],
    [undefined, TypeError, "collection_id is required"],
    ["", RangeError, "collection_id is required"],
    [" ", RangeError, "collection_id is required"],
    [".", RangeError, "collection_id is invalid"],
    ["..", RangeError, "collection_id is invalid"],
  ]) {
    await rejectsWith(() => client.collections.contents(invalid), ErrorClass, message);
    await rejectsWith(
      () => client.collections.updateContents(invalid, { order: ["article_7"] }),
      ErrorClass,
      message,
    );
  }
  await rejectsWith(
    () => client.collections.updateContents("42", "bad"),
    TypeError,
    "attributes must be an object",
  );
  assert.equal(mock.requests.length, 0);
  assert.equal(mock.unexpected.length, 0);
});

test("collections.updateContents raises UnprocessableEntityError for an invalid position", async (t) => {
  const mock = createMockHttp(t);
  const payload = { move: ["article_7"], position: 0 };
  const errorBody = { message: "Position must be a positive integer" };
  mock.on("PATCH", "/collections/42/contents", {
    status: 422,
    body: errorBody,
  });

  await assert.rejects(
    () => makeClient().collections.updateContents("42", payload),
    (error) => {
      assert.ok(error instanceof UnprocessableEntityError);
      assert.equal(error.status, 422);
      assert.equal(error.message, "Position must be a positive integer");
      assert.equal(error.body, JSON.stringify(errorBody));
      return true;
    },
  );
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "PATCH");
  assert.equal(request.path, "/collections/42/contents");
  assert.equal(request.text(), JSON.stringify(payload));
  assert.equal(request.headers["content-type"], "application/json");
  assert.equal(mock.unexpected.length, 0);
});

test("collections.updateContents raises PermissionError for a read-only key", async (t) => {
  const mock = createMockHttp(t);
  const errors = [
    {
      code: "action_forbidden",
      message: "This API key is read only",
    },
  ];
  mock.on("PATCH", "/collections/42/contents", {
    status: 403,
    body: { errors },
  });

  await assert.rejects(
    () => makeClient().collections.updateContents("42", { order: ["article_7"] }),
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
  assert.equal(mock.requests[0].path, "/collections/42/contents");
  assert.equal(mock.unexpected.length, 0);
});

test("collections.updateContents does not retry after a lost response", async (t) => {
  const mock = createMockHttp(t);
  const timeout = Object.assign(new Error("timed out"), { code: "ETIMEDOUT" });
  const pauses = [];
  const client = new GistClient({
    accessToken: "tok",
    maxRetries: 2,
    pause: (seconds) => pauses.push(seconds),
  });
  mock.on("PATCH", "/collections/42/contents", () => ({
    fail: timeout,
    phase: "request",
  }));

  await assert.rejects(
    () => client.collections.updateContents("42", { order: ["article_7"] }),
    (error) => {
      assert.ok(error instanceof ConnectionError);
      assert.equal(error.cause, timeout);
      assert.equal(error.message, "read timeout: timed out");
      return true;
    },
  );
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.requests[0].method, "PATCH");
  assert.equal(mock.requests[0].path, "/collections/42/contents");
  assert.deepEqual(pauses, []);
  assert.equal(mock.unexpected.length, 0);
});

test("collections.updateContents raises on an HTTP 200 errors body without success", async (t) => {
  const mock = createMockHttp(t);
  mock.on("PATCH", "/collections/42/contents", {
    status: 200,
    body: { errors: ["x"] },
  });
  await rejectsWith(
    () => makeClient().collections.updateContents("42", { order: ["article_7"] }),
    UnprocessableEntityError,
    "x",
  );
  assert.equal(mock.requests.length, 1);
});
