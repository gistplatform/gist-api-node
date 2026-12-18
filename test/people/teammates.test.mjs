import assert from "node:assert/strict";
import test from "node:test";
import { GistClient, NotFoundError } from "@gistplatform/gist-api";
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

test("RES-297 teammates.list unwraps teammates into a Page without next page [op:teammates.list]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/teammates", {
    status: 200,
    body: {
      teammates: [{ id: 3, name: "Ada" }],
      pages: {},
    },
  });

  const page = await makeClient().teammates.list();

  assert.deepEqual(page.records, [{ id: 3, name: "Ada" }]);
  assert.equal(page.hasNextPage(), false);
  singleRequest(mock, "GET", "/teammates");
});

test("RES-298 teammates.find fetches by id and unwraps teammate envelope [op:teammates.find]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/teammates/5", {
    status: 200,
    body: { teammate: { id: 5, name: "Ada" } },
  });

  const teammate = await makeClient().teammates.find(5);

  assert.deepEqual(teammate, { id: 5, name: "Ada" });
  singleRequest(mock, "GET", "/teammates/5");
});

test("RES-299 teammates.find rejects null id before I/O", async (t) => {
  const mock = createMockHttp(t);

  await assert.rejects(
    () => makeClient().teammates.find(null),
    (error) => (error instanceof TypeError || error instanceof RangeError) && error.message === "id is required",
  );
  assert.equal(mock.requests.length, 0);
});

test("RES-300 teammates.find rejects blank id before I/O", async (t) => {
  const mock = createMockHttp(t);

  await assert.rejects(
    () => makeClient().teammates.find(" "),
    (error) => (error instanceof TypeError || error instanceof RangeError) && error.message === "id is required",
  );
  assert.equal(mock.requests.length, 0);
});

test("RES-301 teammates.find percent-encodes id in path", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/teammates/a%2Fb", {
    status: 200,
    body: { teammate: { id: "a/b" } },
  });

  const result = await makeClient().teammates.find("a/b");

  assert.deepEqual(result, { id: "a/b" });
  singleRequest(mock, "GET", "/teammates/a%2Fb");
});

test("RES-302 teammates.findBy fetches by email and unwraps teammate envelope [op:teammates.find_by]", async (t) => {
  // Node adaptation: find_by takes one named lookup object with email.
  const mock = createMockHttp(t);
  mock.on("GET", "/teammates?email=a%40example.com", {
    status: 200,
    body: { teammate: { id: 5, email: "a@example.com" } },
  });

  const teammate = await makeClient().teammates.findBy({
    email: "a@example.com",
  });

  assert.deepEqual(teammate, { id: 5, email: "a@example.com" });
  singleRequest(mock, "GET", "/teammates?email=a%40example.com");
});

test("RES-303 teammates.findBy raises NotFoundError when no teammate matches", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/teammates?email=missing%40example.com", {
    status: 404,
    body: {
      errors: [{ code: "not_found", message: "Couldn't find Teammate" }],
    },
  });

  await assert.rejects(
    makeClient().teammates.findBy({ email: "missing@example.com" }),
    (error) =>
      error instanceof NotFoundError &&
      error.status === 404 &&
      error.message === "Couldn't find Teammate",
  );
  singleRequest(mock, "GET", "/teammates?email=missing%40example.com");
});

test("RES-304 teammates.findBy rejects blank email before I/O", async (t) => {
  const mock = createMockHttp(t);
  const teammates = makeClient().teammates;

  for (const email of [null, "", "   "]) {
    await assert.rejects(
      () => teammates.findBy({ email }),
      (error) =>
        (error instanceof TypeError || error instanceof RangeError) && error.message === "email must not be blank",
    );
  }
  assert.equal(mock.requests.length, 0);
});
