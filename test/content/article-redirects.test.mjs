import assert from "node:assert/strict";
import test from "node:test";
import {
  ConnectionError,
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

const redirect = {
  id: 8,
  source_id: 42,
  from_url: "https://help.example.org/en/article/42-old",
  locale: "en",
  target_type: "article",
  target_id: 71,
  anchor: "tags",
  target_title: "New guide",
  to_url: "https://help.example.org/en/article/71-new-guide#tags",
  status: "active",
  created_at: "2026-12-27T09:00:00Z",
  updated_at: "2026-12-27T09:00:00Z",
};

test("RES-311 article_redirects.list requests redirects with query params and returns a Page [op:article_redirects.list]", async (t) => {
  const mock = createMockHttp(t);
  const url = "https://api.getgist.com/article_redirects?page=2&per_page=10";
  const page = { first: url, last: url };
  mock.on("GET", "/article_redirects?page=2&per_page=10", {
    status: 200,
    body: { redirects: [redirect], total_count: 1, page },
  });

  const list = await makeClient().articleRedirects.list({ page: 2, per_page: 10 });

  assert.ok(list instanceof Page);
  assert.deepEqual(list.records, [redirect]);
  assert.deepEqual(list.pages, page);
  assert.equal(list.hasNextPage(), false);
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "GET");
  assert.equal(request.path, "/article_redirects?page=2&per_page=10");
  assert.equal(request.headers.authorization, "Bearer tok");
  assert.equal("content-type" in request.headers, false);
  assert.equal(mock.unexpected.length, 0);
});

test("RES-312 article_redirects.list preserves locale and literal q when following page.next", async (t) => {
  const mock = createMockHttp(t);
  const firstPath = "/article_redirects?locale=en&q=100%25+old&page=1&per_page=1";
  const nextPath = "/article_redirects?locale=en&q=100%25+old&page=2&per_page=1";
  const nextUrl = `https://api.getgist.com${nextPath}`;
  const secondRedirect = { ...redirect, id: 9, source_id: 43 };
  mock.on("GET", firstPath, {
    status: 200,
    body: {
      redirects: [redirect],
      total_count: 2,
      page: { next: nextUrl },
    },
  });
  mock.on("GET", nextPath, {
    status: 200,
    body: { redirects: [secondRedirect], total_count: 2, page: {} },
  });

  const firstPage = await makeClient().articleRedirects.list({
    locale: "en",
    q: "100% old",
    page: 1,
    per_page: 1,
  });

  assert.ok(firstPage instanceof Page);
  assert.deepEqual(firstPage.records, [redirect]);
  assert.deepEqual(firstPage.pages, { next: nextUrl });
  assert.equal(firstPage.hasNextPage(), true);

  const secondPage = await firstPage.nextPage();

  assert.ok(secondPage instanceof Page);
  assert.deepEqual(secondPage.records, [secondRedirect]);
  assert.equal(secondPage.hasNextPage(), false);
  assert.equal(mock.requests.length, 2);
  assert.deepEqual(
    mock.requests.map((request) => [request.method, request.path]),
    [
      ["GET", firstPath],
      ["GET", nextPath],
    ],
  );
  assert.equal(mock.unexpected.length, 0);
});

test("RES-313 article_redirects.find fetches a redirect and unwraps the redirect envelope [op:article_redirects.find]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/article_redirects/8", {
    status: 200,
    body: { redirect, extra: "ignored" },
  });

  const result = await makeClient().articleRedirects.find(8);

  assert.deepEqual(result, redirect);
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "GET");
  assert.equal(request.path, "/article_redirects/8");
  assert.equal(request.headers.authorization, "Bearer tok");
  assert.equal("content-type" in request.headers, false);
  assert.equal(mock.unexpected.length, 0);
});

test("article_redirects.find preserves null target_title and to_url for an unavailable target", async (t) => {
  const mock = createMockHttp(t);
  const unavailable = {
    ...redirect,
    id: 12,
    status: "target_unavailable",
    target_title: null,
    to_url: null,
  };
  mock.on("GET", "/article_redirects/12", {
    status: 200,
    body: { redirect: unavailable },
  });

  const result = await makeClient().articleRedirects.find(12);

  assert.deepEqual(result, unavailable);
  assert.equal(result.status, "target_unavailable");
  assert.equal(result.target_title, null);
  assert.equal(result.to_url, null);
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.requests[0].method, "GET");
  assert.equal(mock.requests[0].path, "/article_redirects/12");
  assert.equal(mock.unexpected.length, 0);
});

test("RES-314 article_redirects.find raises NotFoundError for a foreign rule", async (t) => {
  const mock = createMockHttp(t);
  const errorBody = {
    errors: [
      {
        code: "not_found",
        field: "id",
        value: "999",
        message: "Couldn't find Article redirect",
      },
    ],
  };
  mock.on("GET", "/article_redirects/999", {
    status: 404,
    body: errorBody,
  });

  await assert.rejects(
    () => makeClient().articleRedirects.find(999),
    (error) => {
      assert.ok(error instanceof NotFoundError);
      assert.equal(error.status, 404);
      assert.equal(error.code, "not_found");
      assert.equal(error.message, "Couldn't find Article redirect");
      assert.deepEqual(error.errors, errorBody.errors);
      return true;
    },
  );
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.requests[0].method, "GET");
  assert.equal(mock.requests[0].path, "/article_redirects/999");
});

test("RES-315 article_redirects.create posts attributes and unwraps the redirect envelope [op:article_redirects.create]", async (t) => {
  const mock = createMockHttp(t);
  const payload = {
    from_url: "/article/42-old.md?ref=email",
    locale: "en",
    target_type: "article",
    target_id: 71,
    anchor: "#tags",
  };
  mock.on("POST", "/article_redirects", {
    status: 200,
    body: { redirect },
  });
  const attrs = { ...payload };

  const created = await makeClient().articleRedirects.create(attrs);

  assert.deepEqual(created, redirect);
  assert.deepEqual(attrs, payload);
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "POST");
  assert.equal(request.path, "/article_redirects");
  assert.equal(request.text(), JSON.stringify(payload));
  assert.equal(request.headers["content-type"], "application/json");
  assert.equal(request.headers.authorization, "Bearer tok");
  assert.equal(mock.unexpected.length, 0);
});

test("RES-316 article_redirects.create accepts Unicode and an encoded dot in the source", async (t) => {
  const mock = createMockHttp(t);
  const source = "/article/42-café%2Ev2.md/";
  const payload = {
    from_url: source,
    locale: "en",
    target_type: "help_center",
  };
  const createdRedirect = {
    ...redirect,
    from_url: "https://help.example.org/en/article/42-caf%C3%A9%2Ev2",
    target_type: "help_center",
    target_id: null,
    anchor: null,
    target_title: "Help center",
    to_url: "https://help.example.org/en",
    status: "active",
  };
  mock.on("POST", "/article_redirects", {
    status: 200,
    body: { redirect: createdRedirect },
  });

  const created = await makeClient().articleRedirects.create(payload);

  assert.deepEqual(created, createdRedirect);
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.text(), JSON.stringify(payload));
  assert.ok(request.text().includes("café%2Ev2"));
  assert.equal(mock.unexpected.length, 0);
});

test("RES-317 article_redirects.update patches destination attributes and unwraps the redirect envelope [op:article_redirects.update]", async (t) => {
  const mock = createMockHttp(t);
  const payload = { target_type: "collection", target_id: 99 };
  const updated = {
    ...redirect,
    target_type: "collection",
    target_id: 99,
    anchor: null,
    target_title: "Getting started",
    to_url: "https://help.example.org/en/collection/99-getting-started",
  };
  mock.on("PATCH", "/article_redirects/8", {
    status: 200,
    body: { redirect: updated },
  });

  const result = await makeClient().articleRedirects.update(8, payload);

  assert.deepEqual(result, updated);
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "PATCH");
  assert.equal(request.path, "/article_redirects/8");
  assert.equal(request.text(), JSON.stringify(payload));
  assert.equal(request.headers["content-type"], "application/json");
  assert.equal(request.headers.authorization, "Bearer tok");
  assert.equal(mock.unexpected.length, 0);
});

test("RES-318 article_redirects.update raises UnprocessableEntityError when the source is edited", async (t) => {
  const mock = createMockHttp(t);
  const attrs = { from_url: "/article/42-new", locale: "en" };
  const errors = [
    {
      code: "not_valid",
      field: "from_url",
      value: null,
      message: "Unsupported field",
    },
  ];
  mock.on("PATCH", "/article_redirects/8", {
    status: 422,
    body: { errors },
  });

  await assert.rejects(
    () =>
      new GistClient({ accessToken: "tok", maxRetries: 2 }).articleRedirects.update(
        8,
        attrs,
      ),
    (error) => {
      assert.ok(error instanceof UnprocessableEntityError);
      assert.equal(error.status, 422);
      assert.equal(error.code, "not_valid");
      assert.equal(error.message, "Unsupported field");
      assert.deepEqual(error.errors, errors);
      return true;
    },
  );
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.requests[0].method, "PATCH");
  assert.equal(mock.requests[0].path, "/article_redirects/8");
  assert.equal(mock.requests[0].text(), JSON.stringify(attrs));
});

test("RES-319 article_redirects.delete sends a bodyless DELETE and returns the whole deleted result [op:article_redirects.delete]", async (t) => {
  const mock = createMockHttp(t);
  const body = { id: 8, deleted: true };
  mock.on("DELETE", "/article_redirects/8", {
    status: 200,
    body,
  });

  const result = await makeClient().articleRedirects.delete(8);

  assert.deepEqual(result, body);
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "DELETE");
  assert.equal(request.path, "/article_redirects/8");
  assert.equal(request.body.length, 0);
  assert.equal("content-type" in request.headers, false);
  assert.equal(request.headers.authorization, "Bearer tok");
  assert.equal(mock.unexpected.length, 0);
});

test("RES-320 article_redirects.delete raises PermissionError for a read-only key", async (t) => {
  const mock = createMockHttp(t);
  const errors = [
    {
      code: "action_forbidden",
      message: "This API key is read only",
    },
  ];
  mock.on("DELETE", "/article_redirects/8", {
    status: 403,
    body: { errors },
  });

  await assert.rejects(
    () => makeClient().articleRedirects.delete(8),
    (error) => {
      assert.ok(error instanceof PermissionError);
      assert.equal(error.status, 403);
      assert.equal(error.code, "action_forbidden");
      assert.equal(error.message, "This API key is read only");
      assert.deepEqual(error.errors, errors);
      return true;
    },
  );
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "DELETE");
  assert.equal(request.path, "/article_redirects/8");
  assert.equal(request.body.length, 0);
  assert.equal(mock.unexpected.length, 0);
});

test("article_redirects.delete raises on an HTTP 200 errors body", async (t) => {
  const mock = createMockHttp(t);
  mock.on("DELETE", "/article_redirects/8", {
    status: 200,
    body: { errors: ["x"] },
  });
  await rejectsWith(
    () => makeClient().articleRedirects.delete(8),
    UnprocessableEntityError,
    "x",
  );
  assert.equal(mock.requests.length, 1);
});

test("article_redirects rejects invalid ids and attributes before I/O", async (t) => {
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
    await rejectsWith(() => client.articleRedirects.find(invalid), ErrorClass, message);
    await rejectsWith(
      () => client.articleRedirects.update(invalid, { target_type: "help_center" }),
      ErrorClass,
      message,
    );
    await rejectsWith(() => client.articleRedirects.delete(invalid), ErrorClass, message);
  }
  await rejectsWith(
    () => client.articleRedirects.create("bad"),
    TypeError,
    "attributes must be an object",
  );
  await rejectsWith(
    () => client.articleRedirects.update(8, "bad"),
    TypeError,
    "attributes must be an object",
  );
  assert.equal(mock.requests.length, 0);
  assert.equal(mock.unexpected.length, 0);
});

test("article_redirects does not retry writes after a lost response", async (t) => {
  const mock = createMockHttp(t);
  const timeout = Object.assign(new Error("timed out"), { code: "ETIMEDOUT" });
  const pauses = [];
  const client = new GistClient({
    accessToken: "tok",
    maxRetries: 2,
    pause: (seconds) => pauses.push(seconds),
  });
  const resource = client.articleRedirects;
  const calls = [
    [
      "POST",
      "/article_redirects",
      () =>
        resource.create({
          from_url: "/article/42-old",
          locale: "en",
          target_type: "help_center",
        }),
    ],
    [
      "PATCH",
      "/article_redirects/8",
      () => resource.update(8, { target_type: "help_center" }),
    ],
    ["DELETE", "/article_redirects/8", () => resource.delete(8)],
  ];

  for (const [method, path, call] of calls) {
    mock.on(method, path, () => ({ fail: timeout, phase: "request" }));
    await assert.rejects(call, (error) => {
      assert.ok(error instanceof ConnectionError);
      assert.equal(error.cause, timeout);
      assert.equal(error.message, "read timeout: timed out");
      return true;
    });
  }

  assert.equal(mock.requests.length, 3);
  assert.deepEqual(
    mock.requests.map((request) => [request.method, request.path]),
    [
      ["POST", "/article_redirects"],
      ["PATCH", "/article_redirects/8"],
      ["DELETE", "/article_redirects/8"],
    ],
  );
  assert.deepEqual(pauses, []);
});
