import assert from "node:assert/strict";
import test from "node:test";
import { AuthenticationError, GistClient } from "@gistplatform/gist-api";
import { createMockHttp } from "../helpers/mock-http.mjs";

function makeClient() {
  return new GistClient({ accessToken: "tok" });
}

function singleRequest(mock, method, path) {
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.unexpected.length, 0);
  const request = mock.requests[0];
  assert.equal(request.method, method);
  assert.equal(request.path, path);
  return request;
}

test("RES-257 segments.list passes list params and returns a Page [op:segments.list]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/segments?page=2&per_page=10&include_count=true", {
    status: 200,
    body: {
      segments: [{ id: 1, name: "Active" }],
      pages: {},
    },
  });

  const page = await makeClient().segments.list({
    page: 2,
    per_page: 10,
    include_count: true,
  });

  assert.deepEqual(page.records, [{ id: 1, name: "Active" }]);
  singleRequest(mock, "GET", "/segments?page=2&per_page=10&include_count=true");
});

test("RES-258 segments.find fetches with query params and unwraps segment envelope [op:segments.find]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/segments/7?include_count=true", {
    status: 200,
    body: { segment: { id: 7, name: "Active" } },
  });

  const segment = await makeClient().segments.find(7, { include_count: true });

  assert.deepEqual(segment, { id: 7, name: "Active" });
  singleRequest(mock, "GET", "/segments/7?include_count=true");
});

test("RES-259 segments.list raises AuthenticationError on 401", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/segments", {
    status: 401,
    body: { message: "Unauthorized" },
  });

  await assert.rejects(
    makeClient().segments.list(),
    (error) =>
      error instanceof AuthenticationError &&
      error.status === 401 &&
      error.message === "Unauthorized",
  );
  singleRequest(mock, "GET", "/segments");
});

test("RES-260 segments.find rejects null and blank ids before I/O", async (t) => {
  const mock = createMockHttp(t);
  const segments = makeClient().segments;

  await assert.rejects(
    () => segments.find(null),
    (error) => (error instanceof TypeError || error instanceof RangeError) && error.message === "id is required",
  );
  await assert.rejects(
    () => segments.find(" "),
    (error) => (error instanceof TypeError || error instanceof RangeError) && error.message === "id is required",
  );
  assert.equal(mock.requests.length, 0);
});
