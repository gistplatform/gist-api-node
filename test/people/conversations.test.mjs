import assert from "node:assert/strict";
import test from "node:test";
import {
  ApiError,
  ConnectionError,
  GistClient,
  Page,
  PermissionError,
  ServerError,
  UnprocessableEntityError,
} from "@gistplatform/gist-api";
import { createMockHttp } from "../helpers/mock-http.mjs";

function makeClient(options = {}) {
  return new GistClient({ accessToken: "tok", ...options });
}

function singleRequest(mock, method, path) {
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.unexpected.length, 0);
  const request = mock.requests[0];
  assert.equal(request.method, method);
  assert.equal(request.path, path);
  return request;
}

test("RES-101 conversations.list requests query params and returns a Page [op:conversations.list]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/conversations?status=open&page=2", {
    status: 200,
    body: {
      conversations: [{ id: 1, status: "open" }],
      pages: {},
    },
  });

  const page = await makeClient().conversations.list({ status: "open", page: 2 });

  assert.ok(page instanceof Page);
  assert.deepEqual(page.records, [{ id: 1, status: "open" }]);
  const request = singleRequest(mock, "GET", "/conversations?status=open&page=2");
  assert.equal(request.headers["content-type"], undefined);
});

test("RES-102 conversations.list treats empty conversations object as empty Page", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/conversations", {
    status: 200,
    body: { conversations: {} },
  });

  const page = await makeClient().conversations.list();

  assert.deepEqual(page.records, []);
  assert.equal(page.length, 0);
  singleRequest(mock, "GET", "/conversations");
});

test("RES-103 conversations.list sends starting_after and order_by params", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/conversations?starting_after=abc&order_by=updated_at", {
    status: 200,
    body: { conversations: [{ id: 2 }], pages: {} },
  });

  const page = await makeClient().conversations.list({
    starting_after: "abc",
    order_by: "updated_at",
  });

  assert.deepEqual(page.records, [{ id: 2 }]);
  singleRequest(mock, "GET", "/conversations?starting_after=abc&order_by=updated_at");
});

test("RES-104 conversations.search POSTs filter_query with query params and returns a Page [op:conversations.search]", async (t) => {
  // Node adaptation: search takes the filter array first and query options as a second named-field object.
  const mock = createMockHttp(t);
  mock.on("POST", "/conversations/search?per_page=1", {
    status: 200,
    body: { conversations: [{ id: 1 }], pages: {} },
  });
  const filter = [{ field: "state", operator: "=", value: "open" }];

  const page = await makeClient().conversations.search(filter, { per_page: 1 });

  assert.ok(page instanceof Page);
  assert.deepEqual(page.records, [{ id: 1 }]);
  const request = singleRequest(mock, "POST", "/conversations/search?per_page=1");
  assert.equal(request.headers["content-type"], "application/json");
  assert.deepEqual(request.json(), { filter_query: filter });
});

test("RES-105 conversations.search defaults filter_query to empty array", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/conversations/search", {
    status: 200,
    body: { conversations: [], pages: {} },
  });

  const page = await makeClient().conversations.search();

  assert.deepEqual(page.records, []);
  const request = singleRequest(mock, "POST", "/conversations/search");
  assert.equal(request.text(), '{"filter_query":[]}');
});

test("RES-106 conversations.search re-POSTs same body snapshot when following pages.next", async (t) => {
  const mock = createMockHttp(t);
  const originalFilter = [{ field: "state", operator: "=", value: "open" }];
  const filter = originalFilter.map((condition) => ({ ...condition }));
  const nextUrl =
    "https://api.getgist.com/conversations/search?page=2&per_page=1";
  mock.on("POST", "/conversations/search?per_page=1", {
    status: 200,
    body: {
      conversations: [{ id: 1 }],
      pages: { next: nextUrl },
    },
  });
  mock.on("POST", "/conversations/search?page=2&per_page=1", {
    status: 200,
    body: { conversations: [{ id: 2 }], pages: {} },
  });

  const first = await makeClient().conversations.search(filter, { per_page: 1 });
  // Node adaptation: search snapshots filter_query before I/O for later POST pages.
  filter[0].value = "pending";
  filter.push({ field: "state", operator: "=", value: "closed" });
  const second = await first.nextPage();

  assert.ok(second instanceof Page);
  assert.deepEqual(second.records, [{ id: 2 }]);
  assert.equal(mock.requests.length, 2);
  assert.equal(mock.requests[1].method, "POST");
  assert.equal(mock.requests[1].path, "/conversations/search?page=2&per_page=1");
  assert.deepEqual(mock.requests[1].json(), { filter_query: originalFilter });
});

test("RES-107 conversations.search auto-pages results over POST", async (t) => {
  const mock = createMockHttp(t);
  const filter = [{ field: "state", operator: "=", value: "open" }];
  const nextUrl =
    "https://api.getgist.com/conversations/search?page=2&per_page=1";
  mock.on("POST", "/conversations/search?per_page=1", {
    status: 200,
    body: {
      conversations: [{ id: 1 }],
      pages: { next: nextUrl },
    },
  });
  mock.on("POST", "/conversations/search?page=2&per_page=1", {
    status: 200,
    body: { conversations: [{ id: 2 }], pages: {} },
  });

  const page = await makeClient().conversations.search(filter, { per_page: 1 });
  const iterator = page.autoPagingIter();
  assert.equal(mock.requests.length, 1);
  const records = [];
  for await (const record of iterator) {
    records.push(record);
  }

  assert.deepEqual(records, [{ id: 1 }, { id: 2 }]);
  assert.equal(mock.requests.length, 2);
  assert.deepEqual(mock.requests[1].json(), { filter_query: filter });
});

test("RES-108 conversations.search follows cursor link with starting_after and posts same body", async (t) => {
  const mock = createMockHttp(t);
  const nextUrl =
    "https://api.getgist.com/conversations/search?starting_after=xyz";
  mock.on("POST", "/conversations/search", {
    status: 200,
    body: {
      conversations: [{ id: 1 }],
      pages: { next: nextUrl },
    },
  });
  mock.on("POST", "/conversations/search?starting_after=xyz", {
    status: 200,
    body: { conversations: [{ id: 2 }], pages: {} },
  });

  const first = await makeClient().conversations.search();
  const second = await first.nextPage();

  assert.deepEqual(second.records, [{ id: 2 }]);
  assert.equal(mock.requests.length, 2);
  assert.equal(mock.requests[1].method, "POST");
  assert.equal(mock.requests[1].path, "/conversations/search?starting_after=xyz");
  assert.equal(mock.requests[1].text(), '{"filter_query":[]}');
});

test("RES-109 conversations.search posts foreign next link against api.getgist.com origin", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/conversations/search", {
    status: 200,
    body: {
      conversations: [{ id: 1 }],
      pages: {
        next: "https://evil.example/conversations/search?page=2",
      },
    },
  });
  mock.on("POST", "/conversations/search?page=2", {
    status: 200,
    body: { conversations: [{ id: 2 }], pages: {} },
  });

  const first = await makeClient().conversations.search();
  const second = await first.nextPage();

  assert.deepEqual(second.records, [{ id: 2 }]);
  assert.equal(mock.requests.length, 2);
  assert.equal(mock.requests[1].method, "POST");
  assert.equal(mock.requests[1].hostname, "api.getgist.com");
  assert.equal(mock.requests[1].path, "/conversations/search?page=2");
  assert.equal(mock.requests[1].text(), '{"filter_query":[]}');
});

test("RES-110 conversations.search does not retry a 503", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/conversations/search", {
    status: 503,
    body: { status: "error", errors: "Unavailable" },
  });

  await assert.rejects(
    makeClient().conversations.search(),
    (error) =>
      error instanceof ServerError &&
      error.status === 503 &&
      error.message === "Unavailable",
  );
  singleRequest(mock, "POST", "/conversations/search");
});

test("RES-111 conversations.search treats empty conversations object as empty Page", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/conversations/search", {
    status: 200,
    body: { conversations: {} },
  });

  const page = await makeClient().conversations.search();

  assert.deepEqual(page.records, []);
  assert.equal(page.length, 0);
  singleRequest(mock, "POST", "/conversations/search");
});

test("RES-112 conversations.find fetches by id and unwraps conversation envelope [op:conversations.find]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/conversations/5", {
    status: 200,
    body: { conversation: { id: 5, title: "Help" } },
  });

  const conversation = await makeClient().conversations.find(5);

  assert.deepEqual(conversation, { id: 5, title: "Help" });
  singleRequest(mock, "GET", "/conversations/5");
});

test("RES-113 conversations.find rejects null id before I/O", async (t) => {
  const mock = createMockHttp(t);

  await assert.rejects(
    () => makeClient().conversations.find(null),
    (error) => (error instanceof TypeError || error instanceof RangeError) && error.message === "id is required",
  );
  assert.equal(mock.requests.length, 0);
});

test("RES-114 conversations.create posts attributes and unwraps conversation envelope [op:conversations.create]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/conversations", {
    status: 201,
    body: { conversation: { id: 3, subject: "Help" } },
  });

  const conversation = await makeClient().conversations.create({ subject: "Help" });

  assert.deepEqual(conversation, { id: 3, subject: "Help" });
  const request = singleRequest(mock, "POST", "/conversations");
  assert.deepEqual(request.json(), { subject: "Help" });
});

test("RES-115 conversations.update patches attributes and unwraps conversation envelope [op:conversations.update]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("PATCH", "/conversations/5", {
    status: 200,
    body: { conversation: { id: 5, title: "Renamed" } },
  });

  const conversation = await makeClient().conversations.update(5, {
    title: "Renamed",
  });

  assert.deepEqual(conversation, { id: 5, title: "Renamed" });
  const request = singleRequest(mock, "PATCH", "/conversations/5");
  assert.deepEqual(request.json(), { title: "Renamed" });
});

test("RES-116 conversations.update rejects null id before I/O", async (t) => {
  const mock = createMockHttp(t);

  await assert.rejects(
    () => makeClient().conversations.update(null, { title: "x" }),
    (error) => (error instanceof TypeError || error instanceof RangeError) && error.message === "id is required",
  );
  assert.equal(mock.requests.length, 0);
});

test("RES-117 conversations.update sends snooze state attributes", async (t) => {
  const mock = createMockHttp(t);
  mock.on("PATCH", "/conversations/5", {
    status: 200,
    body: { conversation: { id: 5, state: "snoozed" } },
  });

  const conversation = await makeClient().conversations.update(5, {
    state: "snoozed",
    snooze_until: 1800000000,
    teammate_id: 9,
  });

  assert.deepEqual(conversation, { id: 5, state: "snoozed" });
  const request = singleRequest(mock, "PATCH", "/conversations/5");
  assert.deepEqual(request.json(), {
    state: "snoozed",
    snooze_until: 1800000000,
    teammate_id: 9,
  });
});

test("RES-118 conversations.delete deletes by id and unwraps conversation envelope [op:conversations.delete]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("DELETE", "/conversations/5", {
    status: 200,
    body: { conversation: { id: 5, deleted: true } },
  });

  const result = await makeClient().conversations.delete(5);

  assert.deepEqual(result, { id: 5, deleted: true });
  const request = singleRequest(mock, "DELETE", "/conversations/5");
  assert.equal(request.body.length, 0);
  assert.equal(request.headers["content-type"], undefined);
});

test("RES-119 conversations.messages lists messages with query params as a Page [op:conversations.messages]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/conversations/5/messages?page=3", {
    status: 200,
    body: {
      messages: [{ id: 11, body: "Hi" }],
      pages: {},
    },
  });

  const page = await makeClient().conversations.messages(5, { page: 3 });

  assert.deepEqual(page.records, [{ id: 11, body: "Hi" }]);
  singleRequest(mock, "GET", "/conversations/5/messages?page=3");
});

test("RES-120 conversations.messages rejects null id before I/O", async (t) => {
  const mock = createMockHttp(t);

  await assert.rejects(
    () => makeClient().conversations.messages(null),
    (error) => (error instanceof TypeError || error instanceof RangeError) && error.message === "id is required",
  );
  assert.equal(mock.requests.length, 0);
});

test("RES-121 conversations.reply posts message and unwraps message envelope [op:conversations.reply]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/conversations/5/messages", {
    status: 201,
    body: { message: { id: 12, body: "Hello" } },
  });

  const message = await makeClient().conversations.reply(5, { body: "Hello" });

  assert.deepEqual(message, { id: 12, body: "Hello" });
  const request = singleRequest(mock, "POST", "/conversations/5/messages");
  assert.deepEqual(request.json(), { body: "Hello" });
});

test("RES-122 conversations.reply rejects blank id before I/O", async (t) => {
  const mock = createMockHttp(t);

  await assert.rejects(
    () => makeClient().conversations.reply("", { body: "Hello" }),
    (error) => (error instanceof TypeError || error instanceof RangeError) && error.message === "id is required",
  );
  assert.equal(mock.requests.length, 0);
});

test("RES-123 conversations.reply sends one named field object as message body", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/conversations/5/messages", {
    status: 201,
    body: { message: { id: 12 } },
  });

  const message = await makeClient().conversations.reply(5, {
    message_type: "note",
    body: "x",
  });

  assert.deepEqual(message, { id: 12 });
  const request = singleRequest(mock, "POST", "/conversations/5/messages");
  assert.equal(request.text(), '{"message_type":"note","body":"x"}');
});

test("RES-124 conversations.reply sends map attributes as message body", async (t) => {
  // Node adaptation: Ruby symbol-keyed and string-keyed maps are both plain objects with wire keys.
  const mock = createMockHttp(t);
  mock.on("POST", "/conversations/5/messages", {
    status: 201,
    body: { message: { id: 12 } },
  });
  const attrs = { message_type: "note", body: "x" };

  const message = await makeClient().conversations.reply(5, { ...attrs });

  assert.deepEqual(message, { id: 12 });
  const request = singleRequest(mock, "POST", "/conversations/5/messages");
  assert.deepEqual(request.json(), { message_type: "note", body: "x" });
});

test("RES-125 conversations.reply sends string-keyed map attributes as message body", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/conversations/5/messages", {
    status: 201,
    body: { message: { id: 12 } },
  });

  const message = await makeClient().conversations.reply(5, {
    "message_type": "note",
    "body": "x",
  });

  assert.deepEqual(message, { id: 12 });
  const request = singleRequest(mock, "POST", "/conversations/5/messages");
  assert.equal(request.text(), '{"message_type":"note","body":"x"}');
});

test("RES-126 conversations.assign patches assign endpoint and unwraps conversation envelope [op:conversations.assign]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("PATCH", "/conversations/5/assign", {
    status: 200,
    body: { conversation: { id: 5, assignee_id: 9 } },
  });

  const conversation = await makeClient().conversations.assign(5, {
    teammate_id: 9,
  });

  assert.deepEqual(conversation, { id: 5, assignee_id: 9 });
  const request = singleRequest(mock, "PATCH", "/conversations/5/assign");
  assert.deepEqual(request.json(), { teammate_id: 9 });
});

test("RES-127 conversations.assign merges named fields into assign body", async (t) => {
  // Node adaptation: caller composes one object with object spread instead of positional map plus keywords.
  const mock = createMockHttp(t);
  mock.on("PATCH", "/conversations/5/assign", {
    status: 200,
    body: { conversation: { id: 5, assignee_id: 3 } },
  });

  const conversation = await makeClient().conversations.assign(5, {
    ...{ teammate_id: 9 },
    assignee_id: 3,
  });

  assert.deepEqual(conversation, { id: 5, assignee_id: 3 });
  const request = singleRequest(mock, "PATCH", "/conversations/5/assign");
  assert.equal(request.text(), '{"teammate_id":9,"assignee_id":3}');
});

test("RES-128 conversations.unassign patches assign with null assignee_id overriding caller value [op:conversations.unassign]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("PATCH", "/conversations/5/assign", {
    status: 200,
    body: { conversation: { id: 5, assignee_id: null } },
  });
  const attrs = { teammate_id: 9, assignee_id: 3 };

  const conversation = await makeClient().conversations.unassign(5, attrs);

  assert.deepEqual(conversation, { id: 5, assignee_id: null });
  assert.deepEqual(attrs, { teammate_id: 9, assignee_id: 3 });
  const request = singleRequest(mock, "PATCH", "/conversations/5/assign");
  assert.equal(request.text(), '{"teammate_id":9,"assignee_id":null}');
});

test("RES-129 conversations.prioritize patches priority endpoint and unwraps conversation envelope [op:conversations.prioritize]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("PATCH", "/conversations/5/priority", {
    status: 200,
    body: { conversation: { id: 5, priority: "high" } },
  });

  const conversation = await makeClient().conversations.prioritize(5, {
    priority: "high",
  });

  assert.deepEqual(conversation, { id: 5, priority: "high" });
  const request = singleRequest(mock, "PATCH", "/conversations/5/priority");
  assert.deepEqual(request.json(), { priority: "high" });
});

test("RES-130 conversations.counts fetches counts and unwraps conversation_count envelope [op:conversations.counts]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/conversations/count", {
    status: 200,
    body: { conversation_count: { open: 4, closed: 2 } },
  });

  const counts = await makeClient().conversations.counts();

  assert.deepEqual(counts, { open: 4, closed: 2 });
  singleRequest(mock, "GET", "/conversations/count");
});

test("RES-131 conversations.teamCounts fetches team counts and unwraps conversation_count envelope [op:conversations.team_counts]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/conversations/count/teams", {
    status: 200,
    body: { conversation_count: { Support: 3 } },
  });

  const counts = await makeClient().conversations.teamCounts();

  assert.deepEqual(counts, { Support: 3 });
  singleRequest(mock, "GET", "/conversations/count/teams");
});

test("RES-132 conversations.teammateCounts fetches teammate counts and unwraps conversation_count envelope [op:conversations.teammate_counts]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/conversations/count/teammates", {
    status: 200,
    body: { conversation_count: { Ada: 5 } },
  });

  const counts = await makeClient().conversations.teammateCounts();

  assert.deepEqual(counts, { Ada: 5 });
  singleRequest(mock, "GET", "/conversations/count/teammates");
});

test("RES-133 conversations.tag posts tags and unwraps conversation envelope [op:conversations.tag]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/conversations/5/tags", {
    status: 200,
    body: {
      conversation: { id: 5, tags: [{ id: 1, name: "billing" }] },
    },
  });

  const conversation = await makeClient().conversations.tag(5, {
    tags: ["billing"],
  });

  assert.deepEqual(conversation, {
    id: 5,
    tags: [{ id: 1, name: "billing" }],
  });
  const request = singleRequest(mock, "POST", "/conversations/5/tags");
  assert.deepEqual(request.json(), { tags: ["billing"] });
});

test("RES-134 conversations.untag deletes tags with JSON body and unwraps conversation envelope [op:conversations.untag]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("DELETE", "/conversations/5/tags", {
    status: 200,
    body: { conversation: { id: 5, tags: [] } },
  });

  const conversation = await makeClient().conversations.untag(5, {
    message_id: 1,
    tag_id: 2,
  });

  assert.deepEqual(conversation, { id: 5, tags: [] });
  const request = singleRequest(mock, "DELETE", "/conversations/5/tags");
  assert.equal(request.headers["content-type"], "application/json");
  assert.equal(request.text(), '{"message_id":1,"tag_id":2}');
});

test("RES-343 conversations.convertToTicket posts conversion attributes and unwraps the 201 ticket envelope [op:conversations.convert_to_ticket]", async (t) => {
  const mock = createMockHttp(t);
  const ticket = {
    id: 7,
    number: 42,
    kind: "customer",
    title: "Charged twice",
    conversation_id: 42,
    team_assigned_id: null,
    teammate_assigned_id: null,
  };
  const payload = {
    ticket_type_id: 9,
    title: "Charged twice",
    skip_notifications: false,
    teammate_id: 5,
  };
  mock.on("POST", "/conversations/42/convert", {
    status: 201,
    body: { ticket },
  });

  const result = await makeClient().conversations.convertToTicket(42, payload);

  assert.deepEqual(result, ticket);
  const request = singleRequest(mock, "POST", "/conversations/42/convert");
  assert.equal(request.headers.authorization, "Bearer tok");
  assert.equal(request.headers["content-type"], "application/json");
  assert.equal(request.text(), JSON.stringify(payload));
});

test("RES-344 conversations.convertToTicket keeps the existing ticket in a duplicate conversion's 409 error", async (t) => {
  const mock = createMockHttp(t);
  const ticket = {
    id: 7,
    number: 42,
    kind: "customer",
    title: "Charged twice",
    conversation_id: 42,
    team_assigned_id: null,
    teammate_assigned_id: null,
  };
  const payload = { ticket_type_id: 9 };
  mock.on("POST", "/conversations/42/convert", [
    { status: 201, body: { ticket } },
    { status: 409, body: { ticket } },
  ]);
  const client = makeClient();

  const first = await client.conversations.convertToTicket(42, payload);

  assert.deepEqual(first, ticket);
  await assert.rejects(
    () => client.conversations.convertToTicket(42, payload),
    (error) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.constructor, ApiError);
      assert.equal(error.status, 409);
      assert.equal(error.message, "HTTP 409");
      assert.equal(typeof error.body, "string");
      assert.deepEqual(JSON.parse(error.body), { ticket });
      return true;
    },
  );
  assert.equal(mock.requests.length, 2);
  assert.equal(mock.unexpected.length, 0);
  assert.deepEqual(
    mock.requests.map((request) => [request.method, request.path, request.text()]),
    [
      ["POST", "/conversations/42/convert", '{"ticket_type_id":9}'],
      ["POST", "/conversations/42/convert", '{"ticket_type_id":9}'],
    ],
  );
  assert.ok(
    mock.requests.every(
      (request) =>
        request.headers.authorization === "Bearer tok" &&
        request.headers["content-type"] === "application/json",
    ),
  );
});

test("conversation conversion rejects invalid conversation ids and non-object attributes before I/O", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();
  for (const [invalid, ErrorClass, message] of [
    [null, TypeError, "conversation_id is required"],
    [undefined, TypeError, "conversation_id is required"],
    ["", RangeError, "conversation_id is required"],
    [" ", RangeError, "conversation_id is required"],
    [".", RangeError, "conversation_id is invalid"],
    ["..", RangeError, "conversation_id is invalid"],
  ]) {
    await assert.rejects(
      () => client.conversations.convertToTicket(invalid, { ticket_type_id: 9 }),
      (error) => {
        assert.ok(error instanceof ErrorClass);
        assert.equal(error.message, message);
        return true;
      },
    );
  }
  await assert.rejects(
    () => client.conversations.convertToTicket(42, "bad"),
    (error) => {
      assert.ok(error instanceof TypeError);
      assert.equal(error.message, "attributes must be an object");
      return true;
    },
  );
  assert.equal(mock.requests.length, 0);
  assert.equal(mock.unexpected.length, 0);
});

test("conversation conversion maps validation and scope denial with retries enabled", async (t) => {
  const mock = createMockHttp(t);
  const pauses = [];
  const client = new GistClient({
    accessToken: "tok",
    maxRetries: 2,
    pause: (seconds) => pauses.push(seconds),
  });
  const validationError = {
    code: "not_valid",
    field: "ticket_type_id",
    value: null,
    message: "Enter a ticket type.",
  };
  mock.on("POST", "/conversations/42/convert", [
    { status: 422, body: { errors: [validationError] } },
    {
      status: 403,
      body: { errors: [{ code: "action_forbidden", message: "Forbidden" }] },
    },
  ]);

  await assert.rejects(
    () =>
      client.conversations.convertToTicket(42, {
        ticket_type_id: "",
      }),
    (error) => {
      assert.ok(error instanceof UnprocessableEntityError);
      assert.equal(error.status, 422);
      assert.equal(error.code, "not_valid");
      assert.equal(error.message, "Enter a ticket type.");
      assert.deepEqual(error.errors, [validationError]);
      return true;
    },
  );
  await assert.rejects(
    () =>
      client.conversations.convertToTicket(42, {
        ticket_type_id: 9,
        title: "Denied",
      }),
    (error) => {
      assert.ok(error instanceof PermissionError);
      assert.equal(error.status, 403);
      assert.equal(error.code, "action_forbidden");
      assert.equal(error.message, "Forbidden");
      return true;
    },
  );
  assert.equal(mock.requests.length, 2);
  assert.deepEqual(
    mock.requests.map((request) => [request.method, request.path]),
    [
      ["POST", "/conversations/42/convert"],
      ["POST", "/conversations/42/convert"],
    ],
  );
  assert.deepEqual(pauses, []);
  assert.equal(mock.unexpected.length, 0);
});

test("conversation conversion does not retry after a lost response or 503 with retries enabled", async (t) => {
  const mock = createMockHttp(t);
  const timeout = Object.assign(new Error("timed out"), { code: "ETIMEDOUT" });
  const pauses = [];
  const client = new GistClient({
    accessToken: "tok",
    maxRetries: 2,
    pause: (seconds) => pauses.push(seconds),
  });
  mock.on("POST", "/conversations/42/convert", () => ({
    fail: timeout,
    phase: "request",
  }));

  await assert.rejects(
    () => client.conversations.convertToTicket(42, { ticket_type_id: 9 }),
    (error) => {
      assert.ok(error instanceof ConnectionError);
      assert.equal(error.cause, timeout);
      assert.equal(error.message, "read timeout: timed out");
      return true;
    },
  );
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.requests[0].method, "POST");
  assert.equal(mock.requests[0].path, "/conversations/42/convert");
  assert.equal(mock.requests[0].text(), '{"ticket_type_id":9}');
  assert.deepEqual(pauses, []);
  assert.equal(mock.unexpected.length, 0);

  mock.restore();
  const unavailable = createMockHttp(t);
  const secondClient = new GistClient({
    accessToken: "tok",
    maxRetries: 2,
    pause: (seconds) => pauses.push(seconds),
  });
  unavailable.on("POST", "/conversations/43/convert", {
    status: 503,
    body: { status: "error", errors: "Unavailable" },
  });

  await assert.rejects(
    () => secondClient.conversations.convertToTicket(43, { ticket_type_id: 9 }),
    (error) => {
      assert.ok(error instanceof ServerError);
      assert.equal(error.status, 503);
      assert.equal(error.message, "Unavailable");
      return true;
    },
  );
  assert.equal(unavailable.requests.length, 1);
  assert.equal(unavailable.requests[0].method, "POST");
  assert.equal(unavailable.requests[0].path, "/conversations/43/convert");
  assert.deepEqual(pauses, []);
  assert.equal(unavailable.unexpected.length, 0);
});

test("a non-serializable search cannot become an unfiltered request", async (t) => {
  const mock = createMockHttp(t);
  await assert.rejects(makeClient().conversations.search(() => 1), TypeError);
  assert.equal(mock.requests.length, 0);
});
