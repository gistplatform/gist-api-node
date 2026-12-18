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

test("RES-272 subscriptionTypes.list returns subscription types as a Page [op:subscription_types.list]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/subscription_types", {
    status: 200,
    body: {
      subscription_types: [{ id: 1, name: "Newsletter" }],
      pages: {},
    },
  });

  const page = await makeClient().subscriptionTypes.list();

  assert.deepEqual(page.records, [{ id: 1, name: "Newsletter" }]);
  assert.equal(page.hasNextPage(), false);
  singleRequest(mock, "GET", "/subscription_types");
});

test("RES-273 subscriptionTypes.find fetches by id and unwraps subscription_type envelope [op:subscription_types.find]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/subscription_types/5", {
    status: 200,
    body: { subscription_type: { id: 5, name: "Newsletter" } },
  });

  const result = await makeClient().subscriptionTypes.find(5);

  assert.deepEqual(result, { id: 5, name: "Newsletter" });
  singleRequest(mock, "GET", "/subscription_types/5");
});

test("RES-274 subscriptionTypes.subscribe posts attributes with subscribed_status true and returns whole body [op:subscription_types.subscribe]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/subscription_types/5", {
    status: 200,
    body: { id: 77, email: "a@x.com", subscribed_status: true },
  });

  const result = await makeClient().subscriptionTypes.subscribe(5, {
    email: "a@x.com",
  });

  assert.deepEqual(result, {
    id: 77,
    email: "a@x.com",
    subscribed_status: true,
  });
  const request = singleRequest(mock, "POST", "/subscription_types/5");
  assert.equal(request.headers["content-type"], "application/json");
  assert.equal(
    request.text(),
    '{"email":"a@x.com","subscribed_status":true}',
  );
});

test("RES-275 subscriptionTypes.subscribe sends same body for separate attr objects", async (t) => {
  // Node adaptation: Ruby keyword and positional Hash calls are both one named-field object here.
  const mock = createMockHttp(t);
  const responseBody = { id: 77, email: "a@x.com", subscribed_status: true };
  mock.on("POST", "/subscription_types/5", [
    { status: 200, body: responseBody },
    { status: 200, body: responseBody },
  ]);

  const first = await makeClient().subscriptionTypes.subscribe(5, {
    email: "a@x.com",
  });
  const second = await makeClient().subscriptionTypes.subscribe(5, {
    ...{ email: "a@x.com" },
  });

  assert.deepEqual(first, responseBody);
  assert.deepEqual(second, responseBody);
  assert.equal(mock.requests.length, 2);
  for (const request of mock.requests) {
    assert.equal(request.method, "POST");
    assert.equal(request.path, "/subscription_types/5");
    assert.equal(
      request.text(),
      '{"email":"a@x.com","subscribed_status":true}',
    );
  }
});

test("RES-276 subscriptionTypes.subscribe forces subscribed_status true over caller false", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/subscription_types/5", {
    status: 200,
    body: { id: 77, email: "a@x.com", subscribed_status: true },
  });
  const attrs = { email: "a@x.com", subscribed_status: false };

  const result = await makeClient().subscriptionTypes.subscribe(5, attrs);

  assert.deepEqual(result, {
    id: 77,
    email: "a@x.com",
    subscribed_status: true,
  });
  assert.equal(attrs.subscribed_status, false);
  const request = singleRequest(mock, "POST", "/subscription_types/5");
  assert.equal(
    request.text(),
    '{"email":"a@x.com","subscribed_status":true}',
  );
});

test("RES-277 subscriptionTypes.unsubscribe posts attributes with subscribed_status false and returns whole body [op:subscription_types.unsubscribe]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/subscription_types/5", {
    status: 200,
    body: { id: 77, email: "a@x.com", subscribed_status: false },
  });

  const result = await makeClient().subscriptionTypes.unsubscribe(5, {
    email: "a@x.com",
  });

  assert.deepEqual(result, {
    id: 77,
    email: "a@x.com",
    subscribed_status: false,
  });
  const request = singleRequest(mock, "POST", "/subscription_types/5");
  assert.equal(
    request.text(),
    '{"email":"a@x.com","subscribed_status":false}',
  );
});

test("RES-278 subscriptionTypes.unsubscribe forces subscribed_status false over caller true", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/subscription_types/5", {
    status: 200,
    body: { id: 77, email: "a@x.com", subscribed_status: false },
  });
  const attrs = { email: "a@x.com", subscribed_status: true };

  const result = await makeClient().subscriptionTypes.unsubscribe(5, attrs);

  assert.deepEqual(result, {
    id: 77,
    email: "a@x.com",
    subscribed_status: false,
  });
  assert.equal(attrs.subscribed_status, true);
  const request = singleRequest(mock, "POST", "/subscription_types/5");
  assert.equal(
    request.text(),
    '{"email":"a@x.com","subscribed_status":false}',
  );
});

test("RES-279 subscriptionTypes id validation rejects null and blank ids", async (t) => {
  const mock = createMockHttp(t);
  const subscriptionTypes = makeClient().subscriptionTypes;

  await assert.rejects(
    () => subscriptionTypes.find(null),
    (error) => (error instanceof TypeError || error instanceof RangeError) && error.message === "id is required",
  );
  await assert.rejects(
    () => subscriptionTypes.find(" "),
    (error) => (error instanceof TypeError || error instanceof RangeError) && error.message === "id is required",
  );
  await assert.rejects(
    () => subscriptionTypes.subscribe(null, { email: "a@x.com" }),
    (error) => (error instanceof TypeError || error instanceof RangeError) && error.message === "id is required",
  );
  await assert.rejects(
    () => subscriptionTypes.unsubscribe(null, { email: "a@x.com" }),
    (error) => (error instanceof TypeError || error instanceof RangeError) && error.message === "id is required",
  );
  assert.equal(mock.requests.length, 0);
});
