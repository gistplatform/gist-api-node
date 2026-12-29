import assert from "node:assert/strict";
import test from "node:test";
import { inspect } from "node:util";
import {
  GistClient,
  NotFoundError,
  Page,
  PermissionError,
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

const post = {
  id: 7,
  title: "Export filtered reports",
  body_html: "<p>Download the selected rows.</p>",
  board_id: 3,
  status: "planned",
  votes: 12,
  published_at: "2026-12-20T10:00:00.000Z",
};
const secondPost = {
  ...post,
  id: 8,
  title: "Scheduled exports",
  status: "in_progress",
};
const postWithNullFields = {
  ...post,
  body_html: null,
  board_id: null,
};
const invalid = {
  errors: [{ code: "invalid_record", message: "Invalid Feedback parameters" }],
};
const missing = {
  errors: [
    {
      code: "not_found",
      field: null,
      value: null,
      message: "Couldn't find Public_roadmap",
    },
  ],
};
const forbidden = {
  errors: [{ code: "action_forbidden", message: "Feedback access denied" }],
};
const unavailable = { status: "error", errors: "Unavailable" };

test("RES-405 roadmap.list filters live roadmap rows by board and status and returns a roadmap List [op:roadmap.list]", async (t) => {
  const mock = createMockHttp(t);
  const path =
    "/roadmap?board_id=3&status=planned&page=2&per_page=20";
  const url = `https://api.getgist.com${path}`;
  const page = {
    first: "https://api.getgist.com/roadmap?board_id=3&status=planned&page=1&per_page=20",
    last: url,
  };
  mock.on("GET", path, {
    status: 200,
    body: { roadmap: [post], total_count: 1, pages: page },
  });

  const list = await makeClient().roadmap.list({
    board_id: 3,
    status: "planned",
    page: 2,
    per_page: 20,
  });

  assert.ok(list instanceof Page);
  assert.deepEqual(list.records, [post]);
  assert.deepEqual(list.pages, page);
  assert.equal(list.hasNextPage(), false);
  assert.equal(list.total_count, undefined);
  assert.equal("total_count" in list, false);
  assert.equal(await list.nextPage(), null);
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "GET");
  assert.equal(request.path, path);
  assert.equal(request.url, url);
  assert.equal(request.headers.authorization, "Bearer tok");
  assert.equal(request.headers.accept, "application/json");
  assert.match(
    request.headers["user-agent"],
    /^gist-api-node\/\d+\.\d+\.\d+ node\//,
  );
  assert.equal("content-type" in request.headers, false);
  assert.equal(mock.unexpected.length, 0);
});

test("RES-406 roadmap.list follows roadmap pages lazily, validates filters, allows read-only keys and retries GET", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();
  const readonly = new GistClient({ accessToken: "sk-gist-read-only" });
  const pauses = [];
  const retrying = new GistClient({
    accessToken: "tok",
    maxRetries: 2,
    pause: (seconds) => pauses.push(seconds),
  });
  const base = "https://api.getgist.com";
  const firstPath = "/roadmap?board_id=3&status=planned&page=1&per_page=1";
  const nextPath = "/roadmap?board_id=3&status=planned&page=2&per_page=1";
  const boardFilterPath = "/roadmap?board_id=03";
  const statusFilterPath = "/roadmap?status=blocked";
  const unknownFilterPath = "/roadmap?q=export";
  const readonlyPath = "/roadmap?board_id=3";
  const retryPath = "/roadmap?page=1";
  const firstUrl = `${base}${firstPath}`;
  const nextUrl = `${base}${nextPath}`;
  const firstPages = { first: firstUrl, next: nextUrl, last: nextUrl };
  mock.on("GET", firstPath, {
    status: 200,
    body: { roadmap: [post], total_count: 2, pages: firstPages },
  });
  mock.on("GET", nextPath, {
    status: 200,
    body: { roadmap: [secondPost], total_count: 2, pages: {} },
  });
  for (const path of [boardFilterPath, statusFilterPath, unknownFilterPath]) {
    mock.on("GET", path, { status: 422, body: invalid });
  }
  mock.on("GET", readonlyPath, {
    status: 200,
    body: { roadmap: [post], total_count: 1, pages: {} },
  });
  mock.on("GET", retryPath, [
    { status: 503, body: unavailable },
    {
      status: 200,
      body: { roadmap: [post], total_count: 1, pages: {} },
    },
  ]);

  const firstPage = await client.roadmap.list({
    board_id: 3,
    status: "planned",
    page: 1,
    per_page: 1,
  });

  assert.deepEqual(firstPage.records, [post]);
  assert.deepEqual(firstPage.pages, firstPages);
  assert.equal(firstPage.hasNextPage(), true);
  assert.equal(mock.requests.length, 1);

  const lastPage = await firstPage.nextPage();

  assert.ok(lastPage instanceof Page);
  assert.deepEqual(lastPage.records, [secondPost]);
  assert.deepEqual(lastPage.pages, {});
  assert.equal(lastPage.hasNextPage(), false);
  assert.equal(await lastPage.nextPage(), null);

  await rejectsWith(
    () => client.roadmap.list({ board_id: "03" }),
    UnprocessableEntityError,
    "Invalid Feedback parameters",
    (error) => {
      assert.equal(error.status, 422);
      assert.equal(error.code, "invalid_record");
    },
  );
  await rejectsWith(
    () => client.roadmap.list({ status: "blocked" }),
    UnprocessableEntityError,
    "Invalid Feedback parameters",
    (error) => {
      assert.equal(error.status, 422);
      assert.equal(error.code, "invalid_record");
    },
  );
  await rejectsWith(
    () => client.roadmap.list({ q: "export" }),
    UnprocessableEntityError,
    "Invalid Feedback parameters",
    (error) => {
      assert.equal(error.status, 422);
      assert.equal(error.code, "invalid_record");
    },
  );

  const readonlyList = await readonly.roadmap.list({ board_id: 3 });

  assert.deepEqual(readonlyList.records, [post]);
  assert.deepEqual(readonlyList.pages, {});

  const retriedList = await retrying.roadmap.list({ page: 1 });

  assert.deepEqual(retriedList.records, [post]);

  assert.equal(mock.requests.length, 8);
  assert.deepEqual(
    mock.requests.map((request) => [request.method, request.path]),
    [
      ["GET", firstPath],
      ["GET", nextPath],
      ["GET", boardFilterPath],
      ["GET", statusFilterPath],
      ["GET", unknownFilterPath],
      ["GET", readonlyPath],
      ["GET", retryPath],
      ["GET", retryPath],
    ],
  );
  assert.deepEqual(
    mock.requests.map((request) => request.headers.authorization),
    [
      "Bearer tok",
      "Bearer tok",
      "Bearer tok",
      "Bearer tok",
      "Bearer tok",
      "Bearer sk-gist-read-only",
      "Bearer tok",
      "Bearer tok",
    ],
  );
  for (const request of mock.requests) {
    assert.equal("content-type" in request.headers, false);
    assert.equal(request.text(), "");
    assert.equal(/^\/(boards|posts|ideas)/.test(request.path), false);
  }
  assert.equal(pauses.length, 1);
  assert.ok(pauses[0] >= 0.5 && pauses[0] <= 0.625);
  assert.equal(mock.unexpected.length, 0);
});

test("RES-407 roadmap.find fetches a live roadmap post by public post ID and unwraps the post envelope [op:roadmap.find]", async (t) => {
  const mock = createMockHttp(t);
  const path = "/roadmap/7";
  mock.on("GET", path, {
    status: 200,
    body: { post: postWithNullFields, extra: "ignored" },
  });

  const result = await makeClient().roadmap.find(7);

  assert.deepEqual(result, postWithNullFields);
  assert.equal(result.id, 7);
  assert.equal(Object.hasOwn(result, "body_html"), true);
  assert.equal(result.body_html, null);
  assert.equal(Object.hasOwn(result, "board_id"), true);
  assert.equal(result.board_id, null);
  assert.equal(result.status, "planned");
  assert.equal(result.votes, 12);
  assert.equal(result.published_at, "2026-12-20T10:00:00.000Z");
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "GET");
  assert.equal(request.path, path);
  assert.equal(request.headers.authorization, "Bearer tok");
  assert.equal("content-type" in request.headers, false);
  assert.equal(request.text(), "");
  assert.equal(/^\/(posts|ideas)/.test(request.path), false);
  assert.equal(mock.unexpected.length, 0);
});

test("RES-408 roadmap.find returns 404 for unpublished posts without draft lookup and covers ids, encoding, permission and retries", async (t) => {
  const mock = createMockHttp(t);
  const token = "secret-roadmap-primary-token";
  const readonlyToken = "sk-gist-read-only";
  const oauthToken = "oauth-no-ideas";
  const readonly = new GistClient({ accessToken: readonlyToken });
  const oauth = new GistClient({ accessToken: oauthToken });
  const pauses = [];
  const retrying = new GistClient({
    accessToken: token,
    maxRetries: 2,
    pause: (seconds) => pauses.push(seconds),
  });
  const client = makeClient({ accessToken: token });
  const missingPath = "/roadmap/8";
  const encodedPath = "/roadmap/bad%2Eid";
  const readonlyPath = "/roadmap/7";
  const retryPath = "/roadmap/9";
  const retriedPost = { ...post, id: 9, title: "Post 9" };
  mock.on("GET", missingPath, { status: 404, body: missing });
  mock.on("GET", encodedPath, { status: 422, body: invalid });
  mock.on("GET", readonlyPath, [
    { status: 200, body: { post } },
    { status: 403, body: forbidden },
  ]);
  mock.on("GET", retryPath, [
    { status: 503, body: unavailable },
    { status: 200, body: { post: retriedPost } },
  ]);

  for (const [invalidId, ErrorClass, message] of [
    [null, TypeError, "post_id is required"],
    [undefined, TypeError, "post_id is required"],
    ["", RangeError, "post_id is required"],
    [" ", RangeError, "post_id is required"],
    [".", RangeError, "post_id is invalid"],
    ["..", RangeError, "post_id is invalid"],
  ]) {
    await rejectsWith(() => client.roadmap.find(invalidId), ErrorClass, message);
  }
  assert.equal(mock.requests.length, 0);

  assert.equal(client.roadmap, client.roadmap);
  let missingError;
  await rejectsWith(
    () => client.roadmap.find(8),
    NotFoundError,
    "Couldn't find Public_roadmap",
    (error) => {
      missingError = error;
      assert.equal(error.status, 404);
      assert.equal(error.code, "not_found");
    },
  );
  await rejectsWith(
    () => client.roadmap.find("bad.id"),
    UnprocessableEntityError,
    "Invalid Feedback parameters",
    (error) => {
      assert.equal(error.status, 422);
      assert.equal(error.code, "invalid_record");
    },
  );
  assert.deepEqual(await readonly.roadmap.find(7), post);
  let permissionError;
  await rejectsWith(
    () => oauth.roadmap.find(7),
    PermissionError,
    "Feedback access denied",
    (error) => {
      permissionError = error;
      assert.equal(error.status, 403);
      assert.equal(error.code, "action_forbidden");
    },
  );
  assert.deepEqual(await retrying.roadmap.find(9), retriedPost);

  for (const instance of [client, readonly, oauth, retrying]) {
    for (const credential of [token, readonlyToken, oauthToken]) {
      assert.equal(inspect(instance).includes(credential), false);
      assert.equal(inspect(instance.roadmap).includes(credential), false);
    }
  }
  for (const error of [missingError, permissionError]) {
    for (const text of [
      String(error),
      error.message,
      error.stack ?? "",
      inspect(error, { depth: null, showHidden: true }),
    ]) {
      for (const credential of [token, readonlyToken, oauthToken]) {
        assert.equal(text.includes(credential), false);
      }
    }
  }

  assert.equal(mock.requests.length, 6);
  assert.deepEqual(
    mock.requests.map((request) => [request.method, request.path, request.headers.authorization]),
    [
      ["GET", missingPath, `Bearer ${token}`],
      ["GET", encodedPath, `Bearer ${token}`],
      ["GET", readonlyPath, `Bearer ${readonlyToken}`],
      ["GET", readonlyPath, `Bearer ${oauthToken}`],
      ["GET", retryPath, `Bearer ${token}`],
      ["GET", retryPath, `Bearer ${token}`],
    ],
  );
  for (const request of mock.requests) {
    assert.equal("content-type" in request.headers, false);
    assert.equal(request.text(), "");
    assert.equal(request.path.includes("?"), false);
    assert.equal(/^\/(posts|ideas)/.test(request.path), false);
  }
  assert.equal(pauses.length, 1);
  assert.ok(pauses[0] >= 0.5 && pauses[0] <= 0.625);
  assert.equal(mock.unexpected.length, 0);
});
