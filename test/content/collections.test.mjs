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
