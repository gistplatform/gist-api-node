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

const board = { id: 3, name: "Feature requests" };
const secondBoard = { id: 4, name: "Integrations" };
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

test("RES-401 boards.list pages boards with paging-only parameters and returns a boards List [op:boards.list]", async (t) => {
  const mock = createMockHttp(t);
  const path = "/boards?page=2&per_page=20";
  const url = `https://api.getgist.com${path}`;
  const page = {
    first: "https://api.getgist.com/boards?page=1&per_page=20",
    last: url,
  };
  mock.on("GET", path, {
    status: 200,
    body: { boards: [board], total_count: 1, pages: page },
  });

  const list = await makeClient().boards.list({ page: 2, per_page: 20 });

  assert.ok(list instanceof Page);
  assert.deepEqual(list.records, [board]);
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

test("RES-402 boards.list follows board pages lazily, rejects filters and malformed paging, and allows read-only keys", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();
  const readonly = new GistClient({ accessToken: "sk-gist-read-only" });
  const base = "https://api.getgist.com";
  const firstPath = "/boards?page=1&per_page=1";
  const nextPath = "/boards?page=2&per_page=1";
  const filterPath = "/boards?q=Feature+requests&board_id=3";
  const pagingPath = "/boards?page=02";
  const readonlyPath = "/boards?per_page=1";
  const firstUrl = `${base}${firstPath}`;
  const nextUrl = `${base}${nextPath}`;
  const firstPages = { first: firstUrl, next: nextUrl, last: nextUrl };
  mock.on("GET", firstPath, {
    status: 200,
    body: { boards: [board], total_count: 2, pages: firstPages },
  });
  mock.on("GET", nextPath, {
    status: 200,
    body: { boards: [secondBoard], total_count: 2, pages: {} },
  });
  for (const path of [filterPath, pagingPath]) {
    mock.on("GET", path, { status: 422, body: invalid });
  }
  mock.on("GET", readonlyPath, {
    status: 200,
    body: { boards: [board], total_count: 1, pages: {} },
  });

  const firstPage = await client.boards.list({ page: 1, per_page: 1 });

  assert.deepEqual(firstPage.records, [board]);
  assert.deepEqual(firstPage.pages, firstPages);
  assert.equal(firstPage.hasNextPage(), true);
  assert.equal(mock.requests.length, 1);

  const lastPage = await firstPage.nextPage();

  assert.ok(lastPage instanceof Page);
  assert.deepEqual(lastPage.records, [secondBoard]);
  assert.deepEqual(lastPage.pages, {});
  assert.equal(lastPage.hasNextPage(), false);
  assert.equal(await lastPage.nextPage(), null);

  await rejectsWith(
    () => client.boards.list({ q: "Feature requests", board_id: 3 }),
    UnprocessableEntityError,
    "Invalid Feedback parameters",
    (error) => {
      assert.equal(error.status, 422);
      assert.equal(error.code, "invalid_record");
    },
  );
  await rejectsWith(
    () => client.boards.list({ page: "02" }),
    UnprocessableEntityError,
    "Invalid Feedback parameters",
    (error) => {
      assert.equal(error.status, 422);
      assert.equal(error.code, "invalid_record");
    },
  );

  const readonlyList = await readonly.boards.list({ per_page: 1 });

  assert.ok(readonlyList instanceof Page);
  assert.deepEqual(readonlyList.records, [board]);
  assert.deepEqual(readonlyList.pages, {});

  assert.equal(mock.requests.length, 5);
  assert.deepEqual(
    mock.requests.map((request) => [request.method, request.path]),
    [
      ["GET", firstPath],
      ["GET", nextPath],
      ["GET", filterPath],
      ["GET", pagingPath],
      ["GET", readonlyPath],
    ],
  );
  assert.deepEqual(
    mock.requests.map((request) => request.headers.authorization),
    [
      "Bearer tok",
      "Bearer tok",
      "Bearer tok",
      "Bearer tok",
      "Bearer sk-gist-read-only",
    ],
  );
  for (const request of mock.requests) {
    assert.equal("content-type" in request.headers, false);
    assert.equal(request.text(), "");
  }
  assert.equal(
    mock.requests.filter((request) => request.path === nextPath).length,
    1,
  );
  assert.equal(mock.unexpected.length, 0);
});

test("RES-403 boards.find fetches a board by id and unwraps the board envelope [op:boards.find]", async (t) => {
  const mock = createMockHttp(t);
  const path = "/boards/3";
  mock.on("GET", path, {
    status: 200,
    body: { board, extra: "ignored" },
  });

  const result = await makeClient().boards.find(3);

  assert.deepEqual(result, board);
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "GET");
  assert.equal(request.path, path);
  assert.equal(request.headers.authorization, "Bearer tok");
  assert.equal("content-type" in request.headers, false);
  assert.equal(request.text(), "");
  assert.equal(mock.unexpected.length, 0);
});

test("RES-404 boards.find allows read-only finds, rejects invalid ids, encodes paths and surfaces 404, permission and retry rules", async (t) => {
  const mock = createMockHttp(t);
  const token = "tok";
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
  const client = makeClient();
  const readonlyPath = "/boards/3";
  const deniedPath = "/boards/4";
  const missingPath = "/boards/99";
  const encodedPath = "/boards/b%2F1%20%2B%40%2Ev1";
  const retryPath = "/boards/5";
  mock.on("GET", readonlyPath, { status: 200, body: { board } });
  mock.on("GET", deniedPath, { status: 403, body: forbidden });
  mock.on("GET", missingPath, { status: 404, body: missing });
  mock.on("GET", encodedPath, { status: 422, body: invalid });
  mock.on("GET", retryPath, [
    { status: 503, body: unavailable },
    { status: 200, body: { board: { ...board, id: 5 } } },
  ]);

  for (const [invalidId, ErrorClass, message] of [
    [null, TypeError, "id is required"],
    [undefined, TypeError, "id is required"],
    ["", RangeError, "id is required"],
    [" ", RangeError, "id is required"],
    [".", RangeError, "id is invalid"],
    ["..", RangeError, "id is invalid"],
  ]) {
    await rejectsWith(() => client.boards.find(invalidId), ErrorClass, message);
  }
  assert.equal(mock.requests.length, 0);

  assert.equal(client.boards, client.boards);
  assert.deepEqual(await readonly.boards.find(3), board);
  let permissionError;
  await rejectsWith(
    () => oauth.boards.find(4),
    PermissionError,
    "Feedback access denied",
    (error) => {
      permissionError = error;
      assert.equal(error.status, 403);
      assert.equal(error.code, "action_forbidden");
    },
  );
  let missingError;
  await rejectsWith(
    () => client.boards.find(99),
    NotFoundError,
    "Couldn't find Public_roadmap",
    (error) => {
      missingError = error;
      assert.equal(error.status, 404);
      assert.equal(error.code, "not_found");
    },
  );
  await rejectsWith(
    () => client.boards.find("b/1 +@.v1"),
    UnprocessableEntityError,
    "Invalid Feedback parameters",
    (error) => {
      assert.equal(error.status, 422);
      assert.equal(error.code, "invalid_record");
    },
  );
  assert.deepEqual(await retrying.boards.find(5), { ...board, id: 5 });

  for (const instance of [client, readonly, oauth, retrying]) {
    for (const credential of [token, readonlyToken, oauthToken]) {
      assert.equal(inspect(instance).includes(credential), false);
      assert.equal(inspect(instance.boards).includes(credential), false);
    }
  }
  for (const error of [permissionError, missingError]) {
    for (const text of [
      String(error),
      error.message,
      error.stack ?? "",
      inspect(error, { depth: null, showHidden: true }),
    ]) {
      assert.equal(text.includes(readonlyToken), false);
      assert.equal(text.includes(oauthToken), false);
    }
  }

  assert.equal(mock.requests.length, 6);
  assert.deepEqual(
    mock.requests.map((request) => [request.method, request.path, request.headers.authorization]),
    [
      ["GET", readonlyPath, `Bearer ${readonlyToken}`],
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
    assert.equal(/^\/(posts|ideas)/.test(request.path), false);
  }
  assert.equal(pauses.length, 1);
  assert.ok(pauses[0] >= 0.5 && pauses[0] <= 0.625);
  assert.equal(mock.unexpected.length, 0);
});

test("boards paging keeps next links on the configured base URL, stops repeated links and cancels without prefetch", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();
  const base = "https://api.getgist.com";
  mock.on("GET", "/boards", {
    status: 200,
    body: { boards: [board], pages: { next: "https://evil.example/boards?page=2" } },
  });
  mock.on("GET", "/boards?page=2", {
    status: 200,
    body: { boards: [secondBoard], pages: {} },
  });
  const first = await client.boards.list();
  const second = await first.nextPage();
  assert.deepEqual(second.records, [secondBoard]);
  assert.deepEqual(
    mock.requests.slice(0, 2).map((request) => [request.hostname, request.path]),
    [
      ["api.getgist.com", "/boards"],
      ["api.getgist.com", "/boards?page=2"],
    ],
  );

  const loopUrl = `${base}/roadmap?page=2`;
  const loopResponse = {
    status: 200,
    body: {
      roadmap: [
        {
          id: 7,
          title: "Export filtered reports",
          body_html: "<p>Download the selected rows.</p>",
          board_id: 3,
          status: "planned",
          votes: 12,
          published_at: "2026-12-20T10:00:00.000Z",
        },
      ],
      pages: { next: loopUrl },
    },
  };
  mock.on("GET", "/roadmap?page=1", {
    status: 200,
    body: { ...loopResponse.body, pages: { next: loopUrl } },
  });
  mock.on("GET", "/roadmap?page=2", loopResponse);
  const loopPage = await client.roadmap.list({ page: 1 });
  const loopRecords = [];
  for await (const record of loopPage.autoPagingIter()) {
    loopRecords.push(record.id);
  }
  assert.deepEqual(loopRecords, [7, 7]);
  assert.equal(
    mock.requests.filter((request) => request.path === "/roadmap?page=2").length,
    1,
  );

  mock.on("GET", "/boards?per_page=5", {
    status: 200,
    body: {
      boards: [board],
      pages: { next: `${base}/boards?per_page=5&page=2` },
    },
  });
  const beforeCancel = mock.requests.length;
  const cancelPage = await client.boards.list({ per_page: 5 });
  for await (const record of cancelPage.autoPagingIter()) {
    assert.deepEqual(record, board);
    break;
  }
  assert.equal(mock.requests.length, beforeCancel + 1);
  assert.equal(mock.unexpected.length, 0);
});
