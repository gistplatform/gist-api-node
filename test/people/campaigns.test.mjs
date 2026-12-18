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

test("RES-027 campaigns.list passes list params and returns a Page [op:campaigns.list]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/campaigns?page=2", {
    status: 200,
    body: {
      campaigns: [{ id: 1, name: "Launch" }],
      pages: {},
    },
  });

  const page = await makeClient().campaigns.list({ page: 2 });

  assert.deepEqual(page.records, [{ id: 1, name: "Launch" }]);
  singleRequest(mock, "GET", "/campaigns?page=2");
});

test("RES-028 campaigns.find fetches by id and unwraps campaign envelope [op:campaigns.find]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/campaigns/9", {
    status: 200,
    body: { campaign: { id: 9, name: "Launch" } },
  });

  const campaign = await makeClient().campaigns.find(9);

  assert.deepEqual(campaign, { id: 9, name: "Launch" });
  singleRequest(mock, "GET", "/campaigns/9");
});

test("RES-029 campaigns.subscribe posts attributes with campaign id and returns whole body [op:campaigns.subscribe]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/campaigns", {
    status: 200,
    body: { id: 39, email: "a@x.com" },
  });

  const result = await makeClient().campaigns.subscribe(39, { email: "a@x.com" });

  assert.deepEqual(result, { id: 39, email: "a@x.com" });
  const request = singleRequest(mock, "POST", "/campaigns");
  assert.equal(request.headers["content-type"], "application/json");
  assert.deepEqual(request.json(), { email: "a@x.com", id: 39 });
});

test("RES-030 campaigns.subscribe forces id argument over caller-supplied id", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/campaigns", {
    status: 200,
    body: { id: 39, email: "a@x.com" },
  });
  const attrs = { email: "a@x.com", id: 999 };

  const result = await makeClient().campaigns.subscribe(39, attrs);

  assert.deepEqual(result, { id: 39, email: "a@x.com" });
  assert.equal(attrs.id, 999);
  const request = singleRequest(mock, "POST", "/campaigns");
  assert.equal(request.text(), '{"email":"a@x.com","id":39}');
});

test("RES-031 campaigns.unsubscribe posts attributes with campaign id and unsubscribed true [op:campaigns.unsubscribe]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/campaigns", {
    status: 200,
    body: { id: 3, email: "a@example.com", unsubscribed: true },
  });

  const result = await makeClient().campaigns.unsubscribe(3, {
    email: "a@example.com",
  });

  assert.deepEqual(result, { id: 3, email: "a@example.com", unsubscribed: true });
  const request = singleRequest(mock, "POST", "/campaigns");
  assert.equal(
    request.text(),
    '{"email":"a@example.com","id":3,"unsubscribed":true}',
  );
});

test("RES-032 campaigns.unsubscribe forces id and unsubscribed over caller values", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/campaigns", {
    status: 200,
    body: { id: 3 },
  });
  const attrs = { email: "a@example.com", id: 999, unsubscribed: false };

  const result = await makeClient().campaigns.unsubscribe(3, attrs);

  assert.deepEqual(result, { id: 3 });
  assert.deepEqual(attrs, { email: "a@example.com", id: 999, unsubscribed: false });
  const request = singleRequest(mock, "POST", "/campaigns");
  assert.equal(
    request.text(),
    '{"email":"a@example.com","id":3,"unsubscribed":true}',
  );
});

test("RES-033 campaigns id validation rejects null and blank ids", async (t) => {
  const mock = createMockHttp(t);
  const campaigns = makeClient().campaigns;

  await assert.rejects(
    () => campaigns.find(null),
    (error) => (error instanceof TypeError || error instanceof RangeError) && error.message === "id is required",
  );
  await assert.rejects(
    () => campaigns.find(" "),
    (error) => (error instanceof TypeError || error instanceof RangeError) && error.message === "id is required",
  );
  await assert.rejects(
    () => campaigns.subscribe(null, { email: "a@x.com" }),
    (error) => (error instanceof TypeError || error instanceof RangeError) && error.message === "id is required",
  );
  await assert.rejects(
    () => campaigns.unsubscribe(null, { email: "a@x.com" }),
    (error) => (error instanceof TypeError || error instanceof RangeError) && error.message === "id is required",
  );
  await assert.rejects(
    () => campaigns.unsubscribe(" ", { email: "a@x.com" }),
    (error) => (error instanceof TypeError || error instanceof RangeError) && error.message === "id is required",
  );
  assert.equal(mock.requests.length, 0);
});
