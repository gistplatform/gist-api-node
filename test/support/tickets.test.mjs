import assert from "node:assert/strict";
import test from "node:test";
import {
  AuthenticationError,
  BadRequestError,
  ConnectionError,
  GistClient,
  NotFoundError,
  Page,
  PermissionError,
  ServerError,
  UnprocessableEntityError,
} from "@gistplatform/gist-api";
import { createMockHttp } from "../helpers/mock-http.mjs";

function makeClient() {
  return new GistClient({ accessToken: "tok" });
}

async function rejectsWith(factory, ErrorClass, message) {
  await assert.rejects(factory, (error) => {
    assert.ok(error instanceof ErrorClass);
    assert.equal(error.message, message);
    return true;
  });
}

const ticketType = {
  id: 7,
  name: "Refund request",
  description: "Customer refunds",
  icon: "refund",
  kind: "customer",
  states: [
    {
      id: 3,
      category: "submitted",
      team_label: "New",
      customer_label: "Received",
      archived: false,
    },
  ],
  fields: [
    {
      id: 11,
      name: "Order",
      format: "text",
      options: [],
      required_for_team: false,
      required_for_customer: false,
      required_to_close: false,
      visible_to_customer: true,
      description: null,
      condition: null,
    },
  ],
};

const state = {
  id: 3,
  category: "submitted",
  team_label: "New",
  customer_label: "Received",
  archived: false,
};

const archivedState = {
  id: 4,
  category: "resolved",
  team_label: "Done",
  customer_label: "Finished",
  archived: true,
};

const note = {
  id: 21,
  ticket_id: 7,
  message_type: "note",
  is_inbound: false,
  created_at: 1735000200,
  updated_at: 1735000200,
  channel: "api",
  author: { type: "teammate", id: 5, email: "ada@example.com" },
  body: "Stock checked",
};

const ticket = {
  id: 7,
  number: 42,
  kind: "internal",
  title: "Refund escalation",
  description: null,
  ticket_type: { id: 9, name: "Refund request", icon: "refund" },
  ticket_state: {
    id: 3,
    category: "submitted",
    team_label: "New",
    customer_label: "Received",
  },
  fields: [],
  contact: null,
  company_id: null,
  team_assigned_id: null,
  teammate_assigned_id: null,
  open: true,
  state: "open",
  snoozed_until: null,
  conversation_id: null,
  linked_conversation_id: 42,
  shared: false,
  created_by: { id: 5, name: "Ada" },
  created_at: 1735000000,
  updated_at: 1735000100,
  state_changed_at: 1735000000,
  first_resolved_at: null,
  last_resolved_at: null,
  url: "https://api.getgist.com/tickets/7",
};

test("RES-329 ticket_types.list requests active ticket types and returns a single-page Page [op:ticket_types.list]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/ticket_types", {
    status: 200,
    body: { ticket_types: [ticketType] },
  });

  const list = await makeClient().ticketTypes.list();

  assert.ok(list instanceof Page);
  assert.deepEqual(list.records, [ticketType]);
  assert.deepEqual(list.pages, {});
  assert.equal(list.hasNextPage(), false);
  assert.equal(await list.nextPage(), null);
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "GET");
  assert.equal(request.path, "/ticket_types");
  assert.equal(request.headers.authorization, "Bearer tok");
  assert.equal("content-type" in request.headers, false);
  assert.equal(mock.unexpected.length, 0);
});

test("RES-330 ticket_types.list selects archived ticket types only with archived true", async (t) => {
  const mock = createMockHttp(t);
  const archivedType = { ...ticketType, id: 8, name: "Old refunds" };
  mock.on("GET", "/ticket_types", {
    status: 200,
    body: { ticket_types: [ticketType] },
  });
  mock.on("GET", "/ticket_types?archived=true", {
    status: 200,
    body: { ticket_types: [archivedType] },
  });
  const client = makeClient();

  const active = await client.ticketTypes.list();
  const archived = await client.ticketTypes.list({ archived: true });

  assert.ok(active instanceof Page);
  assert.deepEqual(active.records, [ticketType]);
  assert.deepEqual(active.pages, {});
  assert.equal(active.hasNextPage(), false);
  assert.deepEqual(archived.records, [archivedType]);
  assert.deepEqual(archived.pages, {});
  assert.equal(archived.hasNextPage(), false);
  assert.equal(mock.requests.length, 2);
  assert.deepEqual(
    mock.requests.map((request) => [request.method, request.path]),
    [
      ["GET", "/ticket_types"],
      ["GET", "/ticket_types?archived=true"],
    ],
  );
  assert.ok(mock.requests.every((request) => request.headers.authorization === "Bearer tok"));
  assert.ok(mock.requests.every((request) => !("content-type" in request.headers)));
  assert.equal(mock.unexpected.length, 0);
});

test("RES-331 ticket_types.find fetches a ticket type and unwraps the ticket_type envelope [op:ticket_types.find]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/ticket_types/7", {
    status: 200,
    body: { ticket_type: ticketType, extra: "ignored" },
  });

  const result = await makeClient().ticketTypes.find(7);

  assert.deepEqual(result, ticketType);
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "GET");
  assert.equal(request.path, "/ticket_types/7");
  assert.equal(request.headers.authorization, "Bearer tok");
  assert.equal("content-type" in request.headers, false);
  assert.equal(mock.unexpected.length, 0);
});

test("RES-332 ticket_types.find finds archived ticket types only with archived true and returns 404 by default", async (t) => {
  const mock = createMockHttp(t);
  const archivedType = { ...ticketType, id: 7, name: "Old refunds" };
  const errorBody = {
    errors: [
      {
        code: "not_found",
        field: "id",
        value: "7",
        message: "Couldn't find Ticket type",
      },
    ],
  };
  mock.on("GET", "/ticket_types/7", { status: 404, body: errorBody });
  mock.on("GET", "/ticket_types/7?archived=true", {
    status: 200,
    body: { ticket_type: archivedType },
  });
  const client = makeClient();

  await assert.rejects(
    () => client.ticketTypes.find(7),
    (error) => {
      assert.ok(error instanceof NotFoundError);
      assert.equal(error.status, 404);
      assert.equal(error.code, "not_found");
      assert.equal(error.message, "Couldn't find Ticket type");
      assert.deepEqual(error.errors, errorBody.errors);
      return true;
    },
  );
  assert.deepEqual(await client.ticketTypes.find(7, { archived: true }), archivedType);
  assert.equal(mock.requests.length, 2);
  assert.deepEqual(
    mock.requests.map((request) => [request.method, request.path]),
    [
      ["GET", "/ticket_types/7"],
      ["GET", "/ticket_types/7?archived=true"],
    ],
  );
  assert.ok(mock.requests.every((request) => request.headers.authorization === "Bearer tok"));
  assert.ok(mock.requests.every((request) => !("content-type" in request.headers)));
  assert.equal(mock.unexpected.length, 0);
});

test("RES-333 ticket_states.list requests ticket states and returns a single-page Page [op:ticket_states.list]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/ticket_states", {
    status: 200,
    body: { ticket_states: [state] },
  });

  const list = await makeClient().ticketStates.list();

  assert.ok(list instanceof Page);
  assert.deepEqual(list.records, [state]);
  assert.deepEqual(list.pages, {});
  assert.equal(list.hasNextPage(), false);
  assert.equal(await list.nextPage(), null);
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "GET");
  assert.equal(request.path, "/ticket_states");
  assert.equal(request.headers.authorization, "Bearer tok");
  assert.equal("content-type" in request.headers, false);
  assert.equal(mock.unexpected.length, 0);
});

test("RES-334 ticket_states.list includes archived ticket states and never exposes a next page", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/ticket_states", {
    status: 200,
    body: { ticket_states: [state, archivedState] },
  });

  const list = await makeClient().ticketStates.list();

  assert.ok(list instanceof Page);
  assert.deepEqual(list.records, [state, archivedState]);
  assert.equal(list.records[1].archived, true);
  assert.deepEqual(list.pages, {});
  assert.equal(list.hasNextPage(), false);
  assert.equal(await list.nextPage(), null);
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.requests[0].method, "GET");
  assert.equal(mock.requests[0].path, "/ticket_states");
  assert.equal(mock.unexpected.length, 0);
});

test("RES-335 tickets.list filters by kind and returns a tickets Page [op:tickets.list]", async (t) => {
  const mock = createMockHttp(t);
  const url =
    "https://api.getgist.com/tickets?kind=internal&page=2&per_page=50&order_by=updated_at&order=desc";
  const page = { first: url, last: url };
  mock.on(
    "GET",
    "/tickets?kind=internal&page=2&per_page=50&order_by=updated_at&order=desc",
    {
      status: 200,
      body: { tickets: [ticket], pages: page },
    },
  );

  const list = await makeClient().tickets.list({
    kind: "internal",
    page: 2,
    per_page: 50,
    order_by: "updated_at",
    order: "desc",
  });

  assert.ok(list instanceof Page);
  assert.deepEqual(list.records, [ticket]);
  assert.deepEqual(list.pages, page);
  assert.equal(list.hasNextPage(), false);
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "GET");
  assert.equal(
    request.path,
    "/tickets?kind=internal&page=2&per_page=50&order_by=updated_at&order=desc",
  );
  assert.equal(request.headers.authorization, "Bearer tok");
  assert.equal("content-type" in request.headers, false);
  assert.equal(mock.unexpected.length, 0);
});

test("RES-336 tickets.list treats an empty tickets object as empty and preserves the ascending cursor suffix when following the next link", async (t) => {
  const mock = createMockHttp(t);
  const cursor =
    "WyJ1cGRhdGVkX2F0IiwiYXNjIiwxNzM1MDAwMDAwMDAwMDAwLDdd.1735000001000000";
  const nextCursor =
    "WyJ1cGRhdGVkX2F0IiwiYXNjIiwxNzM1MDAwMDAwMDAwMDAwLDhd.1735000001000000";
  const emptyPath = "/tickets?kind=customer";
  const cursorPath =
    `/tickets?kind=internal&order_by=updated_at&order=asc&starting_after=${cursor}`;
  const nextPath =
    `/tickets?kind=internal&order_by=updated_at&order=asc&starting_after=${nextCursor}`;
  const nextUrl = `https://api.getgist.com${nextPath}`;
  mock.on("GET", emptyPath, {
    status: 200,
    body: { tickets: {} },
  });
  mock.on("GET", cursorPath, {
    status: 200,
    body: {
      tickets: [ticket],
      pages: { next: nextUrl, starting_after: nextCursor },
    },
  });
  mock.on("GET", nextPath, {
    status: 200,
    body: { tickets: {} },
  });
  const client = makeClient();

  const empty = await client.tickets.list({ kind: "customer" });
  const cursorPage = await client.tickets.list({
    kind: "internal",
    order_by: "updated_at",
    order: "asc",
    starting_after: cursor,
  });

  assert.ok(empty instanceof Page);
  assert.deepEqual(empty.records, []);
  assert.equal(empty.length, 0);
  assert.deepEqual(empty.pages, {});
  assert.equal(empty.hasNextPage(), false);
  assert.equal(await empty.nextPage(), null);
  assert.ok(cursorPage instanceof Page);
  assert.deepEqual(cursorPage.records, [ticket]);
  assert.deepEqual(cursorPage.pages, { next: nextUrl, starting_after: nextCursor });
  assert.equal(cursorPage.hasNextPage(), true);
  assert.equal(mock.requests.length, 2);
  assert.deepEqual(
    mock.requests.map((request) => [request.method, request.path]),
    [
      ["GET", emptyPath],
      ["GET", cursorPath],
    ],
  );

  const lastPage = await cursorPage.nextPage();

  assert.ok(lastPage instanceof Page);
  assert.deepEqual(lastPage.records, []);
  assert.deepEqual(lastPage.pages, {});
  assert.equal(lastPage.hasNextPage(), false);
  assert.equal(await lastPage.nextPage(), null);
  assert.equal(mock.requests.length, 3);
  assert.deepEqual(
    mock.requests.map((request) => [request.method, request.path]),
    [
      ["GET", emptyPath],
      ["GET", cursorPath],
      ["GET", nextPath],
    ],
  );
  assert.ok(mock.requests.every((request) => request.headers.authorization === "Bearer tok"));
  assert.ok(mock.requests.every((request) => !("content-type" in request.headers)));
  assert.equal(mock.unexpected.length, 0);
});

test("RES-337 tickets.find fetches a ticket and unwraps the ticket envelope [op:tickets.find]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/tickets/7", {
    status: 200,
    body: { ticket, extra: "ignored" },
  });

  const result = await makeClient().tickets.find(7);

  assert.deepEqual(result, ticket);
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "GET");
  assert.equal(request.path, "/tickets/7");
  assert.equal(request.headers.authorization, "Bearer tok");
  assert.equal("content-type" in request.headers, false);
  assert.equal(mock.unexpected.length, 0);
});

test("RES-338 tickets.find raises NotFoundError when the workspace or ticket is unavailable", async (t) => {
  const mock = createMockHttp(t);
  const errorBody = {
    errors: [
      {
        code: "not_found",
        field: "id",
        value: "7",
        message: "Couldn't find Ticket",
      },
    ],
  };
  mock.on("GET", "/tickets/7", { status: 404, body: errorBody });

  await assert.rejects(
    () => makeClient().tickets.find(7),
    (error) => {
      assert.ok(error instanceof NotFoundError);
      assert.equal(error.status, 404);
      assert.equal(error.code, "not_found");
      assert.equal(error.message, "Couldn't find Ticket");
      assert.deepEqual(error.errors, errorBody.errors);
      return true;
    },
  );
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.requests[0].method, "GET");
  assert.equal(mock.requests[0].path, "/tickets/7");
  assert.equal(mock.unexpected.length, 0);
});

test("RES-339 tickets.search posts nested filter_query with time filters and returns a tickets Page [op:tickets.search]", async (t) => {
  const mock = createMockHttp(t);
  const readonlyClient = new GistClient({ accessToken: "sk-gist-read-only" });
  const filter = [
    {
      criteria: [
        { key: "kind", operator: "=", value: "internal" },
        { key: "title", operator: "~", value: "refund" },
      ],
    },
    {
      criteria: [
        { key: "ticket_state_id", operator: "IN", value: [3, 5] },
      ],
    },
  ];
  const path =
    "/tickets/search?page=2&per_page=10&order_by=created_at&order=asc" +
    "&created_since=1735000000&updated_since=1735000100";
  const page = { first: `https://api.getgist.com${path}`, last: `https://api.getgist.com${path}` };
  const payload = JSON.stringify({ filter_query: filter });
  mock.on("POST", path, {
    status: 200,
    body: { tickets: [ticket], pages: page },
  });

  const list = await readonlyClient.tickets.search(filter, {
    page: 2,
    per_page: 10,
    order_by: "created_at",
    order: "asc",
    created_since: 1735000000,
    updated_since: 1735000100,
  });

  assert.ok(list instanceof Page);
  assert.deepEqual(list.records, [ticket]);
  assert.equal(list.length, 1);
  assert.deepEqual(list.pages, page);
  assert.equal(list.hasNextPage(), false);
  assert.equal(await list.nextPage(), null);
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.unexpected.length, 0);
  const request = mock.requests[0];
  assert.equal(request.method, "POST");
  assert.equal(request.path, path);
  assert.equal(request.headers.authorization, "Bearer sk-gist-read-only");
  assert.equal(request.headers["content-type"], "application/json");
  assert.equal(request.text(), payload);
});

test("RES-340 tickets.search re-POSTs the same original body across cursor pages and stops at an empty tickets object", async (t) => {
  const mock = createMockHttp(t);
  const readonlyClient = new GistClient({ accessToken: "sk-gist-read-only" });
  const filter = [
    {
      criteria: [
        { key: "title", operator: "~", value: "refund" },
      ],
    },
    {
      criteria: [
        { key: "ticket_state_id", operator: "IN", value: [3, 5] },
      ],
    },
  ];
  const payload = JSON.stringify({ filter_query: filter });
  const otherTicket = { ...ticket, id: 8, number: 43, title: "Billing" };
  const cursor =
    "WyJ1cGRhdGVkX2F0IiwiYXNjIiwxNzM1MDAwMDAwMDAwMDAwLDdd.1735000001000000";
  const nextCursor =
    "WyJ1cGRhdGVkX2F0IiwiYXNjIiwxNzM1MDAwMDAwMDAwMDAwLDhd.1735000001000000";
  const basePath =
    "/tickets/search?order_by=updated_at&order=asc&per_page=2" +
    "&created_since=1735000000&updated_since=1735000100";
  const nextPath = `${basePath}&starting_after=${cursor}`;
  const lastPath = `${basePath}&starting_after=${nextCursor}`;
  const nextUrl = `https://api.getgist.com${nextPath}`;
  const lastUrl = `https://api.getgist.com${lastPath}`;
  mock.on("POST", "/tickets/search", {
    status: 200,
    body: { tickets: {} },
  });
  mock.on("POST", basePath, {
    status: 200,
    body: {
      tickets: [ticket],
      pages: { next: nextUrl, starting_after: cursor },
    },
  });
  mock.on("POST", nextPath, {
    status: 200,
    body: {
      tickets: [otherTicket],
      pages: { next: lastUrl, starting_after: nextCursor },
    },
  });
  mock.on("POST", lastPath, {
    status: 200,
    body: { tickets: {} },
  });

  const empty = await readonlyClient.tickets.search();
  const firstPage = await readonlyClient.tickets.search(filter, {
    order_by: "updated_at",
    order: "asc",
    per_page: 2,
    created_since: 1735000000,
    updated_since: 1735000100,
  });

  assert.ok(empty instanceof Page);
  assert.equal(empty.length, 0);
  assert.deepEqual(empty.records, []);
  assert.deepEqual(empty.pages, {});
  assert.equal(empty.hasNextPage(), false);
  assert.equal(await empty.nextPage(), null);
  assert.ok(firstPage instanceof Page);
  assert.deepEqual(firstPage.records, [ticket]);
  assert.deepEqual(firstPage.pages, { next: nextUrl, starting_after: cursor });
  assert.equal(firstPage.hasNextPage(), true);
  assert.equal(mock.requests.length, 2);
  assert.deepEqual(
    mock.requests.map((request) => request.path),
    ["/tickets/search", basePath],
  );

  filter[0].criteria[0].value = "tampered";
  filter[1].criteria[0].value.push(99);
  const secondPage = await firstPage.nextPage();

  assert.ok(secondPage instanceof Page);
  assert.deepEqual(secondPage.records, [otherTicket]);
  assert.deepEqual(secondPage.pages, { next: lastUrl, starting_after: nextCursor });
  assert.equal(secondPage.hasNextPage(), true);
  assert.equal(mock.requests.length, 3);
  assert.equal(mock.requests[2].method, "POST");
  assert.equal(mock.requests[2].path, nextPath);
  assert.equal(mock.requests[2].text(), payload);

  const thirdPage = await secondPage.nextPage();

  assert.ok(thirdPage instanceof Page);
  assert.deepEqual(thirdPage.records, []);
  assert.deepEqual(thirdPage.pages, {});
  assert.equal(thirdPage.hasNextPage(), false);
  assert.equal(await thirdPage.nextPage(), null);
  assert.equal(mock.requests.length, 4);
  assert.equal(mock.requests[3].method, "POST");
  assert.equal(mock.requests[3].path, lastPath);
  assert.equal(mock.requests[3].text(), payload);
  assert.deepEqual(
    mock.requests.map((request) => request.text()),
    ['{"filter_query":[]}', payload, payload, payload],
  );
  assert.ok(mock.requests.every((request) => request.method === "POST"));
  assert.ok(
    mock.requests.every(
      (request) => request.headers.authorization === "Bearer sk-gist-read-only",
    ),
  );
  assert.ok(
    mock.requests.every(
      (request) => request.headers["content-type"] === "application/json",
    ),
  );
  assert.equal(mock.unexpected.length, 0);
});

test("ticket search auto-paging stops when pages.next repeats", async (t) => {
  const mock = createMockHttp(t);
  const filter = [
    { criteria: [{ key: "kind", operator: "=", value: "internal" }] },
  ];
  const payload = JSON.stringify({ filter_query: filter });
  const otherTicket = { ...ticket, id: 8, number: 43, title: "Billing" };
  const firstPath = "/tickets/search?per_page=1";
  const nextPath = "/tickets/search?per_page=1&starting_after=repeat";
  const nextUrl = `https://api.getgist.com${nextPath}`;
  mock.on("POST", firstPath, {
    status: 200,
    body: { tickets: [ticket], pages: { next: nextUrl } },
  });
  mock.on("POST", nextPath, {
    status: 200,
    body: { tickets: [otherTicket], pages: { next: nextUrl } },
  });
  const page = await makeClient().tickets.search(filter, { per_page: 1 });

  assert.equal(mock.requests.length, 1);
  const iterator = page.autoPagingIter();
  assert.equal(mock.requests.length, 1);
  const records = [];
  for await (const record of iterator) {
    records.push(record);
  }

  assert.deepEqual(records, [ticket, otherTicket]);
  assert.equal(mock.requests.length, 2);
  assert.deepEqual(
    mock.requests.map((request) => [request.method, request.path, request.text()]),
    [
      ["POST", firstPath, payload],
      ["POST", nextPath, payload],
    ],
  );
  assert.ok(mock.unexpected.length === 0);
});

test("ticket search does not retry a 503 even with retries enabled", async (t) => {
  const mock = createMockHttp(t);
  const pauses = [];
  const retryingClient = new GistClient({
    accessToken: "sk-gist-read-only",
    maxRetries: 2,
    pause: (seconds) => pauses.push(seconds),
  });
  const path = "/tickets/search?page=1";
  mock.on("POST", path, {
    status: 503,
    body: { status: "error", errors: "Unavailable" },
  });

  await assert.rejects(
    () => retryingClient.tickets.search([], { page: 1 }),
    (error) => {
      assert.ok(error instanceof ServerError);
      assert.equal(error.status, 503);
      assert.equal(error.message, "Unavailable");
      return true;
    },
  );
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.requests[0].method, "POST");
  assert.equal(mock.requests[0].path, path);
  assert.equal(mock.requests[0].text(), '{"filter_query":[]}');
  assert.equal(pauses.length, 0);
  assert.equal(mock.unexpected.length, 0);
});

test("ticket search raises mapped errors for invalid input, credentials, scope and unavailable workspaces", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();
  const cases = [
    {
      path: "/tickets/search?page=1",
      body: { filter_query: "bad" },
      status: 400,
      response: {
        errors: [
          {
            code: "invalid_parameters",
            message: "filter_query must be an array of blocks with criteria",
          },
        ],
      },
      expected: {
        error: BadRequestError,
        status: 400,
        code: "invalid_parameters",
        message: "filter_query must be an array of blocks with criteria",
      },
      call: () => client.tickets.search("bad", { page: 1 }),
    },
    {
      path: "/tickets/search?page=0",
      body: { filter_query: [] },
      status: 400,
      response: {
        errors: [
          { code: "invalid_parameters", message: "Invalid ticket pagination" },
        ],
      },
      expected: {
        error: BadRequestError,
        status: 400,
        code: "invalid_parameters",
        message: "Invalid ticket pagination",
      },
      call: () => client.tickets.search([], { page: 0 }),
    },
    {
      path: "/tickets/search?order=desc",
      body: { filter_query: [] },
      status: 401,
      response: {
        errors: [
          {
            code: "authentication_failed",
            message: "Access token is missing in the request",
          },
        ],
      },
      expected: {
        error: AuthenticationError,
        status: 401,
        code: "authentication_failed",
        message: "Access token is missing in the request",
      },
      call: () => client.tickets.search([], { order: "desc" }),
    },
    {
      path: "/tickets/search?order=asc",
      body: { filter_query: [] },
      status: 403,
      response: {
        errors: [{ code: "action_forbidden", message: "Forbidden" }],
      },
      expected: {
        error: PermissionError,
        status: 403,
        code: "action_forbidden",
        message: "Forbidden",
      },
      call: () => client.tickets.search([], { order: "asc" }),
    },
    {
      path: "/tickets/search?per_page=1",
      body: { filter_query: [] },
      status: 404,
      response: {
        errors: [
          {
            code: "not_found",
            field: "id",
            value: null,
            message: "Couldn't find Ticket",
          },
        ],
      },
      expected: {
        error: NotFoundError,
        status: 404,
        code: "not_found",
        message: "Couldn't find Ticket",
      },
      call: () => client.tickets.search([], { per_page: 1 }),
    },
    {
      path: "/tickets/search?per_page=2",
      body: { filter_query: [] },
      status: 200,
      response: {
        errors: ["Something went wrong. Please try again later."],
      },
      expected: {
        error: UnprocessableEntityError,
        status: 200,
        code: null,
        message: "Something went wrong. Please try again later.",
      },
      call: () => client.tickets.search([], { per_page: 2 }),
    },
  ];
  for (const entry of cases) {
    mock.on("POST", entry.path, {
      status: entry.status,
      body: entry.response,
    });
  }

  for (const entry of cases) {
    await assert.rejects(entry.call, (error) => {
      assert.ok(error instanceof entry.expected.error);
      assert.equal(error.status, entry.expected.status);
      assert.equal(error.code, entry.expected.code);
      assert.equal(error.message, entry.expected.message);
      return true;
    });
  }
  assert.equal(mock.requests.length, cases.length);
  assert.ok(mock.requests.every((request) => request.method === "POST"));
  assert.deepEqual(
    mock.requests.map((request) => [request.path, request.text()]),
    cases.map((entry) => [entry.path, JSON.stringify(entry.body)]),
  );
  assert.equal(mock.unexpected.length, 0);
});

test("a non-serializable ticket search cannot become an unfiltered request", async (t) => {
  const mock = createMockHttp(t);
  await assert.rejects(() => makeClient().tickets.search(() => 1), TypeError);
  assert.equal(mock.requests.length, 0);
  assert.equal(mock.unexpected.length, 0);
});

test("ticket reads reject invalid ids before I/O", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();
  for (const [invalid, ErrorClass, message] of [
    [null, TypeError, "id is required"],
    [undefined, TypeError, "id is required"],
    ["", RangeError, "id is required"],
    [" ", RangeError, "id is required"],
    [".", RangeError, "id is invalid"],
    ["..", RangeError, "id is invalid"],
  ]) {
    await rejectsWith(() => client.ticketTypes.find(invalid), ErrorClass, message);
    await rejectsWith(
      () => client.ticketTypes.find(invalid, { archived: true }),
      ErrorClass,
      message,
    );
    await rejectsWith(() => client.tickets.find(invalid), ErrorClass, message);
  }
  assert.equal(mock.requests.length, 0);
  assert.equal(mock.unexpected.length, 0);
});

test("ticket reads raise mapped errors for invalid kind, missing credentials and missing scope", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/tickets?kind=other", {
    status: 400,
    body: {
      errors: [{ code: "invalid_parameters", message: "Invalid kind" }],
    },
  });
  mock.on("GET", "/ticket_states", {
    status: 401,
    body: {
      errors: [
        {
          code: "authentication_failed",
          message: "Access token is missing in the request",
        },
      ],
    },
  });
  mock.on("GET", "/ticket_types", { status: 403, body: "" });
  const client = new GistClient({ accessToken: "tok", maxRetries: 2 });

  await assert.rejects(
    () => client.tickets.list({ kind: "other" }),
    (error) => {
      assert.ok(error instanceof BadRequestError);
      assert.equal(error.status, 400);
      assert.equal(error.code, "invalid_parameters");
      assert.equal(error.message, "Invalid kind");
      return true;
    },
  );
  await assert.rejects(
    () => client.ticketStates.list(),
    (error) => {
      assert.ok(error instanceof AuthenticationError);
      assert.equal(error.status, 401);
      assert.equal(error.code, "authentication_failed");
      assert.equal(error.message, "Access token is missing in the request");
      return true;
    },
  );
  await assert.rejects(
    () => client.ticketTypes.list(),
    (error) => {
      assert.ok(error instanceof PermissionError);
      assert.equal(error.status, 403);
      assert.equal(error.message, "HTTP 403");
      return true;
    },
  );
  assert.equal(mock.requests.length, 3);
  assert.deepEqual(
    mock.requests.map((request) => request.path),
    ["/tickets?kind=other", "/ticket_states", "/ticket_types"],
  );
  assert.equal(mock.unexpected.length, 0);
});

test("ticket reads raise UnprocessableEntityError for HTTP 200 error bodies without expected markers", async (t) => {
  const mock = createMockHttp(t);
  const failure = {
    status: 200,
    body: { errors: ["Something went wrong"] },
  };
  mock.on("GET", "/ticket_types", failure);
  mock.on("GET", "/ticket_types/7", failure);
  mock.on("GET", "/ticket_states", failure);
  mock.on("GET", "/tickets", failure);
  mock.on("GET", "/tickets/7", failure);
  const client = makeClient();

  for (const call of [
    () => client.ticketTypes.list(),
    () => client.ticketTypes.find(7),
    () => client.ticketStates.list(),
    () => client.tickets.list(),
    () => client.tickets.find(7),
  ]) {
    await assert.rejects(call, (error) => {
      assert.ok(error instanceof UnprocessableEntityError);
      assert.equal(error.status, 200);
      assert.equal(error.message, "Something went wrong");
      return true;
    });
  }
  assert.equal(mock.requests.length, 5);
  assert.equal(mock.unexpected.length, 0);
});

test("RES-341 tickets.create posts a customer ticket with contact, message, actor and fields and unwraps the 201 ticket envelope [op:tickets.create]", async (t) => {
  const mock = createMockHttp(t);
  const customerTicket = {
    ...ticket,
    id: 7,
    kind: "customer",
    title: "Refund",
    description: "Charged twice",
    company_id: 12,
    team_assigned_id: null,
    linked_conversation_id: null,
  };
  const fields = { "14": "Size", "15": true };
  const payload = {
    ticket_type_id: 9,
    ticket_state_id: 3,
    company_id: 12,
    title: "Refund",
    description: "Charged twice",
    fields,
    skip_notifications: false,
    contact: { email: "ada@example.com" },
    message: { body: "I was charged twice", from: { type: "contact" } },
    teammate_id: 5,
  };
  mock.on("POST", "/tickets", {
    status: 201,
    body: { ticket: customerTicket },
  });

  const result = await makeClient().tickets.create(payload);

  assert.deepEqual(result, customerTicket);
  assert.deepEqual(fields, { "14": "Size", "15": true });
  assert.deepEqual(payload.fields, { "14": "Size", "15": true });
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.unexpected.length, 0);
  const request = mock.requests[0];
  assert.equal(request.method, "POST");
  assert.equal(request.path, "/tickets");
  assert.equal(request.headers.authorization, "Bearer tok");
  assert.equal(request.headers["content-type"], "application/json");
  assert.equal(request.text(), JSON.stringify(payload));
});

test("RES-342 tickets.create creates internal tickets with omitted and explicit null team and a customer message from a teammate", async (t) => {
  const mock = createMockHttp(t);
  const internalTicket = {
    ...ticket,
    id: 8,
    title: "Stock",
    team_assigned_id: 6,
    teammate_assigned_id: 5,
  };
  const nullTeamTicket = {
    ...internalTicket,
    id: 9,
    team_assigned_id: null,
  };
  const customerTicket = {
    ...ticket,
    id: 10,
    kind: "customer",
    title: "Follow up",
    team_assigned_id: null,
    teammate_assigned_id: null,
  };
  const internal = {
    ticket_type_id: 10,
    title: "Stock",
    contact: { id: 42 },
    conversation_id: 77,
    teammate_assigned_id: 5,
    from: { type: "bot" },
  };
  const explicitNull = {
    ticket_type_id: 10,
    title: "Stock",
    contact: { id: 42 },
    conversation_id: 77,
    team_assigned_id: null,
    teammate_assigned_id: 5,
    from: { type: "bot" },
  };
  const teammateMessage = {
    ticket_type_id: 9,
    title: "Follow up",
    contact: { user_id: "buyer-1" },
    message: {
      body: "We are on it",
      from: { type: "teammate", email: "ada@example.com" },
    },
    email: "ada@example.com",
    skip_notifications: false,
  };
  mock.on("POST", "/tickets", [
    { status: 201, body: { ticket: internalTicket } },
    { status: 201, body: { ticket: nullTeamTicket } },
    { status: 201, body: { ticket: customerTicket } },
  ]);
  const client = makeClient();

  const first = await client.tickets.create(internal);
  const second = await client.tickets.create(explicitNull);
  const third = await client.tickets.create(teammateMessage);

  assert.equal(first.team_assigned_id, 6);
  assert.equal(second.team_assigned_id, null);
  assert.deepEqual(third, customerTicket);
  assert.equal(mock.requests.length, 3);
  assert.equal(mock.unexpected.length, 0);
  assert.deepEqual(
    mock.requests.map((request) => request.text()),
    [internal, explicitNull, teammateMessage].map((payload) =>
      JSON.stringify(payload),
    ),
  );
  assert.equal(mock.requests[0].json().hasOwnProperty("team_assigned_id"), false);
  assert.equal(mock.requests[1].json().hasOwnProperty("team_assigned_id"), true);
  assert.equal(mock.requests[1].json().team_assigned_id, null);
  assert.ok(
    mock.requests.every(
      (request) =>
        request.method === "POST" &&
        request.path === "/tickets" &&
        request.headers.authorization === "Bearer tok" &&
        request.headers["content-type"] === "application/json",
    ),
  );
});

test("RES-345 tickets.update patches ticket attributes and unwraps the ticket envelope [op:tickets.update]", async (t) => {
  const mock = createMockHttp(t);
  const payload = {
    title: "Recount",
    description: null,
    company_id: 12,
    ticket_state_id: 3,
    ticket_type_id: 9,
    from: { type: "bot" },
  };
  const updated = {
    ...ticket,
    title: "Recount",
    description: null,
    company_id: 12,
    ticket_state_id: 3,
  };
  mock.on("PATCH", "/tickets/7", {
    status: 200,
    body: { ticket: updated },
  });

  const result = await makeClient().tickets.update(7, payload);

  assert.deepEqual(result, updated);
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.unexpected.length, 0);
  const request = mock.requests[0];
  assert.equal(request.method, "PATCH");
  assert.equal(request.path, "/tickets/7");
  assert.equal(request.headers.authorization, "Bearer tok");
  assert.equal(request.headers["content-type"], "application/json");
  assert.equal(request.text(), JSON.stringify(payload));
});

test("RES-346 tickets.update preserves false skip_notifications and custom fields without adding contact, message or assignment overrides", async (t) => {
  const mock = createMockHttp(t);
  const fields = { "14": "Billing", "15": null, "16": 3, "17": false };
  const payload = {
    title: "Recount",
    fields,
    skip_notifications: false,
    from: { type: "teammate", teammate_id: 5 },
  };
  const updated = { ...ticket, title: "Recount" };
  mock.on("PATCH", "/tickets/7", {
    status: 200,
    body: { ticket: updated },
  });

  const result = await makeClient().tickets.update(7, payload);

  assert.deepEqual(result, updated);
  assert.deepEqual(fields, { "14": "Billing", "15": null, "16": 3, "17": false });
  assert.deepEqual(payload.fields, {
    "14": "Billing",
    "15": null,
    "16": 3,
    "17": false,
  });
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.unexpected.length, 0);
  const request = mock.requests[0];
  assert.equal(request.method, "PATCH");
  assert.equal(request.path, "/tickets/7");
  assert.equal(request.text(), JSON.stringify(payload));
  const body = request.json();
  assert.equal(body.skip_notifications, false);
  assert.deepEqual(body.fields, {
    "14": "Billing",
    "15": null,
    "16": 3,
    "17": false,
  });
  for (const forbidden of [
    "contact",
    "message",
    "conversation_id",
    "team_assigned_id",
    "teammate_assigned_id",
  ]) {
    assert.equal(forbidden in body, false);
  }
});

test("RES-347 tickets.messages requests notes with paging filters and returns a messages Page [op:tickets.messages]", async (t) => {
  const mock = createMockHttp(t);
  const urlPath =
    "/tickets/7/messages?page=2&per_page=50&order_by=created_at&order=desc";
  const page = {
    first: `https://api.getgist.com${urlPath}`,
    last: `https://api.getgist.com${urlPath}`,
  };
  mock.on("GET", urlPath, {
    status: 200,
    body: { messages: [note], pages: page },
  });

  const list = await makeClient().tickets.messages(7, {
    page: 2,
    per_page: 50,
    order_by: "created_at",
    order: "desc",
  });

  assert.ok(list instanceof Page);
  assert.deepEqual(list.records, [note]);
  assert.deepEqual(list.pages, page);
  assert.equal(list.hasNextPage(), false);
  assert.equal(await list.nextPage(), null);
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "GET");
  assert.equal(request.path, urlPath);
  assert.equal(request.headers.authorization, "Bearer tok");
  assert.equal("content-type" in request.headers, false);
  assert.equal(mock.unexpected.length, 0);
});

test("RES-348 tickets.messages preserves cursor order and returns an empty messages array page", async (t) => {
  const mock = createMockHttp(t);
  const cursor =
    "WyJ1cGRhdGVkX2F0IiwiYXNjIiwxNzM1MDAwMTUwMDAwMDAwLDdd.1735000200000000";
  const nextCursor =
    "WyJ1cGRhdGVkX2F0IiwiYXNjIiwxNzM1MDAwMTAwMDAwMDAwLDZd.1735000200000000";
  const path =
    `/tickets/7/messages?per_page=1&order_by=updated_at&order=asc&starting_after=${cursor}`;
  const nextPath =
    `/tickets/7/messages?per_page=1&order_by=updated_at&order=asc&starting_after=${nextCursor}`;
  const nextUrl = `https://api.getgist.com${nextPath}`;
  mock.on("GET", path, {
    status: 200,
    body: {
      messages: [note],
      pages: { next: nextUrl, starting_after: cursor },
    },
  });
  mock.on("GET", nextPath, {
    status: 200,
    body: { messages: [], pages: {} },
  });

  const firstPage = await makeClient().tickets.messages(7, {
    per_page: 1,
    order_by: "updated_at",
    order: "asc",
    starting_after: cursor,
  });

  assert.ok(firstPage instanceof Page);
  assert.deepEqual(firstPage.records, [note]);
  assert.deepEqual(firstPage.pages, { next: nextUrl, starting_after: cursor });
  assert.equal(firstPage.hasNextPage(), true);
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.requests[0].path, path);

  const emptyPage = await firstPage.nextPage();

  assert.ok(emptyPage instanceof Page);
  assert.equal(emptyPage.length, 0);
  assert.deepEqual(emptyPage.records, []);
  assert.deepEqual(emptyPage.pages, {});
  assert.equal(emptyPage.hasNextPage(), false);
  assert.equal(await emptyPage.nextPage(), null);
  assert.equal(mock.requests.length, 2);
  assert.deepEqual(
    mock.requests.map((request) => [request.method, request.path]),
    [
      ["GET", path],
      ["GET", nextPath],
    ],
  );
  assert.ok(mock.requests.every((request) => request.headers.authorization === "Bearer tok"));
  assert.ok(mock.requests.every((request) => !("content-type" in request.headers)));
  assert.equal(mock.unexpected.length, 0);
});

test("RES-349 tickets.add_note posts a private note with actor and unwraps the message envelope [op:tickets.add_note]", async (t) => {
  const mock = createMockHttp(t);
  const payload = {
    teammate_id: 5,
    body: "Stock checked",
    message_type: "note",
  };
  mock.on("POST", "/tickets/7/messages", {
    status: 200,
    body: { message: note, extra: "ignored" },
  });

  const result = await makeClient().tickets.addNote(7, payload);

  assert.deepEqual(result, note);
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.unexpected.length, 0);
  const request = mock.requests[0];
  assert.equal(request.method, "POST");
  assert.equal(request.path, "/tickets/7/messages");
  assert.equal(request.headers.authorization, "Bearer tok");
  assert.equal(request.headers["content-type"], "application/json");
  assert.equal(request.text(), JSON.stringify(payload));
  assert.ok(mock.requests.every((entry) => !entry.path.startsWith("/conversations/")));
});

test("RES-350 tickets.add_note accepts bot and email actors and rejects a public reply", async (t) => {
  const mock = createMockHttp(t);
  const botNote = {
    ...note,
    id: 22,
    author: { type: "bot" },
    body: "Automated note",
  };
  const humanNote = { ...note, id: 23, body: "Reviewing" };
  const botPayload = { from: { type: "bot" }, body: "Automated note" };
  const humanPayload = { email: "ada@example.com", body: "Reviewing" };
  const replyPayload = {
    teammate_id: 5,
    body: "Public?",
    message_type: "reply",
  };
  mock.on("POST", "/tickets/7/messages", [
    { status: 200, body: { message: botNote } },
    { status: 200, body: { message: humanNote } },
    {
      status: 422,
      body: {
        errors: [
          {
            code: "internal_ticket_notes_only",
            message: "Internal tickets accept notes only.",
          },
        ],
      },
    },
  ]);
  const client = makeClient();

  const botResult = await client.tickets.addNote(7, botPayload);
  const humanResult = await client.tickets.addNote(7, humanPayload);

  assert.deepEqual(botResult, botNote);
  assert.deepEqual(botResult.author, { type: "bot" });
  assert.deepEqual(humanResult, humanNote);
  assert.deepEqual(humanResult.author, {
    type: "teammate",
    id: 5,
    email: "ada@example.com",
  });
  await assert.rejects(
    () => client.tickets.addNote(7, replyPayload),
    (error) => {
      assert.ok(error instanceof UnprocessableEntityError);
      assert.equal(error.status, 422);
      assert.equal(error.code, "internal_ticket_notes_only");
      assert.equal(error.message, "Internal tickets accept notes only.");
      return true;
    },
  );
  assert.equal(mock.requests.length, 3);
  assert.deepEqual(
    mock.requests.map((request) => request.text()),
    [botPayload, humanPayload, replyPayload].map((payload) =>
      JSON.stringify(payload),
    ),
  );
  assert.ok(
    mock.requests.every(
      (request) =>
        request.method === "POST" &&
        request.path === "/tickets/7/messages" &&
        request.headers.authorization === "Bearer tok" &&
        request.headers["content-type"] === "application/json",
    ),
  );
  assert.ok(mock.requests.every((request) => !request.path.startsWith("/conversations/")));
  assert.equal(mock.unexpected.length, 0);
});

test("RES-351 tickets.assign assigns a teammate and unwraps the ticket envelope [op:tickets.assign]", async (t) => {
  const mock = createMockHttp(t);
  const assigned = {
    ...ticket,
    teammate_assigned_id: 5,
    team_assigned_id: null,
  };
  const payload = { assignee_id: 5, from: { type: "bot" } };
  mock.on("PATCH", "/tickets/7/assign", {
    status: 200,
    body: { ticket: assigned, extra: "ignored" },
  });

  const result = await makeClient().tickets.assign(7, payload);

  assert.deepEqual(result, assigned);
  assert.equal(result.teammate_assigned_id, 5);
  assert.equal(result.team_assigned_id, null);
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.unexpected.length, 0);
  const request = mock.requests[0];
  assert.equal(request.method, "PATCH");
  assert.equal(request.path, "/tickets/7/assign");
  assert.equal(request.headers.authorization, "Bearer tok");
  assert.equal(request.headers["content-type"], "application/json");
  assert.equal(request.text(), JSON.stringify(payload));
});

test("RES-352 tickets.assign assigns a team and clears the assignment with explicit null", async (t) => {
  const mock = createMockHttp(t);
  const teamTicket = {
    ...ticket,
    team_assigned_id: 9,
    teammate_assigned_id: null,
  };
  const unassigned = {
    ...ticket,
    team_assigned_id: null,
    teammate_assigned_id: null,
  };
  const teamPayload = { assignee_id: 9, assignee_type: "team" };
  const nullPayload = { assignee_id: null };
  mock.on("PATCH", "/tickets/7/assign", [
    { status: 200, body: { ticket: teamTicket } },
    { status: 200, body: { ticket: unassigned } },
  ]);
  const client = makeClient();

  const teamResult = await client.tickets.assign(7, teamPayload);
  const clearedResult = await client.tickets.assign(7, nullPayload);

  assert.equal(teamResult.team_assigned_id, 9);
  assert.equal(teamResult.teammate_assigned_id, null);
  assert.equal(clearedResult.team_assigned_id, null);
  assert.equal(mock.requests.length, 2);
  assert.deepEqual(
    mock.requests.map((request) => [request.method, request.path, request.text()]),
    [
      ["PATCH", "/tickets/7/assign", JSON.stringify(teamPayload)],
      ["PATCH", "/tickets/7/assign", '{"assignee_id":null}'],
    ],
  );
  assert.equal(mock.requests[1].json().assignee_id, null);
  assert.ok(
    mock.requests.every(
      (request) =>
        request.headers.authorization === "Bearer tok" &&
        request.headers["content-type"] === "application/json",
    ),
  );
  assert.equal(mock.unexpected.length, 0);
});

test("RES-353 tickets.change_status closes a ticket and unwraps the ticket envelope [op:tickets.change_status]", async (t) => {
  const mock = createMockHttp(t);
  const closed = { ...ticket, state: "closed", snoozed_until: null };
  const payload = { state: "closed", from: { type: "bot" } };
  mock.on("PATCH", "/tickets/7/status", {
    status: 200,
    body: { ticket: closed, extra: "ignored" },
  });

  const result = await makeClient().tickets.changeStatus(7, payload);

  assert.deepEqual(result, closed);
  assert.equal(result.state, "closed");
  assert.equal(result.snoozed_until, null);
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.unexpected.length, 0);
  const request = mock.requests[0];
  assert.equal(request.method, "PATCH");
  assert.equal(request.path, "/tickets/7/status");
  assert.equal(request.headers.authorization, "Bearer tok");
  assert.equal(request.headers["content-type"], "application/json");
  assert.equal(request.text(), JSON.stringify(payload));
});

test("RES-354 tickets.change_status snoozes until an explicit timestamp and surfaces the customer-ticket refusal", async (t) => {
  const mock = createMockHttp(t);
  const wake = 1800000000;
  const snoozed = { ...ticket, state: "snoozed", snoozed_until: wake };
  const payload = {
    state: "snoozed",
    snooze_until: wake,
    email: "ada@example.com",
  };
  mock.on("PATCH", "/tickets/7/status", {
    status: 200,
    body: { ticket: snoozed },
  });
  mock.on("PATCH", "/tickets/8/status", {
    status: 422,
    body: {
      errors: [
        {
          code: "use_conversation",
          message: "Use the conversation for this customer ticket.",
        },
      ],
    },
  });
  const client = makeClient();

  const result = await client.tickets.changeStatus(7, payload);

  assert.deepEqual(result, snoozed);
  assert.equal(result.state, "snoozed");
  assert.equal(result.snoozed_until, wake);
  await assert.rejects(
    () => client.tickets.changeStatus(8, { state: "closed", teammate_id: 5 }),
    (error) => {
      assert.ok(error instanceof UnprocessableEntityError);
      assert.equal(error.status, 422);
      assert.equal(error.code, "use_conversation");
      assert.equal(error.message, "Use the conversation for this customer ticket.");
      return true;
    },
  );
  assert.equal(mock.requests.length, 2);
  assert.deepEqual(
    mock.requests.map((request) => [request.method, request.path, request.text()]),
    [
      ["PATCH", "/tickets/7/status", JSON.stringify(payload)],
      [
        "PATCH",
        "/tickets/8/status",
        JSON.stringify({ state: "closed", teammate_id: 5 }),
      ],
    ],
  );
  assert.ok(mock.requests.every((request) => !request.path.startsWith("/conversations/")));
  assert.equal(mock.unexpected.length, 0);
});

test("ticket writes reject invalid ids and non-object attributes before I/O", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();
  for (const [invalid, ErrorClass, message] of [
    [null, TypeError, "id is required"],
    [undefined, TypeError, "id is required"],
    ["", RangeError, "id is required"],
    [" ", RangeError, "id is required"],
    [".", RangeError, "id is invalid"],
    ["..", RangeError, "id is invalid"],
  ]) {
    await rejectsWith(
      () => client.tickets.update(invalid, { title: "Changed" }),
      ErrorClass,
      message,
    );
  }
  await rejectsWith(
    () => client.tickets.create("bad"),
    TypeError,
    "attributes must be an object",
  );
  await rejectsWith(
    () => client.tickets.update(7, "bad"),
    TypeError,
    "attributes must be an object",
  );
  assert.equal(mock.requests.length, 0);
  assert.equal(mock.unexpected.length, 0);
});

test("ticket create and update map validation and scope denial with retries enabled", async (t) => {
  const mock = createMockHttp(t);
  const pauses = [];
  const client = new GistClient({
    accessToken: "tok",
    maxRetries: 2,
    pause: (seconds) => pauses.push(seconds),
  });
  const validationError = {
    code: "not_valid",
    field: "title",
    value: null,
    message: "Enter a title.",
  };
  const forbidden = {
    errors: [{ code: "action_forbidden", message: "Forbidden" }],
  };
  mock.on("POST", "/tickets", [
    {
      status: 422,
      body: { errors: [validationError] },
    },
    { status: 403, body: forbidden },
  ]);
  mock.on("PATCH", "/tickets/7", [
    {
      status: 422,
      body: { errors: [validationError] },
    },
    { status: 403, body: forbidden },
  ]);

  await assert.rejects(
    () =>
      client.tickets.create({
        ticket_type_id: 9,
        title: "",
        contact: { id: 42 },
      }),
    (error) => {
      assert.ok(error instanceof UnprocessableEntityError);
      assert.equal(error.status, 422);
      assert.equal(error.code, "not_valid");
      assert.equal(error.message, "Enter a title.");
      assert.deepEqual(error.errors, [validationError]);
      return true;
    },
  );
  await assert.rejects(
    () =>
      client.tickets.create({
        ticket_type_id: 9,
        title: "Denied",
        contact: { id: 42 },
      }),
    (error) => {
      assert.ok(error instanceof PermissionError);
      assert.equal(error.status, 403);
      assert.equal(error.code, "action_forbidden");
      assert.equal(error.message, "Forbidden");
      return true;
    },
  );
  await assert.rejects(
    () => client.tickets.update(7, { title: "" }),
    (error) => {
      assert.ok(error instanceof UnprocessableEntityError);
      assert.equal(error.status, 422);
      assert.equal(error.code, "not_valid");
      assert.equal(error.message, "Enter a title.");
      return true;
    },
  );
  await assert.rejects(
    () => client.tickets.update(7, { title: "Denied" }),
    (error) => {
      assert.ok(error instanceof PermissionError);
      assert.equal(error.status, 403);
      assert.equal(error.code, "action_forbidden");
      assert.equal(error.message, "Forbidden");
      return true;
    },
  );
  assert.equal(mock.requests.length, 4);
  assert.deepEqual(
    mock.requests.map((request) => [request.method, request.path]),
    [
      ["POST", "/tickets"],
      ["POST", "/tickets"],
      ["PATCH", "/tickets/7"],
      ["PATCH", "/tickets/7"],
    ],
  );
  assert.deepEqual(pauses, []);
  assert.equal(mock.unexpected.length, 0);
});

test("ticket create and update do not retry after a lost response or 503 with retries enabled", async (t) => {
  const mock = createMockHttp(t);
  const timeout = Object.assign(new Error("timed out"), { code: "ETIMEDOUT" });
  const pauses = [];
  const client = new GistClient({
    accessToken: "tok",
    maxRetries: 2,
    pause: (seconds) => pauses.push(seconds),
  });
  mock.on("POST", "/tickets", () => ({ fail: timeout, phase: "request" }));
  mock.on("PATCH", "/tickets/7", () => ({ fail: timeout, phase: "request" }));

  const createAttrs = {
    ticket_type_id: 9,
    title: "Lost",
    contact: { id: 42 },
  };
  await assert.rejects(
    () => client.tickets.create(createAttrs),
    (error) => {
      assert.ok(error instanceof ConnectionError);
      assert.equal(error.cause, timeout);
      assert.equal(error.message, "read timeout: timed out");
      return true;
    },
  );
  await assert.rejects(
    () => client.tickets.update(7, { title: "Lost" }),
    (error) => {
      assert.ok(error instanceof ConnectionError);
      assert.equal(error.cause, timeout);
      assert.equal(error.message, "read timeout: timed out");
      return true;
    },
  );
  assert.equal(mock.requests.length, 2);
  assert.deepEqual(
    mock.requests.map((request) => [request.method, request.path]),
    [
      ["POST", "/tickets"],
      ["PATCH", "/tickets/7"],
    ],
  );
  assert.deepEqual(pauses, []);
  assert.equal(mock.unexpected.length, 0);

  mock.restore();
  const unavailable = createMockHttp(t);
  const secondClient = new GistClient({
    accessToken: "tok",
    maxRetries: 2,
    pause: (seconds) => pauses.push(seconds),
  });
  const serverError = { status: 503, body: { status: "error", errors: "Unavailable" } };
  unavailable.on("POST", "/tickets", serverError);
  unavailable.on("PATCH", "/tickets/8", serverError);

  await assert.rejects(
    () => secondClient.tickets.create(createAttrs),
    (error) => {
      assert.ok(error instanceof ServerError);
      assert.equal(error.status, 503);
      assert.equal(error.message, "Unavailable");
      return true;
    },
  );
  await assert.rejects(
    () => secondClient.tickets.update(8, { title: "Unavailable" }),
    (error) => {
      assert.ok(error instanceof ServerError);
      assert.equal(error.status, 503);
      assert.equal(error.message, "Unavailable");
      return true;
    },
  );
  assert.equal(unavailable.requests.length, 2);
  assert.deepEqual(
    unavailable.requests.map((request) => [request.method, request.path]),
    [
      ["POST", "/tickets"],
      ["PATCH", "/tickets/8"],
    ],
  );
  assert.deepEqual(pauses, []);
  assert.equal(unavailable.unexpected.length, 0);
});

test("ticket reads retry GET 503 once", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/ticket_states", [
    { status: 503, body: { status: "error", errors: "Unavailable" } },
    { status: 200, body: { ticket_states: [state] } },
  ]);
  const pauses = [];
  const client = new GistClient({
    accessToken: "tok",
    maxRetries: 1,
    pause: (seconds) => pauses.push(seconds),
  });

  const list = await client.ticketStates.list();

  assert.ok(list instanceof Page);
  assert.deepEqual(list.records, [state]);
  assert.equal(mock.requests.length, 2);
  assert.deepEqual(
    mock.requests.map((request) => request.path),
    ["/ticket_states", "/ticket_states"],
  );
  assert.equal(pauses.length, 1);
  assert.ok(pauses[0] >= 0.5 && pauses[0] <= 0.625);
  assert.equal(mock.unexpected.length, 0);
});

test("ticket private activity methods reject invalid ticket ids and non-object attributes before I/O", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();
  for (const [invalid, ErrorClass, message] of [
    [null, TypeError, "ticket_id is required"],
    [undefined, TypeError, "ticket_id is required"],
    ["", RangeError, "ticket_id is required"],
    [" ", RangeError, "ticket_id is required"],
    [".", RangeError, "ticket_id is invalid"],
    ["..", RangeError, "ticket_id is invalid"],
  ]) {
    await rejectsWith(() => client.tickets.messages(invalid), ErrorClass, message);
    await rejectsWith(
      () => client.tickets.addNote(invalid, { body: "Note" }),
      ErrorClass,
      message,
    );
    await rejectsWith(
      () => client.tickets.assign(invalid, { assignee_id: 5 }),
      ErrorClass,
      message,
    );
    await rejectsWith(
      () => client.tickets.changeStatus(invalid, { state: "closed" }),
      ErrorClass,
      message,
    );
  }
  await rejectsWith(
    () => client.tickets.addNote(7, "bad"),
    TypeError,
    "attributes must be an object",
  );
  await rejectsWith(
    () => client.tickets.assign(7, "bad"),
    TypeError,
    "attributes must be an object",
  );
  await rejectsWith(
    () => client.tickets.changeStatus(7, "bad"),
    TypeError,
    "attributes must be an object",
  );
  assert.equal(mock.requests.length, 0);
  assert.equal(mock.unexpected.length, 0);
});

test("ticket private activity methods map paging, auth, scope, unavailable and validation errors", async (t) => {
  const mock = createMockHttp(t);
  const authBody = { email: "ada@example.com", body: "Note" };
  const blankBody = { teammate_id: 5, body: " " };
  mock.on("GET", "/tickets/7/messages?page=0", {
    status: 400,
    body: {
      errors: [
        { code: "invalid_parameters", message: "Invalid ticket pagination" },
      ],
    },
  });
  mock.on("POST", "/tickets/8/messages", [
    {
      status: 401,
      body: {
        errors: [
          {
            code: "authentication_failed",
            message: "Access token is missing in the request",
          },
        ],
      },
    },
    {
      status: 422,
      body: {
        errors: [
          {
            code: "not_valid",
            field: "body",
            message: "Write a note within the message limit.",
          },
        ],
      },
    },
  ]);
  mock.on("PATCH", "/tickets/7/assign", {
    status: 403,
    body: {
      errors: [
        {
          code: "action_forbidden",
          message: "This API key is read only",
        },
      ],
    },
  });
  mock.on("PATCH", "/tickets/9/status", {
    status: 404,
    body: {
      errors: [
        {
          code: "not_found",
          field: "id",
          value: "9",
          message: "Couldn't find Ticket",
        },
      ],
    },
  });
  mock.on("GET", "/tickets/10/messages", {
    status: 422,
    body: {
      errors: [
        {
          code: "use_conversation",
          message: "Use the conversation for this customer ticket.",
        },
      ],
    },
  });
  const client = makeClient();

  await assert.rejects(
    () => client.tickets.messages(7, { page: 0 }),
    (error) => {
      assert.ok(error instanceof BadRequestError);
      assert.equal(error.status, 400);
      assert.equal(error.code, "invalid_parameters");
      assert.equal(error.message, "Invalid ticket pagination");
      return true;
    },
  );
  await assert.rejects(
    () => client.tickets.addNote(8, authBody),
    (error) => {
      assert.ok(error instanceof AuthenticationError);
      assert.equal(error.status, 401);
      assert.equal(error.code, "authentication_failed");
      assert.equal(error.message, "Access token is missing in the request");
      return true;
    },
  );
  await assert.rejects(
    () => client.tickets.assign(7, { assignee_id: 5 }),
    (error) => {
      assert.ok(error instanceof PermissionError);
      assert.equal(error.status, 403);
      assert.equal(error.code, "action_forbidden");
      assert.equal(error.message, "This API key is read only");
      return true;
    },
  );
  await assert.rejects(
    () => client.tickets.changeStatus(9, { state: "closed" }),
    (error) => {
      assert.ok(error instanceof NotFoundError);
      assert.equal(error.status, 404);
      assert.equal(error.code, "not_found");
      assert.equal(error.message, "Couldn't find Ticket");
      return true;
    },
  );
  await assert.rejects(
    () => client.tickets.addNote(8, blankBody),
    (error) => {
      assert.ok(error instanceof UnprocessableEntityError);
      assert.equal(error.status, 422);
      assert.equal(error.code, "not_valid");
      assert.equal(error.message, "Write a note within the message limit.");
      return true;
    },
  );
  await assert.rejects(
    () => client.tickets.messages(10),
    (error) => {
      assert.ok(error instanceof UnprocessableEntityError);
      assert.equal(error.status, 422);
      assert.equal(error.code, "use_conversation");
      assert.equal(error.message, "Use the conversation for this customer ticket.");
      return true;
    },
  );
  assert.equal(mock.requests.length, 6);
  assert.deepEqual(
    mock.requests.map((request) => [
      request.method,
      request.path,
      request.method === "GET" ? null : request.text(),
    ]),
    [
      ["GET", "/tickets/7/messages?page=0", null],
      ["POST", "/tickets/8/messages", JSON.stringify(authBody)],
      ["PATCH", "/tickets/7/assign", JSON.stringify({ assignee_id: 5 })],
      ["PATCH", "/tickets/9/status", JSON.stringify({ state: "closed" })],
      ["POST", "/tickets/8/messages", JSON.stringify(blankBody)],
      ["GET", "/tickets/10/messages", null],
    ],
  );
  assert.ok(mock.requests.every((request) => !request.path.startsWith("/conversations/")));
  assert.equal(mock.unexpected.length, 0);
});

test("ticket private activity methods retry 429 on writes and GET transient failures", async (t) => {
  const mock = createMockHttp(t);
  const timeout = Object.assign(new Error("timed out"), { code: "ETIMEDOUT" });
  const pauses = [];
  const client = new GistClient({
    accessToken: "tok",
    maxRetries: 2,
    pause: (seconds) => pauses.push(seconds),
  });
  const notePayload = { teammate_id: 5, body: "Retry note" };
  const retryNote = {
    id: 21,
    ticket_id: 7,
    message_type: "note",
    author: { type: "teammate", id: 5 },
    body: "Retry note",
  };
  mock.on("GET", "/tickets/7/messages", [
    { status: 503, body: { status: "error", errors: "Unavailable" } },
    {
      status: 200,
      body: { messages: [], pages: {} },
    },
  ]);
  mock.on("GET", "/tickets/6/messages", [
    { fail: timeout, phase: "request" },
    {
      status: 200,
      body: { messages: [], pages: {} },
    },
  ]);
  mock.on("POST", "/tickets/7/messages", [
    { status: 429, body: { message: "Too many requests" } },
    { status: 200, body: { message: retryNote } },
  ]);
  mock.on("PATCH", "/tickets/7/assign", [
    { status: 429, body: { message: "Too many requests" } },
    {
      status: 200,
      body: { ticket: { ...ticket, teammate_assigned_id: 5 } },
    },
  ]);
  mock.on("PATCH", "/tickets/7/status", [
    { status: 429, body: { message: "Too many requests" } },
    {
      status: 200,
      body: { ticket: { ...ticket, state: "closed" } },
    },
  ]);

  assert.deepEqual((await client.tickets.messages(7)).records, []);
  assert.deepEqual((await client.tickets.messages(6)).records, []);
  assert.deepEqual(await client.tickets.addNote(7, notePayload), retryNote);
  assert.equal(
    (await client.tickets.assign(7, { assignee_id: 5 })).teammate_assigned_id,
    5,
  );
  assert.equal(
    (await client.tickets.changeStatus(7, { state: "closed" })).state,
    "closed",
  );

  assert.equal(mock.requests.length, 10);
  assert.deepEqual(
    mock.requests.map((request) => [request.method, request.path]),
    [
      ["GET", "/tickets/7/messages"],
      ["GET", "/tickets/7/messages"],
      ["GET", "/tickets/6/messages"],
      ["GET", "/tickets/6/messages"],
      ["POST", "/tickets/7/messages"],
      ["POST", "/tickets/7/messages"],
      ["PATCH", "/tickets/7/assign"],
      ["PATCH", "/tickets/7/assign"],
      ["PATCH", "/tickets/7/status"],
      ["PATCH", "/tickets/7/status"],
    ],
  );
  assert.equal(
    mock.requests[4].text(),
    JSON.stringify(notePayload),
  );
  assert.equal(
    mock.requests[5].text(),
    JSON.stringify(notePayload),
  );
  assert.equal(pauses.length, 5);
  assert.ok(pauses[0] >= 0.5 && pauses[0] <= 0.625);
  assert.ok(pauses[1] >= 0.5 && pauses[1] <= 0.625);
  assert.equal(pauses[2], 1);
  assert.equal(pauses[3], 1);
  assert.equal(pauses[4], 1);
  assert.equal(mock.unexpected.length, 0);
});

test("ticket private activity writes do not retry after a lost response or 503 with retries enabled", async (t) => {
  const mock = createMockHttp(t);
  const timeout = Object.assign(new Error("timed out"), { code: "ETIMEDOUT" });
  const pauses = [];
  const client = new GistClient({
    accessToken: "tok",
    maxRetries: 2,
    pause: (seconds) => pauses.push(seconds),
  });
  const noteBody = { teammate_id: 5, body: "Lost" };
  const assignBody = { assignee_id: 5 };
  const statusBody = { state: "closed" };
  mock.on("POST", "/tickets/7/messages", {
    fail: timeout,
    phase: "request",
  });
  mock.on("PATCH", "/tickets/8/assign", {
    status: 503,
    body: { status: "error", errors: "Unavailable" },
  });
  mock.on("PATCH", "/tickets/9/status", {
    fail: timeout,
    phase: "request",
  });

  await assert.rejects(
    () => client.tickets.addNote(7, noteBody),
    (error) => {
      assert.ok(error instanceof ConnectionError);
      assert.equal(error.cause, timeout);
      assert.equal(error.message, "read timeout: timed out");
      return true;
    },
  );
  await assert.rejects(
    () => client.tickets.assign(8, assignBody),
    (error) => {
      assert.ok(error instanceof ServerError);
      assert.equal(error.status, 503);
      assert.equal(error.message, "Unavailable");
      return true;
    },
  );
  await assert.rejects(
    () => client.tickets.changeStatus(9, statusBody),
    (error) => {
      assert.ok(error instanceof ConnectionError);
      assert.equal(error.cause, timeout);
      assert.equal(error.message, "read timeout: timed out");
      return true;
    },
  );
  assert.equal(mock.requests.length, 3);
  assert.deepEqual(
    mock.requests.map((request) => [request.method, request.path, request.text()]),
    [
      ["POST", "/tickets/7/messages", JSON.stringify(noteBody)],
      ["PATCH", "/tickets/8/assign", JSON.stringify(assignBody)],
      ["PATCH", "/tickets/9/status", JSON.stringify(statusBody)],
    ],
  );
  assert.deepEqual(pauses, []);
  assert.equal(mock.unexpected.length, 0);
});

test("RES-355 tickets.link links a conversation with an optional actor and unwraps the ticket envelope [op:tickets.link]", async (t) => {
  const mock = createMockHttp(t);
  const linked = { ...ticket, linked_conversation_id: 42 };
  const payload = { conversation_id: 42, from: { type: "bot" } };
  mock.on("POST", "/tickets/7/link", {
    status: 200,
    body: { ticket: linked, extra: "ignored" },
  });

  const result = await makeClient().tickets.link(7, payload);

  assert.deepEqual(result, linked);
  assert.equal(result.linked_conversation_id, 42);
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.unexpected.length, 0);
  const request = mock.requests[0];
  assert.equal(request.method, "POST");
  assert.equal(request.path, "/tickets/7/link");
  assert.equal(request.headers.authorization, "Bearer tok");
  assert.equal(request.headers["content-type"], "application/json");
  assert.equal(request.text(), JSON.stringify(payload));
});

test("RES-356 tickets.link rejects a conversation with a different contact", async (t) => {
  const mock = createMockHttp(t);
  const payload = { conversation_id: 43 };
  mock.on("POST", "/tickets/7/link", {
    status: 422,
    body: {
      errors: [
        {
          code: "other_contact",
          message: "Choose a conversation with the same contact.",
        },
      ],
    },
  });

  await assert.rejects(
    () => makeClient().tickets.link(7, payload),
    (error) => {
      assert.ok(error instanceof UnprocessableEntityError);
      assert.equal(error.status, 422);
      assert.equal(error.code, "other_contact");
      assert.equal(error.message, "Choose a conversation with the same contact.");
      return true;
    },
  );
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.unexpected.length, 0);
  const request = mock.requests[0];
  assert.equal(request.method, "POST");
  assert.equal(request.path, "/tickets/7/link");
  assert.equal(request.headers.authorization, "Bearer tok");
  assert.equal(request.headers["content-type"], "application/json");
  assert.equal(request.text(), JSON.stringify(payload));
});

test("RES-357 tickets.unlink sends conversation_id and an optional actor in the DELETE JSON body and unwraps the ticket envelope [op:tickets.unlink]", async (t) => {
  const mock = createMockHttp(t);
  const unlinked = { ...ticket, linked_conversation_id: null };
  const payload = { conversation_id: 42, teammate_id: 5 };
  mock.on("DELETE", "/tickets/7/link", {
    status: 200,
    body: { ticket: unlinked, extra: "ignored" },
  });

  const result = await makeClient().tickets.unlink(7, payload);

  assert.deepEqual(result, unlinked);
  assert.equal(result.linked_conversation_id, null);
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.unexpected.length, 0);
  const request = mock.requests[0];
  assert.equal(request.method, "DELETE");
  assert.equal(request.path, "/tickets/7/link");
  assert.equal(request.headers.authorization, "Bearer tok");
  assert.equal(request.headers["content-type"], "application/json");
  assert.equal(request.text(), JSON.stringify(payload));
});

test("RES-358 tickets.unlink keeps conversation_id out of the query and surfaces the shared ticket refusal", async (t) => {
  const mock = createMockHttp(t);
  const unlinked = { ...ticket, id: 8, linked_conversation_id: null };
  mock.on("DELETE", "/tickets/8/link", {
    status: 200,
    body: { ticket: unlinked },
  });
  mock.on("DELETE", "/tickets/9/link", {
    status: 422,
    body: {
      errors: [
        {
          code: "shared",
          message: "A shared ticket cannot be unlinked or moved.",
        },
      ],
    },
  });
  const client = makeClient();

  const result = await client.tickets.unlink(8, { conversation_id: 42 });

  assert.equal(result.id, 8);
  assert.equal(result.linked_conversation_id, null);
  await assert.rejects(
    () => client.tickets.unlink(9, { conversation_id: 42 }),
    (error) => {
      assert.ok(error instanceof UnprocessableEntityError);
      assert.equal(error.status, 422);
      assert.equal(error.code, "shared");
      assert.equal(error.message, "A shared ticket cannot be unlinked or moved.");
      return true;
    },
  );
  assert.equal(mock.requests.length, 2);
  assert.deepEqual(
    mock.requests.map((request) => [request.method, request.path, request.text()]),
    [
      ["DELETE", "/tickets/8/link", JSON.stringify({ conversation_id: 42 })],
      ["DELETE", "/tickets/9/link", JSON.stringify({ conversation_id: 42 })],
    ],
  );
  assert.ok(
    mock.requests.every(
      (request) =>
        !request.path.includes("?") &&
        request.headers.authorization === "Bearer tok" &&
        request.headers["content-type"] === "application/json",
    ),
  );
  assert.equal(mock.unexpected.length, 0);
});

test("RES-359 tickets.share shares a ticket with an optional actor and unwraps the ticket envelope [op:tickets.share]", async (t) => {
  const mock = createMockHttp(t);
  const shared = { ...ticket, shared: true };
  const payload = { from: { type: "bot" } };
  mock.on("POST", "/tickets/7/share", {
    status: 200,
    body: { ticket: shared, extra: "ignored" },
  });

  const result = await makeClient().tickets.share(7, payload);

  assert.deepEqual(result, shared);
  assert.equal(result.shared, true);
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.unexpected.length, 0);
  const request = mock.requests[0];
  assert.equal(request.method, "POST");
  assert.equal(request.path, "/tickets/7/share");
  assert.equal(request.headers.authorization, "Bearer tok");
  assert.equal(request.headers["content-type"], "application/json");
  assert.equal(request.text(), JSON.stringify(payload));
});

test("RES-360 tickets.share allows omitted actor attrs and surfaces the shared ticket refusal", async (t) => {
  const mock = createMockHttp(t);
  const shared = { ...ticket, id: 8, shared: true };
  mock.on("POST", "/tickets/8/share", {
    status: 200,
    body: { ticket: shared },
  });
  mock.on("POST", "/tickets/7/share", {
    status: 422,
    body: {
      errors: [
        {
          code: "already_shared",
          message: "This conversation already shares a ticket.",
        },
      ],
    },
  });
  const client = makeClient();

  const result = await client.tickets.share(8);

  assert.deepEqual(result, shared);
  await assert.rejects(
    () => client.tickets.share(7),
    (error) => {
      assert.ok(error instanceof UnprocessableEntityError);
      assert.equal(error.status, 422);
      assert.equal(error.code, "already_shared");
      assert.equal(error.message, "This conversation already shares a ticket.");
      return true;
    },
  );
  assert.equal(mock.requests.length, 2);
  assert.deepEqual(
    mock.requests.map((request) => [request.method, request.path, request.text()]),
    [
      ["POST", "/tickets/8/share", "{}"],
      ["POST", "/tickets/7/share", "{}"],
    ],
  );
  assert.ok(
    mock.requests.every(
      (request) =>
        request.headers.authorization === "Bearer tok" &&
        request.headers["content-type"] === "application/json",
    ),
  );
  assert.equal(mock.unexpected.length, 0);
});

test("RES-361 tickets.delete sends no body and returns the deleted ticket [op:tickets.delete]", async (t) => {
  const mock = createMockHttp(t);
  const deleted = { ...ticket, title: "Deleted ticket" };
  mock.on("DELETE", "/tickets/7", {
    status: 200,
    body: { ticket: deleted, extra: "ignored" },
  });

  const result = await makeClient().tickets.delete(7);

  assert.deepEqual(result, deleted);
  assert.equal(result.id, 7);
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.unexpected.length, 0);
  const request = mock.requests[0];
  assert.equal(request.method, "DELETE");
  assert.equal(request.path, "/tickets/7");
  assert.equal(request.headers.authorization, "Bearer tok");
  assert.equal("content-type" in request.headers, false);
  assert.equal(request.text(), "");
});

test("RES-362 tickets.delete accepts an actor body and never replays a delete after a lost response", async (t) => {
  const mock = createMockHttp(t);
  const deleted = { ...ticket, id: 7, title: "Deleted" };
  const payload = { from: { type: "bot" } };
  const timeout = Object.assign(new Error("timed out"), { code: "ETIMEDOUT" });
  const pauses = [];
  const retrying = new GistClient({
    accessToken: "tok",
    maxRetries: 2,
    pause: (seconds) => pauses.push(seconds),
  });
  mock.on("DELETE", "/tickets/7", {
    status: 200,
    body: { ticket: deleted },
  });
  mock.on("DELETE", "/tickets/8", {
    fail: timeout,
    phase: "request",
  });

  const result = await retrying.tickets.delete(7, payload);

  assert.deepEqual(result, deleted);
  await assert.rejects(
    () => retrying.tickets.delete(8),
    (error) => {
      assert.ok(error instanceof ConnectionError);
      assert.equal(error.cause, timeout);
      assert.equal(error.message, "read timeout: timed out");
      return true;
    },
  );
  assert.equal(mock.requests.length, 2);
  assert.deepEqual(
    mock.requests.map((request) => [request.method, request.path, request.text()]),
    [
      ["DELETE", "/tickets/7", JSON.stringify(payload)],
      ["DELETE", "/tickets/8", ""],
    ],
  );
  assert.equal(mock.requests[0].headers.authorization, "Bearer tok");
  assert.equal(mock.requests[0].headers["content-type"], "application/json");
  assert.equal("content-type" in mock.requests[1].headers, false);
  assert.deepEqual(pauses, []);
  assert.equal(mock.unexpected.length, 0);
});

test("ticket link, share and deletion methods reject invalid ticket ids and non-object attributes before I/O", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();
  for (const [invalid, ErrorClass, ticketMessage, idMessage] of [
    [null, TypeError, "ticket_id is required", "id is required"],
    [undefined, TypeError, "ticket_id is required", "id is required"],
    ["", RangeError, "ticket_id is required", "id is required"],
    [" ", RangeError, "ticket_id is required", "id is required"],
    [".", RangeError, "ticket_id is invalid", "id is invalid"],
    ["..", RangeError, "ticket_id is invalid", "id is invalid"],
  ]) {
    await rejectsWith(
      () => client.tickets.link(invalid, { conversation_id: 42 }),
      ErrorClass,
      ticketMessage,
    );
    await rejectsWith(
      () => client.tickets.unlink(invalid, { conversation_id: 42 }),
      ErrorClass,
      ticketMessage,
    );
    await rejectsWith(
      () => client.tickets.share(invalid),
      ErrorClass,
      ticketMessage,
    );
    await rejectsWith(
      () => client.tickets.delete(invalid),
      ErrorClass,
      idMessage,
    );
  }
  for (const method of ["link", "unlink", "share", "delete"]) {
    await rejectsWith(
      () => client.tickets[method](7, "bad"),
      TypeError,
      "attributes must be an object",
    );
  }
  assert.equal(mock.requests.length, 0);
  assert.equal(mock.unexpected.length, 0);
});

test("ticket link, share and deletion methods map unlink body, auth, permission, unavailable and customer-ticket refusals", async (t) => {
  const mock = createMockHttp(t);
  mock.on("DELETE", "/tickets/7/link", {
    status: 400,
    body: {
      errors: [
        {
          code: "invalid_parameters",
          message: "Provide conversation_id in the JSON body.",
        },
      ],
    },
  });
  mock.on("POST", "/tickets/8/link", {
    status: 401,
    body: {
      errors: [
        {
          code: "authentication_failed",
          message: "Access token is missing in the request",
        },
      ],
    },
  });
  mock.on("POST", "/tickets/9/share", {
    status: 403,
    body: {
      errors: [
        {
          code: "action_forbidden",
          message: "This API key is read only",
        },
      ],
    },
  });
  mock.on("DELETE", "/tickets/10", {
    status: 404,
    body: {
      errors: [
        {
          code: "not_found",
          field: "id",
          value: "10",
          message: "Couldn't find Ticket",
        },
      ],
    },
  });
  mock.on("POST", "/tickets/11/link", {
    status: 422,
    body: {
      errors: [
        {
          code: "use_conversation",
          message: "Use the conversation for this customer ticket.",
        },
      ],
    },
  });
  const client = makeClient();

  await assert.rejects(
    () => client.tickets.unlink(7, { conversation_id: 42 }),
    (error) => {
      assert.ok(error instanceof BadRequestError);
      assert.equal(error.status, 400);
      assert.equal(error.code, "invalid_parameters");
      assert.equal(error.message, "Provide conversation_id in the JSON body.");
      return true;
    },
  );
  await assert.rejects(
    () => client.tickets.link(8, { conversation_id: 42 }),
    (error) => {
      assert.ok(error instanceof AuthenticationError);
      assert.equal(error.status, 401);
      assert.equal(error.code, "authentication_failed");
      assert.equal(error.message, "Access token is missing in the request");
      return true;
    },
  );
  await assert.rejects(
    () => client.tickets.share(9),
    (error) => {
      assert.ok(error instanceof PermissionError);
      assert.equal(error.status, 403);
      assert.equal(error.code, "action_forbidden");
      assert.equal(error.message, "This API key is read only");
      return true;
    },
  );
  await assert.rejects(
    () => client.tickets.delete(10),
    (error) => {
      assert.ok(error instanceof NotFoundError);
      assert.equal(error.status, 404);
      assert.equal(error.code, "not_found");
      assert.equal(error.message, "Couldn't find Ticket");
      return true;
    },
  );
  await assert.rejects(
    () => client.tickets.link(11, { conversation_id: 43 }),
    (error) => {
      assert.ok(error instanceof UnprocessableEntityError);
      assert.equal(error.status, 422);
      assert.equal(error.code, "use_conversation");
      assert.equal(error.message, "Use the conversation for this customer ticket.");
      return true;
    },
  );
  assert.equal(mock.requests.length, 5);
  assert.deepEqual(
    mock.requests.map((request) => [request.method, request.path, request.text()]),
    [
      ["DELETE", "/tickets/7/link", JSON.stringify({ conversation_id: 42 })],
      ["POST", "/tickets/8/link", JSON.stringify({ conversation_id: 42 })],
      ["POST", "/tickets/9/share", "{}"],
      ["DELETE", "/tickets/10", ""],
      ["POST", "/tickets/11/link", JSON.stringify({ conversation_id: 43 })],
    ],
  );
  assert.equal("content-type" in mock.requests[3].headers, false);
  assert.ok(
    mock.requests
      .filter((_, index) => index !== 3)
      .every((request) => request.headers["content-type"] === "application/json"),
  );
  assert.equal(mock.unexpected.length, 0);
});

test("ticket link, share and deletion writes retry 429", async (t) => {
  const mock = createMockHttp(t);
  const pauses = [];
  const retrying = new GistClient({
    accessToken: "tok",
    maxRetries: 2,
    pause: (seconds) => pauses.push(seconds),
  });
  const linked = { ...ticket, linked_conversation_id: 42 };
  const unlinked = { ...ticket, id: 8, linked_conversation_id: null };
  const shared = { ...ticket, id: 9, shared: true };
  const deleted = { ...ticket, id: 10, title: "Deleted" };
  mock.on("POST", "/tickets/7/link", [
    { status: 429, body: { message: "Too many requests" } },
    { status: 200, body: { ticket: linked } },
  ]);
  mock.on("DELETE", "/tickets/8/link", [
    { status: 429, body: { message: "Too many requests" } },
    { status: 200, body: { ticket: unlinked } },
  ]);
  mock.on("POST", "/tickets/9/share", [
    { status: 429, body: { message: "Too many requests" } },
    { status: 200, body: { ticket: shared } },
  ]);
  mock.on("DELETE", "/tickets/10", [
    { status: 429, body: { message: "Too many requests" } },
    { status: 200, body: { ticket: deleted } },
  ]);

  assert.deepEqual(await retrying.tickets.link(7, { conversation_id: 42 }), linked);
  assert.deepEqual(await retrying.tickets.unlink(8, { conversation_id: 42 }), unlinked);
  assert.deepEqual(await retrying.tickets.share(9), shared);
  assert.deepEqual(await retrying.tickets.delete(10), deleted);

  assert.equal(mock.requests.length, 8);
  assert.deepEqual(
    mock.requests.map((request) => [request.method, request.path, request.text()]),
    [
      ["POST", "/tickets/7/link", JSON.stringify({ conversation_id: 42 })],
      ["POST", "/tickets/7/link", JSON.stringify({ conversation_id: 42 })],
      ["DELETE", "/tickets/8/link", JSON.stringify({ conversation_id: 42 })],
      ["DELETE", "/tickets/8/link", JSON.stringify({ conversation_id: 42 })],
      ["POST", "/tickets/9/share", "{}"],
      ["POST", "/tickets/9/share", "{}"],
      ["DELETE", "/tickets/10", ""],
      ["DELETE", "/tickets/10", ""],
    ],
  );
  assert.deepEqual(pauses, [1, 1, 1, 1]);
  assert.equal(mock.unexpected.length, 0);
});

test("ticket link, share and deletion writes do not retry after a lost response or 503 with retries enabled", async (t) => {
  const mock = createMockHttp(t);
  const timeout = Object.assign(new Error("timed out"), { code: "ETIMEDOUT" });
  const pauses = [];
  const retrying = new GistClient({
    accessToken: "tok",
    maxRetries: 2,
    pause: (seconds) => pauses.push(seconds),
  });
  mock.on("POST", "/tickets/7/link", { fail: timeout, phase: "request" });
  mock.on("DELETE", "/tickets/8/link", {
    status: 503,
    body: { status: "error", errors: "Unavailable" },
  });
  mock.on("POST", "/tickets/9/share", { fail: timeout, phase: "request" });
  mock.on("DELETE", "/tickets/10", {
    status: 503,
    body: { status: "error", errors: "Unavailable" },
  });

  await assert.rejects(
    () => retrying.tickets.link(7, { conversation_id: 42 }),
    (error) => {
      assert.ok(error instanceof ConnectionError);
      assert.equal(error.cause, timeout);
      assert.equal(error.message, "read timeout: timed out");
      return true;
    },
  );
  await assert.rejects(
    () => retrying.tickets.unlink(8, { conversation_id: 42 }),
    (error) => {
      assert.ok(error instanceof ServerError);
      assert.equal(error.status, 503);
      assert.equal(error.message, "Unavailable");
      return true;
    },
  );
  await assert.rejects(
    () => retrying.tickets.share(9),
    (error) => {
      assert.ok(error instanceof ConnectionError);
      assert.equal(error.cause, timeout);
      assert.equal(error.message, "read timeout: timed out");
      return true;
    },
  );
  await assert.rejects(
    () => retrying.tickets.delete(10),
    (error) => {
      assert.ok(error instanceof ServerError);
      assert.equal(error.status, 503);
      assert.equal(error.message, "Unavailable");
      return true;
    },
  );
  assert.equal(mock.requests.length, 4);
  assert.deepEqual(
    mock.requests.map((request) => [request.method, request.path, request.text()]),
    [
      ["POST", "/tickets/7/link", JSON.stringify({ conversation_id: 42 })],
      ["DELETE", "/tickets/8/link", JSON.stringify({ conversation_id: 42 })],
      ["POST", "/tickets/9/share", "{}"],
      ["DELETE", "/tickets/10", ""],
    ],
  );
  assert.deepEqual(pauses, []);
  assert.equal(mock.unexpected.length, 0);
});
