import assert from "node:assert/strict";
import test from "node:test";
import { inspect } from "node:util";
import {
  ApiError,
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

const draftPost = {
  id: 7,
  idea_id: 42,
  state: "draft",
  version: 2,
  status: "planned",
  draft: {
    title: "Export filtered report",
    body_html: "<p>Download the selected rows.</p>",
    board_id: 3,
    assignee_id: 5,
  },
  live: null,
  votes: 12,
};
const secondDraftPost = {
  ...draftPost,
  id: 9,
  idea_id: 58,
  draft: {
    ...draftPost.draft,
    title: "Scheduled exports",
  },
};
const livePost = {
  id: 8,
  idea_id: 57,
  state: "published",
  version: 4,
  status: "in_progress",
  draft: {
    title: "Scheduled exports",
    body_html: "<p>Run exports on a schedule.</p>",
    board_id: 3,
    assignee_id: null,
  },
  live: {
    title: "Scheduled exports",
    body_html: "<p>Run exports on a schedule.</p>",
    board_id: 3,
    assignee_id: null,
  },
  votes: 8,
};
const invalid = {
  errors: [{ code: "invalid_record", message: "Invalid Feedback parameters" }],
};
const forbidden = {
  errors: [{ code: "action_forbidden", message: "Feedback access denied" }],
};
const readOnlyError = {
  errors: [{ code: "action_forbidden", message: "This API key is read only" }],
};
const missing = {
  errors: [
    {
      code: "not_found",
      field: null,
      value: null,
      message: "Couldn't find Post",
    },
  ],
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
const unavailable = { status: "error", errors: "Unavailable" };
const rateLimit = { message: "Too many requests" };

test("RES-409 posts.list filters private posts by state and idea ID and returns a posts Page [op:posts.list]", async (t) => {
  const mock = createMockHttp(t);
  const path = "/posts?state=draft&idea_id=42&page=2&per_page=20";
  const url = `https://api.getgist.com${path}`;
  const pages = {
    first: "https://api.getgist.com/posts?state=draft&idea_id=42&page=1&per_page=20",
    last: url,
  };
  mock.on("GET", path, {
    status: 200,
    body: { posts: [draftPost], total_count: 1, pages },
  });

  const list = await makeClient().posts.list({
    state: "draft",
    idea_id: 42,
    page: 2,
    per_page: 20,
  });

  assert.ok(list instanceof Page);
  assert.deepEqual(list.records, [draftPost]);
  assert.deepEqual(list.pages, pages);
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
  assert.equal(request.text(), "");
  assert.equal(
    mock.requests.filter((entry) => ["POST", "PATCH"].includes(entry.method))
      .length,
    0,
  );
  assert.equal(
    mock.requests.filter((entry) =>
      /\/posts\/[^/]+\/(preview|publish|unpublish|status_preview|change_status)/.test(
        entry.path,
      ),
    ).length,
    0,
  );
  assert.equal(mock.unexpected.length, 0);
});

test("RES-410 posts.list follows filtered pages, denies read-only and OAuth GETs, rejects bad filters and retries GET", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();
  const readonlyToken = "sk-gist-read-only";
  const oauthToken = "oauth-no-publish";
  const readonly = new GistClient({ accessToken: readonlyToken });
  const oauth = new GistClient({ accessToken: oauthToken });
  const pauses = [];
  const retrying = new GistClient({
    accessToken: "tok",
    maxRetries: 2,
    pause: (seconds) => pauses.push(seconds),
  });
  const base = "https://api.getgist.com";
  const firstPath = "/posts?state=draft&idea_id=42&page=1&per_page=1";
  const nextPath = "/posts?state=draft&idea_id=42&page=2&per_page=1";
  const readonlyPath = "/posts?state=draft";
  const oauthPath = "/posts?idea_id=42";
  const invalidPaths = [
    "/posts?state=open",
    "/posts?q=export",
    "/posts?idea_id=03",
    "/posts?page=02",
  ];
  const retryPath = "/posts?page=1";
  const firstUrl = `${base}${firstPath}`;
  const nextUrl = `${base}${nextPath}`;
  const firstPages = { first: firstUrl, next: nextUrl, last: nextUrl };
  mock.on("GET", firstPath, {
    status: 200,
    body: { posts: [draftPost], total_count: 2, pages: firstPages },
  });
  mock.on("GET", nextPath, {
    status: 200,
    body: { posts: [secondDraftPost], total_count: 2, pages: {} },
  });
  mock.on("GET", readonlyPath, { status: 403, body: forbidden });
  mock.on("GET", oauthPath, { status: 403, body: forbidden });
  for (const path of invalidPaths) {
    mock.on("GET", path, { status: 422, body: invalid });
  }
  mock.on("GET", retryPath, [
    { status: 503, body: unavailable },
    {
      status: 200,
      body: { posts: [draftPost], total_count: 1, pages: {} },
    },
  ]);

  const firstPage = await client.posts.list({
    state: "draft",
    idea_id: 42,
    page: 1,
    per_page: 1,
  });

  assert.ok(firstPage instanceof Page);
  assert.deepEqual(firstPage.records, [draftPost]);
  assert.deepEqual(firstPage.pages, firstPages);
  assert.equal(firstPage.hasNextPage(), true);
  assert.equal(mock.requests.length, 1);

  const lastPage = await firstPage.nextPage();

  assert.ok(lastPage instanceof Page);
  assert.deepEqual(lastPage.records, [secondDraftPost]);
  assert.deepEqual(lastPage.pages, {});
  assert.equal(lastPage.hasNextPage(), false);
  assert.equal(await lastPage.nextPage(), null);

  await rejectsWith(
    () => readonly.posts.list({ state: "draft" }),
    PermissionError,
    "Feedback access denied",
    (error) => {
      assert.equal(error.status, 403);
      assert.equal(error.code, "action_forbidden");
      assert.equal(String(error).includes(readonlyToken), false);
      assert.equal(inspect(error).includes(readonlyToken), false);
    },
  );
  await rejectsWith(
    () => oauth.posts.list({ idea_id: 42 }),
    PermissionError,
    "Feedback access denied",
    (error) => {
      assert.equal(error.status, 403);
      assert.equal(error.code, "action_forbidden");
      assert.equal(String(error).includes(oauthToken), false);
      assert.equal(inspect(error).includes(oauthToken), false);
    },
  );
  for (const params of [
    { state: "open" },
    { q: "export" },
    { idea_id: "03" },
    { page: "02" },
  ]) {
    await rejectsWith(
      () => client.posts.list(params),
      UnprocessableEntityError,
      "Invalid Feedback parameters",
      (error) => {
        assert.equal(error.status, 422);
        assert.equal(error.code, "invalid_record");
      },
    );
  }

  const retriedList = await retrying.posts.list({ page: 1 });

  assert.deepEqual(retriedList.records, [draftPost]);

  assert.equal(mock.requests.length, 10);
  assert.deepEqual(
    mock.requests.map((request) => [
      request.method,
      request.path,
      request.headers.authorization,
    ]),
    [
      ["GET", firstPath, "Bearer tok"],
      ["GET", nextPath, "Bearer tok"],
      ["GET", readonlyPath, `Bearer ${readonlyToken}`],
      ["GET", oauthPath, `Bearer ${oauthToken}`],
      ["GET", "/posts?state=open", "Bearer tok"],
      ["GET", "/posts?q=export", "Bearer tok"],
      ["GET", "/posts?idea_id=03", "Bearer tok"],
      ["GET", "/posts?page=02", "Bearer tok"],
      ["GET", retryPath, "Bearer tok"],
      ["GET", retryPath, "Bearer tok"],
    ],
  );
  for (const request of mock.requests) {
    assert.equal("content-type" in request.headers, false);
    assert.equal(request.text(), "");
    assert.equal(
      /\/posts\/[^/]+\/(preview|publish|unpublish|status_preview|change_status)/.test(
        request.path,
      ),
      false,
    );
  }
  assert.equal(pauses.length, 1);
  assert.ok(pauses[0] >= 0.5 && pauses[0] <= 0.625);
  assert.equal(mock.unexpected.length, 0);
});

test("RES-411 posts.find fetches a draft post by id and unwraps the post envelope [op:posts.find]", async (t) => {
  const mock = createMockHttp(t);
  const path = "/posts/7";
  const fetchedPost = { ...draftPost, server_extension: "kept" };
  mock.on("GET", path, {
    status: 200,
    body: { post: fetchedPost, extra: "ignored" },
  });

  const result = await makeClient().posts.find(7);

  assert.deepEqual(result, fetchedPost);
  assert.equal(result.state, "draft");
  assert.equal(result.live, null);
  assert.equal(result.version, 2);
  assert.equal(result.server_extension, "kept");
  assert.deepEqual(result.draft, draftPost.draft);
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "GET");
  assert.equal(request.path, path);
  assert.equal(request.headers.authorization, "Bearer tok");
  assert.equal("content-type" in request.headers, false);
  assert.equal(request.text(), "");
  assert.equal(request.path.includes("?"), false);
  assert.equal(
    mock.requests.filter((entry) => ["POST", "PATCH"].includes(entry.method))
      .length,
    0,
  );
  assert.equal(
    mock.requests.filter((entry) =>
      /\/posts\/[^/]+\/(preview|publish|unpublish|status_preview|change_status)/.test(
        entry.path,
      ),
    ).length,
    0,
  );
  assert.equal(mock.unexpected.length, 0);
});

test("RES-412 posts.find returns the live payload, denies read-only and OAuth GETs, and covers missing ids, encoding and retries", async (t) => {
  const mock = createMockHttp(t);
  const token = "tok";
  const readonlyToken = "sk-gist-read-only";
  const oauthToken = "oauth-no-publish";
  const client = makeClient();
  const readonly = new GistClient({ accessToken: readonlyToken });
  const oauth = new GistClient({ accessToken: oauthToken });
  const pauses = [];
  const retrying = new GistClient({
    accessToken: token,
    maxRetries: 2,
    pause: (seconds) => pauses.push(seconds),
  });
  const livePath = "/posts/8";
  const deniedPath = "/posts/7";
  const missingPath = "/posts/99";
  const encodedPath = "/posts/p%2F1%20%2B%40%2Ev1";
  const retryPath = "/posts/9";
  const retriedPost = { ...livePost, id: 9 };
  mock.on("GET", livePath, {
    status: 200,
    body: { post: livePost },
  });
  mock.on("GET", deniedPath, [
    { status: 403, body: forbidden },
    { status: 403, body: forbidden },
  ]);
  mock.on("GET", missingPath, { status: 404, body: missing });
  mock.on("GET", encodedPath, { status: 422, body: invalid });
  mock.on("GET", retryPath, [
    { status: 503, body: unavailable },
    { status: 200, body: { post: retriedPost } },
  ]);

  for (const [invalidId, ErrorClass, message] of [
    [null, TypeError, "id is required"],
    [undefined, TypeError, "id is required"],
    ["", RangeError, "id is required"],
    [" ", RangeError, "id is required"],
    [".", RangeError, "id is invalid"],
    ["..", RangeError, "id is invalid"],
  ]) {
    await rejectsWith(() => client.posts.find(invalidId), ErrorClass, message);
  }
  assert.equal(mock.requests.length, 0);

  assert.equal(client.posts, client.posts);
  assert.equal(typeof client.posts, "object");
  assert.notEqual(client.posts, client);
  const liveResult = await client.posts.find(8);

  assert.deepEqual(liveResult, livePost);
  assert.equal(liveResult.state, "published");
  assert.deepEqual(liveResult.draft, livePost.draft);
  assert.deepEqual(liveResult.live, livePost.live);
  assert.equal(liveResult.live.assignee_id, null);
  assert.equal(liveResult.live.board_id, 3);

  let permissionError;
  await rejectsWith(
    () => readonly.posts.find(7),
    PermissionError,
    "Feedback access denied",
    (error) => {
      permissionError = error;
      assert.equal(error.status, 403);
      assert.equal(error.code, "action_forbidden");
    },
  );
  await rejectsWith(
    () => oauth.posts.find(7),
    PermissionError,
    "Feedback access denied",
    (error) => {
      assert.equal(error.status, 403);
      assert.equal(error.code, "action_forbidden");
    },
  );
  let missingError;
  await rejectsWith(
    () => client.posts.find(99),
    NotFoundError,
    "Couldn't find Post",
    (error) => {
      missingError = error;
      assert.equal(error.status, 404);
      assert.equal(error.code, "not_found");
    },
  );
  await rejectsWith(
    () => client.posts.find("p/1 +@.v1"),
    UnprocessableEntityError,
    "Invalid Feedback parameters",
    (error) => {
      assert.equal(error.status, 422);
      assert.equal(error.code, "invalid_record");
    },
  );
  assert.deepEqual(await retrying.posts.find(9), retriedPost);

  for (const instance of [client, readonly, oauth, retrying]) {
    for (const credential of [token, readonlyToken, oauthToken]) {
      assert.equal(inspect(instance).includes(credential), false);
      assert.equal(inspect(instance.posts).includes(credential), false);
    }
  }
  for (const error of [permissionError, missingError]) {
    for (const text of [
      String(error),
      error.message,
      error.stack ?? "",
      inspect(error, { depth: null, showHidden: true }),
    ]) {
      assert.equal(text.includes(token), false);
      assert.equal(text.includes(readonlyToken), false);
      assert.equal(text.includes(oauthToken), false);
    }
  }

  assert.equal(mock.requests.length, 7);
  assert.deepEqual(
    mock.requests.map((request) => [
      request.method,
      request.path,
      request.headers.authorization,
    ]),
    [
      ["GET", livePath, `Bearer ${token}`],
      ["GET", deniedPath, `Bearer ${readonlyToken}`],
      ["GET", deniedPath, `Bearer ${oauthToken}`],
      ["GET", missingPath, `Bearer ${token}`],
      ["GET", encodedPath, `Bearer ${token}`],
      ["GET", retryPath, `Bearer ${token}`],
      ["GET", retryPath, `Bearer ${token}`],
    ],
  );
  for (const request of mock.requests) {
    assert.equal("content-type" in request.headers, false);
    assert.equal(request.text(), "");
    assert.equal(request.path.includes("?"), false);
    assert.equal(request.path.startsWith("/ideas"), false);
    assert.equal(
      /\/posts\/[^/]+\/(preview|publish|unpublish|status_preview|change_status)/.test(
        request.path,
      ),
      false,
    );
  }
  assert.equal(pauses.length, 1);
  assert.ok(pauses[0] >= 0.5 && pauses[0] <= 0.625);
  assert.equal(mock.unexpected.length, 0);
});

test("RES-413 posts.create creates a draft from an idea id and unwraps the post envelope [op:posts.create]", async (t) => {
  const mock = createMockHttp(t);
  const path = "/posts";
  const payload = { idea_id: 42 };
  const newPost = {
    ...draftPost,
    version: 1,
    status: "open",
    draft: { title: null, body_html: null, board_id: null, assignee_id: null },
  };
  mock.on("POST", path, {
    status: 200,
    body: { post: newPost },
  });
  const attrs = { idea_id: 42 };

  const result = await makeClient().posts.create(attrs);

  assert.deepEqual(result, newPost);
  assert.equal(result.state, "draft");
  assert.equal(result.idea_id, 42);
  assert.deepEqual(attrs, payload);
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "POST");
  assert.equal(request.path, path);
  assert.equal(request.url, "https://api.getgist.com/posts");
  assert.equal(request.url.includes("?"), false);
  assert.equal(request.headers.authorization, "Bearer tok");
  assert.equal(request.headers["content-type"], "application/json");
  assert.equal(request.text(), JSON.stringify(payload));
  assert.deepEqual(Object.keys(request.json()), ["idea_id"]);
  assert.equal(
    mock.requests.filter((entry) => ["GET", "PATCH"].includes(entry.method))
      .length,
    0,
  );
  assert.equal(
    mock.requests.filter((entry) =>
      /\/posts\/[^/]+\/(preview|publish|unpublish|status_preview|change_status)/.test(
        entry.path,
      ),
    ).length,
    0,
  );
  assert.equal(mock.unexpected.length, 0);
});

test("RES-414 posts.create rejects duplicate ideas, validates attributes, enforces permissions and applies write retry rules", async (t) => {
  const mock = createMockHttp(t);
  const token = "tok";
  const readonlyToken = "sk-gist-read-only";
  const oauthToken = "oauth-no-publish";
  const timeout = Object.assign(new Error("timed out"), { code: "ETIMEDOUT" });
  const readonly = new GistClient({ accessToken: readonlyToken });
  const oauth = new GistClient({ accessToken: oauthToken });
  const pauses = [];
  const retrying = new GistClient({
    accessToken: token,
    maxRetries: 2,
    pause: (seconds) => pauses.push(seconds),
  });
  const client = makeClient();
  const createdPost = { ...draftPost, id: 10, idea_id: 57 };
  const errors = [];
  mock.on("POST", "/posts", [
    { status: 409, body: conflict },
    { status: 422, body: invalid },
    { status: 422, body: invalid },
    { status: 422, body: invalid },
    { status: 403, body: readOnlyError },
    { status: 403, body: forbidden },
    { status: 429, body: rateLimit },
    { status: 200, body: { post: createdPost } },
    { status: 503, body: unavailable },
    { fail: timeout, phase: "request" },
  ]);
  const attrs = { idea_id: 42 };

  assert.equal(client.posts, client.posts);
  await rejectsWith(
    () => client.posts.create("bad"),
    TypeError,
    "attributes must be an object",
  );
  assert.equal(mock.requests.length, 0);

  await assert.rejects(
    () => retrying.posts.create(attrs),
    (error) => {
      errors.push(error);
      assert.equal(error.constructor, ApiError);
      assert.ok(error instanceof ApiError);
      assert.equal(error.status, 409);
      assert.equal(error.code, "not_valid");
      assert.equal(error.message, "Feedback changed or already exists");
      assert.deepEqual(error.errors, conflict.errors);
      return true;
    },
  );
  assert.deepEqual(attrs, { idea_id: 42 });

  for (const payload of [{}, { idea_id: "03" }, { idea_id: 43, title: "New" }]) {
    const original = { ...payload };
    await rejectsWith(
      () => retrying.posts.create(payload),
      UnprocessableEntityError,
      "Invalid Feedback parameters",
      (error) => {
        errors.push(error);
        assert.equal(error.status, 422);
        assert.equal(error.code, "invalid_record");
      },
    );
    assert.deepEqual(payload, original);
  }
  await rejectsWith(
    () => readonly.posts.create({ idea_id: 44 }),
    PermissionError,
    "This API key is read only",
    (error) => {
      errors.push(error);
      assert.equal(error.status, 403);
      assert.equal(error.code, "action_forbidden");
    },
  );
  await rejectsWith(
    () => oauth.posts.create({ idea_id: 45 }),
    PermissionError,
    "Feedback access denied",
    (error) => {
      errors.push(error);
      assert.equal(error.status, 403);
      assert.equal(error.code, "action_forbidden");
    },
  );
  assert.deepEqual(await retrying.posts.create({ idea_id: 57 }), createdPost);
  await rejectsWith(
    () => retrying.posts.create({ idea_id: 58 }),
    ServerError,
    "Unavailable",
    (error) => {
      errors.push(error);
      assert.equal(error.status, 503);
    },
  );
  await assert.rejects(
    () => retrying.posts.create({ idea_id: 59 }),
    (error) => {
      errors.push(error);
      assert.ok(error instanceof ConnectionError);
      assert.equal(error.cause, timeout);
      assert.equal(error.message, "read timeout: timed out");
      return true;
    },
  );

  for (const instance of [client, readonly, oauth, retrying]) {
    for (const credential of [token, readonlyToken, oauthToken]) {
      assert.equal(inspect(instance).includes(credential), false);
      assert.equal(inspect(instance.posts).includes(credential), false);
    }
  }
  for (const error of errors) {
    for (const text of [
      String(error),
      error.message,
      error.stack ?? "",
      inspect(error, { depth: null, showHidden: true }),
    ]) {
      assert.equal(text.includes(token), false);
      assert.equal(text.includes(readonlyToken), false);
      assert.equal(text.includes(oauthToken), false);
    }
  }

  const expectedBodies = [
    '{"idea_id":42}',
    "{}",
    '{"idea_id":"03"}',
    '{"idea_id":43,"title":"New"}',
    '{"idea_id":44}',
    '{"idea_id":45}',
    '{"idea_id":57}',
    '{"idea_id":57}',
    '{"idea_id":58}',
    '{"idea_id":59}',
  ];
  assert.equal(mock.requests.length, 10);
  assert.deepEqual(
    mock.requests.map((request) => request.method),
    new Array(10).fill("POST"),
  );
  assert.deepEqual(
    mock.requests.map((request) => request.path),
    new Array(10).fill("/posts"),
  );
  assert.deepEqual(
    mock.requests.map((request) => request.headers.authorization),
    [
      `Bearer ${token}`,
      `Bearer ${token}`,
      `Bearer ${token}`,
      `Bearer ${token}`,
      `Bearer ${readonlyToken}`,
      `Bearer ${oauthToken}`,
      `Bearer ${token}`,
      `Bearer ${token}`,
      `Bearer ${token}`,
      `Bearer ${token}`,
    ],
  );
  assert.deepEqual(
    mock.requests.map((request) => request.text()),
    expectedBodies,
  );
  for (const request of mock.requests) {
    assert.equal(request.headers["content-type"], "application/json");
    assert.equal(request.url.includes("?"), false);
    assert.equal(
      /\/posts\/[^/]+\/(preview|publish|unpublish|status_preview|change_status)/.test(
        request.path,
      ),
      false,
    );
  }
  assert.equal(
    mock.requests.filter((entry) => ["GET", "PATCH"].includes(entry.method))
      .length,
    0,
  );
  assert.deepEqual(pauses, [1]);
  assert.equal(mock.unexpected.length, 0);
});

test("RES-415 posts.update replaces the full versioned draft and unwraps the updated post envelope [op:posts.update]", async (t) => {
  const mock = createMockHttp(t);
  const path = "/posts/7";
  const payload = {
    title: "Export filtered reports",
    body_html: "<p>Download the selected rows.</p>",
    board_id: 3,
    assignee_id: 5,
    version: 2,
  };
  const updatedPost = {
    ...draftPost,
    version: 3,
    draft: {
      title: "Export filtered reports",
      body_html: "<p>Download the selected rows.</p>",
      board_id: 3,
      assignee_id: 5,
    },
  };
  mock.on("PATCH", path, {
    status: 200,
    body: { post: updatedPost },
  });
  const attrs = { ...payload };

  const result = await makeClient().posts.update(7, attrs);

  assert.deepEqual(result, updatedPost);
  assert.equal(result.version, 3);
  assert.deepEqual(result.draft, updatedPost.draft);
  assert.deepEqual(attrs, payload);
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "PATCH");
  assert.equal(request.path, path);
  assert.equal(request.url, "https://api.getgist.com/posts/7");
  assert.equal(request.url.includes("?"), false);
  assert.equal(request.headers.authorization, "Bearer tok");
  assert.equal(request.headers["content-type"], "application/json");
  assert.equal(request.text(), JSON.stringify(payload));
  assert.equal(
    mock.requests.filter((entry) => ["GET", "POST"].includes(entry.method))
      .length,
    0,
  );
  assert.equal(
    mock.requests.filter((entry) =>
      /\/posts\/[^/]+\/(preview|publish|unpublish|status_preview|change_status)/.test(
        entry.path,
      ),
    ).length,
    0,
  );
  assert.equal(mock.unexpected.length, 0);
});

test("RES-416 posts.update preserves explicit nulls, rejects partial or stale drafts and applies encoding, permissions and retries", async (t) => {
  const mock = createMockHttp(t);
  const token = "tok";
  const readonlyToken = "sk-gist-read-only";
  const oauthToken = "oauth-no-publish";
  const timeout = Object.assign(new Error("timed out"), { code: "ETIMEDOUT" });
  const readonly = new GistClient({ accessToken: readonlyToken });
  const oauth = new GistClient({ accessToken: oauthToken });
  const pauses = [];
  const retrying = new GistClient({
    accessToken: token,
    maxRetries: 2,
    pause: (seconds) => pauses.push(seconds),
  });
  const client = makeClient();
  const encodedPath = "/posts/p%2F1%20%2B%40%2Ev1";
  const attrs = {
    title: "Export filtered reports",
    body_html: "<p>Download the selected rows.</p>",
    board_id: null,
    assignee_id: null,
    version: 3,
  };
  const payload = {
    title: "Export filtered reports",
    body_html: "<p>Download the selected rows.</p>",
    board_id: null,
    assignee_id: null,
    version: 3,
  };
  const nullPost = {
    ...draftPost,
    version: 4,
    draft: {
      title: "Export filtered reports",
      body_html: "<p>Download the selected rows.</p>",
      board_id: null,
      assignee_id: null,
    },
  };
  const badVersionPayload = { ...payload, version: "3" };
  const withExtraPayload = { ...payload, extra: true };
  const stalePayload = { ...payload, version: 1 };
  const permissionPayload = { ...payload, version: 5 };
  const retriedPost = { ...nullPost, id: 8 };
  const errors = [];
  mock.on("PATCH", "/posts/7", [
    { status: 200, body: { post: nullPost } },
    { status: 422, body: invalid },
    { status: 422, body: invalid },
    { status: 422, body: invalid },
    { status: 409, body: conflict },
    { status: 403, body: readOnlyError },
    { status: 403, body: forbidden },
  ]);
  mock.on("PATCH", encodedPath, { status: 422, body: invalid });
  mock.on("PATCH", "/posts/99", { status: 404, body: missing });
  mock.on("PATCH", "/posts/8", [
    { status: 429, body: rateLimit },
    { status: 200, body: { post: retriedPost } },
  ]);
  mock.on("PATCH", "/posts/9", { status: 503, body: unavailable });
  mock.on("PATCH", "/posts/10", {
    fail: timeout,
    phase: "request",
  });

  assert.equal(client.posts, client.posts);
  for (const [invalidId, ErrorClass, message] of [
    [null, TypeError, "id is required"],
    [undefined, TypeError, "id is required"],
    ["", RangeError, "id is required"],
    [" ", RangeError, "id is required"],
    [".", RangeError, "id is invalid"],
    ["..", RangeError, "id is invalid"],
  ]) {
    await rejectsWith(
      () => client.posts.update(invalidId, attrs),
      ErrorClass,
      message,
    );
  }
  await rejectsWith(
    () => client.posts.update(7, "bad"),
    TypeError,
    "attributes must be an object",
  );
  assert.equal(mock.requests.length, 0);

  const result = await client.posts.update(7, attrs);

  assert.deepEqual(result, nullPost);
  assert.equal(result.version, 4);
  assert.equal(result.draft.board_id, null);
  assert.equal(result.draft.assignee_id, null);
  assert.equal(Object.hasOwn(result.draft, "board_id"), true);
  assert.equal(Object.hasOwn(result.draft, "assignee_id"), true);
  assert.deepEqual(attrs, payload);
  const firstRequest = mock.requests[0];
  assert.equal(firstRequest.method, "PATCH");
  assert.equal(firstRequest.path, "/posts/7");
  assert.equal(firstRequest.text(), JSON.stringify(payload));
  assert.equal(
    firstRequest.text(),
    '{"title":"Export filtered reports","body_html":"<p>Download the selected rows.</p>","board_id":null,"assignee_id":null,"version":3}',
  );
  const firstParsed = JSON.parse(firstRequest.text());
  assert.equal(Object.hasOwn(firstParsed, "board_id"), true);
  assert.equal(firstParsed.board_id, null);
  assert.equal(Object.hasOwn(firstParsed, "assignee_id"), true);
  assert.equal(firstParsed.assignee_id, null);

  await rejectsWith(
    () => client.posts.update("p/1 +@.v1", attrs),
    UnprocessableEntityError,
    "Invalid Feedback parameters",
    (error) => {
      errors.push(error);
      assert.equal(error.status, 422);
      assert.equal(error.code, "invalid_record");
    },
  );
  for (const payloadValue of [
    { title: "Only title" },
    badVersionPayload,
    withExtraPayload,
  ]) {
    await rejectsWith(
      () => client.posts.update(7, payloadValue),
      UnprocessableEntityError,
      "Invalid Feedback parameters",
      (error) => {
        errors.push(error);
        assert.equal(error.status, 422);
        assert.equal(error.code, "invalid_record");
      },
    );
  }
  await assert.rejects(
    () => retrying.posts.update(7, stalePayload),
    (error) => {
      errors.push(error);
      assert.equal(error.constructor, ApiError);
      assert.ok(error instanceof ApiError);
      assert.equal(error.status, 409);
      assert.equal(error.code, "not_valid");
      assert.equal(error.message, "Feedback changed or already exists");
      assert.deepEqual(error.errors, conflict.errors);
      return true;
    },
  );
  await rejectsWith(
    () => readonly.posts.update(7, permissionPayload),
    PermissionError,
    "This API key is read only",
    (error) => {
      errors.push(error);
      assert.equal(error.status, 403);
      assert.equal(error.code, "action_forbidden");
    },
  );
  await rejectsWith(
    () => oauth.posts.update(7, permissionPayload),
    PermissionError,
    "Feedback access denied",
    (error) => {
      errors.push(error);
      assert.equal(error.status, 403);
      assert.equal(error.code, "action_forbidden");
    },
  );
  await rejectsWith(
    () => client.posts.update(99, stalePayload),
    NotFoundError,
    "Couldn't find Post",
    (error) => {
      errors.push(error);
      assert.equal(error.status, 404);
      assert.equal(error.code, "not_found");
    },
  );
  assert.deepEqual(await retrying.posts.update(8, attrs), retriedPost);
  await rejectsWith(
    () => retrying.posts.update(9, attrs),
    ServerError,
    "Unavailable",
    (error) => {
      errors.push(error);
      assert.equal(error.status, 503);
    },
  );
  await assert.rejects(
    () => retrying.posts.update(10, attrs),
    (error) => {
      errors.push(error);
      assert.ok(error instanceof ConnectionError);
      assert.equal(error.cause, timeout);
      assert.equal(error.message, "read timeout: timed out");
      return true;
    },
  );

  for (const instance of [client, readonly, oauth, retrying]) {
    for (const credential of [token, readonlyToken, oauthToken]) {
      assert.equal(inspect(instance).includes(credential), false);
      assert.equal(inspect(instance.posts).includes(credential), false);
    }
  }
  for (const error of errors) {
    for (const text of [
      String(error),
      error.message,
      error.stack ?? "",
      inspect(error, { depth: null, showHidden: true }),
    ]) {
      assert.equal(text.includes(token), false);
      assert.equal(text.includes(readonlyToken), false);
      assert.equal(text.includes(oauthToken), false);
    }
  }

  assert.equal(mock.requests.length, 13);
  assert.deepEqual(
    mock.requests.map((request) => [request.method, request.path]),
    [
      ["PATCH", "/posts/7"],
      ["PATCH", encodedPath],
      ["PATCH", "/posts/7"],
      ["PATCH", "/posts/7"],
      ["PATCH", "/posts/7"],
      ["PATCH", "/posts/7"],
      ["PATCH", "/posts/7"],
      ["PATCH", "/posts/7"],
      ["PATCH", "/posts/99"],
      ["PATCH", "/posts/8"],
      ["PATCH", "/posts/8"],
      ["PATCH", "/posts/9"],
      ["PATCH", "/posts/10"],
    ],
  );
  assert.equal(
    mock.requests.filter((request) => request.path === "/posts/7").length,
    7,
  );
  assert.equal(
    mock.requests.filter((entry) => ["GET", "POST"].includes(entry.method))
      .length,
    0,
  );
  assert.deepEqual(
    mock.requests.map((request) => request.headers.authorization),
    [
      `Bearer ${token}`,
      `Bearer ${token}`,
      `Bearer ${token}`,
      `Bearer ${token}`,
      `Bearer ${token}`,
      `Bearer ${token}`,
      `Bearer ${readonlyToken}`,
      `Bearer ${oauthToken}`,
      `Bearer ${token}`,
      `Bearer ${token}`,
      `Bearer ${token}`,
      `Bearer ${token}`,
      `Bearer ${token}`,
    ],
  );
  assert.deepEqual(
    mock.requests.map((request) => request.text()),
    [
      JSON.stringify(payload),
      JSON.stringify(payload),
      '{"title":"Only title"}',
      JSON.stringify(badVersionPayload),
      JSON.stringify(withExtraPayload),
      JSON.stringify(stalePayload),
      JSON.stringify(permissionPayload),
      JSON.stringify(permissionPayload),
      JSON.stringify(stalePayload),
      JSON.stringify(payload),
      JSON.stringify(payload),
      JSON.stringify(payload),
      JSON.stringify(payload),
    ],
  );
  for (const request of mock.requests) {
    assert.equal(request.headers["content-type"], "application/json");
    assert.equal(request.url.includes("?"), false);
    assert.equal(
      /\/posts\/[^/]+\/(preview|publish|unpublish|status_preview|change_status)/.test(
        request.path,
      ),
      false,
    );
  }
  assert.deepEqual(pauses, [1]);
  assert.equal(mock.unexpected.length, 0);
});

test("posts paging keeps next links on the configured base URL, stops repeated links and cancels without prefetch", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();
  const base = "https://api.getgist.com";
  mock.on("GET", "/posts", {
    status: 200,
    body: {
      posts: [draftPost],
      pages: { next: "https://evil.example/posts?state=draft&page=2" },
    },
  });
  mock.on("GET", "/posts?state=draft&page=2", {
    status: 200,
    body: { posts: [secondDraftPost], pages: {} },
  });
  const first = await client.posts.list();
  const second = await first.nextPage();
  assert.deepEqual(second.records, [secondDraftPost]);
  assert.deepEqual(
    mock.requests.slice(0, 2).map((request) => [request.hostname, request.path]),
    [
      ["api.getgist.com", "/posts"],
      ["api.getgist.com", "/posts?state=draft&page=2"],
    ],
  );
  assert.ok(mock.requests.every((request) => request.hostname === "api.getgist.com"));

  const loopUrl = `${base}/posts?page=2`;
  const loopBody = { posts: [draftPost], pages: { next: loopUrl } };
  mock.on("GET", "/posts?page=1", { status: 200, body: loopBody });
  mock.on("GET", "/posts?page=2", { status: 200, body: loopBody });
  const loopPage = await client.posts.list({ page: 1 });
  const loopRecords = [];
  for await (const record of loopPage.autoPagingIter()) {
    loopRecords.push(record.id);
  }
  assert.deepEqual(loopRecords, [7, 7]);
  assert.equal(
    mock.requests.filter((request) => request.path === "/posts?page=2").length,
    1,
  );

  mock.on("GET", "/posts?per_page=5", {
    status: 200,
    body: {
      posts: [draftPost],
      pages: { next: `${base}/posts?per_page=5&page=2` },
    },
  });
  const beforeCancel = mock.requests.length;
  const cancelPage = await client.posts.list({ per_page: 5 });
  for await (const record of cancelPage.autoPagingIter()) {
    assert.deepEqual(record, draftPost);
    break;
  }
  assert.equal(mock.requests.length, beforeCancel + 1);
  assert.equal(mock.unexpected.length, 0);
});
