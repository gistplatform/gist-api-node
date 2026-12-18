import assert from "node:assert/strict";
import test from "node:test";
import {
  ApiError,
  GistClient,
  NotFoundError,
  Page,
  UnprocessableEntityError,
} from "@gistplatform/gist-api";
import { createMockHttp } from "../helpers/mock-http.mjs";

function makeClient() {
  return new GistClient({ accessToken: "tok" });
}

async function rejectsLocal(promise, message) {
  await assert.rejects(promise, (error) => {
    assert.ok(
      error instanceof TypeError || error instanceof RangeError,
      `expected TypeError or RangeError, got ${error?.constructor?.name}: ${error?.message}`,
    );
    assert.equal(error.message, message);
    return true;
  });
}

function assertRequest(mock, method, path) {
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.unexpected.length, 0);
  const request = mock.requests[0];
  assert.equal(request.method, method);
  assert.equal(request.path, path);
  return request;
}

function assertJsonRequest(mock, method, path, body) {
  const request = assertRequest(mock, method, path);
  assert.deepEqual(request.json(), body);
  assert.equal(request.headers["content-type"], "application/json");
  return request;
}

function assertPage(page, records) {
  assert.ok(page instanceof Page);
  assert.deepEqual(page.records, records);
  assert.equal(page.length, records.length);
}

// RES-045 and RES-135 point to the callable Node method, findBy.
test("RES-045 [op:companies.list] rejects single-record lookup fields before I/O", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();

  await rejectsLocal(
    client.companies.list({ external_id: "ext-1" }),
    "external_id looks up one record; use companies.findBy",
  );
  await rejectsLocal(
    client.companies.list({ domain: "acme.com", page: 2 }),
    "domain looks up one record; use companies.findBy",
  );
  assert.equal(mock.requests.length, 0);
});

test("RES-046 companies.list requests query params and returns a Page", async (t) => {
  const mock = createMockHttp(t);
  const records = [{ id: 1, name: "Acme" }];
  mock.on("GET", "/companies?page=2&per_page=10", {
    status: 200,
    body: { companies: records, pages: {} },
  });
  const client = makeClient();

  const page = await client.companies.list({ page: 2, per_page: 10 });

  assertPage(page, records);
  assertRequest(mock, "GET", "/companies?page=2&per_page=10");
});

test("RES-047 [op:companies.find] fetches by id and unwraps company envelope", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/companies/5", {
    status: 200,
    body: { company: { id: 5, name: "Acme" } },
  });
  const client = makeClient();

  const company = await client.companies.find(5);

  assert.deepEqual(company, { id: 5, name: "Acme" });
  assertRequest(mock, "GET", "/companies/5");
});

test("RES-048 companies.find rejects null and blank ids before I/O", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();

  await rejectsLocal(client.companies.find(null), "id is required");
  await rejectsLocal(client.companies.find(""), "id is required");
  assert.equal(mock.requests.length, 0);
});

test("RES-049 companies.find rejects dot path ids before I/O", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();

  await rejectsLocal(client.companies.find("."), "id is invalid");
  await rejectsLocal(client.companies.find(".."), "id is invalid");
  assert.equal(mock.requests.length, 0);
});

test("RES-050 [op:companies.find_by] raises NotFoundError when no company matches", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/companies?external_id=missing", {
    status: 404,
    body: { errors: [{ code: "not_found", message: "Couldn't find Company" }] },
  });
  const client = makeClient();

  await assert.rejects(client.companies.findBy({ external_id: "missing" }), (error) => {
    assert.ok(error instanceof NotFoundError);
    assert.equal(error.message, "Couldn't find Company");
    return true;
  });
  assertRequest(mock, "GET", "/companies?external_id=missing");
});

test("RES-051 companies.findBy finds company by external_id and unwraps envelope", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/companies?external_id=ext-1", {
    status: 200,
    body: { company: { id: 7, external_id: "ext-1" } },
  });
  const client = makeClient();

  const company = await client.companies.findBy({ external_id: "ext-1" });

  assert.deepEqual(company, { id: 7, external_id: "ext-1" });
  assertRequest(mock, "GET", "/companies?external_id=ext-1");
});

test("RES-052 companies.findBy finds company by percent-encoded domain", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/companies?domain=acme%2Btest.com", {
    status: 200,
    body: { company: { id: 7, domain: "acme+test.com" } },
  });
  const client = makeClient();

  const company = await client.companies.findBy({ domain: "acme+test.com" });

  assert.deepEqual(company, { id: 7, domain: "acme+test.com" });
  assertRequest(mock, "GET", "/companies?domain=acme%2Btest.com");
});

test("RES-053 companies.findBy requires exactly one of external_id or domain", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();
  const message = "pass exactly one of external_id or domain";

  // Node takes one named-field object; calling with no fields uses the no-argument form.
  await rejectsLocal(client.companies.findBy(), message);
  await rejectsLocal(client.companies.findBy({ external_id: "ext-1", domain: "acme.com" }), message);
  assert.equal(mock.requests.length, 0);
});

test("RES-054 companies.findBy rejects present but blank identifiers", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();

  await rejectsLocal(client.companies.findBy({ external_id: "" }), "external_id must not be blank");
  await rejectsLocal(
    client.companies.findBy({ external_id: " ", domain: "acme.com" }),
    "external_id must not be blank",
  );
  await rejectsLocal(client.companies.findBy({ domain: "  " }), "domain must not be blank");
  await rejectsLocal(
    client.companies.findBy({ external_id: "ext-1", domain: "" }),
    "domain must not be blank",
  );
  assert.equal(mock.requests.length, 0);
});

test("RES-055 [op:companies.create] posts attributes and unwraps company envelope", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/companies", {
    status: 201,
    body: { company: { id: 9, name: "Acme" } },
  });
  const client = makeClient();

  const company = await client.companies.create({ name: "Acme" });

  assert.deepEqual(company, { id: 9, name: "Acme" });
  assertJsonRequest(mock, "POST", "/companies", { name: "Acme" });
});

test("RES-056 companies.create sends same body for string-keyed map input", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/companies", {
    status: 201,
    body: { company: { id: 9, name: "Acme" } },
  });
  const client = makeClient();

  // Node accepts one named-field object; string-keyed plain objects are the same object shape.
  const company = await client.companies.create({ "name": "Acme" });

  assert.deepEqual(company, { id: 9, name: "Acme" });
  assertJsonRequest(mock, "POST", "/companies", { name: "Acme" });
});

test("RES-057 companies.create raises on HTTP 200 errors body", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/companies", {
    status: 200,
    body: { errors: ["x"] },
  });
  const client = makeClient();

  await assert.rejects(client.companies.create({ name: "Acme" }), (error) => {
    assert.ok(error instanceof UnprocessableEntityError);
    assert.equal(error.message, "x");
    return true;
  });
  assertJsonRequest(mock, "POST", "/companies", { name: "Acme" });
});

test("RES-058 [op:companies.update] patches JSON attributes and unwraps company envelope", async (t) => {
  const mock = createMockHttp(t);
  mock.on("PATCH", "/companies/5", {
    status: 200,
    body: { company: { id: 5, name: "Renamed" } },
  });
  const client = makeClient();

  const company = await client.companies.update(5, { name: "Renamed" });

  assert.deepEqual(company, { id: 5, name: "Renamed" });
  assertJsonRequest(mock, "PATCH", "/companies/5", { name: "Renamed" });
});

test("RES-059 companies.update rejects null, blank and dot path ids", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();

  await rejectsLocal(client.companies.update(null, { name: "A" }), "id is required");
  await rejectsLocal(client.companies.update("", { name: "A" }), "id is required");
  await rejectsLocal(client.companies.update(".", { name: "A" }), "id is invalid");
  assert.equal(mock.requests.length, 0);
});

test("RES-060 [op:companies.delete] deletes company by id and unwraps company envelope", async (t) => {
  const mock = createMockHttp(t);
  mock.on("DELETE", "/companies/5", {
    status: 200,
    body: { company: { id: 5, deleted: true } },
  });
  const client = makeClient();

  const company = await client.companies.delete(5);

  assert.deepEqual(company, { id: 5, deleted: true });
  const request = assertRequest(mock, "DELETE", "/companies/5");
  assert.equal(request.text(), "");
});

test("RES-061 companies.delete rejects null, blank and dot path ids", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();

  await rejectsLocal(client.companies.delete(null), "id is required");
  await rejectsLocal(client.companies.delete(""), "id is required");
  await rejectsLocal(client.companies.delete("."), "id is invalid");
  assert.equal(mock.requests.length, 0);
});

test("RES-062 [op:companies.contacts] fetches company contacts with query params as a Page", async (t) => {
  const mock = createMockHttp(t);
  const records = [{ id: 11, email: "a@example.com" }];
  mock.on("GET", "/companies/5/contacts?page=2", {
    status: 200,
    body: { contacts: records, pages: {} },
  });
  const client = makeClient();

  const page = await client.companies.contacts(5, { page: 2 });

  assertPage(page, records);
  assertRequest(mock, "GET", "/companies/5/contacts?page=2");
});

test("RES-063 companies.contacts rejects null, blank and dot company ids", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();

  await rejectsLocal(client.companies.contacts(null), "id is required");
  await rejectsLocal(client.companies.contacts(""), "id is required");
  await rejectsLocal(client.companies.contacts("."), "id is invalid");
  assert.equal(mock.requests.length, 0);
});

test("RES-064 [op:company_properties.list] requests properties and returns a Page", async (t) => {
  const mock = createMockHttp(t);
  const records = [{ id: 1, name: "Industry" }];
  mock.on("GET", "/company_properties", {
    status: 200,
    body: { company_properties: records, pages: {} },
  });
  const client = makeClient();

  const page = await client.companyProperties.list();

  assertPage(page, records);
  assert.deepEqual(page.pages, {});
  assertRequest(mock, "GET", "/company_properties");
});

test("RES-065 [op:company_properties.create] posts attributes and unwraps company_property envelope", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/company_properties", {
    status: 201,
    body: { company_property: { id: 9, name: "Industry" } },
  });
  const client = makeClient();

  const property = await client.companyProperties.create({ name: "Industry" });

  assert.deepEqual(property, { id: 9, name: "Industry" });
  assertJsonRequest(mock, "POST", "/company_properties", { name: "Industry" });
});

test("RES-066 company_properties.create sends same body for string-keyed map input", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/company_properties", {
    status: 201,
    body: { company_property: { id: 9, name: "Industry" } },
  });
  const client = makeClient();

  const property = await client.companyProperties.create({ "name": "Industry" });

  assert.deepEqual(property, { id: 9, name: "Industry" });
  assertJsonRequest(mock, "POST", "/company_properties", { name: "Industry" });
});

test("RES-067 company_properties.create raises on HTTP 200 errors body", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/company_properties", {
    status: 200,
    body: { errors: ["x"] },
  });
  const client = makeClient();

  await assert.rejects(client.companyProperties.create({ name: "Industry" }), (error) => {
    assert.ok(error instanceof UnprocessableEntityError);
    assert.equal(error.message, "x");
    return true;
  });
  assertJsonRequest(mock, "POST", "/company_properties", { name: "Industry" });
});

test("RES-135 [op:deals.list] rejects external_id lookup before I/O", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();

  await rejectsLocal(
    client.deals.list({ external_id: "ext-1", status: "open" }),
    "external_id looks up one record; use deals.findBy",
  );
  assert.equal(mock.requests.length, 0);
});

test("RES-136 deals.list requests filter params and returns a Page", async (t) => {
  const mock = createMockHttp(t);
  const records = [{ id: 1, name: "Acme" }];
  mock.on("GET", "/deals?pipeline_id=3&stage_id=7&status=open&contact_id=5", {
    status: 200,
    body: { deals: records, pages: {} },
  });
  const client = makeClient();

  const page = await client.deals.list({
    pipeline_id: 3,
    stage_id: 7,
    status: "open",
    contact_id: 5,
  });

  assertPage(page, records);
  assertRequest(mock, "GET", "/deals?pipeline_id=3&stage_id=7&status=open&contact_id=5");
});

test("RES-137 [op:deals.find] fetches by id and unwraps deal envelope", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/deals/11", {
    status: 200,
    body: { deal: { id: 11, name: "Acme" } },
  });
  const client = makeClient();

  const deal = await client.deals.find(11);

  assert.deepEqual(deal, { id: 11, name: "Acme" });
  assertRequest(mock, "GET", "/deals/11");
});

test("RES-138 deals.find rejects null and dot ids before I/O", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();

  await rejectsLocal(client.deals.find(null), "id is required");
  await rejectsLocal(client.deals.find("."), "id is invalid");
  assert.equal(mock.requests.length, 0);
});

test("RES-139 [op:deals.find_by] raises NotFoundError when no deal matches", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/deals?external_id=missing", {
    status: 404,
    body: { errors: [{ code: "not_found", message: "Couldn't find Deal" }] },
  });
  const client = makeClient();

  await assert.rejects(client.deals.findBy({ external_id: "missing" }), (error) => {
    assert.ok(error instanceof NotFoundError);
    assert.equal(error.message, "Couldn't find Deal");
    return true;
  });
  assertRequest(mock, "GET", "/deals?external_id=missing");
});

test("RES-140 deals.findBy fetches by external_id and unwraps deal envelope", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/deals?external_id=ext-1", {
    status: 200,
    body: { deal: { id: 11, external_id: "ext-1" } },
  });
  const client = makeClient();

  const deal = await client.deals.findBy({ external_id: "ext-1" });

  assert.deepEqual(deal, { id: 11, external_id: "ext-1" });
  assertRequest(mock, "GET", "/deals?external_id=ext-1");
});

test("RES-141 deals.findBy rejects blank external_id before I/O", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();

  await rejectsLocal(client.deals.findBy({ external_id: "" }), "external_id must not be blank");
  await rejectsLocal(client.deals.findBy({ external_id: " " }), "external_id must not be blank");
  assert.equal(mock.requests.length, 0);
});

test("RES-142 [op:deals.create] posts attributes and unwraps deal envelope", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/deals", {
    status: 201,
    body: { deal: { id: 11, name: "Acme" } },
  });
  const client = makeClient();

  // Unrestricted attribute map: unknown wire fields such as pipeline_id pass through unchanged.
  const deal = await client.deals.create({ name: "Acme", pipeline_id: 3 });

  assert.deepEqual(deal, { id: 11, name: "Acme" });
  assertJsonRequest(mock, "POST", "/deals", { name: "Acme", pipeline_id: 3 });
});

test("RES-143 [op:deals.update] patches attributes and unwraps deal envelope", async (t) => {
  const mock = createMockHttp(t);
  mock.on("PATCH", "/deals/11", {
    status: 200,
    body: { deal: { id: 11, status: "won" } },
  });
  const client = makeClient();

  const deal = await client.deals.update(11, { status: "won" });

  assert.deepEqual(deal, { id: 11, status: "won" });
  assertJsonRequest(mock, "PATCH", "/deals/11", { status: "won" });
});

test("RES-144 deals.update rejects null and dot ids before I/O", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();

  await rejectsLocal(client.deals.update(null, { status: "won" }), "id is required");
  await rejectsLocal(client.deals.update(".", { status: "won" }), "id is invalid");
  assert.equal(mock.requests.length, 0);
});

test("RES-145 [op:deals.delete] deletes by id and unwraps deal envelope", async (t) => {
  const mock = createMockHttp(t);
  mock.on("DELETE", "/deals/11", {
    status: 200,
    body: { deal: { id: 11, deleted: true } },
  });
  const client = makeClient();

  const deal = await client.deals.delete(11);

  assert.deepEqual(deal, { id: 11, deleted: true });
  const request = assertRequest(mock, "DELETE", "/deals/11");
  assert.equal(request.text(), "");
});

test("RES-146 deals.delete rejects null and dot ids before I/O", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();

  await rejectsLocal(client.deals.delete(null), "id is required");
  await rejectsLocal(client.deals.delete("."), "id is invalid");
  assert.equal(mock.requests.length, 0);
});

test("RES-147 deals.create raises on HTTP 200 errors body", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/deals", {
    status: 200,
    body: { errors: ["x"] },
  });
  const client = makeClient();

  await assert.rejects(client.deals.create({ name: "Acme" }), (error) => {
    assert.ok(error instanceof UnprocessableEntityError);
    assert.equal(error.message, "x");
    return true;
  });
  assertJsonRequest(mock, "POST", "/deals", { name: "Acme" });
});

test("RES-233 [op:contact_notes.list] requests contact notes with query params as a Page", async (t) => {
  const mock = createMockHttp(t);
  const records = [{ id: 1, body: "Called" }];
  mock.on("GET", "/contacts/5/notes?page=2&per_page=10", {
    status: 200,
    body: { notes: records, pages: {} },
  });
  const client = makeClient();

  const page = await client.contactNotes.list(5, { page: 2, per_page: 10 });

  assertPage(page, records);
  assertRequest(mock, "GET", "/contacts/5/notes?page=2&per_page=10");
});

test("RES-234 contact_notes.list rejects null and dot contact_id", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();

  await rejectsLocal(client.contactNotes.list(null), "contact_id is required");
  await rejectsLocal(client.contactNotes.list("."), "contact_id is invalid");
  assert.equal(mock.requests.length, 0);
});

test("RES-235 [op:contact_notes.find] fetches contact note and unwraps note envelope", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/contacts/5/notes/9", {
    status: 200,
    body: { note: { id: 9, body: "Called" } },
  });
  const client = makeClient();

  const note = await client.contactNotes.find(5, 9);

  assert.deepEqual(note, { id: 9, body: "Called" });
  assertRequest(mock, "GET", "/contacts/5/notes/9");
});

test("RES-236 contact_notes.find rejects null and dot contact_id or id", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();

  await rejectsLocal(client.contactNotes.find(null, 9), "contact_id is required");
  await rejectsLocal(client.contactNotes.find(".", 9), "contact_id is invalid");
  await rejectsLocal(client.contactNotes.find(5, null), "id is required");
  await rejectsLocal(client.contactNotes.find(5, "."), "id is invalid");
  assert.equal(mock.requests.length, 0);
});

test("RES-237 [op:contact_notes.create] posts keyword attributes and unwraps note envelope", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/contacts/5/notes", {
    status: 201,
    body: { note: { id: 9, body: "Called" } },
  });
  const client = makeClient();

  // The named case sends a legacy body attribute; attribute maps pass through unchanged.
  const note = await client.contactNotes.create(5, { body: "Called" });

  assert.deepEqual(note, { id: 9, body: "Called" });
  assertJsonRequest(mock, "POST", "/contacts/5/notes", { body: "Called" });
});

test("RES-238 contact_notes.create rejects null and dot contact_id", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();

  await rejectsLocal(client.contactNotes.create(null, { body: "Called" }), "contact_id is required");
  await rejectsLocal(client.contactNotes.create(".", { body: "Called" }), "contact_id is invalid");
  assert.equal(mock.requests.length, 0);
});

test("RES-239 [op:contact_notes.update] patches attributes and unwraps note envelope", async (t) => {
  const mock = createMockHttp(t);
  mock.on("PATCH", "/contacts/5/notes/9", {
    status: 200,
    body: { note: { id: 9, body: "Updated" } },
  });
  const client = makeClient();

  const note = await client.contactNotes.update(5, 9, { body: "Updated" });

  assert.deepEqual(note, { id: 9, body: "Updated" });
  assertJsonRequest(mock, "PATCH", "/contacts/5/notes/9", { body: "Updated" });
});

test("RES-240 contact_notes.update rejects null and dot contact_id or id", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();

  await rejectsLocal(client.contactNotes.update(null, 9, { body: "Updated" }), "contact_id is required");
  await rejectsLocal(client.contactNotes.update(".", 9, { body: "Updated" }), "contact_id is invalid");
  await rejectsLocal(client.contactNotes.update(5, null, { body: "Updated" }), "id is required");
  await rejectsLocal(client.contactNotes.update(5, ".", { body: "Updated" }), "id is invalid");
  assert.equal(mock.requests.length, 0);
});

test("RES-241 [op:contact_notes.delete] deletes contact note and unwraps note envelope", async (t) => {
  const mock = createMockHttp(t);
  mock.on("DELETE", "/contacts/5/notes/9", {
    status: 200,
    body: { note: { id: 9, deleted: true } },
  });
  const client = makeClient();

  const note = await client.contactNotes.delete(5, 9);

  assert.deepEqual(note, { id: 9, deleted: true });
  const request = assertRequest(mock, "DELETE", "/contacts/5/notes/9");
  assert.equal(request.text(), "");
});

test("RES-242 contact_notes.delete rejects null and dot contact_id or id", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();

  await rejectsLocal(client.contactNotes.delete(null, 9), "contact_id is required");
  await rejectsLocal(client.contactNotes.delete(".", 9), "contact_id is invalid");
  await rejectsLocal(client.contactNotes.delete(5, null), "id is required");
  await rejectsLocal(client.contactNotes.delete(5, "."), "id is invalid");
  assert.equal(mock.requests.length, 0);
});

test("RES-243 [op:company_notes.list] requests company notes under company path as a Page", async (t) => {
  const mock = createMockHttp(t);
  const records = [{ id: 2, body: "Renewal" }];
  mock.on("GET", "/companies/7/notes?page=2", {
    status: 200,
    body: { notes: records, pages: {} },
  });
  const client = makeClient();

  const page = await client.companyNotes.list(7, { page: 2 });

  assertPage(page, records);
  assertRequest(mock, "GET", "/companies/7/notes?page=2");
});

test("RES-244 [op:company_notes.create] creates company note and unwraps note envelope", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/companies/7/notes", {
    status: 201,
    body: { note: { id: 2, body: "Renewal" } },
  });
  const client = makeClient();

  const note = await client.companyNotes.create(7, { body: "Renewal" });

  assert.deepEqual(note, { id: 2, body: "Renewal" });
  assertJsonRequest(mock, "POST", "/companies/7/notes", { body: "Renewal" });
});

test("RES-245 company_notes.list names parent argument company_id in validation errors", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();

  await rejectsLocal(client.companyNotes.list(null), "company_id is required");
  await rejectsLocal(client.companyNotes.list("."), "company_id is invalid");
  assert.equal(mock.requests.length, 0);
});

test("RES-246 contact_notes.create raises on HTTP 200 errors body", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/contacts/5/notes", {
    status: 200,
    body: { errors: ["x"] },
  });
  const client = makeClient();

  await assert.rejects(client.contactNotes.create(5, { body: "Called" }), (error) => {
    assert.ok(error instanceof UnprocessableEntityError);
    assert.equal(error.message, "x");
    return true;
  });
  assertJsonRequest(mock, "POST", "/contacts/5/notes", { body: "Called" });
});

test("[op:company_notes.find] fetches company note and validates parent then id", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/companies/7/notes/9", {
    status: 200,
    body: { note: { id: 9, body: "Renewal" } },
  });
  const client = makeClient();

  await rejectsLocal(client.companyNotes.find(null, 9), "company_id is required");
  await rejectsLocal(client.companyNotes.find(".", 9), "company_id is invalid");
  await rejectsLocal(client.companyNotes.find(7, null), "id is required");
  await rejectsLocal(client.companyNotes.find(7, "."), "id is invalid");
  assert.equal(mock.requests.length, 0);

  const note = await client.companyNotes.find(7, 9);

  assert.deepEqual(note, { id: 9, body: "Renewal" });
  assertRequest(mock, "GET", "/companies/7/notes/9");
});

test("[op:company_notes.update] patches company note and validates parent then id", async (t) => {
  const mock = createMockHttp(t);
  mock.on("PATCH", "/companies/7/notes/9", {
    status: 200,
    body: { note: { id: 9, body: "Updated" } },
  });
  const client = makeClient();

  await rejectsLocal(client.companyNotes.update(null, 9, { body: "Updated" }), "company_id is required");
  await rejectsLocal(client.companyNotes.update(".", 9, { body: "Updated" }), "company_id is invalid");
  await rejectsLocal(client.companyNotes.update(7, null, { body: "Updated" }), "id is required");
  await rejectsLocal(client.companyNotes.update(7, ".", { body: "Updated" }), "id is invalid");
  assert.equal(mock.requests.length, 0);

  const note = await client.companyNotes.update(7, 9, { body: "Updated" });

  assert.deepEqual(note, { id: 9, body: "Updated" });
  assertJsonRequest(mock, "PATCH", "/companies/7/notes/9", { body: "Updated" });
});

test("[op:company_notes.delete] deletes company note and validates parent then id", async (t) => {
  const mock = createMockHttp(t);
  mock.on("DELETE", "/companies/7/notes/9", {
    status: 200,
    body: { note: { id: 9, deleted: true } },
  });
  const client = makeClient();

  await rejectsLocal(client.companyNotes.delete(null, 9), "company_id is required");
  await rejectsLocal(client.companyNotes.delete(".", 9), "company_id is invalid");
  await rejectsLocal(client.companyNotes.delete(7, null), "id is required");
  await rejectsLocal(client.companyNotes.delete(7, "."), "id is invalid");
  assert.equal(mock.requests.length, 0);

  const note = await client.companyNotes.delete(7, 9);

  assert.deepEqual(note, { id: 9, deleted: true });
  const request = assertRequest(mock, "DELETE", "/companies/7/notes/9");
  assert.equal(request.text(), "");
});

test("RES-247 [op:pipelines.list] requests pipelines and returns a Page", async (t) => {
  const mock = createMockHttp(t);
  const records = [{ id: 1, name: "Sales" }];
  mock.on("GET", "/pipelines", {
    status: 200,
    body: { pipelines: records, pages: {} },
  });
  const client = makeClient();

  const page = await client.pipelines.list();

  assertPage(page, records);
  assert.deepEqual(page.pages, {});
  assertRequest(mock, "GET", "/pipelines");
});

test("RES-248 [op:pipelines.find] fetches by id and unwraps pipeline envelope", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/pipelines/3", {
    status: 200,
    body: { pipeline: { id: 3, name: "Sales" } },
  });
  const client = makeClient();

  const pipeline = await client.pipelines.find(3);

  assert.deepEqual(pipeline, { id: 3, name: "Sales" });
  assertRequest(mock, "GET", "/pipelines/3");
});

test("RES-249 pipelines.find rejects null and dot ids before I/O", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();

  await rejectsLocal(client.pipelines.find(null), "id is required");
  await rejectsLocal(client.pipelines.find("."), "id is invalid");
  assert.equal(mock.requests.length, 0);
});

test("RES-250 [op:pipelines.create] posts attributes and unwraps pipeline envelope", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/pipelines", {
    status: 201,
    body: { pipeline: { id: 3, name: "Sales" } },
  });
  const client = makeClient();

  const pipeline = await client.pipelines.create({ name: "Sales" });

  assert.deepEqual(pipeline, { id: 3, name: "Sales" });
  assertJsonRequest(mock, "POST", "/pipelines", { name: "Sales" });
});

test("RES-251 [op:pipelines.update] patches attributes and unwraps pipeline envelope", async (t) => {
  const mock = createMockHttp(t);
  mock.on("PATCH", "/pipelines/3", {
    status: 200,
    body: { pipeline: { id: 3, name: "Renamed" } },
  });
  const client = makeClient();

  const pipeline = await client.pipelines.update(3, { name: "Renamed" });

  assert.deepEqual(pipeline, { id: 3, name: "Renamed" });
  assertJsonRequest(mock, "PATCH", "/pipelines/3", { name: "Renamed" });
});

test("RES-252 pipelines.update rejects null and dot ids before I/O", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();

  await rejectsLocal(client.pipelines.update(null, { name: "Renamed" }), "id is required");
  await rejectsLocal(client.pipelines.update(".", { name: "Renamed" }), "id is invalid");
  assert.equal(mock.requests.length, 0);
});

test("RES-253 [op:pipelines.delete] deletes by id and unwraps pipeline envelope", async (t) => {
  const mock = createMockHttp(t);
  mock.on("DELETE", "/pipelines/3", {
    status: 200,
    body: { pipeline: { id: 3, deleted: true } },
  });
  const client = makeClient();

  const pipeline = await client.pipelines.delete(3);

  assert.deepEqual(pipeline, { id: 3, deleted: true });
  const request = assertRequest(mock, "DELETE", "/pipelines/3");
  assert.equal(request.text(), "");
});

test("RES-254 pipelines.delete rejects null and dot ids before I/O", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();

  await rejectsLocal(client.pipelines.delete(null), "id is required");
  await rejectsLocal(client.pipelines.delete("."), "id is invalid");
  assert.equal(mock.requests.length, 0);
});

test("RES-255 pipelines.delete raises plain ApiError with conflict message on 409", async (t) => {
  const mock = createMockHttp(t);
  mock.on("DELETE", "/pipelines/3", {
    status: 409,
    body: { errors: [{ code: "conflict", message: "Pipeline has deals" }] },
  });
  const client = makeClient();

  await assert.rejects(client.pipelines.delete(3), (error) => {
    assert.equal(error.constructor, ApiError);
    assert.equal(error.status, 409);
    assert.equal(error.message, "Pipeline has deals");
    return true;
  });
  assertRequest(mock, "DELETE", "/pipelines/3");
});

test("RES-256 pipelines.create raises on HTTP 200 errors body", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/pipelines", {
    status: 200,
    body: { errors: ["x"] },
  });
  const client = makeClient();

  await assert.rejects(client.pipelines.create({ name: "Sales" }), (error) => {
    assert.ok(error instanceof UnprocessableEntityError);
    assert.equal(error.message, "x");
    return true;
  });
  assertJsonRequest(mock, "POST", "/pipelines", { name: "Sales" });
});

test("RES-261 [op:stages.list] requests pipeline stages and returns a Page", async (t) => {
  const mock = createMockHttp(t);
  const records = [{ id: 1, name: "Qualified" }];
  mock.on("GET", "/pipelines/3/stages", {
    status: 200,
    body: { stages: records, pages: {} },
  });
  const client = makeClient();

  const page = await client.stages.list(3);

  assertPage(page, records);
  assert.deepEqual(page.pages, {});
  assertRequest(mock, "GET", "/pipelines/3/stages");
});

test("RES-262 stages.list rejects null and dot pipeline_id", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();

  await rejectsLocal(client.stages.list(null), "pipeline_id is required");
  await rejectsLocal(client.stages.list("."), "pipeline_id is invalid");
  assert.equal(mock.requests.length, 0);
});

test("RES-263 [op:stages.find] fetches stage by id and unwraps stage envelope", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/pipelines/3/stages/7", {
    status: 200,
    body: { stage: { id: 7, name: "Qualified" } },
  });
  const client = makeClient();

  const stage = await client.stages.find(3, 7);

  assert.deepEqual(stage, { id: 7, name: "Qualified" });
  assertRequest(mock, "GET", "/pipelines/3/stages/7");
});

test("RES-264 stages.find rejects null and dot pipeline_id or id", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();

  await rejectsLocal(client.stages.find(null, 7), "pipeline_id is required");
  await rejectsLocal(client.stages.find(".", 7), "pipeline_id is invalid");
  await rejectsLocal(client.stages.find(3, null), "id is required");
  await rejectsLocal(client.stages.find(3, "."), "id is invalid");
  assert.equal(mock.requests.length, 0);
});

test("RES-265 [op:stages.create] posts attributes under pipeline and unwraps stage envelope", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/pipelines/3/stages", {
    status: 201,
    body: { stage: { id: 7, name: "Qualified" } },
  });
  const client = makeClient();

  const stage = await client.stages.create(3, { name: "Qualified" });

  assert.deepEqual(stage, { id: 7, name: "Qualified" });
  assertJsonRequest(mock, "POST", "/pipelines/3/stages", { name: "Qualified" });
});

test("RES-266 stages.create rejects null and dot pipeline_id", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();

  await rejectsLocal(client.stages.create(null, { name: "Qualified" }), "pipeline_id is required");
  await rejectsLocal(client.stages.create(".", { name: "Qualified" }), "pipeline_id is invalid");
  assert.equal(mock.requests.length, 0);
});

test("RES-267 [op:stages.update] patches attributes and unwraps stage envelope", async (t) => {
  const mock = createMockHttp(t);
  mock.on("PATCH", "/pipelines/3/stages/7", {
    status: 200,
    body: { stage: { id: 7, name: "Won" } },
  });
  const client = makeClient();

  const stage = await client.stages.update(3, 7, { name: "Won" });

  assert.deepEqual(stage, { id: 7, name: "Won" });
  assertJsonRequest(mock, "PATCH", "/pipelines/3/stages/7", { name: "Won" });
});

test("RES-268 stages.update rejects null and dot pipeline_id or id", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();

  await rejectsLocal(client.stages.update(null, 7, { name: "Won" }), "pipeline_id is required");
  await rejectsLocal(client.stages.update(".", 7, { name: "Won" }), "pipeline_id is invalid");
  await rejectsLocal(client.stages.update(3, null, { name: "Won" }), "id is required");
  await rejectsLocal(client.stages.update(3, ".", { name: "Won" }), "id is invalid");
  assert.equal(mock.requests.length, 0);
});

test("RES-269 [op:stages.delete] deletes stage by id and unwraps stage envelope", async (t) => {
  const mock = createMockHttp(t);
  mock.on("DELETE", "/pipelines/3/stages/7", {
    status: 200,
    body: { stage: { id: 7, deleted: true } },
  });
  const client = makeClient();

  const stage = await client.stages.delete(3, 7);

  assert.deepEqual(stage, { id: 7, deleted: true });
  const request = assertRequest(mock, "DELETE", "/pipelines/3/stages/7");
  assert.equal(request.text(), "");
});

test("RES-270 stages.delete rejects null and dot pipeline_id or id", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();

  await rejectsLocal(client.stages.delete(null, 7), "pipeline_id is required");
  await rejectsLocal(client.stages.delete(".", 7), "pipeline_id is invalid");
  await rejectsLocal(client.stages.delete(3, null), "id is required");
  await rejectsLocal(client.stages.delete(3, "."), "id is invalid");
  assert.equal(mock.requests.length, 0);
});

test("RES-271 stages.create raises on HTTP 200 errors body", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/pipelines/3/stages", {
    status: 200,
    body: { errors: ["x"] },
  });
  const client = makeClient();

  await assert.rejects(client.stages.create(3, { name: "Qualified" }), (error) => {
    assert.ok(error instanceof UnprocessableEntityError);
    assert.equal(error.message, "x");
    return true;
  });
  assertJsonRequest(mock, "POST", "/pipelines/3/stages", { name: "Qualified" });
});

test("contact and company notes keep their own parent even with identical IDs", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();
  const input = Object.freeze({ content: "Called", author_id: 9 });
  mock.on("POST", "/contacts/7/notes", {
    body: { note: { id: 4, contact_id: 7, content: "Called" } },
  });
  mock.on("POST", "/companies/7/notes", {
    body: { note: { id: 4, company_id: 7, content: "Called" } },
  });
  const [contact, company] = await Promise.all([
    client.contactNotes.create(7, input),
    client.companyNotes.create(7, input),
  ]);
  assert.equal(contact.contact_id, 7);
  assert.equal(company.company_id, 7);
  assert.equal(mock.requests.length, 2);
  for (const request of mock.requests) assert.deepEqual(request.json(), input);
});
