import assert from "node:assert/strict";
import test from "node:test";
import {
  AuthenticationError,
  BadRequestError,
  GistClient,
  NotFoundError,
  Page,
  PermissionError,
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
