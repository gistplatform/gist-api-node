import assert from "node:assert/strict";
import test from "node:test";
import {
  ApiError,
  GistClient,
  Page,
  UnprocessableEntityError,
} from "@gistplatform/gist-api";
import { unwrap } from "../dist/esm/helpers.js";
import { Transport } from "../dist/esm/transport.js";
import { createMockHttp } from "./helpers/mock-http.mjs";

const FAILURE = "Something went wrong. Please try again later.";
const FAILURE_BODY = JSON.stringify({ errors: [FAILURE] });
const GENERIC = "The API returned errors with HTTP 200";

function makeTransport(options = {}) {
  return new Transport({
    accessToken: "tok",
    baseUrl: "https://api.getgist.com",
    openTimeout: 5,
    readTimeout: 30,
    maxRetries: 2,
    ...options,
  });
}

function okResponse(body, status = 200) {
  return { status, body };
}

test("CORE-023 contacts_create_equivalent_200_errors_body_preserves_response_without_retry", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/contacts", { status: 200, body: FAILURE_BODY });
  const transport = makeTransport({ maxRetries: 2 });
  await assert.rejects(
    () =>
      transport.request("POST", "/contacts", {
        body: { email: "a@example.com" },
        expect: "contact",
      }),
    (error) => {
      assert.ok(error instanceof UnprocessableEntityError);
      assert.equal(error.status, 200);
      assert.equal(error.message, FAILURE);
      assert.deepEqual(error.errors, []);
      assert.equal(error.body, FAILURE_BODY);
      return true;
    },
  );
  assert.equal(mock.requests.length, 1);
});

test("CORE-024 batch_marker_requires_success_key_when_errors_present", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/contacts/batch", { status: 200, body: FAILURE_BODY });
  const transport = makeTransport();
  await assert.rejects(
    () =>
      transport.request("POST", "/contacts/batch", {
        body: { contacts: [{ email: "a@example.com" }] },
        expect: "batch_id",
      }),
    (error) => {
      assert.ok(error instanceof UnprocessableEntityError);
      assert.equal(error.message, FAILURE);
      return true;
    },
  );
  assert.equal(mock.requests.length, 1);
});

test("CORE-025 numeric_errors_list_uses_generic_200_message", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/conversations/7/tags", { status: 200, body: { errors: [422] } });
  const transport = makeTransport();
  await assert.rejects(
    () =>
      transport.request("POST", "/conversations/7/tags", {
        body: { tags: "a,b", message_id: 1 },
        expect: "conversation",
      }),
    (error) => {
      assert.ok(error instanceof UnprocessableEntityError);
      assert.equal(error.message, GENERIC);
      assert.equal(error.status, 200);
      return true;
    },
  );
  assert.equal(mock.requests.length, 1);
});

test("CORE-026 structured_200_errors_keep_objects_code_and_message", async (t) => {
  const mock = createMockHttp(t);
  const errors = [{ code: "invalid", message: "Name is invalid" }];
  mock.on("POST", "/conversations", { status: 200, body: { errors } });
  const transport = makeTransport();
  await assert.rejects(
    () =>
      transport.request("POST", "/conversations", {
        body: { body: "hi" },
        expect: "conversation",
      }),
    (error) => {
      assert.ok(error instanceof UnprocessableEntityError);
      assert.equal(error.code, "invalid");
      assert.deepEqual(error.errors, errors);
      assert.equal(error.message, "Name is invalid");
      return true;
    },
  );
  assert.equal(mock.requests.length, 1);
});

test("CORE-027 present_envelope_key_wins_over_errors_key_on_200", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/contacts/5", {
    status: 200,
    body: { contact: { id: 5 }, errors: ["ignored"] },
  });
  const transport = makeTransport();
  const response = await transport.request("GET", "/contacts/5", { expect: "contact" });
  assert.deepEqual(unwrap(response, "contact"), { id: 5 });
  assert.equal(mock.requests.length, 1);
});

test("CORE-028 empty_errors_list_does_not_raise_on_200", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/contacts/5", okResponse({ errors: [] }));
  const transport = makeTransport();
  const response = await transport.request("GET", "/contacts/5", { expect: "contact" });
  assert.deepEqual(response, { errors: [] });
  assert.deepEqual(unwrap(response, "contact"), { errors: [] });
  assert.equal(mock.requests.length, 1);
});

test("CORE-029 method_without_expected_key_leaves_errors_alone", async (t) => {
  const mock = createMockHttp(t);
  const body = {
    status: "completed",
    errors: [{ email: "bad", message: "Invalid email" }],
  };
  mock.on("GET", "/contacts/batch/b1", okResponse(body));
  const transport = makeTransport();
  assert.deepEqual(await transport.request("GET", "/contacts/batch/b1"), body);
  assert.equal(mock.requests.length, 1);
});

test("CORE-030 subscribe_style_post_without_expected_key_leaves_errors_alone", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/campaigns", okResponse({ errors: ["x"] }));
  const transport = makeTransport();
  const result = await transport.request("POST", "/campaigns", {
    body: { id: 3, email: "a@example.com" },
  });
  assert.deepEqual(result, { errors: ["x"] });
  assert.equal(mock.requests.length, 1);
});

test("CORE-031 list_records_key_missing_with_200_errors_raises", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/contacts", { status: 200, body: FAILURE_BODY });
  const transport = makeTransport();
  await assert.rejects(
    () => transport.request("GET", "/contacts", { expect: "contacts" }),
    (error) => error instanceof UnprocessableEntityError,
  );
  assert.equal(mock.requests.length, 1);
});

test("CORE-032 following_next_page_link_that_returns_200_errors_raises", async (t) => {
  const mock = createMockHttp(t);
  const link = "https://api.getgist.com/contacts?page=2";
  mock.on("GET", "/contacts?page=2", () => ({ status: 200, body: FAILURE_BODY }));
  const transport = makeTransport();
  const page = new Page(
    transport,
    { contacts: [{ id: 1 }], pages: { next: link } },
    "contacts",
  );
  await assert.rejects(() => page.nextPage(), UnprocessableEntityError);
  await assert.rejects(async () => {
    for await (const record of page.autoPagingIter()) {
      assert.deepEqual(record, { id: 1 });
    }
  }, UnprocessableEntityError);
  assert.equal(mock.requests.length, 2);
  for (const request of mock.requests) {
    assert.equal(request.method, "GET");
    assert.equal(request.path, "/contacts?page=2");
  }
});

test("CORE-033 200_errors_are_not_retried_even_on_get", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/token/info", () => ({ status: 200, body: FAILURE_BODY }));
  const client = new GistClient({ accessToken: "tok", maxRetries: 2 });
  await assert.rejects(() => client.tokenInfo(), UnprocessableEntityError);
  assert.equal(mock.requests.length, 1);
});

test("CORE-034 patch_and_delete_requests_raise_on_200_errors", async (t) => {
  const mock = createMockHttp(t);
  mock.on("PATCH", "/conversations/7", { status: 200, body: FAILURE_BODY });
  mock.on("DELETE", "/tags/3", { status: 200, body: FAILURE_BODY });
  const transport = makeTransport();
  await assert.rejects(
    () =>
      transport.request("PATCH", "/conversations/7", {
        body: { state: "closed" },
        expect: "conversation",
      }),
    UnprocessableEntityError,
  );
  await assert.rejects(
    () => transport.request("DELETE", "/tags/3", { expect: "tag" }),
    UnprocessableEntityError,
  );
  assert.equal(mock.requests.length, 2);
});

test("CORE-035 top_level_string_errors_value_becomes_message", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/token/info", { status: 200, body: { errors: "Invalid email" } });
  const client = new GistClient({ accessToken: "tok" });
  await assert.rejects(
    () => client.tokenInfo(),
    (error) => {
      assert.ok(error instanceof UnprocessableEntityError);
      assert.equal(error.message, "Invalid email");
      return true;
    },
  );
  assert.equal(mock.requests.length, 1);
});

test("CORE-036 non_empty_errors_object_raises_with_generic_200_message", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/token/info", {
    status: 200,
    body: { errors: { email: ["is invalid"] } },
  });
  const client = new GistClient({ accessToken: "tok" });
  await assert.rejects(
    () => client.tokenInfo(),
    (error) => {
      assert.ok(error instanceof UnprocessableEntityError);
      assert.equal(error.message, GENERIC);
      return true;
    },
  );
  assert.equal(mock.requests.length, 1);
});

test("CORE-037 non_triggering_errors_values_are_returned_unchanged", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/token/info", [
    { status: 200, body: { errors: 0 } },
    { status: 200, body: { errors: true } },
    { status: 200, body: { errors: " " } },
  ]);
  const client = new GistClient({ accessToken: "tok" });
  for (const value of [0, true, " "]) {
    assert.deepEqual(await client.tokenInfo(), { errors: value });
  }
  assert.equal(mock.requests.length, 3);
});

test("CORE-038 non_object_200_bodies_are_returned_unchanged", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/token/info", { status: 200, body: [1] });
  const client = new GistClient({ accessToken: "tok" });
  assert.deepEqual(await client.tokenInfo(), [1]);
  assert.equal(mock.requests.length, 1);
});

test("CORE-039 200_errors_are_not_retried_on_post", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/contacts", () => ({ status: 200, body: FAILURE_BODY }));
  const transport = makeTransport({ maxRetries: 2 });
  await assert.rejects(
    () =>
      transport.request("POST", "/contacts", {
        body: { email: "a@example.com" },
        expect: "contact",
      }),
    UnprocessableEntityError,
  );
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.requests[0].method, "POST");
});

test("CORE-040 200_errors_error_is_an_api_error", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/token/info", { status: 200, body: FAILURE_BODY });
  const client = new GistClient({ accessToken: "tok" });
  await assert.rejects(
    () => client.tokenInfo(),
    (error) => {
      assert.ok(error instanceof ApiError);
      assert.ok(error instanceof UnprocessableEntityError);
      assert.equal(error.message, FAILURE);
      return true;
    },
  );
  assert.equal(mock.requests.length, 1);
});
