import assert from "node:assert/strict";
import test from "node:test";
import { inspect } from "node:util";
import {
  ApiError,
  GistClient,
  GistError,
  Page,
  ServerError,
  UnprocessableEntityError,
} from "@gistplatform/gist-api";
import { createMockHttp } from "./helpers/mock-http.mjs";

const FAILURE = "Something went wrong. Please try again later.";
const FAILURE_BODY = JSON.stringify({ errors: [FAILURE] });
const GENERIC = "The API returned errors with HTTP 200";

function makeClient(options = {}) {
  return new GistClient({ accessToken: "tok", ...options });
}

function unexpectedIsEmpty(mock) {
  assert.equal(mock.unexpected.length, 0);
}

const PAGINATION_LINKS = [
  ["CORE-082", "@evil.com/x", "/@evil.com/x"],
  ["CORE-083", ".evil.com/x", "/.evil.com/x"],
  ["CORE-084", "evil", "/evil"],
  ["CORE-085", "x/../@evil.com", "/x/../@evil.com"],
  ["CORE-086", "https://evil.com/teams?page=2", "/teams?page=2"],
  ["CORE-087", "//evil.com/x", "/x"],
];

async function followTeamsLink(t, link, expectedPath) {
  const mock = createMockHttp(t);
  mock.on("GET", "/teams", {
    status: 200,
    body: { teams: [{ id: 1 }], pages: { next: link } },
  });
  mock.on("GET", expectedPath, {
    status: 200,
    body: { teams: [{ id: 2 }], pages: {} },
  });
  const first = await makeClient().teams.list();
  const second = await first.nextPage();
  assert.ok(second instanceof Page);
  assert.deepEqual(second.records, [{ id: 2 }]);
  assert.equal(second.hasNextPage(), false);
  assert.equal(mock.requests.length, 2);
  assert.deepEqual(
    mock.requests.map((request) => request.method),
    ["GET", "GET"],
  );
  const request = mock.requests[1];
  assert.equal(request.hostname, "api.getgist.com");
  assert.equal(request.path, expectedPath);
  assert.equal(request.url, `https://api.getgist.com${expectedPath}`);
  assert.ok(mock.requests.every((entry) => entry.hostname === "api.getgist.com"));
  unexpectedIsEmpty(mock);
  return mock;
}

async function expectInvalidNextLink(t, link, token = "tok") {
  const mock = createMockHttp(t);
  mock.on("GET", "/teams", {
    status: 200,
    body: { teams: [], pages: { next: link } },
  });
  const client = new GistClient({ accessToken: token });
  const page = await client.teams.list();
  assert.equal(mock.requests.length, 1);
  await assert.rejects(
    () => page.nextPage(),
    (error) => {
      assert.ok(error instanceof GistError);
      assert.ok(!(error instanceof ApiError));
      assert.match(error.message, /Invalid pagination link/);
      assert.ok(!error.message.includes(token));
      return true;
    },
  );
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.requests[0].path, "/teams");
  unexpectedIsEmpty(mock);
}

test("CORE-020 client exposes first ten resource readers as built-once instances", () => {
  // Node adaptation: resources are plain objects bound to the client transport,
  // not Ruby resource class instances; repeated reads must return the same object.
  const client = makeClient();
  const names = [
    "contacts",
    "conversations",
    "events",
    "tags",
    "subscriptionTypes",
    "segments",
    "forms",
    "campaigns",
    "teams",
    "teammates",
  ];
  for (const name of names) {
    const reader = client[name];
    assert.equal(typeof reader, "object");
    assert.notEqual(reader, null);
    assert.equal(client[name], reader);
    assert.equal(Object.getPrototypeOf(reader), Object.prototype);
    assert.notEqual(reader, client);
  }
});

test("CORE-021 client exposes remaining resource readers with expected methods", () => {
  // Node adaptation: each resource is a stable plain object with the operation
  // methods for that group; notes share one shape but are separate bound readers.
  const client = makeClient();
  const expectedMethods = {
    companies: ["contacts", "create", "delete", "find", "findBy", "list", "update"],
    companyProperties: ["create", "list"],
    contactNotes: ["create", "delete", "find", "list", "update"],
    companyNotes: ["create", "delete", "find", "list", "update"],
    pipelines: ["create", "delete", "find", "list", "update"],
    stages: ["create", "delete", "find", "list", "update"],
    deals: ["create", "delete", "find", "findBy", "list", "update"],
    articles: ["create", "delete", "find", "list", "search", "settings", "update"],
    collections: ["contents", "create", "delete", "find", "list", "update", "updateContents"],
    helpCenter: ["contents", "updateContents"],
    articleRedirects: ["create", "delete", "find", "list", "update"],
    assets: ["upload"],
    newsCenters: ["find", "list"],
    newsItems: ["create", "delete", "find", "list", "shippingPreview", "update"],
    ideas: ["changeStatus", "create", "find", "list", "statusPreview", "update"],
    ideaIssues: ["create", "list", "refresh", "search", "statusEvent", "unlink", "update"],
    insights: ["create", "extract", "extraction", "find", "list", "update"],
    boards: ["find", "list"],
    roadmap: ["find", "list"],
    posts: [
      "changeStatus",
      "create",
      "find",
      "list",
      "preview",
      "publish",
      "statusPreview",
      "unpublish",
      "update",
    ],
    ticketTypes: ["find", "list"],
    ticketStates: ["list"],
    tickets: [
      "addNote",
      "assign",
      "changeStatus",
      "create",
      "delete",
      "find",
      "link",
      "list",
      "messages",
      "search",
      "share",
      "unlink",
      "update",
    ],
  };
  for (const [name, methods] of Object.entries(expectedMethods)) {
    const resource = client[name];
    assert.equal(client[name], resource);
    assert.equal(typeof resource, "object");
    assert.notEqual(resource, null);
    assert.equal(Object.getPrototypeOf(resource), Object.prototype);
    assert.deepEqual(Object.keys(resource).sort(), methods);
    for (const method of methods) {
      assert.equal(typeof resource[method], "function");
    }
  }
  assert.notEqual(client.contactNotes, client.companyNotes);
  assert.deepEqual(
    Object.keys(client.contactNotes).sort(),
    Object.keys(client.companyNotes).sort(),
  );
  const ecommerce = client.ecommerce;
  assert.equal(client.ecommerce, ecommerce);
  assert.equal(typeof ecommerce, "object");
  assert.notEqual(ecommerce, null);
  assert.equal(Object.getPrototypeOf(ecommerce), Object.prototype);
});

test("CORE-022 ecommerce namespace exposes seven readers and hides credentials", () => {
  const token = "secret-ecommerce-token";
  const client = new GistClient({ accessToken: token });
  const ecommerce = client.ecommerce;
  const names = [
    "stores",
    "customers",
    "orders",
    "products",
    "variants",
    "categories",
    "carts",
  ];
  assert.deepEqual(Object.keys(ecommerce).sort(), [...names].sort());
  assert.equal("list" in ecommerce, false);
  for (const name of names) {
    const resource = ecommerce[name];
    assert.equal(typeof resource, "object");
    assert.notEqual(resource, null);
    assert.equal(ecommerce[name], resource);
    assert.equal(Object.getPrototypeOf(resource), Object.prototype);
  }
  assert.equal(ecommerce.accessToken, undefined);
  assert.equal(ecommerce.token, undefined);
  for (const text of [
    inspect(ecommerce),
    inspect(ecommerce, { depth: null, showHidden: true }),
    String(ecommerce),
    JSON.stringify(ecommerce),
  ]) {
    assert.ok(!text.includes(token));
  }
});

test("CORE-075 teams.list returns a page with pagination metadata", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/teams", {
    status: 200,
    body: {
      teams: [{ id: 1, name: "Support" }],
      pages: { next: "https://api.getgist.com/teams?page=2" },
    },
  });
  const page = await makeClient().teams.list();
  assert.ok(page instanceof Page);
  assert.deepEqual(page.records, [{ id: 1, name: "Support" }]);
  assert.deepEqual([...page], [{ id: 1, name: "Support" }]);
  assert.equal(page.hasNextPage(), true);
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.requests[0].method, "GET");
  assert.equal(mock.requests[0].path, "/teams");
  assert.equal(mock.requests[0].headers["content-type"], undefined);
  unexpectedIsEmpty(mock);
});

test("CORE-076 teams.list handles an empty teams object", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/teams", { status: 200, body: { teams: {} } });
  const page = await makeClient().teams.list();
  assert.ok(page instanceof Page);
  assert.deepEqual(page.records, []);
  assert.equal(page.length, 0);
  assert.deepEqual([...page], []);
  assert.equal(page.hasNextPage(), false);
  assert.equal(await page.nextPage(), null);
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.requests[0].path, "/teams");
  unexpectedIsEmpty(mock);
});

test("CORE-077 teams.list follows a page-mode next link", async (t) => {
  const mock = createMockHttp(t);
  const next = "https://api.getgist.com/teams?page=2";
  mock.on("GET", "/teams", {
    status: 200,
    body: { teams: [{ id: 1 }], pages: { next } },
  });
  mock.on("GET", "/teams?page=2", {
    status: 200,
    body: { teams: [{ id: 2 }], pages: {} },
  });
  const first = await makeClient().teams.list();
  const second = await first.nextPage();
  assert.ok(second instanceof Page);
  assert.deepEqual(second.records, [{ id: 2 }]);
  assert.equal(second.hasNextPage(), false);
  assert.equal(await second.nextPage(), null);
  assert.equal(mock.requests.length, 2);
  const page2Requests = mock.requests.filter(
    (request) => request.url === "https://api.getgist.com/teams?page=2",
  );
  assert.equal(page2Requests.length, 1);
  assert.equal(page2Requests[0].method, "GET");
  unexpectedIsEmpty(mock);
});

test("CORE-078 teams.list follows a cursor-mode next link with its query parameters", async (t) => {
  const mock = createMockHttp(t);
  const next = "https://api.getgist.com/teams?starting_after=abc&order_by=updated_at";
  mock.on("GET", "/teams", {
    status: 200,
    body: { teams: [{ id: 1 }], page: { next } },
  });
  mock.on("GET", "/teams?starting_after=abc&order_by=updated_at", {
    status: 200,
    body: { teams: [{ id: 2 }], page: {} },
  });
  const first = await makeClient().teams.list();
  const second = await first.nextPage();
  assert.ok(second instanceof Page);
  assert.deepEqual(second.records, [{ id: 2 }]);
  assert.equal(second.hasNextPage(), false);
  assert.equal(mock.requests.length, 2);
  const matches = mock.requests.filter(
    (request) => request.path === "/teams?starting_after=abc&order_by=updated_at",
  );
  assert.equal(matches.length, 1);
  assert.equal(matches[0].method, "GET");
  unexpectedIsEmpty(mock);
});

test("CORE-079 teams.list requests next links on another host against base_url", async (t) => {
  const mock = await followTeamsLink(
    t,
    "https://evil.example/teams?page=2",
    "/teams?page=2",
  );
  assert.ok(!mock.requests.some((request) => request.hostname.includes("evil")));
});

test("CORE-080 teams.list auto-pages through three pages", async (t) => {
  const mock = createMockHttp(t);
  const page2 = "https://api.getgist.com/teams?page=2";
  const page3 = "https://api.getgist.com/teams?page=3";
  mock.on("GET", "/teams", {
    status: 200,
    body: { teams: [{ id: 1 }], pages: { next: page2 } },
  });
  mock.on("GET", "/teams?page=2", {
    status: 200,
    body: { teams: [{ id: 2 }], pages: { next: page3 } },
  });
  mock.on("GET", "/teams?page=3", {
    status: 200,
    body: { teams: [{ id: 3 }], pages: {} },
  });
  const page = await makeClient().teams.list();
  const records = [];
  for await (const record of page.autoPagingIter()) {
    records.push(record);
  }
  assert.deepEqual(records.map((record) => record.id), [1, 2, 3]);
  assert.equal(mock.requests.length, 3);
  assert.deepEqual(
    mock.requests.map((request) => request.path),
    ["/teams", "/teams?page=2", "/teams?page=3"],
  );
  assert.equal(
    mock.requests.filter((request) => request.path === "/teams?page=2").length,
    1,
  );
  assert.equal(
    mock.requests.filter((request) => request.path === "/teams?page=3").length,
    1,
  );
  unexpectedIsEmpty(mock);
});

test("CORE-081 teams.list auto-paging stops when a next link repeats earlier in chain", async (t) => {
  const mock = createMockHttp(t);
  const pageA = "https://api.getgist.com/teams?page=2";
  const pageB = "https://api.getgist.com/teams?page=3";
  mock.on("GET", "/teams", {
    status: 200,
    body: { teams: [{ id: 1 }], pages: { next: pageA } },
  });
  mock.on("GET", "/teams?page=2", {
    status: 200,
    body: { teams: [{ id: 2 }], pages: { next: pageB } },
  });
  mock.on("GET", "/teams?page=3", {
    status: 200,
    body: { teams: [{ id: 3 }], pages: { next: pageA } },
  });
  const page = await makeClient().teams.list();
  const records = [];
  for await (const record of page.autoPagingIter()) {
    records.push(record);
  }
  assert.deepEqual(records.map((record) => record.id), [1, 2, 3]);
  assert.equal(mock.requests.length, 3);
  assert.deepEqual(
    mock.requests.map((request) => request.path),
    ["/teams", "/teams?page=2", "/teams?page=3"],
  );
  assert.equal(
    mock.requests.filter((request) => request.path === "/teams?page=2").length,
    1,
  );
  assert.equal(
    mock.requests.filter((request) => request.path === "/teams?page=3").length,
    1,
  );
  unexpectedIsEmpty(mock);
});

for (const [caseId, link, expectedPath] of PAGINATION_LINKS) {
  test(`${caseId} teams.list follows ${link} only against base_url`, async (t) => {
    // Node adaptation: only the supplied path and query are resolved once
    // against the configured origin and base prefix, never the link authority.
    await followTeamsLink(t, link, expectedPath);
  });
}

test("CORE-088 teams.list rejects a mailto next link after the initial request", async (t) => {
  await expectInvalidNextLink(t, "mailto:x");
});

test("CORE-089 teams.list rejects a scheme-like next link after the initial request", async (t) => {
  await expectInvalidNextLink(t, "evil.com:80/x");
});

test("CORE-090 teams.list rejects an ftp next link after the initial request", async (t) => {
  await expectInvalidNextLink(t, "ftp://api.getgist.com/teams");
});

test("CORE-091 teams.list rejects an unparseable link without leaking the token", async (t) => {
  await expectInvalidNextLink(t, "http://exa mple.com/teams", "tok-091");
});

test("resource readers hide credentials and isolate clients", () => {
  const token = "secret-reader-token";
  const first = new GistClient({
    accessToken: token,
    baseUrl: "https://one.example.test",
  });
  const second = new GistClient({
    accessToken: token,
    baseUrl: "https://two.example.test",
  });
  const names = [
    "contacts",
    "conversations",
    "events",
    "tags",
    "subscriptionTypes",
    "segments",
    "forms",
    "campaigns",
    "teams",
    "teammates",
    "companies",
    "companyProperties",
    "contactNotes",
    "companyNotes",
    "pipelines",
    "stages",
    "deals",
    "articles",
    "collections",
    "helpCenter",
    "articleRedirects",
    "ideas",
    "ideaIssues",
    "insights",
    "boards",
    "roadmap",
    "posts",
    "assets",
    "newsCenters",
    "newsItems",
    "ticketTypes",
    "ticketStates",
    "tickets",
    "ecommerce",
  ];
  for (const name of names) {
    const reader = first[name];
    assert.notEqual(reader, second[name]);
    assert.equal(reader.accessToken, undefined);
    assert.equal(reader.token, undefined);
    assert.equal("transport" in reader, false);
    for (const text of [
      inspect(reader),
      inspect(reader, { depth: null, showHidden: true }),
      String(reader),
      JSON.stringify(reader),
    ]) {
      assert.ok(!text.includes(token));
    }
  }
  for (const resource of Object.values(first.ecommerce)) {
    for (const text of [
      inspect(resource),
      inspect(resource, { depth: null, showHidden: true }),
      String(resource),
      JSON.stringify(resource),
    ]) {
      assert.ok(!text.includes(token));
    }
  }
});

test("concurrent calls isolate credentials and request bodies across clients", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/contacts/1", {
    status: 200,
    body: { contact: { id: 1, email: "one@example.com" } },
  });
  mock.on("GET", "/contacts/2", {
    status: 200,
    body: { contact: { id: 2, email: "two@example.com" } },
  });
  mock.on("POST", "/contacts", (record) => {
    const body = record.json();
    return {
      status: 201,
      body: {
        contact: {
          id: body.email === "a@example.com" ? 11 : 12,
          email: body.email,
        },
      },
    };
  });
  const alpha = new GistClient({
    accessToken: "alpha-token",
    baseUrl: "https://alpha.example.test",
  });
  const beta = new GistClient({
    accessToken: "beta-token",
    baseUrl: "https://beta.example.test",
  });

  const [first, second, createdA, createdB] = await Promise.all([
    alpha.contacts.find(1),
    beta.contacts.find(2),
    alpha.contacts.create({ email: "a@example.com" }),
    beta.contacts.create({ email: "b@example.com" }),
  ]);

  assert.deepEqual(first, { id: 1, email: "one@example.com" });
  assert.deepEqual(second, { id: 2, email: "two@example.com" });
  assert.deepEqual(createdA, { id: 11, email: "a@example.com" });
  assert.deepEqual(createdB, { id: 12, email: "b@example.com" });
  assert.equal(mock.requests.length, 4);
  const alphaFind = mock.requests.filter((request) => request.path === "/contacts/1");
  const betaFind = mock.requests.filter((request) => request.path === "/contacts/2");
  assert.equal(alphaFind.length, 1);
  assert.equal(betaFind.length, 1);
  assert.equal(alphaFind[0].hostname, "alpha.example.test");
  assert.equal(alphaFind[0].headers.authorization, "Bearer alpha-token");
  assert.equal(betaFind[0].hostname, "beta.example.test");
  assert.equal(betaFind[0].headers.authorization, "Bearer beta-token");
  const posts = mock.requests.filter(
    (request) => request.method === "POST" && request.path === "/contacts",
  );
  assert.equal(posts.length, 2);
  for (const request of posts) {
    assert.equal(request.headers["content-type"], "application/json");
    const body = request.json();
    if (body.email === "a@example.com") {
      assert.equal(request.hostname, "alpha.example.test");
      assert.equal(request.headers.authorization, "Bearer alpha-token");
    } else {
      assert.equal(body.email, "b@example.com");
      assert.equal(request.hostname, "beta.example.test");
      assert.equal(request.headers.authorization, "Bearer beta-token");
    }
  }
  assert.notEqual(alpha.contacts, beta.contacts);
  unexpectedIsEmpty(mock);
});

test("public create, batch, conversation and update methods raise on HTTP 200 error bodies", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/contacts", { status: 200, body: FAILURE_BODY });
  mock.on("POST", "/contacts/batch", { status: 200, body: FAILURE_BODY });
  mock.on("POST", "/conversations/7/tags", { status: 200, body: { errors: [422] } });
  mock.on("POST", "/conversations", {
    status: 200,
    body: { errors: [{ code: "invalid", message: "Name is invalid" }] },
  });
  mock.on("PATCH", "/conversations/7", { status: 200, body: FAILURE_BODY });
  mock.on("DELETE", "/tags/3", { status: 200, body: FAILURE_BODY });
  const client = makeClient({ maxRetries: 2 });

  await assert.rejects(
    () => client.contacts.create({ email: "a@example.com" }),
    (error) => {
      assert.ok(error instanceof UnprocessableEntityError);
      assert.ok(error instanceof ApiError);
      assert.ok(error instanceof GistError);
      assert.equal(error.status, 200);
      assert.equal(error.message, FAILURE);
      assert.deepEqual(error.errors, []);
      assert.equal(error.body, FAILURE_BODY);
      return true;
    },
  );
  await assert.rejects(
    () => client.contacts.batchCreate([{ email: "a@example.com" }]),
    (error) =>
      error instanceof UnprocessableEntityError &&
      error.status === 200 &&
      error.message === FAILURE,
  );
  await assert.rejects(
    () => client.conversations.tag(7, { tags: "a,b", message_id: 1 }),
    (error) =>
      error instanceof UnprocessableEntityError &&
      error.status === 200 &&
      error.message === GENERIC,
  );
  await assert.rejects(
    () => client.conversations.create({ body: "hi" }),
    (error) => {
      assert.ok(error instanceof UnprocessableEntityError);
      assert.equal(error.code, "invalid");
      assert.equal(error.message, "Name is invalid");
      assert.deepEqual(error.errors, [{ code: "invalid", message: "Name is invalid" }]);
      return true;
    },
  );
  await assert.rejects(
    () => client.conversations.update(7, { state: "closed" }),
    (error) =>
      error instanceof UnprocessableEntityError &&
      error.status === 200 &&
      error.message === FAILURE,
  );
  await assert.rejects(
    () => client.tags.delete(3),
    (error) =>
      error instanceof UnprocessableEntityError &&
      error.status === 200 &&
      error.message === FAILURE,
  );
  assert.equal(mock.requests.length, 6);
  unexpectedIsEmpty(mock);
});

test("public find, batch status and campaign actions preserve 200 marker semantics", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/contacts/5", [
    { status: 200, body: { contact: { id: 5 }, errors: ["ignored"] } },
    { status: 200, body: { errors: [] } },
    { status: 200, body: { errors: 0 } },
    { status: 200, body: { errors: true } },
    { status: 200, body: { errors: " " } },
    { status: 200, body: [1] },
    { status: 200, body: { errors: "Invalid email" } },
    { status: 200, body: { errors: { email: ["is invalid"] } } },
  ]);
  const batchBody = {
    status: "completed",
    errors: [{ email: "bad", message: "Invalid email" }],
  };
  mock.on("GET", "/contacts/batch/b1", { status: 200, body: batchBody });
  mock.on("POST", "/campaigns", { status: 200, body: { errors: ["x"] } });
  const client = makeClient({ maxRetries: 2 });

  assert.deepEqual(await client.contacts.find(5), { id: 5 });
  assert.deepEqual(await client.contacts.find(5), { errors: [] });
  assert.deepEqual(await client.contacts.find(5), { errors: 0 });
  assert.deepEqual(await client.contacts.find(5), { errors: true });
  assert.deepEqual(await client.contacts.find(5), { errors: " " });
  assert.deepEqual(await client.contacts.find(5), [1]);
  await assert.rejects(
    () => client.contacts.find(5),
    (error) =>
      error instanceof UnprocessableEntityError &&
      error.message === "Invalid email",
  );
  await assert.rejects(
    () => client.contacts.find(5),
    (error) => {
      assert.ok(error instanceof UnprocessableEntityError);
      assert.equal(error.message, GENERIC);
      assert.deepEqual(error.errors, []);
      return true;
    },
  );
  assert.deepEqual(await client.contacts.batchStatus("b1"), batchBody);
  assert.deepEqual(await client.campaigns.subscribe(3, { email: "a@example.com" }), {
    errors: ["x"],
  });
  assert.equal(mock.requests.length, 10);
  unexpectedIsEmpty(mock);
});

test("public list and next-page follow-ups raise on missing records with 200 errors", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/contacts", [
    { status: 200, body: FAILURE_BODY },
    {
      status: 200,
      body: {
        contacts: [{ id: 1 }],
        pages: { next: "https://api.getgist.com/contacts?page=2" },
      },
    },
  ]);
  mock.on("GET", "/contacts?page=2", [
    { status: 200, body: FAILURE_BODY },
    { status: 200, body: FAILURE_BODY },
  ]);
  const client = makeClient({ maxRetries: 2 });

  await assert.rejects(() => client.contacts.list(), UnprocessableEntityError);
  const page = await client.contacts.list();
  await assert.rejects(() => page.nextPage(), UnprocessableEntityError);
  await assert.rejects(async () => {
    for await (const contact of page.autoPagingIter()) {
      void contact;
    }
  }, UnprocessableEntityError);
  assert.equal(mock.requests.length, 4);
  assert.equal(mock.requests[0].method, "GET");
  assert.equal(mock.requests[2].method, "GET");
  assert.equal(mock.requests[3].method, "GET");
  unexpectedIsEmpty(mock);
});

test("public conversation search re-POSTs the original body snapshot across pages", async (t) => {
  const mock = createMockHttp(t);
  const page2 = "https://api.getgist.com/conversations/search?page=2&per_page=1";
  const page3 = "https://api.getgist.com/conversations/search?page=3&per_page=1";
  mock.on("POST", "/conversations/search?per_page=1", {
    status: 200,
    body: { conversations: [{ id: 1 }], pages: { next: page2 } },
  });
  mock.on("POST", "/conversations/search?page=2&per_page=1", {
    status: 200,
    body: { conversations: [{ id: 2 }], pages: { next: page3 } },
  });
  mock.on("POST", "/conversations/search?page=3&per_page=1", {
    status: 200,
    body: { conversations: [{ id: 3 }], pages: {} },
  });
  const filter = [{ criteria: [{ key: "state", operator: "=", value: "open" }] }];
  const client = makeClient();
  const first = await client.conversations.search(filter, { per_page: 1 });
  filter[0].criteria[0].value = "closed";
  filter.push({ criteria: [{ key: "priority", operator: "=", value: true }] });
  const second = await first.nextPage();
  filter[0].criteria[0].value = "snoozed";
  const third = await second.nextPage();

  assert.ok(second instanceof Page);
  assert.ok(third instanceof Page);
  assert.deepEqual(second.records, [{ id: 2 }]);
  assert.deepEqual(third.records, [{ id: 3 }]);
  assert.equal(mock.requests.length, 3);
  assert.deepEqual(
    mock.requests.map((request) => request.method),
    ["POST", "POST", "POST"],
  );
  assert.deepEqual(
    mock.requests.map((request) => request.path),
    [
      "/conversations/search?per_page=1",
      "/conversations/search?page=2&per_page=1",
      "/conversations/search?page=3&per_page=1",
    ],
  );
  for (const request of mock.requests) {
    assert.equal(request.headers["content-type"], "application/json");
    assert.equal(
      request.text(),
      '{"filter_query":[{"criteria":[{"key":"state","operator":"=","value":"open"}]}]}',
    );
  }
  unexpectedIsEmpty(mock);
});

test("public pages stay local and early exit does not prefetch later pages", async (t) => {
  const mock = createMockHttp(t);
  const next = "https://api.getgist.com/contacts?page=2";
  mock.on("GET", "/contacts", {
    status: 200,
    body: {
      contacts: [
        { id: 1, email: "a@example.com" },
        { id: 2, email: "b@example.com" },
      ],
      pages: { next },
    },
  });
  mock.on("GET", "/contacts?page=2", {
    status: 200,
    body: { contacts: [{ id: 3, email: "c@example.com" }], pages: {} },
  });
  const client = makeClient();
  const page = await client.contacts.list();
  assert.equal(mock.requests.length, 1);
  assert.equal(page.length, 2);
  assert.equal(page.records.length, 2);
  assert.equal([...page].length, 2);
  assert.equal(page.hasNextPage(), true);
  assert.deepEqual(page.pages, { next });
  assert.equal(mock.requests.length, 1);

  const seen = [];
  for await (const contact of page.autoPagingIter()) {
    seen.push(contact.id);
    break;
  }
  assert.deepEqual(seen, [1]);
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.requests[0].path, "/contacts");

  const second = await page.nextPage();
  assert.ok(second instanceof Page);
  assert.deepEqual(second.records, [{ id: 3, email: "c@example.com" }]);
  assert.equal(mock.requests.length, 2);
  assert.equal(mock.requests[1].path, "/contacts?page=2");
  unexpectedIsEmpty(mock);
});

test("public client retries GET 503 once and does not retry POST 503", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/teams", [
    { status: 503, body: { status: "error", errors: "Unavailable" } },
    { status: 200, body: { teams: [] } },
  ]);
  mock.on("POST", "/contacts", {
    status: 503,
    body: { status: "error", errors: "Unavailable" },
  });
  const client = makeClient({ maxRetries: 2 });

  const page = await client.teams.list();
  assert.deepEqual(page.records, []);
  await assert.rejects(
    () => client.contacts.create({ email: "a@example.com" }),
    (error) =>
      error instanceof ServerError &&
      error.status === 503 &&
      error.message === "Unavailable",
  );
  assert.equal(mock.requests.length, 3);
  assert.deepEqual(
    mock.requests.map((request) => request.method),
    ["GET", "GET", "POST"],
  );
  unexpectedIsEmpty(mock);
});

test("timeout options respect the Node timer limit", () => {
  for (const option of ["readTimeout", "openTimeout"]) {
    makeClient({ [option]: 2147483.647 });
    assert.throws(() => makeClient({ [option]: 2147483.648 }), RangeError);
  }
});

for (const raw of ["中", "é"]) {
  test(`reject unescaped pagination character ${raw} before I/O`, (t) =>
    expectInvalidNextLink(t, "/teams?q=" + raw));
}

test("unsafe numeric IDs fail before a write", async (t) => {
  const mock = createMockHttp(t);
  await assert.rejects(makeClient({ maxRetries: 0 }).companies.delete(2 ** 53), RangeError);
  assert.equal(mock.requests.length, 0);
});

test("local request construction errors are not retried", async (t) => {
  const { default: https } = await import("node:https");
  const failure = new TypeError("invalid local options");
  const request = t.mock.method(https, "request", () => { throw failure; });
  const pauses = [];
  await assert.rejects(makeClient({ pause: (delay) => pauses.push(delay) }).teams.list(), failure);
  assert.equal(request.mock.callCount(), 1);
  assert.deepEqual(pauses, []);
});
