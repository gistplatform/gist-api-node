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

test("RES-217 news_items.list requests items for a news center with query params as a Page [op:news_items.list]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/news_centers/7/news_items?page=2&per_page=10", {
    status: 200,
    body: {
      news_items: [{ id: 11, title: "Shipping update" }],
      page: {},
    },
  });
  const list = await makeClient().newsItems.list(7, { page: 2, per_page: 10 });
  assert.ok(list instanceof Page);
  assert.deepEqual(list.records, [{ id: 11, title: "Shipping update" }]);
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.requests[0].method, "GET");
  assert.equal(mock.requests[0].path, "/news_centers/7/news_items?page=2&per_page=10");
});

test("RES-218 news_items.list rejects null and dot news_center_id", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();
  await rejectsWith(() => client.newsItems.list(null), TypeError, "news_center_id is required");
  await rejectsWith(() => client.newsItems.list("."), RangeError, "news_center_id is invalid");
  assert.equal(mock.requests.length, 0);
});

test("RES-219 news_items.find fetches a news item by id and unwraps the news_item envelope [op:news_items.find]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/news_centers/7/news_items/11", {
    status: 200,
    body: { news_item: { id: 11, title: "Shipping update" } },
  });
  const item = await makeClient().newsItems.find(7, 11);
  assert.deepEqual(item, { id: 11, title: "Shipping update" });
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.requests[0].method, "GET");
  assert.equal(mock.requests[0].path, "/news_centers/7/news_items/11");
});

test("RES-220 news_items.find rejects null and dot news_center_id", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();
  await rejectsWith(
    () => client.newsItems.find(null, 11),
    TypeError,
    "news_center_id is required",
  );
  await rejectsWith(
    () => client.newsItems.find(".", 11),
    RangeError,
    "news_center_id is invalid",
  );
  assert.equal(mock.requests.length, 0);
});

test("RES-221 news_items.find rejects null and dot id", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();
  await rejectsWith(() => client.newsItems.find(7, null), TypeError, "id is required");
  await rejectsWith(() => client.newsItems.find(7, "."), RangeError, "id is invalid");
  assert.equal(mock.requests.length, 0);
});

test("RES-222 news_items.create posts keyword attributes and unwraps the news_item envelope [op:news_items.create]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/news_centers/7/news_items", {
    status: 201,
    body: { news_item: { id: 11, title: "Shipping update" } },
  });
  const attrs = { title: "Shipping update" };
  const item = await makeClient().newsItems.create(7, attrs);
  assert.deepEqual(item, { id: 11, title: "Shipping update" });
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "POST");
  assert.equal(request.path, "/news_centers/7/news_items");
  assert.equal(request.text(), JSON.stringify(attrs));
  assert.equal(request.headers["content-type"], "application/json");
});

test("RES-223 news_items.create rejects null and dot news_center_id", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();
  await rejectsWith(
    () => client.newsItems.create(null, { title: "Shipping update" }),
    TypeError,
    "news_center_id is required",
  );
  await rejectsWith(
    () => client.newsItems.create(".", { title: "Shipping update" }),
    RangeError,
    "news_center_id is invalid",
  );
  assert.equal(mock.requests.length, 0);
});

test("RES-224 news_items.create raises on an HTTP 200 errors body", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/news_centers/7/news_items", {
    status: 200,
    body: { errors: ["x"] },
  });
  await rejectsWith(
    () => makeClient().newsItems.create(7, { title: "Shipping update" }),
    UnprocessableEntityError,
    "x",
  );
  assert.equal(mock.requests.length, 1);
});

test("RES-225 news_items.update patches keyword attributes and unwraps the news_item envelope [op:news_items.update]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("PATCH", "/news_centers/7/news_items/11", {
    status: 200,
    body: { news_item: { id: 11, title: "Updated" } },
  });
  const attrs = { title: "Updated" };
  const item = await makeClient().newsItems.update(7, 11, attrs);
  assert.deepEqual(item, { id: 11, title: "Updated" });
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "PATCH");
  assert.equal(request.path, "/news_centers/7/news_items/11");
  assert.equal(request.text(), JSON.stringify(attrs));
});

test("RES-226 news_items.update rejects null and dot news_center_id", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();
  await rejectsWith(
    () => client.newsItems.update(null, 11, { title: "Updated" }),
    TypeError,
    "news_center_id is required",
  );
  await rejectsWith(
    () => client.newsItems.update(".", 11, { title: "Updated" }),
    RangeError,
    "news_center_id is invalid",
  );
  assert.equal(mock.requests.length, 0);
});

test("RES-227 news_items.update rejects null and dot id", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();
  await rejectsWith(
    () => client.newsItems.update(7, null, { title: "Updated" }),
    TypeError,
    "id is required",
  );
  await rejectsWith(
    () => client.newsItems.update(7, ".", { title: "Updated" }),
    RangeError,
    "id is invalid",
  );
  assert.equal(mock.requests.length, 0);
});

test("RES-228 news_items.update raises on an HTTP 200 errors body", async (t) => {
  const mock = createMockHttp(t);
  mock.on("PATCH", "/news_centers/7/news_items/11", {
    status: 200,
    body: { errors: ["x"] },
  });
  await rejectsWith(
    () => makeClient().newsItems.update(7, 11, { title: "Updated" }),
    UnprocessableEntityError,
    "x",
  );
  assert.equal(mock.requests.length, 1);
});

test("RES-229 news_items.delete deletes an item and returns the whole body [op:news_items.delete]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("DELETE", "/news_centers/7/news_items/11", {
    status: 200,
    body: { message: "News item deleted successfully." },
  });
  const result = await makeClient().newsItems.delete(7, 11);
  assert.deepEqual(result, { message: "News item deleted successfully." });
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "DELETE");
  assert.equal(request.path, "/news_centers/7/news_items/11");
  assert.equal(request.body.length, 0);
  assert.equal("content-type" in request.headers, false);
});

test("RES-230 news_items.delete rejects null and dot news_center_id", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();
  await rejectsWith(
    () => client.newsItems.delete(null, 11),
    TypeError,
    "news_center_id is required",
  );
  await rejectsWith(
    () => client.newsItems.delete(".", 11),
    RangeError,
    "news_center_id is invalid",
  );
  assert.equal(mock.requests.length, 0);
});

test("RES-231 news_items.delete rejects null and dot id", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();
  await rejectsWith(() => client.newsItems.delete(7, null), TypeError, "id is required");
  await rejectsWith(() => client.newsItems.delete(7, "."), RangeError, "id is invalid");
  assert.equal(mock.requests.length, 0);
});

test("RES-232 news_items.delete raises on an HTTP 200 errors body", async (t) => {
  const mock = createMockHttp(t);
  const message = "Something went wrong. Please try again later.";
  mock.on("DELETE", "/news_centers/7/news_items/11", {
    status: 200,
    body: { errors: [message] },
  });
  await rejectsWith(
    () => makeClient().newsItems.delete(7, 11),
    UnprocessableEntityError,
    message,
  );
  assert.equal(mock.requests.length, 1);
});
