import assert from "node:assert/strict";
import test from "node:test";
import { GistClient, Page } from "@gistplatform/gist-api";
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

test("RES-206 forms.list passes list params and returns a Page [op:forms.list]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/forms?page=2", {
    status: 200,
    body: {
      forms: [{ id: 3, title: "Contact us" }],
      pages: {},
    },
  });

  const page = await makeClient().forms.list({ page: 2 });

  assert.deepEqual(page.records, [{ id: 3, title: "Contact us" }]);
  singleRequest(mock, "GET", "/forms?page=2");
});

test("RES-207 forms.find looks up by form_id and unwraps form envelope [op:forms.find]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/forms?form_id=12", {
    status: 200,
    body: { form: { id: 12, title: "Contact us" } },
  });

  const form = await makeClient().forms.find(12);

  assert.deepEqual(form, { id: 12, title: "Contact us" });
  singleRequest(mock, "GET", "/forms?form_id=12");
});

test("RES-208 forms.find encodes form id with spaces in form_id query", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/forms?form_id=abc+1", {
    status: 200,
    body: { form: { id: "abc 1" } },
  });

  const form = await makeClient().forms.find("abc 1");

  assert.deepEqual(form, { id: "abc 1" });
  singleRequest(mock, "GET", "/forms?form_id=abc+1");
});

test("RES-209 forms.submissions returns form subscriptions Page supporting nextPage [op:forms.submissions]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/forms/5/submissions", {
    status: 200,
    body: {
      form_subscriptions: [{ id: 101, email: "a@x.com" }],
      page: { next: "https://api.getgist.com/forms/5/submissions?page=2" },
    },
  });
  mock.on("GET", "/forms/5/submissions?page=2", {
    status: 200,
    body: { form_subscriptions: [{ id: 102, email: "b@x.com" }] },
  });

  const page = await makeClient().forms.submissions(5);

  assert.ok(page instanceof Page);
  assert.deepEqual(page.records, [{ id: 101, email: "a@x.com" }]);
  assert.equal(page.hasNextPage(), true);
  const next = await page.nextPage();
  assert.ok(next instanceof Page);
  assert.deepEqual(next.records, [{ id: 102, email: "b@x.com" }]);
  assert.equal(mock.requests.length, 2);
  assert.equal(mock.requests[1].method, "GET");
  assert.equal(mock.requests[1].path, "/forms/5/submissions?page=2");
});

test("RES-210 forms.submissions passes query params to submissions endpoint", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/forms/5/submissions?per_page=10", {
    status: 200,
    body: { form_subscriptions: [{ id: 101 }] },
  });

  const page = await makeClient().forms.submissions(5, { per_page: 10 });

  assert.deepEqual(page.records, [{ id: 101 }]);
  singleRequest(mock, "GET", "/forms/5/submissions?per_page=10");
});

test("RES-211 forms.subscribe posts attributes and returns whole body [op:forms.subscribe]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/forms/5/subscribe", {
    status: 200,
    body: { id: 101, email: "a@x.com" },
  });

  const result = await makeClient().forms.subscribe(5, { email: "a@x.com" });

  assert.deepEqual(result, { id: 101, email: "a@x.com" });
  const request = singleRequest(mock, "POST", "/forms/5/subscribe");
  assert.equal(request.headers["content-type"], "application/json");
  assert.deepEqual(request.json(), { email: "a@x.com" });
});

test("RES-212 forms id validation rejects null and blank ids", async (t) => {
  const mock = createMockHttp(t);
  const forms = makeClient().forms;

  await assert.rejects(
    () => forms.find(null),
    (error) => (error instanceof TypeError || error instanceof RangeError) && error.message === "id is required",
  );
  await assert.rejects(
    () => forms.find(" "),
    (error) => (error instanceof TypeError || error instanceof RangeError) && error.message === "id is required",
  );
  await assert.rejects(
    () => forms.subscribe(null, { email: "a@x.com" }),
    (error) => (error instanceof TypeError || error instanceof RangeError) && error.message === "id is required",
  );
  await assert.rejects(
    () => forms.submissions(null),
    (error) => (error instanceof TypeError || error instanceof RangeError) && error.message === "id is required",
  );
  assert.equal(mock.requests.length, 0);
});
