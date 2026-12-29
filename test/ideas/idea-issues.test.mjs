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

const linearIssue = {
  id: 7,
  provider: "linear",
  identifier: "ENG-7",
  title: "Export reports",
  url: "https://linear.app/acme/issue/ENG-7",
  state: "In Progress",
  state_type: "started",
  sync: false,
  updated_at: "2026-12-01T09:00:00.000Z",
};
const externalIssue = {
  ...linearIssue,
  id: 8,
  provider: "app-27",
  external_id: "ext-7",
  url: "https://issues.example/E-7",
};
const githubIssue = {
  ...linearIssue,
  id: 9,
  provider: "github",
  identifier: "acme/widgets#8",
  url: "https://github.com/acme/widgets/issues/8",
};
const jiraIssue = {
  ...linearIssue,
  id: 10,
  provider: "jira",
  url: "https://acme.atlassian.net/browse/ENG-7",
};
const providerSummary = {
  provider: "app-27",
  name: "Acme Issues",
  revision: "r1",
  states: ["open", "started"],
  enabled: true,
  mapping: {},
};
const githubDestination = {
  repository: "acme/widgets",
  repository_id: "33",
  visibility: "private",
};
const jiraDestination = {
  site_id: "site-1",
  project_id: "100",
  project_name: "ENG",
  issue_type_id: "10001",
  issue_type_name: "Task",
  create_enabled: true,
  required_fields: [],
  revision: "jira-r1",
};
const updatedList = {
  issues: [linearIssue, externalIssue, githubIssue, jiraIssue],
  providers: [providerSummary],
  github_destination: githubDestination,
  jira_destination: jiraDestination,
  extra: "kept",
};

test("RES-375 ideaIssues.list fetches the whole issues body without paging or unwrapping [op:idea_issues.list]", async (t) => {
  const mock = createMockHttp(t);
  const url = "/ideas/42/issues";
  const body = { issues: [linearIssue] };
  mock.on("GET", url, { status: 200, body });

  const result = await makeClient().ideaIssues.list(42);

  assert.deepEqual(result, body);
  assert.equal(result instanceof Page, false);
  assert.equal("nextPage" in result, false);
  assert.equal("next_page" in result, false);
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "GET");
  assert.equal(request.path, url);
  assert.equal(request.headers.authorization, "Bearer tok");
  assert.equal("content-type" in request.headers, false);
  assert.equal(request.url, "https://api.getgist.com/ideas/42/issues");
  assert.equal(mock.unexpected.length, 0);
});

test("RES-376 ideaIssues.list preserves providers and destinations metadata alongside issues", async (t) => {
  const mock = createMockHttp(t);
  const url = "/ideas/42/issues";
  mock.on("GET", url, { status: 200, body: updatedList });

  const result = await makeClient().ideaIssues.list(42);

  assert.deepEqual(result, updatedList);
  assert.deepEqual(result.providers, [providerSummary]);
  assert.deepEqual(result.github_destination, githubDestination);
  assert.deepEqual(result.jira_destination, jiraDestination);
  assert.equal(result.extra, "kept");
  assert.equal(result instanceof Page, false);
  assert.equal(typeof result.nextPage, "undefined");
  assert.equal(mock.requests.length, 1);
  assert.deepEqual(
    mock.requests.map((request) => [request.method, request.path]),
    [["GET", url]],
  );
  assert.equal(mock.unexpected.length, 0);
});

test("RES-377 ideaIssues.search posts provider and query and returns the whole issues body [op:idea_issues.search]", async (t) => {
  const mock = createMockHttp(t);
  const url = "/ideas/42/issues/search";
  const payload = { provider: "app-27", query: "Export report" };
  const issue = {
    external_id: "ext-7",
    identifier: "ENG-7",
    title: "Export report",
    url: "https://issues.example/E-7",
    state: "Open",
    state_type: "open",
  };
  const body = { issues: [issue] };
  mock.on("POST", url, { status: 200, body });
  const attrs = { ...payload };

  const result = await makeClient().ideaIssues.search(42, attrs);

  assert.deepEqual(result, body);
  assert.deepEqual(attrs, payload);
  assert.equal(result instanceof Page, false);
  assert.equal("nextPage" in result, false);
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "POST");
  assert.equal(request.path, url);
  assert.equal(request.headers.authorization, "Bearer tok");
  assert.equal(request.headers["content-type"], "application/json");
  assert.equal(request.text(), JSON.stringify(payload));
  assert.equal(mock.requests.filter((entry) => entry.method === "GET").length, 0);
  assert.equal(mock.unexpected.length, 0);
});

test("RES-378 ideaIssues.search works with a read-only key as a single POST and never paginates", async (t) => {
  const mock = createMockHttp(t);
  const url = "/ideas/42/issues/search";
  const payload = { provider: "app-27", query: "Export" };
  const secondIssue = {
    ...externalIssue,
    id: 12,
    external_id: "ext-12",
    identifier: "ENG-12",
  };
  const body = {
    issues: [externalIssue, secondIssue],
    providers: [providerSummary],
    extra: "kept",
  };
  mock.on("POST", url, { status: 200, body });
  const attrs = { ...payload };
  const readonly = new GistClient({ accessToken: "sk-gist-read-only" });

  const result = await readonly.ideaIssues.search(42, attrs);

  assert.deepEqual(result, body);
  assert.deepEqual(
    result.issues.map((issue) => issue.external_id),
    ["ext-7", "ext-12"],
  );
  assert.deepEqual(attrs, payload);
  assert.equal(result instanceof Page, false);
  assert.equal("nextPage" in result, false);
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "POST");
  assert.equal(request.path, url);
  assert.equal(request.headers.authorization, "Bearer sk-gist-read-only");
  assert.equal(request.headers["content-type"], "application/json");
  assert.equal(request.text(), JSON.stringify(payload));
  assert.equal(mock.requests.filter((entry) => entry.method === "GET").length, 0);
  assert.equal(mock.unexpected.length, 0);
});

test("RES-379 ideaIssues.create links a Linear issue with one POST and returns the whole updated list result [op:idea_issues.create]", async (t) => {
  const mock = createMockHttp(t);
  const url = "/ideas/42/issues";
  const payload = { identifier: "ENG-7" };
  const body = {
    issues: [linearIssue],
    jira_destination: { revision: "jira-r1", required_fields: [] },
  };
  mock.on("POST", url, { status: 200, body });
  const attrs = { ...payload };

  const result = await makeClient().ideaIssues.create(42, attrs);

  assert.deepEqual(result, body);
  assert.deepEqual(result.jira_destination, {
    revision: "jira-r1",
    required_fields: [],
  });
  assert.deepEqual(attrs, payload);
  assert.equal(result instanceof Page, false);
  assert.equal("nextPage" in result, false);
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "POST");
  assert.equal(request.path, url);
  assert.equal(request.headers.authorization, "Bearer tok");
  assert.equal(request.headers["content-type"], "application/json");
  assert.equal(request.text(), JSON.stringify(payload));
  assert.equal(mock.requests.filter((entry) => entry.method === "GET").length, 0);
  assert.equal(mock.unexpected.length, 0);
});

test("RES-380 ideaIssues.create links and creates across Linear, GitHub, Jira and external providers and surfaces stale and reused-key conflicts", async (t) => {
  const mock = createMockHttp(t);
  const url = "/ideas/42/issues";
  const headers = {
    authorization: "Bearer tok",
    "content-type": "application/json",
  };
  const conflict = {
    errors: [
      {
        code: "not_valid",
        field: "issue",
        value: null,
        message: "Check the linked issues and request ID",
      },
    ],
  };
  mock.on("POST", url, [
    ...Array.from({ length: 7 }, () => ({ status: 200, body: updatedList })),
    { status: 409, body: conflict },
    { status: 409, body: conflict },
  ]);
  const client = makeClient({ maxRetries: 2 });

  const linearPayload = {
    title: "Export reports",
    request_id: "create-1",
    confirm: true,
    destination: "linear-destination-v1",
    projects_developer_app_id: 9,
  };
  const linearAttrs = { ...linearPayload };
  assert.deepEqual(await client.ideaIssues.create(42, linearAttrs), updatedList);
  assert.deepEqual(linearAttrs, linearPayload);

  const githubLinkPayload = {
    provider: "github",
    identifier: "#8",
    github_revision: "gh-r1",
  };
  const githubLinkAttrs = { ...githubLinkPayload };
  const githubLink = await client.ideaIssues.create(42, githubLinkAttrs);
  assert.deepEqual(githubLink, updatedList);
  assert.deepEqual(githubLinkAttrs, githubLinkPayload);
  const destination = githubLink.github_destination;
  assert.deepEqual(destination, githubDestination);

  const githubCreatePayload = {
    provider: "github",
    title: "Export reports",
    request_id: "gh-1",
    confirm: true,
    repository: destination.repository,
    repository_id: destination.repository_id,
    visibility: destination.visibility,
  };
  assert.deepEqual(
    await client.ideaIssues.create(42, { ...githubCreatePayload }),
    updatedList,
  );

  const jiraLinkPayload = {
    provider: "jira",
    identifier: "ENG-7",
    jira_revision: "jira-r1",
    confirm: true,
  };
  assert.deepEqual(
    await client.ideaIssues.create(42, { ...jiraLinkPayload }),
    updatedList,
  );

  const jiraFields = { priority: "3", customfield_1: 2.5 };
  const jiraCreatePayload = {
    provider: "jira",
    title: "Export reports",
    request_id: "jira-1",
    confirm: true,
    jira_revision: "jira-r1",
    fields: jiraFields,
  };
  const jiraCreateAttrs = { ...jiraCreatePayload };
  assert.deepEqual(await client.ideaIssues.create(42, jiraCreateAttrs), updatedList);
  assert.deepEqual(jiraFields, { priority: "3", customfield_1: 2.5 });
  assert.deepEqual(jiraCreateAttrs, {
    ...jiraCreatePayload,
    fields: { priority: "3", customfield_1: 2.5 },
  });

  const externalLinkPayload = {
    provider: "app-27",
    provider_revision: "r1",
    identifier: "stable-id",
    confirm: true,
  };
  assert.deepEqual(
    await client.ideaIssues.create(42, { ...externalLinkPayload }),
    updatedList,
  );

  const externalCreatePayload = {
    provider: "app-27",
    provider_revision: "r1",
    title: "Export reports",
    request_id: "app-1",
    confirm: true,
  };
  assert.deepEqual(
    await client.ideaIssues.create(42, { ...externalCreatePayload }),
    updatedList,
  );

  const conflictDetails = {
    code: "not_valid",
    field: "issue",
    message: "Check the linked issues and request ID",
  };
  const expectConflict = async (attrs) => {
    await assert.rejects(
      () => client.ideaIssues.create(42, attrs),
      (error) => {
        assert.ok(error instanceof ApiError);
        assert.equal(error.constructor, ApiError);
        assert.equal(error.status, 409);
        assert.equal(error.code, conflictDetails.code);
        assert.equal(error.message, "Check the linked issues and request ID");
        assert.equal(error.errors[0].field, conflictDetails.field);
        assert.deepEqual(error.errors, conflict.errors);
        return true;
      },
    );
  };
  const stalePayload = {
    provider: "jira",
    title: "Export reports",
    request_id: "jira-2",
    confirm: true,
    jira_revision: "jira-stale",
    fields: {},
  };
  const staleAttrs = { ...stalePayload, fields: {} };
  await expectConflict(staleAttrs);
  assert.deepEqual(staleAttrs, stalePayload);

  const reusedPayload = {
    provider: "app-27",
    provider_revision: "r1",
    title: "Different title",
    request_id: "app-1",
    confirm: true,
  };
  const reusedAttrs = { ...reusedPayload };
  await expectConflict(reusedAttrs);
  assert.deepEqual(reusedAttrs, reusedPayload);

  const expectedPayloads = [
    linearPayload,
    githubLinkPayload,
    githubCreatePayload,
    jiraLinkPayload,
    jiraCreatePayload,
    externalLinkPayload,
    externalCreatePayload,
    stalePayload,
    reusedPayload,
  ];
  assert.equal(mock.requests.length, expectedPayloads.length);
  expectedPayloads.forEach((payload, index) => {
    const request = mock.requests[index];
    assert.equal(request.method, "POST");
    assert.equal(request.path, url);
    assert.equal(request.headers.authorization, headers.authorization);
    assert.equal(
      request.headers["content-type"],
      headers["content-type"],
    );
    assert.equal(request.text(), JSON.stringify(payload));
  });
  const jiraRequestBody = JSON.parse(mock.requests[4].text()).fields;
  assert.equal(typeof jiraRequestBody.priority, "string");
  assert.equal(jiraRequestBody.priority, "3");
  assert.equal(typeof jiraRequestBody.customfield_1, "number");
  assert.equal(jiraRequestBody.customfield_1, 2.5);
  assert.equal(mock.requests.filter((entry) => entry.method === "GET").length, 0);
  assert.equal(mock.unexpected.length, 0);
});

test("ideaIssues resource is stable and rejects invalid ids and non-object attributes before I/O", async (t) => {
  const mock = createMockHttp(t);
  const token = "secret-idea-issues-token";
  const client = new GistClient({ accessToken: token });

  assert.equal(client.ideaIssues, client.ideaIssues);
  assert.equal(typeof client.ideaIssues, "object");
  assert.notEqual(client.ideaIssues, null);
  assert.notEqual(client.ideaIssues, client);
  assert.equal(Object.getPrototypeOf(client.ideaIssues), Object.prototype);
  assert.deepEqual(Object.keys(client.ideaIssues).sort(), [
    "create",
    "list",
    "search",
  ]);
  assert.equal(client.ideaIssues.accessToken, undefined);
  assert.equal(client.ideaIssues.token, undefined);
  assert.equal("transport" in client.ideaIssues, false);
  for (const text of [
    inspect(client.ideaIssues),
    inspect(client.ideaIssues, { depth: null, showHidden: true }),
    String(client.ideaIssues),
    JSON.stringify(client.ideaIssues),
  ]) {
    assert.equal(text.includes(token), false);
  }

  for (const [invalid, ErrorClass, message] of [
    [null, TypeError, "idea_id is required"],
    [undefined, TypeError, "idea_id is required"],
    ["", RangeError, "idea_id is required"],
    [" ", RangeError, "idea_id is required"],
    [".", RangeError, "idea_id is invalid"],
    ["..", RangeError, "idea_id is invalid"],
    [true, TypeError, "idea_id must be a string or integer"],
    [1.5, TypeError, "idea_id must be a string or integer"],
  ]) {
    await rejectsWith(() => client.ideaIssues.list(invalid), ErrorClass, message);
    await rejectsWith(
      () => client.ideaIssues.search(invalid, { provider: "app-27", query: "Export" }),
      ErrorClass,
      message,
    );
    await rejectsWith(
      () => client.ideaIssues.create(invalid, { identifier: "ENG-7" }),
      ErrorClass,
      message,
    );
  }
  for (const bad of ["bad", null, []]) {
    await rejectsWith(
      () => client.ideaIssues.search(42, bad),
      TypeError,
      "attributes must be an object",
    );
    await rejectsWith(
      () => client.ideaIssues.create(42, bad),
      TypeError,
      "attributes must be an object",
    );
  }
  assert.equal(mock.requests.length, 0);
  assert.equal(mock.unexpected.length, 0);
});

test("ideaIssues percent-encodes the idea_id path segment once", async (t) => {
  const mock = createMockHttp(t);
  const url = "/ideas/a%2Fb/issues";
  mock.on("GET", url, { status: 200, body: { issues: [] } });

  const result = await makeClient().ideaIssues.list("a/b");

  assert.deepEqual(result, { issues: [] });
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.requests[0].method, "GET");
  assert.equal(mock.requests[0].path, url);
  assert.equal(mock.requests[0].url, `https://api.getgist.com${url}`);
  assert.equal(mock.unexpected.length, 0);
});

test("ideaIssues maps scope, read-only, hidden workspace, validation and provider errors", async (t) => {
  const mock = createMockHttp(t);
  const readonly = new GistClient({ accessToken: "sk-gist-read-only" });
  const forbidden = {
    errors: [{ code: "action_forbidden", message: "Feedback access denied" }],
  };
  const readOnlyError = {
    errors: [
      { code: "action_forbidden", message: "This API key is read only" },
    ],
  };
  const invalid = {
    errors: [{ code: "invalid_record", message: "Invalid Feedback parameters" }],
  };
  const notFound = {
    errors: [
      {
        code: "not_found",
        field: null,
        value: null,
        message: "Couldn't find IdeaIssue",
      },
    ],
  };
  const unavailable = {
    errors: [
      {
        code: "service_unavailable",
        message: "The issue provider is temporarily unavailable",
      },
    ],
  };
  const confirmFalsePayload = {
    provider: "jira",
    identifier: "ENG-7",
    jira_revision: "jira-r1",
    confirm: false,
  };
  const nestedFields = { team: [1] };
  const nestedPayload = {
    provider: "jira",
    title: "Export",
    request_id: "jira-1",
    confirm: true,
    jira_revision: "jira-r1",
    fields: nestedFields,
  };
  mock.on("POST", "/ideas/42/issues", {
    status: 403,
    body: readOnlyError,
  });
  mock.on("POST", "/ideas/43/issues", { status: 403, body: forbidden });
  mock.on("POST", "/ideas/44/issues/search", { status: 403, body: forbidden });
  mock.on("GET", "/ideas/45/issues", { status: 404, body: notFound });
  mock.on("POST", "/ideas/46/issues/search", { status: 422, body: invalid });
  mock.on("POST", "/ideas/47/issues", { status: 422, body: invalid });
  mock.on("POST", "/ideas/48/issues", { status: 422, body: invalid });
  mock.on("GET", "/ideas/49/issues", {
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
  mock.on("POST", "/ideas/50/issues", { status: 503, body: unavailable });
  mock.on("GET", "/ideas/51/issues", {
    status: 200,
    body: { errors: ["Something went wrong. Please try again later."] },
  });
  const preserved = { issues: [], errors: ["partial note"], extra: "kept" };
  mock.on("GET", "/ideas/52/issues", { status: 200, body: preserved });
  const client = makeClient();

  await rejectsWith(
    () => readonly.ideaIssues.create(42, { identifier: "ENG-7" }),
    PermissionError,
    "This API key is read only",
    (error) => {
      assert.equal(error.status, 403);
      assert.equal(error.code, "action_forbidden");
    },
  );
  await rejectsWith(
    () => client.ideaIssues.create(43, { identifier: "ENG-7" }),
    PermissionError,
    "Feedback access denied",
    (error) => {
      assert.equal(error.status, 403);
      assert.equal(error.code, "action_forbidden");
    },
  );
  await rejectsWith(
    () => client.ideaIssues.search(44, { provider: "app-27", query: "Export" }),
    PermissionError,
    "Feedback access denied",
    (error) => {
      assert.equal(error.status, 403);
      assert.equal(error.code, "action_forbidden");
    },
  );
  await rejectsWith(
    () => client.ideaIssues.list(45),
    NotFoundError,
    "Couldn't find IdeaIssue",
    (error) => {
      assert.equal(error.status, 404);
      assert.equal(error.code, "not_found");
    },
  );
  await rejectsWith(
    () => client.ideaIssues.search(46, { provider: "linear", query: "Export" }),
    UnprocessableEntityError,
    "Invalid Feedback parameters",
    (error) => {
      assert.equal(error.status, 422);
      assert.equal(error.code, "invalid_record");
    },
  );
  const confirmFalseAttrs = { ...confirmFalsePayload };
  await rejectsWith(
    () => client.ideaIssues.create(47, confirmFalseAttrs),
    UnprocessableEntityError,
    "Invalid Feedback parameters",
    (error) => {
      assert.equal(error.status, 422);
      assert.equal(error.code, "invalid_record");
    },
  );
  assert.deepEqual(confirmFalseAttrs, confirmFalsePayload);
  await rejectsWith(
    () => client.ideaIssues.create(48, { ...nestedPayload }),
    UnprocessableEntityError,
    "Invalid Feedback parameters",
    (error) => {
      assert.equal(error.status, 422);
      assert.equal(error.message, "Invalid Feedback parameters");
    },
  );
  assert.deepEqual(nestedFields, { team: [1] });
  await rejectsWith(
    () => client.ideaIssues.list(49),
    AuthenticationError,
    "Access token is missing in the request",
    (error) => {
      assert.equal(error.status, 401);
      assert.equal(error.code, "authentication_failed");
    },
  );
  await rejectsWith(
    () => client.ideaIssues.create(50, { identifier: "ENG-7" }),
    ServerError,
    "The issue provider is temporarily unavailable",
    (error) => {
      assert.equal(error.status, 503);
      assert.equal(error.code, "service_unavailable");
    },
  );
  await rejectsWith(
    () => client.ideaIssues.list(51),
    UnprocessableEntityError,
    "Something went wrong. Please try again later.",
    (error) => {
      assert.equal(error.status, 200);
    },
  );
  assert.deepEqual(await client.ideaIssues.list(52), preserved);

  assert.equal(mock.requests.length, 11);
  assert.deepEqual(
    mock.requests.map((request) => [request.method, request.path]),
    [
      ["POST", "/ideas/42/issues"],
      ["POST", "/ideas/43/issues"],
      ["POST", "/ideas/44/issues/search"],
      ["GET", "/ideas/45/issues"],
      ["POST", "/ideas/46/issues/search"],
      ["POST", "/ideas/47/issues"],
      ["POST", "/ideas/48/issues"],
      ["GET", "/ideas/49/issues"],
      ["POST", "/ideas/50/issues"],
      ["GET", "/ideas/51/issues"],
      ["GET", "/ideas/52/issues"],
    ],
  );
  assert.equal(
    mock.requests[0].headers.authorization,
    "Bearer sk-gist-read-only",
  );
  assert.equal(
    mock.requests[0].text(),
    JSON.stringify({ identifier: "ENG-7" }),
  );
  assert.equal(
    mock.requests[4].text(),
    JSON.stringify({ provider: "linear", query: "Export" }),
  );
  assert.equal(
    mock.requests[5].text(),
    JSON.stringify(confirmFalsePayload),
  );
  assert.equal(JSON.parse(mock.requests[5].text()).confirm, false);
  assert.equal(
    mock.requests[6].text(),
    JSON.stringify(nestedPayload),
  );
  assert.ok(
    mock.requests
      .filter((request) => request.method === "GET")
      .every((request) => !("content-type" in request.headers)),
  );
  assert.ok(
    mock.requests
      .filter((request) => request.method === "POST")
      .every((request) => request.headers["content-type"] === "application/json"),
  );
  assert.equal(mock.unexpected.length, 0);
});

test("ideaIssues retries GET list and 429 writes without replaying search or ambiguous writes", async (t) => {
  const mock = createMockHttp(t);
  const timeout = Object.assign(new Error("timed out"), { code: "ETIMEDOUT" });
  const pauses = [];
  const retrying = makeClient({
    maxRetries: 2,
    pause: (seconds) => pauses.push(seconds),
  });
  const unavailable = { status: "error", errors: "Unavailable" };
  mock.on("GET", "/ideas/42/issues", [
    { status: 503, body: unavailable },
    { status: 200, body: { issues: [] } },
  ]);
  mock.on("POST", "/ideas/42/issues/search", [
    { status: 503, body: unavailable },
    { fail: timeout, phase: "request" },
  ]);
  mock.on("POST", "/ideas/42/issues", [
    { status: 503, body: unavailable },
    { fail: timeout, phase: "request" },
    { status: 429, body: { message: "Too many requests" } },
    { status: 200, body: { issues: [linearIssue] } },
  ]);

  assert.deepEqual(await retrying.ideaIssues.list(42), { issues: [] });
  await rejectsWith(
    () =>
      retrying.ideaIssues.search(42, {
        provider: "app-27",
        query: "lost",
      }),
    ServerError,
    "Unavailable",
    (error) => {
      assert.equal(error.status, 503);
    },
  );
  await assert.rejects(
    () =>
      retrying.ideaIssues.search(42, {
        provider: "app-27",
        query: "timeout",
      }),
    (error) => {
      assert.ok(error instanceof ConnectionError);
      assert.equal(error.cause, timeout);
      assert.equal(error.message, "read timeout: timed out");
      return true;
    },
  );
  await rejectsWith(
    () => retrying.ideaIssues.create(42, { identifier: "ENG-7" }),
    ServerError,
    "Unavailable",
    (error) => {
      assert.equal(error.status, 503);
    },
  );
  await assert.rejects(
    () => retrying.ideaIssues.create(42, { identifier: "ENG-8" }),
    (error) => {
      assert.ok(error instanceof ConnectionError);
      assert.equal(error.cause, timeout);
      assert.equal(error.message, "read timeout: timed out");
      return true;
    },
  );
  assert.deepEqual(
    await retrying.ideaIssues.create(42, { identifier: "ENG-9" }),
    { issues: [linearIssue] },
  );

  assert.equal(mock.requests.length, 8);
  assert.deepEqual(
    mock.requests.map((request) => [request.method, request.path, request.text()]),
    [
      ["GET", "/ideas/42/issues", ""],
      ["GET", "/ideas/42/issues", ""],
      [
        "POST",
        "/ideas/42/issues/search",
        JSON.stringify({ provider: "app-27", query: "lost" }),
      ],
      [
        "POST",
        "/ideas/42/issues/search",
        JSON.stringify({ provider: "app-27", query: "timeout" }),
      ],
      ["POST", "/ideas/42/issues", JSON.stringify({ identifier: "ENG-7" })],
      ["POST", "/ideas/42/issues", JSON.stringify({ identifier: "ENG-8" })],
      ["POST", "/ideas/42/issues", JSON.stringify({ identifier: "ENG-9" })],
      ["POST", "/ideas/42/issues", JSON.stringify({ identifier: "ENG-9" })],
    ],
  );
  assert.equal(pauses.length, 2);
  assert.ok(pauses[0] >= 0.5 && pauses[0] <= 0.625);
  assert.equal(pauses[1], 1);
  assert.equal(mock.unexpected.length, 0);
});
