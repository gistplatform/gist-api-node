import { createRequire } from "node:module";
import assert from "node:assert/strict";
import test from "node:test";
import { inspect } from "node:util";
import {
  DEFAULT_BASE_URL,
  GistClient,
  UnprocessableEntityError,
} from "@gistplatform/gist-api";
import { createMockHttp } from "./helpers/mock-http.mjs";

const { version } = createRequire(import.meta.url)("@gistplatform/gist-api/package.json");
const USER_AGENT = `gist-api-node/${version} node/${process.version}`;
const TOKEN_INFO_BODY = { workspace_id: "abc", token_type: "Bearer", expires_in: 0 };

function tokenInfoRoute(mock) {
  mock.on("GET", "/token/info", () => ({ status: 200, body: TOKEN_INFO_BODY }));
}

test("CORE-001 client defaults to the public API base URL", () => {
  const client = new GistClient({ accessToken: "tok" });
  assert.equal(DEFAULT_BASE_URL, "https://api.getgist.com");
  assert.equal(GistClient.DEFAULT_BASE_URL, DEFAULT_BASE_URL);
  assert.equal(client.baseUrl, DEFAULT_BASE_URL);
});

test("CORE-002 client rejects a null token", () => {
  assert.throws(
    () => new GistClient({ accessToken: null }),
    (error) => error instanceof TypeError && error.message === "accessToken is required",
  );
});

test("CORE-003 client rejects a blank token", () => {
  for (const accessToken of ["", "   "]) {
    assert.throws(
      () => new GistClient({ accessToken }),
      (error) => error instanceof TypeError && error.message === "accessToken is required",
    );
  }
});

test("CORE-004 client normalizes tokens with or without a Bearer prefix", async (t) => {
  const mock = createMockHttp(t);
  tokenInfoRoute(mock);
  const tokens = ["tok", "Bearer tok", "bearer  tok"];
  for (const [index, accessToken] of tokens.entries()) {
    const client = new GistClient({ accessToken });
    const result = await client.tokenInfo();
    assert.deepEqual(result, TOKEN_INFO_BODY);
    assert.equal(mock.requests.length, index + 1);
    assert.equal(mock.requests.at(-1).method, "GET");
    assert.equal(mock.requests.at(-1).path, "/token/info");
    assert.equal(mock.requests.at(-1).headers.authorization, "Bearer tok");
  }
});

test("CORE-005 client rejects control characters in token without echoing it", () => {
  const accessToken = "secret-value\r\nX-Injected: evil";
  assert.throws(
    () => new GistClient({ accessToken }),
    (error) => {
      assert.ok(error instanceof TypeError || error instanceof RangeError);
      assert.equal(error.message, "accessToken contains invalid characters");
      assert.ok(!error.message.includes("secret-value"));
      assert.ok(!error.message.includes("Injected"));
      return true;
    },
  );
});

test("CORE-006 client strips a trailing slash from base_url", () => {
  const client = new GistClient({ accessToken: "tok", baseUrl: "https://example.test/" });
  assert.equal(client.baseUrl, "https://example.test");
});

test("CORE-007 client sends requests using base_url with or without a trailing slash", async (t) => {
  const mock = createMockHttp(t);
  tokenInfoRoute(mock);
  for (const [index, baseUrl] of ["https://example.test/", "https://example.test"].entries()) {
    const client = new GistClient({ accessToken: "tok", baseUrl });
    assert.deepEqual(await client.tokenInfo(), TOKEN_INFO_BODY);
    assert.equal(mock.requests.length, index + 1);
    assert.equal(mock.requests.at(-1).url, "https://example.test/token/info");
  }
});

test("CORE-008 client rejects invalid base_url values", () => {
  for (const baseUrl of ["ftp://x", "nope"]) {
    assert.throws(
      () => new GistClient({ accessToken: "tok", baseUrl }),
      (error) => error instanceof TypeError && error.message === "baseUrl must be an http(s) URL",
    );
  }
});

test("CORE-009 client rejects base_url with credentials, query or fragment", () => {
  const message = "baseUrl must be an http(s) URL without credentials, query or fragment";
  for (const baseUrl of ["https://u:p@x.test", "https://x.test?a=1", "https://x.test#f"]) {
    assert.throws(
      () => new GistClient({ accessToken: "tok", baseUrl }),
      (error) => error instanceof TypeError && error.message === message,
    );
  }
});

test("CORE-010 client rejects negative max_retries", () => {
  assert.throws(
    () => new GistClient({ accessToken: "tok", maxRetries: -1 }),
    (error) => error instanceof RangeError && error.message === "maxRetries must be a non-negative integer",
  );
});

test("CORE-011 client rejects non-integer max_retries", () => {
  assert.throws(
    () => new GistClient({ accessToken: "tok", maxRetries: "2" }),
    (error) => error instanceof TypeError && error.message === "maxRetries must be a non-negative integer",
  );
  assert.throws(
    () => new GistClient({ accessToken: "tok", maxRetries: 1.5 }),
    (error) => error instanceof RangeError && error.message === "maxRetries must be a non-negative integer",
  );
});

test("CORE-012 client accepts zero max_retries", () => {
  const client = new GistClient({ accessToken: "tok", maxRetries: 0 });
  assert.equal(client.baseUrl, "https://api.getgist.com");
});

test("CORE-013 client rejects non-positive or non-numeric timeouts", () => {
  for (const option of ["openTimeout", "readTimeout"]) {
    for (const value of [0, -1]) {
      assert.throws(
        () => new GistClient({ accessToken: "tok", [option]: value }),
        (error) => error instanceof RangeError && error.message === `${option} must be a positive number`,
      );
    }
    for (const value of ["5", null]) {
      assert.throws(
        () => new GistClient({ accessToken: "tok", [option]: value }),
        (error) => error instanceof TypeError && error.message === `${option} must be a positive number`,
      );
    }
  }
});

test("CORE-014 client representation hides the access token", () => {
  const client = new GistClient({ accessToken: "tok" });
  for (const text of [inspect(client), String(client)]) {
    assert.ok(text.includes("https://api.getgist.com"));
    assert.ok(!text.includes("tok"));
  }
});

test("CORE-015 client representation shows a custom base_url", () => {
  const client = new GistClient({ accessToken: "tok", baseUrl: "https://example.test" });
  for (const text of [inspect(client), String(client)]) {
    assert.ok(text.includes("https://example.test"));
    assert.ok(!text.includes("tok"));
  }
});

test("CORE-016 client exposes no token reader", () => {
  const client = new GistClient({ accessToken: "tok" });
  assert.equal(client.accessToken, undefined);
  assert.equal(client.token, undefined);
  assert.equal("accessToken" in client, false);
  assert.equal("token" in client, false);
  assert.equal("transport" in client, false);
  assert.ok(!JSON.stringify(client).includes("tok"));
});

test("CORE-017 token_info GETs /token/info and returns the whole body [op:client.token_info]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/token/info", { status: 200, body: TOKEN_INFO_BODY });
  const client = new GistClient({ accessToken: "tok" });
  const result = await client.tokenInfo();
  assert.deepEqual(result, TOKEN_INFO_BODY);
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.requests[0].method, "GET");
  assert.equal(mock.requests[0].url, "https://api.getgist.com/token/info");
});

test("CORE-018 token_info raises UnprocessableEntityError for an HTTP 200 errors body", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/token/info", { status: 200, body: { errors: ["x"] } });
  const client = new GistClient({ accessToken: "tok" });
  await assert.rejects(
    () => client.tokenInfo(),
    (error) => {
      assert.ok(error instanceof UnprocessableEntityError);
      assert.equal(error.status, 200);
      return true;
    },
  );
  assert.equal(mock.requests.length, 1);
});

test("CORE-019 requests send Accept and User-Agent headers with no Content-Type on GET", async (t) => {
  const mock = createMockHttp(t);
  tokenInfoRoute(mock);
  const client = new GistClient({ accessToken: "tok" });
  await client.tokenInfo();
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "GET");
  assert.equal(request.headers.accept, "application/json");
  assert.equal(request.headers["user-agent"], USER_AGENT);
  assert.equal("content-type" in request.headers, false);
  assert.equal(request.headers.authorization, "Bearer tok");
});
