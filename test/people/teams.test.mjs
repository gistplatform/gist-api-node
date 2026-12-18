import assert from "node:assert/strict";
import test from "node:test";
import { GistClient } from "@gistplatform/gist-api";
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

test("RES-305 teams.list unwraps teams into a Page and exposes next page link [op:teams.list]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/teams", {
    status: 200,
    body: {
      teams: [{ id: 1, name: "Support" }],
      pages: { next: "https://api.getgist.com/teams?page=2" },
    },
  });

  const page = await makeClient().teams.list();

  assert.deepEqual(page.records, [{ id: 1, name: "Support" }]);
  assert.equal(page.hasNextPage(), true);
  singleRequest(mock, "GET", "/teams");
});

test("RES-306 teams.find fetches by id and unwraps team envelope [op:teams.find]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/teams/5", {
    status: 200,
    body: { team: { id: 5, name: "Support" } },
  });

  const team = await makeClient().teams.find(5);

  assert.deepEqual(team, { id: 5, name: "Support" });
  singleRequest(mock, "GET", "/teams/5");
});

test("RES-307 teams.find returns whole body when response has no team key", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/teams/5", {
    status: 200,
    body: { id: 5, name: "Support" },
  });

  const team = await makeClient().teams.find(5);

  assert.deepEqual(team, { id: 5, name: "Support" });
  singleRequest(mock, "GET", "/teams/5");
});

test("RES-308 teams.find rejects null id before I/O", async (t) => {
  const mock = createMockHttp(t);

  await assert.rejects(
    () => makeClient().teams.find(null),
    (error) => (error instanceof TypeError || error instanceof RangeError) && error.message === "id is required",
  );
  assert.equal(mock.requests.length, 0);
});

test("RES-309 teams.find rejects blank ids before I/O", async (t) => {
  const mock = createMockHttp(t);
  const teams = makeClient().teams;

  for (const id of [" ", ""]) {
    await assert.rejects(
      () => teams.find(id),
      (error) => (error instanceof TypeError || error instanceof RangeError) && error.message === "id is required",
    );
  }
  assert.equal(mock.requests.length, 0);
});

test("RES-310 teams.find percent-encodes id in path", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/teams/a%2Fb", {
    status: 200,
    body: { team: { id: "a/b" } },
  });

  const result = await makeClient().teams.find("a/b");

  assert.deepEqual(result, { id: "a/b" });
  singleRequest(mock, "GET", "/teams/a%2Fb");
});
