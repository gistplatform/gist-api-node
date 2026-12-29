import assert from "node:assert/strict";
import test from "node:test";
import { inspect } from "node:util";
import {
  AuthenticationError,
  ConnectionError,
  GistClient,
  Page,
  PermissionError,
  ServerError,
  UnprocessableEntityError,
} from "@gistplatform/gist-api";
import { createMockHttp } from "../helpers/mock-http.mjs";

function makeClient() {
  return new GistClient({ accessToken: "tok" });
}

async function rejectsWith(factory, ErrorClass, message, check) {
  await assert.rejects(factory, (error) => {
    assert.ok(error instanceof ErrorClass);
    assert.equal(error.message, message);
    if (check) check(error);
    return true;
  });
}

test("RES-217 news_items.list requests items for a news center with query params as a Page [op:news_items.list]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/news_centers/7/news_items?page=2&per_page=10", {
    status: 200,
    body: {
      news_items: [{ id: 11, title: "Shipping update" }],
      page: {},
    },
  });
  const list = await makeClient().newsItems.list(7, { page: 2, per_page: 10 });
  assert.ok(list instanceof Page);
  assert.deepEqual(list.records, [{ id: 11, title: "Shipping update" }]);
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.requests[0].method, "GET");
  assert.equal(mock.requests[0].path, "/news_centers/7/news_items?page=2&per_page=10");
});

test("RES-218 news_items.list rejects null and dot news_center_id", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();
  await rejectsWith(() => client.newsItems.list(null), TypeError, "news_center_id is required");
  await rejectsWith(() => client.newsItems.list("."), RangeError, "news_center_id is invalid");
  assert.equal(mock.requests.length, 0);
});

test("RES-219 news_items.find fetches a news item by id and unwraps the news_item envelope [op:news_items.find]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/news_centers/7/news_items/11", {
    status: 200,
    body: { news_item: { id: 11, title: "Shipping update" } },
  });
  const item = await makeClient().newsItems.find(7, 11);
  assert.deepEqual(item, { id: 11, title: "Shipping update" });
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.requests[0].method, "GET");
  assert.equal(mock.requests[0].path, "/news_centers/7/news_items/11");
});

test("RES-220 news_items.find rejects null and dot news_center_id", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();
  await rejectsWith(
    () => client.newsItems.find(null, 11),
    TypeError,
    "news_center_id is required",
  );
  await rejectsWith(
    () => client.newsItems.find(".", 11),
    RangeError,
    "news_center_id is invalid",
  );
  assert.equal(mock.requests.length, 0);
});

test("RES-221 news_items.find rejects null and dot id", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();
  await rejectsWith(() => client.newsItems.find(7, null), TypeError, "id is required");
  await rejectsWith(() => client.newsItems.find(7, "."), RangeError, "id is invalid");
  assert.equal(mock.requests.length, 0);
});

test("RES-222 news_items.create posts keyword attributes and unwraps the news_item envelope [op:news_items.create]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/news_centers/7/news_items", {
    status: 201,
    body: { news_item: { id: 11, title: "Shipping update" } },
  });
  const attrs = { title: "Shipping update" };
  const item = await makeClient().newsItems.create(7, attrs);
  assert.deepEqual(item, { id: 11, title: "Shipping update" });
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "POST");
  assert.equal(request.path, "/news_centers/7/news_items");
  assert.equal(request.text(), JSON.stringify(attrs));
  assert.equal(request.headers["content-type"], "application/json");
});

test("RES-223 news_items.create rejects null and dot news_center_id", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();
  await rejectsWith(
    () => client.newsItems.create(null, { title: "Shipping update" }),
    TypeError,
    "news_center_id is required",
  );
  await rejectsWith(
    () => client.newsItems.create(".", { title: "Shipping update" }),
    RangeError,
    "news_center_id is invalid",
  );
  assert.equal(mock.requests.length, 0);
});

test("RES-224 news_items.create raises on an HTTP 200 errors body", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/news_centers/7/news_items", {
    status: 200,
    body: { errors: ["x"] },
  });
  await rejectsWith(
    () => makeClient().newsItems.create(7, { title: "Shipping update" }),
    UnprocessableEntityError,
    "x",
  );
  assert.equal(mock.requests.length, 1);
});

test("RES-225 news_items.update patches keyword attributes and unwraps the news_item envelope [op:news_items.update]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("PATCH", "/news_centers/7/news_items/11", {
    status: 200,
    body: { news_item: { id: 11, title: "Updated" } },
  });
  const attrs = { title: "Updated" };
  const item = await makeClient().newsItems.update(7, 11, attrs);
  assert.deepEqual(item, { id: 11, title: "Updated" });
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "PATCH");
  assert.equal(request.path, "/news_centers/7/news_items/11");
  assert.equal(request.text(), JSON.stringify(attrs));
});

test("RES-226 news_items.update rejects null and dot news_center_id", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();
  await rejectsWith(
    () => client.newsItems.update(null, 11, { title: "Updated" }),
    TypeError,
    "news_center_id is required",
  );
  await rejectsWith(
    () => client.newsItems.update(".", 11, { title: "Updated" }),
    RangeError,
    "news_center_id is invalid",
  );
  assert.equal(mock.requests.length, 0);
});

test("RES-227 news_items.update rejects null and dot id", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();
  await rejectsWith(
    () => client.newsItems.update(7, null, { title: "Updated" }),
    TypeError,
    "id is required",
  );
  await rejectsWith(
    () => client.newsItems.update(7, ".", { title: "Updated" }),
    RangeError,
    "id is invalid",
  );
  assert.equal(mock.requests.length, 0);
});

test("RES-228 news_items.update raises on an HTTP 200 errors body", async (t) => {
  const mock = createMockHttp(t);
  mock.on("PATCH", "/news_centers/7/news_items/11", {
    status: 200,
    body: { errors: ["x"] },
  });
  await rejectsWith(
    () => makeClient().newsItems.update(7, 11, { title: "Updated" }),
    UnprocessableEntityError,
    "x",
  );
  assert.equal(mock.requests.length, 1);
});

test("RES-229 news_items.delete deletes an item and returns the whole body [op:news_items.delete]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("DELETE", "/news_centers/7/news_items/11", {
    status: 200,
    body: { message: "News item deleted successfully." },
  });
  const result = await makeClient().newsItems.delete(7, 11);
  assert.deepEqual(result, { message: "News item deleted successfully." });
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "DELETE");
  assert.equal(request.path, "/news_centers/7/news_items/11");
  assert.equal(request.body.length, 0);
  assert.equal("content-type" in request.headers, false);
});

test("RES-230 news_items.delete rejects null and dot news_center_id", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();
  await rejectsWith(
    () => client.newsItems.delete(null, 11),
    TypeError,
    "news_center_id is required",
  );
  await rejectsWith(
    () => client.newsItems.delete(".", 11),
    RangeError,
    "news_center_id is invalid",
  );
  assert.equal(mock.requests.length, 0);
});

test("RES-231 news_items.delete rejects null and dot id", async (t) => {
  const mock = createMockHttp(t);
  const client = makeClient();
  await rejectsWith(() => client.newsItems.delete(7, null), TypeError, "id is required");
  await rejectsWith(() => client.newsItems.delete(7, "."), RangeError, "id is invalid");
  assert.equal(mock.requests.length, 0);
});

test("RES-232 news_items.delete raises on an HTTP 200 errors body", async (t) => {
  const mock = createMockHttp(t);
  const message = "Something went wrong. Please try again later.";
  mock.on("DELETE", "/news_centers/7/news_items/11", {
    status: 200,
    body: { errors: [message] },
  });
  await rejectsWith(
    () => makeClient().newsItems.delete(7, 11),
    UnprocessableEntityError,
    message,
  );
  assert.equal(mock.requests.length, 1);
});

test("RES-427 news_items.shipping_preview previews ordered idea IDs with explicit false and unwraps preview fields without publishing [op:news_items.shipping_preview]", async (t) => {
  const mock = createMockHttp(t);
  const path = "/news_centers/3/news_items/shipping_preview";
  const payload = { idea_ids: [42, 57], ship_posts_on_publish: false };
  const preview = {
    review: "shipping-review-token-3",
    changes: [
      {
        topic_id: 42,
        idea: "open",
        next_idea: "shipped",
        post: "planned",
        next_post: "planned",
        state: "published",
        live_title: "Export reports",
        can_update_both: true,
        notification: "followers",
        stops_release: false,
        shared_release: false,
        server_note: "kept",
      },
      {
        topic_id: 57,
        idea: "planned",
        next_idea: "shipped",
        post: null,
        next_post: null,
        state: null,
        live_title: null,
        can_update_both: false,
        notification: "none",
        stops_release: false,
        shared_release: false,
        server_note: "kept-57",
      },
    ],
    server_extra: "kept",
  };
  mock.on("POST", path, {
    status: 200,
    body: { preview, outer_extra: "ignored" },
  });
  const attrs = { idea_ids: [42, 57], ship_posts_on_publish: false };

  const result = await makeClient().newsItems.shippingPreview(3, attrs);

  assert.deepEqual(result, preview);
  assert.equal(result.review, "shipping-review-token-3");
  assert.deepEqual(
    result.changes.map((change) => change.topic_id),
    [42, 57],
  );
  assert.equal(result.changes[0].server_note, "kept");
  assert.equal(result.changes[1].server_note, "kept-57");
  assert.equal(result.server_extra, "kept");
  assert.equal(Object.hasOwn(result, "outer_extra"), false);
  assert.deepEqual(attrs, payload);
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "POST");
  assert.equal(request.path, path);
  assert.equal(
    request.url,
    "https://api.getgist.com/news_centers/3/news_items/shipping_preview",
  );
  assert.equal(request.url.includes("?"), false);
  assert.equal(request.headers.authorization, "Bearer tok");
  assert.equal(request.headers.accept, "application/json");
  assert.equal(request.headers["content-type"], "application/json");
  assert.match(
    request.headers["user-agent"],
    /^gist-api-node\/\d+\.\d+\.\d+ node\//,
  );
  assert.equal(request.text(), JSON.stringify(payload));
  assert.equal(
    request.text(),
    '{"idea_ids":[42,57],"ship_posts_on_publish":false}',
  );
  const parsed = request.json();
  assert.deepEqual(Object.keys(parsed), ["idea_ids", "ship_posts_on_publish"]);
  assert.strictEqual(parsed.ship_posts_on_publish, false);
  assert.equal(Object.hasOwn(parsed, "shipping_review"), false);
  assert.equal(request.text().includes("shipping_review"), false);
  assert.equal(
    mock.requests.some((entry) => entry.method !== "POST"),
    false,
  );
  assert.equal(
    mock.requests.some((entry) =>
      /\/publish|\/news_items\/\d+/.test(entry.path),
    ),
    false,
  );
  assert.equal(mock.unexpected.length, 0);
});

test("RES-428 news_items.shipping_preview omits ship_posts_on_publish when absent, rejects local invalid inputs, and covers duplicate 422, permissions and write retries", async (t) => {
  const mock = createMockHttp(t);
  const token = "tok";
  const readonlyToken = "sk-gist-read-only";
  const oauthToken = "oauth-no-news";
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
  const path = "/news_centers/3/news_items/shipping_preview";
  const encodedPath =
    "/news_centers/launch%2F3%20%2B%40%2Ev1/news_items/shipping_preview";
  const preview = {
    review: "shipping-review-token-3",
    changes: [{ topic_id: 42, next_idea: "shipped" }],
  };
  const invalid = {
    errors: [
      {
        code: "invalid_record",
        message: "Invalid News shipping parameters",
      },
    ],
  };
  const readOnlyError = {
    errors: [
      { code: "action_forbidden", message: "This API key is read only" },
    ],
  };
  const oauthError = {
    errors: [
      { code: "authentication_failed", message: "Invalid access token" },
    ],
  };
  const rateLimit = { message: "Too many requests" };
  const unavailable = { status: "error", errors: "Unavailable" };
  const errors = [];
  mock.on("POST", path, [
    { status: 200, body: { preview } },
    { status: 403, body: readOnlyError },
    { status: 401, body: oauthError },
    { status: 429, body: rateLimit },
    { status: 200, body: { preview } },
    { status: 503, body: unavailable },
    { fail: timeout, phase: "request" },
  ]);
  mock.on("POST", encodedPath, { status: 422, body: invalid });

  assert.equal(client.newsItems, client.newsItems);
  assert.equal(Object.getPrototypeOf(client.newsItems), Object.prototype);
  for (const [invalidId, ErrorClass, message] of [
    [null, TypeError, "news_center_id is required"],
    [undefined, TypeError, "news_center_id is required"],
    ["", RangeError, "news_center_id is required"],
    [" ", RangeError, "news_center_id is required"],
    [".", RangeError, "news_center_id is invalid"],
    ["..", RangeError, "news_center_id is invalid"],
  ]) {
    await rejectsWith(
      () => client.newsItems.shippingPreview(invalidId, { idea_ids: [42] }),
      ErrorClass,
      message,
    );
  }
  await rejectsWith(
    () => client.newsItems.shippingPreview(3, "bad"),
    TypeError,
    "attributes must be an object",
  );
  await rejectsWith(
    () => client.newsItems.shippingPreview(3, null),
    TypeError,
    "attributes must be an object",
  );
  const withReview = { idea_ids: [42], shipping_review: "never-send" };
  await rejectsWith(
    () => client.newsItems.shippingPreview(3, withReview),
    RangeError,
    "shipping_review is not accepted",
  );
  assert.deepEqual(withReview, {
    idea_ids: [42],
    shipping_review: "never-send",
  });
  const withNullReview = { idea_ids: [42], shipping_review: null };
  await rejectsWith(
    () => client.newsItems.shippingPreview(3, withNullReview),
    RangeError,
    "shipping_review is not accepted",
  );
  assert.deepEqual(withNullReview, { idea_ids: [42], shipping_review: null });
  const symbolReview = Symbol("shipping_review");
  const withSymbolReview = { idea_ids: [42], [symbolReview]: "never-send" };
  await rejectsWith(
    () => client.newsItems.shippingPreview(3, withSymbolReview),
    RangeError,
    "shipping_review is not accepted",
  );
  assert.deepEqual(withSymbolReview, {
    idea_ids: [42],
    [symbolReview]: "never-send",
  });
  assert.equal(withSymbolReview[symbolReview], "never-send");
  assert.equal(mock.requests.length, 0);

  const omittedAttrs = { idea_ids: [57, 42] };
  assert.deepEqual(
    await client.newsItems.shippingPreview(3, omittedAttrs),
    preview,
  );
  assert.deepEqual(omittedAttrs, { idea_ids: [57, 42] });
  await assert.rejects(
    () =>
      client.newsItems.shippingPreview("launch/3 +@.v1", {
        idea_ids: [42, 42],
      }),
    (error) => {
      errors.push(error);
      assert.ok(error instanceof UnprocessableEntityError);
      assert.equal(error.status, 422);
      assert.equal(error.code, "invalid_record");
      assert.equal(error.message, "Invalid News shipping parameters");
      assert.deepEqual(error.errors, invalid.errors);
      return true;
    },
  );
  await rejectsWith(
    () =>
      readonly.newsItems.shippingPreview(3, {
        idea_ids: [7],
        ship_posts_on_publish: false,
      }),
    PermissionError,
    "This API key is read only",
    (error) => {
      errors.push(error);
      assert.equal(error.status, 403);
      assert.equal(error.code, "action_forbidden");
    },
  );
  await rejectsWith(
    () => oauth.newsItems.shippingPreview(3, { idea_ids: [8] }),
    AuthenticationError,
    "Invalid access token",
    (error) => {
      errors.push(error);
      assert.equal(error.status, 401);
      assert.equal(error.code, "authentication_failed");
    },
  );
  assert.deepEqual(
    await retrying.newsItems.shippingPreview(3, {
      idea_ids: [101, 102],
      ship_posts_on_publish: false,
    }),
    preview,
  );
  await rejectsWith(
    () => retrying.newsItems.shippingPreview(3, { idea_ids: [201] }),
    ServerError,
    "Unavailable",
    (error) => {
      errors.push(error);
      assert.equal(error.status, 503);
    },
  );
  await assert.rejects(
    () => retrying.newsItems.shippingPreview(3, { idea_ids: [202] }),
    (error) => {
      errors.push(error);
      assert.ok(error instanceof ConnectionError);
      assert.equal(error.cause, timeout);
      assert.equal(error.message, "read timeout: timed out");
      return true;
    },
  );

  for (const instance of [client, retrying, readonly, oauth]) {
    for (const credential of [token, readonlyToken, oauthToken]) {
      assert.equal(inspect(instance).includes(credential), false);
      assert.equal(inspect(instance.newsItems).includes(credential), false);
    }
  }
  for (const error of errors) {
    for (const text of [
      String(error),
      error.message,
      error.stack ?? "",
      inspect(error, { depth: null, showHidden: true }),
    ]) {
      if (!(error instanceof AuthenticationError)) {
        assert.equal(text.includes(token), false);
      }
      assert.equal(text.includes(readonlyToken), false);
      assert.equal(text.includes(oauthToken), false);
    }
  }

  assert.equal(mock.requests.length, 8);
  assert.deepEqual(
    mock.requests.map((request) => [request.method, request.path]),
    [
      ["POST", path],
      ["POST", encodedPath],
      ["POST", path],
      ["POST", path],
      ["POST", path],
      ["POST", path],
      ["POST", path],
      ["POST", path],
    ],
  );
  assert.deepEqual(
    mock.requests.map((request) => request.headers.authorization),
    [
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
    [
      '{"idea_ids":[57,42]}',
      '{"idea_ids":[42,42]}',
      '{"idea_ids":[7],"ship_posts_on_publish":false}',
      '{"idea_ids":[8]}',
      '{"idea_ids":[101,102],"ship_posts_on_publish":false}',
      '{"idea_ids":[101,102],"ship_posts_on_publish":false}',
      '{"idea_ids":[201]}',
      '{"idea_ids":[202]}',
    ],
  );
  assert.equal(
    mock.requests[1].url,
    "https://api.getgist.com/news_centers/launch%2F3%20%2B%40%2Ev1/news_items/shipping_preview",
  );
  for (const request of mock.requests) {
    assert.equal(request.headers["content-type"], "application/json");
    assert.equal(request.url.includes("?"), false);
    assert.equal(request.text().includes("shipping_review"), false);
    assert.equal(/\/publish|\/news_items\/\d+/.test(request.path), false);
  }
  assert.deepEqual(mock.requests[0].json(), { idea_ids: [57, 42] });
  assert.strictEqual(
    Object.hasOwn(mock.requests[0].json(), "ship_posts_on_publish"),
    false,
  );
  assert.strictEqual(mock.requests[2].json().ship_posts_on_publish, false);
  assert.deepEqual(mock.requests[1].json(), { idea_ids: [42, 42] });
  assert.equal(
    mock.requests.some((entry) => entry.method !== "POST"),
    false,
  );
  assert.deepEqual(pauses, [1]);
  assert.equal(mock.unexpected.length, 0);
});
