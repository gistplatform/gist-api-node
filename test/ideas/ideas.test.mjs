import assert from "node:assert/strict";
import test from "node:test";
import { inspect } from "node:util";
import {
  ApiError,
  AuthenticationError,
  ConnectionError,
  GistClient,
  NotFoundError,
  Page,
  PermissionError,
  ServerError,
  UnprocessableEntityError,
} from "@gistplatform/gist-api";
import { createMockHttp } from "../helpers/mock-http.mjs";

function makeClient(options = {}) {
  return new GistClient({ accessToken: "tok", ...options });
}

async function rejectsWith(factory, ErrorClass, message, check) {
  await assert.rejects(factory, (error) => {
    assert.ok(error instanceof ErrorClass);
    assert.equal(error.message, message);
    if (check) check(error);
    return true;
  });
}

const idea = {
  id: 42,
  title: "Export reports as CSV",
  description: "Download the filtered report.",
  status: "open",
  created_at: "2026-12-01T09:00:00.000Z",
  updated_at: "2026-12-01T09:00:00.000Z",
};

const preview = {
  topic_id: 42,
  idea: "open",
  next_idea: "in_progress",
  post: "planned",
  next_post: "planned",
  state: "published",
  live_title: "Export reports as CSV",
  can_update_both: true,
  notification: "none",
  review: "review-token-42",
  stops_release: false,
  shared_release: false,
};

test("RES-363 ideas.list sends filters and paging and returns an ideas Page [op:ideas.list]", async (t) => {
  const mock = createMockHttp(t);
  const url = "https://api.getgist.com/ideas?q=export+report&status=open&page=2&per_page=20";
  const pages = { first: url, last: url };
  mock.on("GET", "/ideas?q=export+report&status=open&page=2&per_page=20", {
    status: 200,
    body: { ideas: [idea], total_count: 1, pages },
  });

  const list = await makeClient().ideas.list({
    q: "export report",
    status: "open",
    page: 2,
    per_page: 20,
  });

  assert.ok(list instanceof Page);
  assert.deepEqual(list.records, [idea]);
  assert.deepEqual(list.pages, pages);
  assert.equal(list.hasNextPage(), false);
  assert.equal(await list.nextPage(), null);
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "GET");
  assert.equal(request.path, "/ideas?q=export+report&status=open&page=2&per_page=20");
  assert.equal(request.headers.authorization, "Bearer tok");
  assert.equal("content-type" in request.headers, false);
  assert.equal(mock.unexpected.length, 0);
});

test("RES-364 ideas.list retains filters across pages.next and stops at a blank ideas page", async (t) => {
  const mock = createMockHttp(t);
  const firstPath = "/ideas?q=export+report&status=open&page=1&per_page=1";
  const nextPath = "/ideas?q=export+report&status=open&page=2&per_page=1";
  const firstUrl = `https://api.getgist.com${firstPath}`;
  const nextUrl = `https://api.getgist.com${nextPath}`;
  mock.on("GET", firstPath, {
    status: 200,
    body: {
      ideas: [idea],
      total_count: 1,
      pages: { first: firstUrl, next: nextUrl },
    },
  });
  mock.on("GET", nextPath, {
    status: 200,
    body: { ideas: [], total_count: 1, pages: {} },
  });

  const firstPage = await makeClient().ideas.list({
    q: "export report",
    status: "open",
    page: 1,
    per_page: 1,
  });

  assert.ok(firstPage instanceof Page);
  assert.deepEqual(firstPage.records, [idea]);
  assert.deepEqual(firstPage.pages, { first: firstUrl, next: nextUrl });
  assert.equal(firstPage.hasNextPage(), true);
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.requests[0].path, firstPath);

  const lastPage = await firstPage.nextPage();

  assert.ok(lastPage instanceof Page);
  assert.equal(lastPage.length, 0);
  assert.deepEqual(lastPage.records, []);
  assert.deepEqual(lastPage.pages, {});
  assert.equal(lastPage.hasNextPage(), false);
  assert.equal(await lastPage.nextPage(), null);
  assert.equal(mock.requests.length, 2);
  assert.deepEqual(
    mock.requests.map((request) => request.path),
    [firstPath, nextPath],
  );
  assert.equal(
    mock.requests.filter((request) => request.path === firstPath).length,
    1,
  );
  assert.equal(
    mock.requests.filter((request) => request.path === nextPath).length,
    1,
  );
  assert.equal(mock.unexpected.length, 0);
});

test("RES-365 ideas.find fetches an idea by id and unwraps the idea envelope [op:ideas.find]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/ideas/42", {
    status: 200,
    body: { idea, extra: "ignored" },
  });

  const result = await makeClient().ideas.find(42);

  assert.deepEqual(result, idea);
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "GET");
  assert.equal(request.path, "/ideas/42");
  assert.equal(request.headers.authorization, "Bearer tok");
  assert.equal("content-type" in request.headers, false);
  assert.equal(mock.unexpected.length, 0);
});

test("RES-366 ideas.find keeps idea ID 42 separate from linked post ID 7", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/ideas/42", { status: 200, body: { idea } });
  mock.on("GET", "/ideas/7", {
    status: 404,
    body: {
      errors: [
        {
          code: "not_found",
          field: "id",
          value: "7",
          message: "Couldn't find Idea",
        },
      ],
    },
  });

  const client = makeClient();
  assert.deepEqual(await client.ideas.find(42), idea);
  await rejectsWith(
    () => client.ideas.find(7),
    NotFoundError,
    "Couldn't find Idea",
    (error) => {
      assert.equal(error.status, 404);
      assert.equal(error.code, "not_found");
    },
  );
  assert.equal(mock.requests.length, 2);
  assert.deepEqual(
    mock.requests.map((request) => [request.method, request.path]),
    [
      ["GET", "/ideas/42"],
      ["GET", "/ideas/7"],
    ],
  );
  assert.equal(
    mock.requests.filter((request) => request.path.startsWith("/posts/7")).length,
    0,
  );
  assert.equal(mock.unexpected.length, 0);
});

test("RES-367 ideas.create posts flat idea attributes and unwraps the idea envelope [op:ideas.create]", async (t) => {
  const mock = createMockHttp(t);
  const payload = {
    title: "Export reports as CSV",
    description: "Download the filtered report.",
  };
  mock.on("POST", "/ideas", { status: 200, body: { idea } });
  const attrs = { ...payload };

  const created = await makeClient().ideas.create(attrs);

  assert.deepEqual(created, idea);
  assert.deepEqual(attrs, payload);
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "POST");
  assert.equal(request.path, "/ideas");
  assert.equal(request.text(), JSON.stringify(payload));
  assert.equal(request.headers["content-type"], "application/json");
  assert.equal(request.headers.authorization, "Bearer tok");
  assert.equal(mock.unexpected.length, 0);
});

test("RES-368 ideas.create surfaces a hidden workspace 404", async (t) => {
  const mock = createMockHttp(t);
  const payload = { title: "Roadmap" };
  mock.on("POST", "/ideas", {
    status: 404,
    body: {
      errors: [
        {
          code: "not_found",
          field: null,
          value: null,
          message: "Couldn't find Idea",
        },
      ],
    },
  });

  await rejectsWith(
    () => makeClient().ideas.create({ title: "Roadmap" }),
    NotFoundError,
    "Couldn't find Idea",
    (error) => {
      assert.equal(error.status, 404);
      assert.equal(error.code, "not_found");
    },
  );
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "POST");
  assert.equal(request.path, "/ideas");
  assert.equal(request.text(), JSON.stringify(payload));
  assert.equal(request.headers["content-type"], "application/json");
  assert.equal(mock.unexpected.length, 0);
});

test("RES-369 ideas.update patches flat idea attributes and unwraps the idea envelope [op:ideas.update]", async (t) => {
  const mock = createMockHttp(t);
  const payload = {
    title: "Export filtered reports as CSV",
    description: "Download the selected rows.",
  };
  const updated = {
    ...idea,
    title: "Export filtered reports as CSV",
    description: "Download the selected rows.",
  };
  mock.on("PATCH", "/ideas/42", { status: 200, body: { idea: updated } });
  const attrs = { ...payload };

  const result = await makeClient().ideas.update(42, attrs);

  assert.deepEqual(result, updated);
  assert.deepEqual(attrs, payload);
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "PATCH");
  assert.equal(request.path, "/ideas/42");
  assert.equal(request.text(), JSON.stringify(payload));
  assert.equal(request.headers["content-type"], "application/json");
  assert.equal(request.headers.authorization, "Bearer tok");
  assert.equal(mock.unexpected.length, 0);
});

test("RES-370 ideas.update clears description with explicit null and preserves description when omitted", async (t) => {
  const mock = createMockHttp(t);
  const nullPayload = { description: null };
  const omittedPayload = { title: "Export filtered reports as CSV" };
  const withoutDescription = { ...idea, description: null };
  const renamed = { ...idea, title: "Export filtered reports as CSV" };
  mock.on("PATCH", "/ideas/42", [
    { status: 200, body: { idea: withoutDescription } },
    { status: 200, body: { idea: renamed } },
  ]);
  const attrs = { title: "Export filtered reports as CSV" };

  const nullResult = await makeClient().ideas.update(42, { description: null });
  const omittedResult = await makeClient().ideas.update(42, attrs);

  assert.equal(nullResult.description, null);
  assert.equal(omittedResult.description, "Download the filtered report.");
  assert.equal("version" in nullResult, false);
  assert.equal("version" in omittedResult, false);
  assert.deepEqual(attrs, omittedPayload);
  assert.equal(mock.requests.length, 2);
  assert.deepEqual(
    mock.requests.map((request) => [request.method, request.path, request.text()]),
    [
      ["PATCH", "/ideas/42", '{"description":null}'],
      ["PATCH", "/ideas/42", JSON.stringify(omittedPayload)],
    ],
  );
  assert.equal(
    mock.requests.filter((request) => request.text() === JSON.stringify(nullPayload))
      .length,
    1,
  );
  assert.equal(
    mock.requests.filter((request) => request.text() === JSON.stringify(omittedPayload))
      .length,
    1,
  );
  assert.ok(
    mock.requests.every(
      (request) =>
        request.headers["content-type"] === "application/json" &&
        request.headers.authorization === "Bearer tok",
    ),
  );
  assert.equal(mock.unexpected.length, 0);
});

test("RES-371 ideas.status_preview posts status and unwraps the review preview [op:ideas.status_preview]", async (t) => {
  const mock = createMockHttp(t);
  const payload = { status: "in_progress" };
  mock.on("POST", "/ideas/42/status_preview", {
    status: 200,
    body: { preview },
  });

  const result = await makeClient().ideas.statusPreview(42, { status: "in_progress" });

  assert.deepEqual(result, preview);
  assert.equal(result.review, "review-token-42");
  assert.equal(result.next_idea, "in_progress");
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "POST");
  assert.equal(request.path, "/ideas/42/status_preview");
  assert.equal(request.text(), JSON.stringify(payload));
  assert.equal(request.headers["content-type"], "application/json");
  assert.equal(request.headers.authorization, "Bearer tok");
  assert.equal(
    mock.requests.filter((item) => item.path.endsWith("/change_status")).length,
    0,
  );
  assert.equal(mock.unexpected.length, 0);
});

test("RES-372 ideas.status_preview preserves explicit false update_both and returns a review without writing", async (t) => {
  const mock = createMockHttp(t);
  const attrs = { status: "in_progress", update_both: false };
  const payload = { status: "in_progress", update_both: false };
  mock.on("POST", "/ideas/42/status_preview", {
    status: 200,
    body: { preview },
  });

  const result = await makeClient().ideas.statusPreview(42, attrs);

  assert.deepEqual(result, preview);
  assert.equal(result.review, "review-token-42");
  assert.equal(result.can_update_both, true);
  assert.equal("version" in result, false);
  assert.deepEqual(attrs, { status: "in_progress", update_both: false });
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "POST");
  assert.equal(request.path, "/ideas/42/status_preview");
  assert.equal(request.text(), JSON.stringify(payload));
  assert.deepEqual(Object.keys(request.json()).sort(), ["status", "update_both"]);
  assert.equal("review" in request.json(), false);
  assert.equal("version" in request.json(), false);
  assert.equal("post" in request.json(), false);
  assert.equal(request.headers["content-type"], "application/json");
  assert.equal(request.headers.authorization, "Bearer tok");
  assert.equal(
    mock.requests.filter(
      (item) =>
        item.path.endsWith("/change_status") ||
        item.method === "GET" ||
        item.path.startsWith("/posts"),
    ).length,
    0,
  );
  assert.equal(mock.unexpected.length, 0);
});

test("RES-373 ideas.change_status applies a caller-approved review and unwraps the updated idea [op:ideas.change_status]", async (t) => {
  const mock = createMockHttp(t);
  const payload = { status: "in_progress", review: "review-token-42" };
  const updated = {
    ...idea,
    status: "in_progress",
    updated_at: "2026-12-29T12:00:00.000Z",
  };
  mock.on("POST", "/ideas/42/change_status", {
    status: 200,
    body: { idea: updated, extra: "ignored" },
  });

  const result = await makeClient().ideas.changeStatus(42, {
    status: "in_progress",
    review: "review-token-42",
  });

  assert.deepEqual(result, updated);
  assert.equal(result.status, "in_progress");
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "POST");
  assert.equal(request.path, "/ideas/42/change_status");
  assert.equal(request.text(), JSON.stringify(payload));
  assert.equal("version" in request.json(), false);
  assert.equal(request.headers["content-type"], "application/json");
  assert.equal(request.headers.authorization, "Bearer tok");
  assert.equal(
    mock.requests.filter(
      (item) => item.path.endsWith("/status_preview") || item.method === "GET",
    ).length,
    0,
  );
  assert.equal(mock.unexpected.length, 0);
});

test("RES-374 ideas.change_status rejects a stale review with 409 and never refreshes or resubmits", async (t) => {
  const mock = createMockHttp(t);
  const payload = { status: "in_progress", review: "stale-review-token" };
  const conflict = {
    errors: [
      {
        code: "not_valid",
        field: "post",
        value: null,
        message: "Feedback changed or already exists",
      },
    ],
  };
  mock.on("POST", "/ideas/42/change_status", {
    status: 409,
    body: conflict,
  });
  const pauses = [];
  const client = makeClient({
    maxRetries: 2,
    pause: (seconds) => pauses.push(seconds),
  });

  await rejectsWith(
    () =>
      client.ideas.changeStatus(42, {
        status: "in_progress",
        review: "stale-review-token",
      }),
    ApiError,
    "Feedback changed or already exists",
    (error) => {
      assert.equal(error.constructor, ApiError);
      assert.equal(error.status, 409);
      assert.equal(error.code, "not_valid");
      assert.deepEqual(error.errors, conflict.errors);
    },
  );
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "POST");
  assert.equal(request.path, "/ideas/42/change_status");
  assert.equal(request.text(), JSON.stringify(payload));
  assert.equal(
    mock.requests.filter(
      (item) =>
        item.method === "GET" ||
        item.path.endsWith("/status_preview") ||
        item.path.endsWith("/change_status") && item !== request,
    ).length,
    0,
  );
  assert.deepEqual(pauses, []);
  assert.equal(mock.unexpected.length, 0);
});

test("ideas resource is stable and rejects invalid ids and non-object attributes before I/O", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();
  const token = "secret-ideas-token";
  const secretClient = new GistClient({ accessToken: token });

  assert.equal(secretClient.ideas, secretClient.ideas);
  assert.equal(typeof secretClient.ideas, "object");
  assert.notEqual(secretClient.ideas, secretClient);
  assert.equal(secretClient.ideas.accessToken, undefined);
  assert.equal(secretClient.ideas.token, undefined);
  assert.ok(!inspect(secretClient.ideas).includes(token));
  assert.ok(!JSON.stringify(secretClient.ideas).includes(token));

  for (const [invalid, ErrorClass, message] of [
    [null, TypeError, "id is required"],
    [undefined, TypeError, "id is required"],
    ["", RangeError, "id is required"],
    [" ", RangeError, "id is required"],
    [".", RangeError, "id is invalid"],
    ["..", RangeError, "id is invalid"],
  ]) {
    await rejectsWith(() => client.ideas.find(invalid), ErrorClass, message);
    await rejectsWith(
      () => client.ideas.update(invalid, { title: "Changed" }),
      ErrorClass,
      message,
    );
    await rejectsWith(
      () => client.ideas.statusPreview(invalid, { status: "planned" }),
      ErrorClass,
      message,
    );
    await rejectsWith(
      () => client.ideas.changeStatus(invalid, { status: "planned", review: "review" }),
      ErrorClass,
      message,
    );
  }
  for (const bad of ["bad", null, []]) {
    await rejectsWith(
      () => client.ideas.create(bad),
      TypeError,
      "attributes must be an object",
    );
    await rejectsWith(
      () => client.ideas.update(42, bad),
      TypeError,
      "attributes must be an object",
    );
    await rejectsWith(
      () => client.ideas.statusPreview(42, bad),
      TypeError,
      "attributes must be an object",
    );
    await rejectsWith(
      () => client.ideas.changeStatus(42, bad),
      TypeError,
      "attributes must be an object",
    );
  }
  assert.equal(mock.requests.length, 0);
  assert.equal(mock.unexpected.length, 0);
});

test("ideas maps scope, hidden workspace and validation failures", async (t) => {
  const mock = createMockHttp(t);
  const forbidden = {
    errors: [{ code: "action_forbidden", message: "Feedback access denied" }],
  };
  const invalid = {
    errors: [{ code: "invalid_record", message: "Invalid Feedback parameters" }],
  };
  mock.on("GET", "/ideas?q=private", {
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
  mock.on("GET", "/ideas?q=hidden", {
    status: 404,
    body: {
      errors: [
        {
          code: "not_found",
          field: null,
          value: null,
          message: "Couldn't find Idea",
        },
      ],
    },
  });
  mock.on("POST", "/ideas", [
    { status: 422, body: invalid },
    { status: 403, body: forbidden },
  ]);
  mock.on("PATCH", "/ideas/42", { status: 403, body: forbidden });
  mock.on("GET", "/ideas?status=unknown", { status: 422, body: invalid });
  mock.on("GET", "/ideas?page=0", { status: 422, body: invalid });
  mock.on("POST", "/ideas/42/status_preview", { status: 403, body: forbidden });
  mock.on("POST", "/ideas/42/change_status", {
    status: 403,
    body: {
      errors: [
        { code: "action_forbidden", message: "This API key is read only" },
      ],
    },
  });
  mock.on("GET", "/ideas/99", {
    status: 404,
    body: {
      errors: [
        {
          code: "not_found",
          field: null,
          value: null,
          message: "Couldn't find Idea",
        },
      ],
    },
  });
  const client = makeClient();

  await rejectsWith(
    () => client.ideas.list({ q: "private" }),
    AuthenticationError,
    "Access token is missing in the request",
    (error) => {
      assert.equal(error.status, 401);
      assert.equal(error.code, "authentication_failed");
    },
  );
  await rejectsWith(
    () => client.ideas.list({ q: "hidden" }),
    NotFoundError,
    "Couldn't find Idea",
    (error) => {
      assert.equal(error.status, 404);
      assert.equal(error.code, "not_found");
    },
  );
  await rejectsWith(
    () => client.ideas.create({ title: "" }),
    UnprocessableEntityError,
    "Invalid Feedback parameters",
    (error) => {
      assert.equal(error.status, 422);
      assert.equal(error.code, "invalid_record");
    },
  );
  await rejectsWith(
    () => client.ideas.create({ title: "Denied" }),
    PermissionError,
    "Feedback access denied",
    (error) => {
      assert.equal(error.status, 403);
      assert.equal(error.code, "action_forbidden");
    },
  );
  await rejectsWith(
    () => client.ideas.update(42, { title: "Denied" }),
    PermissionError,
    "Feedback access denied",
    (error) => {
      assert.equal(error.status, 403);
      assert.equal(error.code, "action_forbidden");
    },
  );
  await rejectsWith(
    () => client.ideas.list({ status: "unknown" }),
    UnprocessableEntityError,
    "Invalid Feedback parameters",
    (error) => {
      assert.equal(error.status, 422);
      assert.equal(error.code, "invalid_record");
    },
  );
  await rejectsWith(
    () => client.ideas.list({ page: 0 }),
    UnprocessableEntityError,
    "Invalid Feedback parameters",
    (error) => {
      assert.equal(error.status, 422);
      assert.equal(error.code, "invalid_record");
    },
  );
  await rejectsWith(
    () => client.ideas.statusPreview(42, { status: "planned" }),
    PermissionError,
    "Feedback access denied",
    (error) => {
      assert.equal(error.status, 403);
      assert.equal(error.code, "action_forbidden");
    },
  );
  await rejectsWith(
    () => client.ideas.changeStatus(42, { status: "planned" }),
    PermissionError,
    "This API key is read only",
    (error) => {
      assert.equal(error.status, 403);
      assert.equal(error.code, "action_forbidden");
    },
  );
  await rejectsWith(
    () => client.ideas.find(99),
    NotFoundError,
    "Couldn't find Idea",
    (error) => {
      assert.equal(error.status, 404);
      assert.equal(error.code, "not_found");
    },
  );
  assert.equal(mock.requests.length, 10);
  assert.deepEqual(
    mock.requests.map((request) => [request.method, request.path, request.text()]),
    [
      ["GET", "/ideas?q=private", ""],
      ["GET", "/ideas?q=hidden", ""],
      ["POST", "/ideas", '{"title":""}'],
      ["POST", "/ideas", '{"title":"Denied"}'],
      ["PATCH", "/ideas/42", '{"title":"Denied"}'],
      ["GET", "/ideas?status=unknown", ""],
      ["GET", "/ideas?page=0", ""],
      ["POST", "/ideas/42/status_preview", '{"status":"planned"}'],
      ["POST", "/ideas/42/change_status", '{"status":"planned"}'],
      ["GET", "/ideas/99", ""],
    ],
  );
  assert.ok(
    mock.requests
      .filter((request) => request.method === "GET")
      .every((request) => !("content-type" in request.headers)),
  );
  assert.ok(
    mock.requests
      .filter((request) => request.method !== "GET")
      .every((request) => request.headers["content-type"] === "application/json"),
  );
  assert.equal(mock.unexpected.length, 0);
});

test("ideas requires explicit caller approval between preview and change", async (t) => {
  const mock = createMockHttp(t);
  const plannedPreview = { ...preview, next_idea: "planned" };
  const invalid = {
    errors: [{ code: "invalid_record", message: "Invalid Feedback parameters" }],
  };
  const conflict = {
    errors: [
      {
        code: "not_valid",
        field: "post",
        value: null,
        message: "Feedback changed or already exists",
      },
    ],
  };
  mock.on("POST", "/ideas/42/status_preview", [
    { status: 200, body: { preview: plannedPreview } },
    { status: 409, body: conflict },
  ]);
  mock.on("POST", "/ideas/42/change_status", [
    { status: 422, body: invalid },
    { status: 200, body: { idea: { ...idea, status: "planned" } } },
  ]);
  mock.on("PATCH", "/ideas/42", { status: 422, body: invalid });
  const client = makeClient();

  const reviewed = await client.ideas.statusPreview(42, { status: "planned" });
  assert.equal(reviewed.review, "review-token-42");

  await rejectsWith(
    () => client.ideas.statusPreview(42, { status: "planned", update_both: true }),
    ApiError,
    "Feedback changed or already exists",
    (error) => {
      assert.equal(error.constructor, ApiError);
      assert.equal(error.status, 409);
      assert.equal(error.code, "not_valid");
    },
  );
  await rejectsWith(
    () => client.ideas.changeStatus(42, { status: "planned" }),
    UnprocessableEntityError,
    "Invalid Feedback parameters",
    (error) => {
      assert.equal(error.status, 422);
      assert.equal(error.code, "invalid_record");
    },
  );
  const changed = await client.ideas.changeStatus(42, {
    status: "planned",
    review: reviewed.review,
  });
  assert.equal(changed.status, "planned");
  await rejectsWith(
    () => client.ideas.update(42, { title: "Changed", status: "shipped" }),
    UnprocessableEntityError,
    "Invalid Feedback parameters",
    (error) => {
      assert.equal(error.status, 422);
      assert.equal(error.message, "Invalid Feedback parameters");
    },
  );
  assert.equal(mock.requests.length, 5);
  assert.deepEqual(
    mock.requests.map((request) => [request.method, request.path, request.text()]),
    [
      [
        "POST",
        "/ideas/42/status_preview",
        '{"status":"planned"}',
      ],
      [
        "POST",
        "/ideas/42/status_preview",
        '{"status":"planned","update_both":true}',
      ],
      ["POST", "/ideas/42/change_status", '{"status":"planned"}'],
      [
        "POST",
        "/ideas/42/change_status",
        '{"status":"planned","review":"review-token-42"}',
      ],
      ["PATCH", "/ideas/42", '{"title":"Changed","status":"shipped"}'],
    ],
  );
  assert.equal(mock.unexpected.length, 0);
});

test("ideas retries 429 writes and transient GET failures", async (t) => {
  const mock = createMockHttp(t);
  const pauses = [];
  const client = makeClient({
    maxRetries: 2,
    pause: (seconds) => pauses.push(seconds),
  });
  const plannedPreview = { ...preview, next_idea: "planned" };
  mock.on("GET", "/ideas?q=retry", [
    { status: 503, body: { status: "error", errors: "Unavailable" } },
    { status: 200, body: { ideas: [], total_count: 0, pages: {} } },
  ]);
  mock.on("POST", "/ideas", [
    { status: 429, body: { message: "Too many requests" } },
    { status: 200, body: { idea } },
  ]);
  mock.on("PATCH", "/ideas/42", [
    { status: 429, body: { message: "Too many requests" } },
    { status: 200, body: { idea: { ...idea, title: "Updated" } } },
  ]);
  mock.on("POST", "/ideas/42/status_preview", [
    { status: 429, body: { message: "Too many requests" } },
    { status: 200, body: { preview: plannedPreview } },
  ]);
  mock.on("POST", "/ideas/42/change_status", [
    { status: 429, body: { message: "Too many requests" } },
    { status: 200, body: { idea: { ...idea, status: "planned" } } },
  ]);

  const list = await client.ideas.list({ q: "retry" });
  assert.deepEqual(list.records, []);
  assert.deepEqual(await client.ideas.create({ title: "Retry" }), idea);
  assert.equal((await client.ideas.update(42, { title: "Updated" })).title, "Updated");
  assert.deepEqual(
    await client.ideas.statusPreview(42, { status: "planned" }),
    plannedPreview,
  );
  assert.equal(
    (
      await client.ideas.changeStatus(42, {
        status: "planned",
        review: "review-token-42",
      })
    ).status,
    "planned",
  );
  assert.equal(mock.requests.length, 10);
  assert.deepEqual(
    mock.requests.map((request) => [request.method, request.path, request.text()]),
    [
      ["GET", "/ideas?q=retry", ""],
      ["GET", "/ideas?q=retry", ""],
      ["POST", "/ideas", '{"title":"Retry"}'],
      ["POST", "/ideas", '{"title":"Retry"}'],
      ["PATCH", "/ideas/42", '{"title":"Updated"}'],
      ["PATCH", "/ideas/42", '{"title":"Updated"}'],
      ["POST", "/ideas/42/status_preview", '{"status":"planned"}'],
      ["POST", "/ideas/42/status_preview", '{"status":"planned"}'],
      [
        "POST",
        "/ideas/42/change_status",
        '{"status":"planned","review":"review-token-42"}',
      ],
      [
        "POST",
        "/ideas/42/change_status",
        '{"status":"planned","review":"review-token-42"}',
      ],
    ],
  );
  assert.equal(pauses.length, 5);
  assert.ok(pauses[0] >= 0.5 && pauses[0] <= 0.625);
  assert.deepEqual(pauses.slice(1), [1, 1, 1, 1]);
  assert.equal(mock.unexpected.length, 0);
});

test("ideas writes do not retry after a lost response or 503 with retries enabled", async (t) => {
  const mock = createMockHttp(t);
  const timeout = Object.assign(new Error("timed out"), { code: "ETIMEDOUT" });
  const pauses = [];
  const client = makeClient({
    maxRetries: 2,
    pause: (seconds) => pauses.push(seconds),
  });
  mock.on("POST", "/ideas", { fail: timeout, phase: "request" });
  mock.on("PATCH", "/ideas/42", {
    status: 503,
    body: { status: "error", errors: "Unavailable" },
  });
  mock.on("POST", "/ideas/42/status_preview", {
    fail: timeout,
    phase: "request",
  });
  mock.on("POST", "/ideas/42/change_status", {
    status: 503,
    body: { status: "error", errors: "Unavailable" },
  });

  await assert.rejects(
    () => client.ideas.create({ title: "Lost" }),
    (error) => {
      assert.ok(error instanceof ConnectionError);
      assert.equal(error.cause, timeout);
      assert.equal(error.message, "read timeout: timed out");
      return true;
    },
  );
  await rejectsWith(
    () => client.ideas.update(42, { title: "Lost" }),
    ServerError,
    "Unavailable",
    (error) => {
      assert.equal(error.status, 503);
    },
  );
  await assert.rejects(
    () => client.ideas.statusPreview(42, { status: "planned" }),
    (error) => {
      assert.ok(error instanceof ConnectionError);
      assert.equal(error.cause, timeout);
      assert.equal(error.message, "read timeout: timed out");
      return true;
    },
  );
  await rejectsWith(
    () =>
      client.ideas.changeStatus(42, {
        status: "planned",
        review: "lost-review",
      }),
    ServerError,
    "Unavailable",
    (error) => {
      assert.equal(error.status, 503);
    },
  );
  assert.equal(mock.requests.length, 4);
  assert.deepEqual(
    mock.requests.map((request) => [request.method, request.path, request.text()]),
    [
      ["POST", "/ideas", '{"title":"Lost"}'],
      ["PATCH", "/ideas/42", '{"title":"Lost"}'],
      ["POST", "/ideas/42/status_preview", '{"status":"planned"}'],
      [
        "POST",
        "/ideas/42/change_status",
        '{"status":"planned","review":"lost-review"}',
      ],
    ],
  );
  assert.deepEqual(pauses, []);
  assert.equal(mock.unexpected.length, 0);
});
