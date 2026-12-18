import assert from "node:assert/strict";
import test from "node:test";
import {
  GistClient,
  NotFoundError,
  UnprocessableEntityError,
} from "@gistplatform/gist-api";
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

test("RES-068 contacts.list requests query params and returns a Page [op:contacts.list]", async (t) => {
  // Node adaptation: Ruby List is Page with records, pages and explicit nextPage().
  const mock = createMockHttp(t);
  mock.on("GET", "/contacts?page=2&per_page=10", {
    status: 200,
    body: {
      contacts: [{ id: 1, email: "a@example.com" }],
      pages: {},
    },
  });

  const page = await makeClient().contacts.list({ page: 2, per_page: 10 });

  assert.ok(Array.isArray(page.records));
  assert.deepEqual(page.records, [{ id: 1, email: "a@example.com" }]);
  assert.equal(page.hasNextPage(), false);
  const request = singleRequest(mock, "GET", "/contacts?page=2&per_page=10");
  assert.equal(request.headers["content-type"], undefined);
});

test("RES-069 contacts.find fetches by id and unwraps contact envelope [op:contacts.find]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/contacts/5", {
    status: 200,
    body: { contact: { id: 5, email: "a@example.com" } },
  });

  const contact = await makeClient().contacts.find(5);

  assert.deepEqual(contact, { id: 5, email: "a@example.com" });
  singleRequest(mock, "GET", "/contacts/5");
});

test("RES-070 contacts.find rejects null and blank ids before I/O", async (t) => {
  // Node adaptation: Ruby ArgumentError maps to native TypeError/RangeError with the same messages.
  const mock = createMockHttp(t);
  const contacts = makeClient().contacts;

  await assert.rejects(
    () => contacts.find(null),
    (error) => (error instanceof TypeError || error instanceof RangeError) && error.message === "id is required",
  );
  await assert.rejects(
    () => contacts.find(""),
    (error) => (error instanceof TypeError || error instanceof RangeError) && error.message === "id is required",
  );
  assert.equal(mock.requests.length, 0);
});

test("RES-071 contacts.find raises NotFoundError on 404", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/contacts/404", {
    status: 404,
    body: { errors: [{ code: "not_found", message: "Contact not found" }] },
  });

  await assert.rejects(
    makeClient().contacts.find(404),
    (error) =>
      error instanceof NotFoundError &&
      error.status === 404 &&
      error.message === "Contact not found",
  );
  singleRequest(mock, "GET", "/contacts/404");
});

test("RES-072 contacts.find percent-encodes spaces in id", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/contacts/a%20b", {
    status: 200,
    body: { contact: { id: "a b" } },
  });

  assert.deepEqual(await makeClient().contacts.find("a b"), { id: "a b" });
  singleRequest(mock, "GET", "/contacts/a%20b");
});

test("RES-073 contacts.find percent-encodes slashes in id", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/contacts/a%2Fb", {
    status: 200,
    body: { contact: { id: "a/b" } },
  });

  assert.deepEqual(await makeClient().contacts.find("a/b"), { id: "a/b" });
  singleRequest(mock, "GET", "/contacts/a%2Fb");
});

test("RES-074 contacts.findBy finds by email with percent-encoded query [op:contacts.find_by]", async (t) => {
  // Node adaptation: find_by takes one exact named lookup object instead of Ruby keywords.
  const mock = createMockHttp(t);
  mock.on("GET", "/contacts?email=a%2Bb%40example.com", {
    status: 200,
    body: { contact: { id: 7, email: "a+b@example.com" } },
  });

  const contact = await makeClient().contacts.findBy({ email: "a+b@example.com" });

  assert.deepEqual(contact, { id: 7, email: "a+b@example.com" });
  singleRequest(mock, "GET", "/contacts?email=a%2Bb%40example.com");
});

test("RES-075 contacts.findBy finds by user_id", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/contacts?user_id=42", {
    status: 200,
    body: { contact: { id: 7, user_id: "42" } },
  });

  const contact = await makeClient().contacts.findBy({ user_id: 42 });

  assert.deepEqual(contact, { id: 7, user_id: "42" });
  singleRequest(mock, "GET", "/contacts?user_id=42");
});

test("RES-076 contacts.findBy requires exactly one of email or user_id", async (t) => {
  const mock = createMockHttp(t);
  const contacts = makeClient().contacts;
  const message = "pass exactly one of email or user_id";

  await assert.rejects(
    () => contacts.findBy(),
    (error) => (error instanceof TypeError || error instanceof RangeError) && error.message === message,
  );
  await assert.rejects(
    () => contacts.findBy({ email: "a@example.com", user_id: 42 }),
    (error) => (error instanceof TypeError || error instanceof RangeError) && error.message === message,
  );
  assert.equal(mock.requests.length, 0);
});

test("RES-077 contacts.findBy rejects present but blank identifiers", async (t) => {
  const mock = createMockHttp(t);
  const contacts = makeClient().contacts;

  await assert.rejects(
    () => contacts.findBy({ email: "" }),
    (error) => (error instanceof TypeError || error instanceof RangeError) && error.message === "email must not be blank",
  );
  await assert.rejects(
    () => contacts.findBy({ email: "", user_id: 7 }),
    (error) => (error instanceof TypeError || error instanceof RangeError) && error.message === "email must not be blank",
  );
  await assert.rejects(
    () => contacts.findBy({ user_id: "  " }),
    (error) => (error instanceof TypeError || error instanceof RangeError) && error.message === "user_id must not be blank",
  );
  assert.equal(mock.requests.length, 0);
});

test("RES-078 contacts.create posts keyword attributes and unwraps contact envelope [op:contacts.create]", async (t) => {
  // Node adaptation: one named-field object replaces Ruby positional-map plus keyword arguments.
  const mock = createMockHttp(t);
  mock.on("POST", "/contacts", {
    status: 201,
    body: { contact: { id: 9, email: "x@example.com" } },
  });

  const contact = await makeClient().contacts.create({ email: "x@example.com" });

  assert.deepEqual(contact, { id: 9, email: "x@example.com" });
  const request = singleRequest(mock, "POST", "/contacts");
  assert.equal(request.headers["content-type"], "application/json");
  assert.deepEqual(request.json(), { email: "x@example.com" });
});

test("RES-079 contacts.create sends same body for positional string-keyed map", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/contacts", {
    status: 201,
    body: { contact: { id: 9, email: "x@example.com" } },
  });

  const contact = await makeClient().contacts.create({ email: "x@example.com" });

  assert.deepEqual(contact, { id: 9, email: "x@example.com" });
  const request = singleRequest(mock, "POST", "/contacts");
  assert.equal(request.text(), '{"email":"x@example.com"}');
});

test("RES-080 contacts.create lets caller spread override attributes", async (t) => {
  // Node adaptation: JavaScript object spread replaces Ruby keyword overriding a positional map.
  const mock = createMockHttp(t);
  mock.on("POST", "/contacts", {
    status: 201,
    body: { contact: { id: 9, name: "B" } },
  });

  const attrs = { ...{ name: "A" }, name: "B" };
  const contact = await makeClient().contacts.create(attrs);

  assert.deepEqual(contact, { id: 9, name: "B" });
  const request = singleRequest(mock, "POST", "/contacts");
  assert.equal(request.text(), '{"name":"B"}');
});

test("RES-081 contacts.delete deletes by id and unwraps contact envelope [op:contacts.delete]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("DELETE", "/contacts/5", {
    status: 200,
    body: { contact: { id: 5, deleted: true } },
  });

  const result = await makeClient().contacts.delete(5);

  assert.deepEqual(result, { id: 5, deleted: true });
  const request = singleRequest(mock, "DELETE", "/contacts/5");
  assert.equal(request.body.length, 0);
  assert.equal(request.headers["content-type"], undefined);
});

test("RES-082 contacts.delete rejects null id before I/O", async (t) => {
  const mock = createMockHttp(t);

  await assert.rejects(
    () => makeClient().contacts.delete(null),
    (error) => (error instanceof TypeError || error instanceof RangeError) && error.message === "id is required",
  );
  assert.equal(mock.requests.length, 0);
});

test("RES-083 contacts.delete rejects dot path ids before I/O", async (t) => {
  const mock = createMockHttp(t);
  const contacts = makeClient().contacts;

  for (const id of ["..", "."]) {
    await assert.rejects(
      () => contacts.delete(id),
      (error) => (error instanceof TypeError || error instanceof RangeError) && error.message === "id is invalid",
    );
  }
  assert.equal(mock.requests.length, 0);
});

test("RES-084 contacts.deleteBy deletes by email with no body [op:contacts.delete_by]", async (t) => {
  // Node adaptation: delete_by takes one exact named lookup object.
  const mock = createMockHttp(t);
  mock.on("DELETE", "/contacts?email=a%2Bb%40example.com", {
    status: 200,
    body: { contact: { id: 7, email: "a+b@example.com" } },
  });

  const result = await makeClient().contacts.deleteBy({ email: "a+b@example.com" });

  assert.deepEqual(result, { id: 7, email: "a+b@example.com" });
  const request = singleRequest(mock, "DELETE", "/contacts?email=a%2Bb%40example.com");
  assert.equal(request.body.length, 0);
  assert.equal(request.headers["content-type"], undefined);
});

test("RES-085 contacts.deleteBy deletes by user_id and unwraps contact envelope", async (t) => {
  const mock = createMockHttp(t);
  mock.on("DELETE", "/contacts?user_id=42", {
    status: 200,
    body: { contact: { id: 7, user_id: "42" } },
  });

  const result = await makeClient().contacts.deleteBy({ user_id: 42 });

  assert.deepEqual(result, { id: 7, user_id: "42" });
  singleRequest(mock, "DELETE", "/contacts?user_id=42");
});

test("RES-086 contacts.deleteBy requires exactly one of email or user_id", async (t) => {
  const mock = createMockHttp(t);
  const contacts = makeClient().contacts;
  const message = "pass exactly one of email or user_id";

  await assert.rejects(
    () => contacts.deleteBy(),
    (error) => (error instanceof TypeError || error instanceof RangeError) && error.message === message,
  );
  await assert.rejects(
    () => contacts.deleteBy({ email: "a@example.com", user_id: 42 }),
    (error) => (error instanceof TypeError || error instanceof RangeError) && error.message === message,
  );
  assert.equal(mock.requests.length, 0);
});

test("RES-087 contacts.deleteBy rejects present but blank identifiers", async (t) => {
  const mock = createMockHttp(t);
  const contacts = makeClient().contacts;

  await assert.rejects(
    () => contacts.deleteBy({ email: "" }),
    (error) => (error instanceof TypeError || error instanceof RangeError) && error.message === "email must not be blank",
  );
  await assert.rejects(
    () => contacts.deleteBy({ user_id: 7, email: " " }),
    (error) => (error instanceof TypeError || error instanceof RangeError) && error.message === "email must not be blank",
  );
  await assert.rejects(
    () => contacts.deleteBy({ user_id: " " }),
    (error) => (error instanceof TypeError || error instanceof RangeError) && error.message === "user_id must not be blank",
  );
  assert.equal(mock.requests.length, 0);
});

test("RES-088 contacts.batchCreate posts contacts array and returns whole body [op:contacts.batch_create]", async (t) => {
  // Node adaptation: batchCreate takes the contacts array positionally.
  const mock = createMockHttp(t);
  mock.on("POST", "/contacts/batch", {
    status: 200,
    body: { batch_id: "batch-1", status: "queued" },
  });
  const contacts = [{ email: "a@example.com" }, { email: "b@example.com" }];

  const result = await makeClient().contacts.batchCreate(contacts);

  assert.deepEqual(result, { batch_id: "batch-1", status: "queued" });
  assert.deepEqual(contacts, [{ email: "a@example.com" }, { email: "b@example.com" }]);
  const request = singleRequest(mock, "POST", "/contacts/batch");
  assert.deepEqual(request.json(), {
    contacts: [{ email: "a@example.com" }, { email: "b@example.com" }],
  });
});

test("RES-089 contacts.batchCreate rejects non-array contacts before I/O", async (t) => {
  const mock = createMockHttp(t);

  await assert.rejects(
    () => makeClient().contacts.batchCreate("x"),
    (error) =>
      error instanceof TypeError && error.message === "contacts must be an array",
  );
  assert.equal(mock.requests.length, 0);
});

test("RES-090 contacts.batchStatus fetches batch status and returns whole body [op:contacts.batch_status]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/contacts/batch/batch-1", {
    status: 200,
    body: { batch_id: "batch-1", status: "complete" },
  });

  const result = await makeClient().contacts.batchStatus("batch-1");

  assert.deepEqual(result, { batch_id: "batch-1", status: "complete" });
  singleRequest(mock, "GET", "/contacts/batch/batch-1");
});

test("RES-091 contacts.batchStatus rejects missing batch_id", async (t) => {
  const mock = createMockHttp(t);

  await assert.rejects(
    () => makeClient().contacts.batchStatus(null),
    (error) => (error instanceof TypeError || error instanceof RangeError) && error.message === "batch_id is required",
  );
  assert.equal(mock.requests.length, 0);
});

test("RES-092 contacts.companies fetches contact companies and returns a Page [op:contacts.companies]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/contacts/5/companies", {
    status: 200,
    body: { companies: [{ id: 21, name: "Acme" }], pages: {} },
  });

  const page = await makeClient().contacts.companies(5);

  assert.deepEqual(page.records, [{ id: 21, name: "Acme" }]);
  assert.equal(page.hasNextPage(), false);
  singleRequest(mock, "GET", "/contacts/5/companies");
});

test("RES-093 contacts.companies rejects null, blank and dot contact_id", async (t) => {
  const mock = createMockHttp(t);
  const contacts = makeClient().contacts;

  for (const value of [null, ""]) {
    await assert.rejects(
      () => contacts.companies(value),
      (error) => (error instanceof TypeError || error instanceof RangeError) && error.message === "contact_id is required",
    );
  }
  await assert.rejects(
    () => contacts.companies("."),
    (error) => (error instanceof TypeError || error instanceof RangeError) && error.message === "contact_id is invalid",
  );
  assert.equal(mock.requests.length, 0);
});

test("RES-094 contacts.addCompany posts company id and unwraps company envelope [op:contacts.add_company]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/contacts/5/companies", {
    status: 201,
    body: { company: { id: 21, name: "Acme" } },
  });

  const company = await makeClient().contacts.addCompany(5, { id: 21 });

  assert.deepEqual(company, { id: 21, name: "Acme" });
  const request = singleRequest(mock, "POST", "/contacts/5/companies");
  assert.deepEqual(request.json(), { id: 21 });
});

test("RES-095 contacts.addCompany posts external_id attribute", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/contacts/5/companies", {
    status: 201,
    body: { company: { id: 21, external_id: "ext-1" } },
  });

  const company = await makeClient().contacts.addCompany(5, { external_id: "ext-1" });

  assert.deepEqual(company, { id: 21, external_id: "ext-1" });
  const request = singleRequest(mock, "POST", "/contacts/5/companies");
  assert.deepEqual(request.json(), { external_id: "ext-1" });
});

test("RES-096 contacts.addCompany rejects null, blank and dot contact_id", async (t) => {
  const mock = createMockHttp(t);
  const contacts = makeClient().contacts;

  for (const value of [null, ""]) {
    await assert.rejects(
      () => contacts.addCompany(value, { id: 21 }),
      (error) => (error instanceof TypeError || error instanceof RangeError) && error.message === "contact_id is required",
    );
  }
  await assert.rejects(
    () => contacts.addCompany(".", { id: 21 }),
    (error) => (error instanceof TypeError || error instanceof RangeError) && error.message === "contact_id is invalid",
  );
  assert.equal(mock.requests.length, 0);
});

test("RES-097 contacts.addCompany raises on HTTP 200 errors body", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/contacts/5/companies", {
    status: 200,
    body: { errors: ["x"] },
  });

  await assert.rejects(
    makeClient().contacts.addCompany(5, { id: 21 }),
    (error) =>
      error instanceof UnprocessableEntityError &&
      error.status === 200 &&
      error.message === "x",
  );
  singleRequest(mock, "POST", "/contacts/5/companies");
});

test("RES-098 contacts.removeCompany deletes link and unwraps company envelope [op:contacts.remove_company]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("DELETE", "/contacts/5/companies/21", {
    status: 200,
    body: { company: { id: 21, deleted: true } },
  });

  const result = await makeClient().contacts.removeCompany(5, 21);

  assert.deepEqual(result, { id: 21, deleted: true });
  const request = singleRequest(mock, "DELETE", "/contacts/5/companies/21");
  assert.equal(request.body.length, 0);
  assert.equal(request.headers["content-type"], undefined);
});

test("RES-099 contacts.removeCompany rejects invalid contact_id", async (t) => {
  const mock = createMockHttp(t);
  const contacts = makeClient().contacts;

  for (const value of [null, ""]) {
    await assert.rejects(
      () => contacts.removeCompany(value, 21),
      (error) => (error instanceof TypeError || error instanceof RangeError) && error.message === "contact_id is required",
    );
  }
  await assert.rejects(
    () => contacts.removeCompany(".", 21),
    (error) => (error instanceof TypeError || error instanceof RangeError) && error.message === "contact_id is invalid",
  );
  assert.equal(mock.requests.length, 0);
});

test("RES-100 contacts.removeCompany rejects invalid company_id", async (t) => {
  const mock = createMockHttp(t);
  const contacts = makeClient().contacts;

  for (const value of [null, ""]) {
    await assert.rejects(
      () => contacts.removeCompany(5, value),
      (error) => (error instanceof TypeError || error instanceof RangeError) && error.message === "company_id is required",
    );
  }
  await assert.rejects(
    () => contacts.removeCompany(5, "."),
    (error) => (error instanceof TypeError || error instanceof RangeError) && error.message === "company_id is invalid",
  );
  assert.equal(mock.requests.length, 0);
});
