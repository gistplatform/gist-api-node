import assert from "node:assert/strict";
import test from "node:test";
import {
  ApiError,
  AuthenticationError,
  BadRequestError,
  ConnectionError,
  GistError,
  NotFoundError,
  PermissionError,
  RateLimitError,
  ServerError,
  UnprocessableEntityError,
} from "@gistplatform/gist-api";

function fromResponse(status, body = "", headers = {}) {
  return ApiError.fromResponse({ status, headers, body });
}

test("CORE-041 error classes form the expected hierarchy", () => {
  assert.equal(Object.getPrototypeOf(GistError), Error);
  assert.ok(new GistError("x") instanceof Error);
  assert.ok(new ConnectionError("x") instanceof GistError);
  assert.ok(new ConnectionError("x") instanceof Error);
  assert.ok(new ApiError("x") instanceof GistError);
  for (const ErrorClass of [
    BadRequestError,
    AuthenticationError,
    PermissionError,
    NotFoundError,
    UnprocessableEntityError,
    RateLimitError,
    ServerError,
  ]) {
    assert.ok(new ErrorClass("x") instanceof ApiError);
    assert.ok(new ErrorClass("x") instanceof GistError);
  }
});

test("CORE-042 status mapping selects documented error subclasses", () => {
  const mappings = [
    [400, BadRequestError],
    [401, AuthenticationError],
    [403, PermissionError],
    [404, NotFoundError],
    [422, UnprocessableEntityError],
    [429, RateLimitError],
    [500, ServerError],
    [502, ServerError],
    [503, ServerError],
  ];
  for (const [status, ExpectedClass] of mappings) {
    const error = fromResponse(status);
    assert.equal(error.constructor, ExpectedClass);
    assert.ok(error instanceof ApiError);
    assert.equal(error.status, status);
  }
});

test("CORE-043 other non-2xx status returns plain ApiError", () => {
  const error = fromResponse(409);
  assert.equal(error.constructor, ApiError);
  assert.equal(error.status, 409);
});

test("CORE-044 error parser extracts errors array, code, message and lowercase headers", () => {
  const body = JSON.stringify({
    errors: [
      {
        code: "validation_error",
        message: "Email is invalid",
        field: "email",
        value: "bad",
      },
    ],
  });
  const error = fromResponse(400, body, { "X-Request-Id": "req-123" });
  assert.equal(error.constructor, BadRequestError);
  assert.equal(error.status, 400);
  assert.deepEqual(error.headers, { "x-request-id": "req-123" });
  assert.equal(error.body, body);
  assert.equal(error.code, "validation_error");
  assert.equal(error.message, "Email is invalid");
  assert.deepEqual(error.errors, [
    { code: "validation_error", message: "Email is invalid", field: "email", value: "bad" },
  ]);
});

test("CORE-045 429 message body uses message field", () => {
  const error = fromResponse(429, JSON.stringify({ message: "Too many requests. Retry later." }));
  assert.equal(error.constructor, RateLimitError);
  assert.equal(error.message, "Too many requests. Retry later.");
  assert.deepEqual(error.errors, []);
  assert.equal(error.code, null);
});

test("CORE-046 500 error body uses error field", () => {
  const error = fromResponse(500, JSON.stringify({ error: "Something went wrong" }));
  assert.equal(error.constructor, ServerError);
  assert.equal(error.message, "Something went wrong");
  assert.deepEqual(error.errors, []);
});

test("CORE-047 503 string errors field becomes message", () => {
  const error = fromResponse(
    503,
    JSON.stringify({ status: "error", errors: "Service temporarily unavailable" }),
  );
  assert.equal(error.constructor, ServerError);
  assert.equal(error.message, "Service temporarily unavailable");
  assert.deepEqual(error.errors, []);
});

test("CORE-048 empty error body falls back to HTTP status and keeps raw body", () => {
  const error = fromResponse(401, "");
  assert.equal(error.constructor, AuthenticationError);
  assert.equal(error.message, "HTTP 401");
  assert.deepEqual(error.errors, []);
  assert.equal(error.code, null);
  assert.equal(error.body, "");
});

test("CORE-049 non-JSON error body falls back to HTTP status and keeps raw body", () => {
  const body = "<html><body>Bad gateway</body></html>";
  const error = fromResponse(502, body);
  assert.equal(error.constructor, ServerError);
  assert.equal(error.message, "HTTP 502");
  assert.deepEqual(error.errors, []);
  assert.equal(error.body, body);
});

test("CORE-050 parsed JSON without usable message falls back to HTTP status", () => {
  const body = JSON.stringify({ errors: [{ code: "bad", message: "" }] });
  const error = fromResponse(422, body);
  assert.equal(error.constructor, UnprocessableEntityError);
  assert.equal(error.message, "HTTP 422");
  assert.equal(error.code, "bad");
  assert.deepEqual(error.errors, [{ code: "bad", message: "" }]);
});

test("CORE-051 invalid UTF-8 in error message body is scrubbed", () => {
  const body = Buffer.concat([
    Buffer.from('{"message":"bad '),
    Buffer.from([0xff]),
    Buffer.from('"}'),
  ]);
  const error = fromResponse(400, body);
  assert.equal(error.constructor, BadRequestError);
  assert.equal(typeof error.message, "string");
  assert.equal(error.message.toWellFormed(), error.message);
  assert.ok(error.message.includes("bad "));
  assert.ok(error.message.includes("\uFFFD"));
});

test("CORE-052 invalid UTF-8 in binary error body is scrubbed", () => {
  const body = Buffer.concat([
    Buffer.from('{"errors":[{"code":"x","message":"bad '),
    Buffer.from([0xff]),
    Buffer.from('"}]}'),
  ]);
  const error = fromResponse(422, body);
  assert.equal(error.constructor, UnprocessableEntityError);
  assert.equal(error.message.toWellFormed(), error.message);
  assert.equal(error.errors.length, 1);
  assert.equal(typeof error.errors[0].message, "string");
  assert.equal(error.errors[0].message.toWellFormed(), error.errors[0].message);
  assert.ok(error.errors[0].message.includes("\uFFFD"));
});

test("CORE-053 invalid UTF-8 in string errors field is scrubbed", () => {
  const body = Buffer.concat([
    Buffer.from('{"errors":"'),
    Buffer.from([0xff]),
    Buffer.from(' "}'),
  ]);
  const error = fromResponse(503, body);
  assert.equal(error.constructor, ServerError);
  assert.equal(typeof error.message, "string");
  assert.equal(error.message.toWellFormed(), error.message);
  assert.ok(error.message.includes("\uFFFD"));
});

test("CORE-054 errors keeps only object entries and reads code and message from first object", () => {
  const body = JSON.stringify({ errors: [null, 5, { code: "x", message: "Bad input" }] });
  const error = fromResponse(400, body);
  assert.deepEqual(error.errors, [{ code: "x", message: "Bad input" }]);
  assert.equal(error.code, "x");
  assert.equal(error.message, "Bad input");
});

test("CORE-055 direct ApiError construction stores only object errors entries", () => {
  const error = new ApiError("failed", { errors: [null, 5, { code: "x" }] });
  assert.deepEqual(error.errors, [{ code: "x" }]);
  assert.equal(error.message, "failed");
});

test("CORE-056 HTTP 200 error body builder keeps real status and headers", () => {
  const body = JSON.stringify({ errors: ["Failed to create article for en locale."] });
  const error = ApiError.fromErrorBody({ status: 200, headers: { "X-Id": "1" }, body });
  assert.equal(error.constructor, UnprocessableEntityError);
  assert.equal(error.status, 200);
  assert.equal(error.message, "Failed to create article for en locale.");
  assert.deepEqual(error.headers, { "x-id": "1" });
});

test("CORE-057 HTTP 200 error body builder falls back to generic message when no entry has text", () => {
  const error = ApiError.fromErrorBody({
    status: 200,
    headers: {},
    body: JSON.stringify({ errors: [422, ""] }),
  });
  assert.equal(error.message, "The API returned errors with HTTP 200");
});

test("CORE-058 first non-empty string error is message when no object entries exist", () => {
  const error = fromResponse(422, JSON.stringify({ errors: ["", "Invalid email"] }));
  assert.equal(error.constructor, UnprocessableEntityError);
  assert.equal(error.message, "Invalid email");
  assert.deepEqual(error.errors, []);
});

test("CORE-059 RateLimitError parses limit and reset_at from headers", () => {
  const error = fromResponse(429, "", {
    "x-ratelimit-limit": "100",
    "x-ratelimit-reset": "1800000000",
  });
  assert.equal(error.constructor, RateLimitError);
  assert.equal(error.limit, 100);
  assert.ok(error.resetAt instanceof Date);
  assert.equal(error.resetAt.getTime(), 1800000000000);
});

test("CORE-060 RateLimitError leaves limit and reset_at null for unparseable headers", () => {
  const error = fromResponse(429, "", {
    "x-ratelimit-limit": "nope",
    "x-ratelimit-reset": "soon",
  });
  assert.equal(error.limit, null);
  assert.equal(error.resetAt, null);
});
