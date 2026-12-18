import assert from "node:assert/strict";
import test from "node:test";
import {
  GistClient,
  Page,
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

test("RES-001 articles.list requests query params, returns a Page and follows page.next [op:articles.list]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/articles?page=1&per_page=10", {
    status: 200,
    body: {
      articles: [{ id: 1, slug_id: "how-to" }],
      page: { next: "https://api.getgist.com/articles?page=2" },
    },
  });
  mock.on("GET", "/articles?page=2", {
    status: 200,
    body: { articles: [{ id: 2, slug_id: "next-article" }] },
  });
  const list = await makeClient().articles.list({ page: 1, per_page: 10 });
  assert.ok(list instanceof Page);
  assert.deepEqual(list.records, [{ id: 1, slug_id: "how-to" }]);
  assert.equal(list.hasNextPage(), true);
  const next = await list.nextPage();
  assert.ok(next instanceof Page);
  assert.deepEqual(next.records, [{ id: 2, slug_id: "next-article" }]);
  assert.equal(next.hasNextPage(), false);
  assert.deepEqual(
    mock.requests.map((request) => [request.method, request.path]),
    [
      ["GET", "/articles?page=1&per_page=10"],
      ["GET", "/articles?page=2"],
    ],
  );
});

test("RES-002 articles.find fetches an article by slug_id and unwraps the article envelope [op:articles.find]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/articles/how-to", {
    status: 200,
    body: { article: { id: 1, slug_id: "how-to" } },
  });
  const article = await makeClient().articles.find("how-to");
  assert.deepEqual(article, { id: 1, slug_id: "how-to" });
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.requests[0].method, "GET");
  assert.equal(mock.requests[0].path, "/articles/how-to");
});

test("RES-003 articles.find rejects null and dot ids before I/O", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();
  await rejectsWith(() => client.articles.find(null), TypeError, "id is required");
  await rejectsWith(() => client.articles.find("."), RangeError, "id is invalid");
  assert.equal(mock.requests.length, 0);
});

test("RES-004 articles.create posts keyword attributes and unwraps the article envelope [op:articles.create]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/articles", {
    status: 201,
    body: { article: { id: 1, title: "How to" } },
  });
  const attrs = { translations: { en: { title: "How to" } } };
  const article = await makeClient().articles.create(attrs);
  assert.deepEqual(article, { id: 1, title: "How to" });
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "POST");
  assert.equal(request.path, "/articles");
  assert.equal(request.text(), JSON.stringify(attrs));
  assert.equal(request.headers["content-type"], "application/json");
});

test("RES-005 articles.create raises on an HTTP 200 errors body", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/articles", { status: 200, body: { errors: ["x"] } });
  await rejectsWith(
    () => makeClient().articles.create({ translations: { en: { title: "How to" } } }),
    UnprocessableEntityError,
    "x",
  );
  assert.equal(mock.requests.length, 1);
});

test("RES-006 articles.update patches keyword attributes and unwraps the article envelope [op:articles.update]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("PATCH", "/articles/how-to", {
    status: 200,
    body: { article: { id: 1, title: "Updated" } },
  });
  const attrs = { title: "Updated" };
  const article = await makeClient().articles.update("how-to", attrs);
  assert.deepEqual(article, { id: 1, title: "Updated" });
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "PATCH");
  assert.equal(request.path, "/articles/how-to");
  assert.equal(request.text(), JSON.stringify(attrs));
});

test("RES-007 articles.update rejects null and dot ids before I/O", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();
  await rejectsWith(
    () => client.articles.update(null, { title: "Updated" }),
    TypeError,
    "id is required",
  );
  await rejectsWith(
    () => client.articles.update(".", { title: "Updated" }),
    RangeError,
    "id is invalid",
  );
  assert.equal(mock.requests.length, 0);
});

test("RES-008 articles.update raises on an HTTP 200 errors body", async (t) => {
  const mock = createMockHttp(t);
  mock.on("PATCH", "/articles/how-to", { status: 200, body: { errors: ["x"] } });
  await rejectsWith(
    () => makeClient().articles.update("how-to", { title: "Updated" }),
    UnprocessableEntityError,
    "x",
  );
  assert.equal(mock.requests.length, 1);
});

test("RES-009 articles.delete deletes an article and returns the whole body [op:articles.delete]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("DELETE", "/articles/how-to", {
    status: 200,
    body: { message: "Article deleted successfully." },
  });
  const result = await makeClient().articles.delete("how-to");
  assert.deepEqual(result, { message: "Article deleted successfully." });
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "DELETE");
  assert.equal(request.path, "/articles/how-to");
  assert.equal(request.body.length, 0);
  assert.equal("content-type" in request.headers, false);
});

test("RES-010 articles.delete rejects null and dot ids before I/O", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();
  await rejectsWith(() => client.articles.delete(null), TypeError, "id is required");
  await rejectsWith(() => client.articles.delete("."), RangeError, "id is invalid");
  assert.equal(mock.requests.length, 0);
});

test("RES-011 articles.delete raises on an HTTP 200 errors body", async (t) => {
  const mock = createMockHttp(t);
  const message = "Something went wrong. Please try again later.";
  mock.on("DELETE", "/articles/how-to", { status: 200, body: { errors: [message] } });
  await rejectsWith(
    () => makeClient().articles.delete("how-to"),
    UnprocessableEntityError,
    message,
  );
  assert.equal(mock.requests.length, 1);
});

test("RES-012 articles.search searches with search_text and returns a Page [op:articles.search]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/articles/search?search_text=refund", {
    status: 200,
    body: { articles: [{ id: 3, slug_id: "refunds" }] },
  });
  const list = await makeClient().articles.search({ search_text: "refund" });
  assert.ok(list instanceof Page);
  assert.deepEqual(list.records, [{ id: 3, slug_id: "refunds" }]);
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.requests[0].method, "GET");
  assert.equal(mock.requests[0].path, "/articles/search?search_text=refund");
});

test("RES-013 articles.search allows search without search_text", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/articles/search", {
    status: 200,
    body: { articles: [{ id: 4, slug_id: "all" }] },
  });
  const list = await makeClient().articles.search();
  assert.ok(list instanceof Page);
  assert.deepEqual(list.records, [{ id: 4, slug_id: "all" }]);
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.requests[0].path, "/articles/search");
});

test("RES-014 articles.settings fetches settings and unwraps the knowledgebase_setting envelope [op:articles.settings]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/articles/settings", {
    status: 200,
    body: { knowledgebase_setting: { enabled: true } },
  });
  const settings = await makeClient().articles.settings();
  assert.deepEqual(settings, { enabled: true });
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.requests[0].method, "GET");
  assert.equal(mock.requests[0].path, "/articles/settings");
});
