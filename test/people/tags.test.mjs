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

test("RES-280 tags.list requests query params and returns a Page [op:tags.list]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/tags?page=2", {
    status: 200,
    body: {
      tags: [{ id: 1, name: "VIP" }],
      pages: {},
    },
  });

  const page = await makeClient().tags.list({ page: 2 });

  assert.deepEqual(page.records, [{ id: 1, name: "VIP" }]);
  singleRequest(mock, "GET", "/tags?page=2");
});

test("RES-281 tags.create posts name and unwraps tag envelope [op:tags.create]", async (t) => {
  // Node adaptation: single named-field object replaces Ruby keyword name.
  const mock = createMockHttp(t);
  mock.on("POST", "/tags", {
    status: 201,
    body: { tag: { id: 4, name: "VIP" } },
  });

  const tag = await makeClient().tags.create({ name: "VIP" });

  assert.deepEqual(tag, { id: 4, name: "VIP" });
  const request = singleRequest(mock, "POST", "/tags");
  assert.equal(request.text(), '{"name":"VIP"}');
});

test("RES-282 tags.create rejects blank name before I/O", async (t) => {
  const mock = createMockHttp(t);

  await assert.rejects(
    () => makeClient().tags.create({ name: " " }),
    (error) => (error instanceof TypeError || error instanceof RangeError) && error.message === "name is required",
  );
  assert.equal(mock.requests.length, 0);
});

test("RES-283 tags.update posts id and name and unwraps tag envelope [op:tags.update]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/tags", {
    status: 200,
    body: { tag: { id: 5, name: "VIP" } },
  });

  const tag = await makeClient().tags.update(5, { name: "VIP" });

  assert.deepEqual(tag, { id: 5, name: "VIP" });
  const request = singleRequest(mock, "POST", "/tags");
  assert.equal(request.text(), '{"id":5,"name":"VIP"}');
});

test("RES-284 tags.update rejects null id before I/O", async (t) => {
  const mock = createMockHttp(t);

  await assert.rejects(
    () => makeClient().tags.update(null, { name: "VIP" }),
    (error) => (error instanceof TypeError || error instanceof RangeError) && error.message === "id is required",
  );
  assert.equal(mock.requests.length, 0);
});

test("RES-285 tags.update rejects blank name before I/O", async (t) => {
  const mock = createMockHttp(t);

  await assert.rejects(
    () => makeClient().tags.update(5, { name: " " }),
    (error) => (error instanceof TypeError || error instanceof RangeError) && error.message === "name is required",
  );
  assert.equal(mock.requests.length, 0);
});

test("RES-286 tags.tagContacts posts name, contacts and optional id and unwraps tag envelope [op:tags.tag_contacts]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/tags", {
    status: 200,
    body: { tag: { id: 5, name: "VIP" } },
  });
  const contacts = [{ email: "a@x.com" }];

  const tag = await makeClient().tags.tagContacts({
    name: "VIP",
    contacts,
    id: 5,
  });

  assert.deepEqual(tag, { id: 5, name: "VIP" });
  assert.deepEqual(contacts, [{ email: "a@x.com" }]);
  const request = singleRequest(mock, "POST", "/tags");
  assert.equal(
    request.text(),
    '{"name":"VIP","contacts":[{"email":"a@x.com"}],"id":5}',
  );
});

test("RES-287 tags.tagContacts omits id when null", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/tags", {
    status: 200,
    body: { tag: { id: 5, name: "VIP" } },
  });

  const tag = await makeClient().tags.tagContacts({
    name: "VIP",
    contacts: [{ email: "a@x.com" }],
  });

  assert.deepEqual(tag, { id: 5, name: "VIP" });
  const request = singleRequest(mock, "POST", "/tags");
  assert.equal(
    request.text(),
    '{"name":"VIP","contacts":[{"email":"a@x.com"}]}',
  );
});

test("RES-288 tags.tagContacts rejects empty contacts array before I/O", async (t) => {
  const mock = createMockHttp(t);

  await assert.rejects(
    () => makeClient().tags.tagContacts({ name: "a", contacts: [] }),
    (error) =>
      (error instanceof TypeError || error instanceof RangeError) &&
      error.message === "contacts must be a non-empty array",
  );
  assert.equal(mock.requests.length, 0);
});

test("RES-289 tags.tagContacts rejects non-map contact before I/O", async (t) => {
  const mock = createMockHttp(t);

  await assert.rejects(
    () =>
      makeClient().tags.tagContacts({
        name: "VIP",
        contacts: ["a@x.com"],
      }),
    (error) =>
      (error instanceof TypeError || error instanceof RangeError) && error.message === "each contact must be a map",
  );
  assert.equal(mock.requests.length, 0);
});

test("RES-290 tags.tagContacts rejects blank name before I/O", async (t) => {
  const mock = createMockHttp(t);

  await assert.rejects(
    () =>
      makeClient().tags.tagContacts({
        name: " ",
        contacts: [{ email: "a@x.com" }],
      }),
    (error) => (error instanceof TypeError || error instanceof RangeError) && error.message === "name is required",
  );
  assert.equal(mock.requests.length, 0);
});

test("RES-291 tags.untagContacts posts contacts with string keys with untag true and unwraps tag envelope [op:tags.untag_contacts]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/tags", {
    status: 200,
    body: { tag: { id: 5, name: "VIP" } },
  });
  const contacts = [{ email: "a@x.com" }];

  const tag = await makeClient().tags.untagContacts({
    name: "VIP",
    contacts,
    id: 5,
  });

  assert.deepEqual(tag, { id: 5, name: "VIP" });
  assert.deepEqual(contacts, [{ email: "a@x.com" }]);
  assert.equal(contacts[0].untag, undefined);
  const request = singleRequest(mock, "POST", "/tags");
  assert.equal(
    request.text(),
    '{"name":"VIP","contacts":[{"email":"a@x.com","untag":true}],"id":5}',
  );
});

test("RES-292 tags.untagContacts adds untag true to every contact", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/tags", {
    status: 200,
    body: { tag: { id: 5, name: "VIP" } },
  });

  const tag = await makeClient().tags.untagContacts({
    name: "VIP",
    contacts: [{ email: "a@x.com" }, { email: "b@x.com" }],
  });

  assert.deepEqual(tag, { id: 5, name: "VIP" });
  const request = singleRequest(mock, "POST", "/tags");
  assert.equal(
    request.text(),
    '{"name":"VIP","contacts":[{"email":"a@x.com","untag":true},{"email":"b@x.com","untag":true}]}',
  );
});

test("tags.untagContacts forces untag true over a caller value without mutating input", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/tags", {
    status: 200,
    body: { tag: { id: 5, name: "VIP" } },
  });
  const contacts = [{ email: "a@x.com", untag: false }];

  await makeClient().tags.untagContacts({ name: "VIP", contacts });

  assert.deepEqual(contacts, [{ email: "a@x.com", untag: false }]);
  const request = singleRequest(mock, "POST", "/tags");
  assert.equal(
    request.text(),
    '{"name":"VIP","contacts":[{"email":"a@x.com","untag":true}]}',
  );
});

test("RES-293 tags.untagContacts rejects non-array contacts before I/O", async (t) => {
  const mock = createMockHttp(t);

  await assert.rejects(
    () => makeClient().tags.untagContacts({ name: "a", contacts: "x" }),
    (error) =>
      (error instanceof TypeError || error instanceof RangeError) &&
      error.message === "contacts must be a non-empty array",
  );
  assert.equal(mock.requests.length, 0);
});

test("RES-294 tags.untagContacts rejects non-map contact before I/O", async (t) => {
  const mock = createMockHttp(t);

  await assert.rejects(
    () =>
      makeClient().tags.untagContacts({
        name: "VIP",
        contacts: ["a@x.com"],
      }),
    (error) =>
      (error instanceof TypeError || error instanceof RangeError) && error.message === "each contact must be a map",
  );
  assert.equal(mock.requests.length, 0);
});

test("RES-295 tags.delete deletes by id and unwraps tag envelope [op:tags.delete]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("DELETE", "/tags/5", {
    status: 200,
    body: { tag: { id: 5, deleted: true } },
  });

  const result = await makeClient().tags.delete(5);

  assert.deepEqual(result, { id: 5, deleted: true });
  const request = singleRequest(mock, "DELETE", "/tags/5");
  assert.equal(request.body.length, 0);
  assert.equal(request.headers["content-type"], undefined);
});

test("RES-296 tags.delete rejects blank id before I/O", async (t) => {
  const mock = createMockHttp(t);

  await assert.rejects(
    () => makeClient().tags.delete(""),
    (error) => (error instanceof TypeError || error instanceof RangeError) && error.message === "id is required",
  );
  assert.equal(mock.requests.length, 0);
});

test("untagContacts preserves arbitrary JSON keys on each contact", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/tags", { body: { tag: { id: 5, name: "VIP" } } });
  const contact = JSON.parse('{"id":7,"__proto__":{"flag":true}}');
  await makeClient().tags.untagContacts({ name: "VIP", contacts: [contact] });
  assert.deepEqual(singleRequest(mock, "POST", "/tags").json().contacts, [
    { ...contact, untag: true },
  ]);
});
