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

test("RES-213 news_centers.list requests centers and returns a Page [op:news_centers.list]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/news_centers", {
    status: 200,
    body: { news_centers: [{ id: 1, name: "Updates" }], page: {} },
  });
  const list = await makeClient().newsCenters.list();
  assert.ok(list instanceof Page);
  assert.deepEqual(list.records, [{ id: 1, name: "Updates" }]);
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.requests[0].method, "GET");
  assert.equal(mock.requests[0].path, "/news_centers");
});

test("RES-214 news_centers.find fetches a news center by id and unwraps the news_center envelope [op:news_centers.find]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/news_centers/1", {
    status: 200,
    body: { news_center: { id: 1, name: "Updates" } },
  });
  const center = await makeClient().newsCenters.find(1);
  assert.deepEqual(center, { id: 1, name: "Updates" });
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.requests[0].method, "GET");
  assert.equal(mock.requests[0].path, "/news_centers/1");
});

test("RES-215 news_centers.find rejects null and dot ids before I/O", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();
  await rejectsWith(() => client.newsCenters.find(null), TypeError, "id is required");
  await rejectsWith(() => client.newsCenters.find("."), RangeError, "id is invalid");
  assert.equal(mock.requests.length, 0);
});

test("RES-216 news_centers.find raises on an HTTP 200 errors body", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/news_centers/1", { status: 200, body: { errors: ["x"] } });
  await rejectsWith(() => makeClient().newsCenters.find(1), UnprocessableEntityError, "x");
  assert.equal(mock.requests.length, 1);
});
