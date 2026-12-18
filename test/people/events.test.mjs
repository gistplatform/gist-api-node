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

test("RES-203 events.list requests query params and returns a Page [op:events.list]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/events?event_type=all&page=2", {
    status: 200,
    body: {
      events: [{ id: 1, name: "signup" }],
      pages: {},
    },
  });

  const page = await makeClient().events.list({ event_type: "all", page: 2 });

  assert.deepEqual(page.records, [{ id: 1, name: "signup" }]);
  singleRequest(mock, "GET", "/events?event_type=all&page=2");
});

test("RES-204 events.list adds no default event_type", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/events", {
    status: 200,
    body: { events: [], pages: {} },
  });

  const page = await makeClient().events.list();

  assert.deepEqual(page.records, []);
  singleRequest(mock, "GET", "/events");
});

test("RES-205 events.track posts attributes and unwraps event envelope [op:events.track]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/events", {
    status: 201,
    body: { event: { id: 8, event_name: "signup" } },
  });

  const event = await makeClient().events.track({
    event_name: "signup",
    contact_id: 5,
  });

  assert.deepEqual(event, { id: 8, event_name: "signup" });
  const request = singleRequest(mock, "POST", "/events");
  assert.equal(request.headers["content-type"], "application/json");
  assert.deepEqual(request.json(), { event_name: "signup", contact_id: 5 });
});
