import assert from "node:assert/strict";
import crypto from "node:crypto";
import {
  closeSync,
  createReadStream,
  fstatSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { once } from "node:events";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { Readable } from "node:stream";
import test from "node:test";
import { pathToFileURL } from "node:url";
import { GistClient, ServerError, UnprocessableEntityError } from "@gistplatform/gist-api";
import { createMockHttp } from "../helpers/mock-http.mjs";

const ASSET = {
  url: "https://cdn.getgist.com/a.png",
  content_type: "image/png",
  size: 3,
};

function makeClient() {
  return new GistClient({ accessToken: "tok" });
}

function tempDir(t) {
  const dir = mkdtempSync(join(tmpdir(), "gist-api-node-content-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function tempFile(t, name, content) {
  const filePath = join(tempDir(t), name);
  writeFileSync(filePath, content);
  return filePath;
}

function binaryStream(content) {
  const stream = new Readable({ read() {}, autoDestroy: false });
  stream.push(Buffer.isBuffer(content) ? content : Buffer.from(content));
  stream.push(null);
  return stream;
}

async function rejectsWith(factory, ErrorClass, message) {
  await assert.rejects(factory, (error) => {
    assert.ok(error instanceof ErrorClass);
    if (message !== undefined) {
      assert.equal(error.message, message);
    }
    return true;
  });
}

test("RES-015 assets.upload uploads a path using its basename as filename [op:assets.upload]", async (t) => {
  const mock = createMockHttp(t);
  const filePath = tempFile(t, "avatar-test.png", "abc");
  mock.on("POST", "/assets", { status: 201, body: { asset: ASSET } });
  const result = await makeClient().assets.upload(filePath);
  assert.deepEqual(result, ASSET);
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "POST");
  assert.equal(request.path, "/assets");
  const body = request.text();
  assert.ok(body.includes(`filename="${basename(filePath)}"`));
  assert.ok(body.includes("\r\n\r\nabc\r\n"));
});

test("RES-016 assets.upload accepts a path object", async (t) => {
  // Node has no Pathname; a file URL is the path-object equivalent accepted by node:fs.
  const mock = createMockHttp(t);
  const filePath = tempFile(t, "avatar-url.png", "abc");
  mock.on("POST", "/assets", { status: 201, body: { asset: ASSET } });
  const result = await makeClient().assets.upload(pathToFileURL(filePath));
  assert.deepEqual(result, ASSET);
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "POST");
  assert.equal(request.path, "/assets");
  assert.ok(request.text().includes(`filename="${basename(filePath)}"`));
});

test("RES-017 assets.upload uploads from a binary stream with default filename upload", async (t) => {
  const mock = createMockHttp(t);
  const stream = binaryStream("hello");
  mock.on("POST", "/assets", { status: 201, body: { asset: ASSET } });
  const result = await makeClient().assets.upload(stream);
  assert.deepEqual(result, ASSET);
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "POST");
  assert.equal(request.path, "/assets");
  const body = request.text();
  assert.ok(body.includes('Content-Disposition: form-data; name="file"; filename="upload"\r\n'));
  assert.ok(body.includes("Content-Type: application/octet-stream\r\n\r\nhello\r\n"));
  // Node streams have no position; ending without destroy means the SDK consumed it to the end and left it open.
  assert.equal(stream.readableEnded, true);
  assert.equal(stream.destroyed, false);
});

test("RES-018 assets.upload uploads from an open File without closing or rewinding", async (t) => {
  const mock = createMockHttp(t);
  const filePath = tempFile(t, "report-open.txt", "abc");
  const stream = createReadStream(filePath, { autoClose: false });
  await once(stream, "open");
  const fd = stream.fd;
  t.after(() => {
    if (typeof fd === "number") {
      closeSync(fd);
    }
  });
  mock.on("POST", "/assets", { status: 201, body: { asset: ASSET } });
  const result = await makeClient().assets.upload(stream);
  assert.deepEqual(result, ASSET);
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "POST");
  assert.equal(request.path, "/assets");
  assert.ok(request.text().includes(`filename="${basename(filePath)}"`));
  assert.equal(stream.destroyed, false);
  assert.equal(stream.readableEnded, true);
  assert.equal(stream.bytesRead, 3);
  assert.equal(fstatSync(fd).size, 3);
});

test("RES-019 assets.upload uses explicit filename and content_type", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/assets", { status: 201, body: { asset: ASSET } });
  const result = await makeClient().assets.upload(binaryStream("pdf-bytes"), {
    filename: "report.pdf",
    contentType: "application/pdf",
  });
  assert.deepEqual(result, ASSET);
  assert.equal(mock.requests.length, 1);
  const body = mock.requests[0].text();
  assert.ok(
    body.includes(
      'Content-Disposition: form-data; name="file"; filename="report.pdf"\r\n' +
        "Content-Type: application/pdf\r\n\r\npdf-bytes\r\n",
    ),
  );
});

test("RES-020 assets.upload removes line breaks from content_type", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/assets", { status: 201, body: { asset: ASSET } });
  await makeClient().assets.upload(binaryStream("x"), {
    filename: "a.png",
    contentType: "image/png\r\nX-Injected: 1",
  });
  assert.equal(mock.requests.length, 1);
  const body = mock.requests[0].text();
  assert.ok(body.includes("Content-Type: image/pngX-Injected: 1\r\n\r\nx\r\n"));
  assert.ok(!body.includes("\r\nX-Injected"));
});

test("RES-021 assets.upload sends exact binary multipart body with Content-Type and Content-Length", async (t) => {
  // Ruby stubs SecureRandom.hex(16); Node stubs crypto.randomBytes(16) with 32 hex zeros.
  const mock = createMockHttp(t);
  const originalRandomBytes = crypto.randomBytes;
  crypto.randomBytes = (size) => {
    assert.equal(size, 16);
    return Buffer.alloc(16);
  };
  t.after(() => {
    crypto.randomBytes = originalRandomBytes;
  });
  const boundary = `GistAPI-${"0".repeat(32)}`;
  const expected = Buffer.concat([
    Buffer.from(
      `--${boundary}\r\n` +
        'Content-Disposition: form-data; name="file"; filename="bin.dat"\r\n' +
        "Content-Type: application/octet-stream\r\n\r\n",
      "utf8",
    ),
    Buffer.from([0xff, 0x00, 0x01]),
    Buffer.from(`\r\n--${boundary}--\r\n`, "utf8"),
  ]);
  mock.on("POST", "/assets", { status: 201, body: { asset: ASSET } });
  const result = await makeClient().assets.upload(
    binaryStream(Buffer.from([0xff, 0x00, 0x01])),
    { filename: "bin.dat" },
  );
  assert.deepEqual(result, ASSET);
  assert.equal(mock.requests.length, 1);
  const request = mock.requests[0];
  assert.equal(request.method, "POST");
  assert.equal(request.path, "/assets");
  assert.deepEqual(request.body, expected);
  assert.equal(request.headers["content-type"], `multipart/form-data; boundary=${boundary}`);
  assert.equal(request.headers["content-length"], String(expected.length));
});

test("RES-022 assets.upload sanitises quotes, newlines and backslashes in filename", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/assets", { status: 201, body: { asset: ASSET } });
  await makeClient().assets.upload(binaryStream("data"), {
    filename: 'a"b\nc\\d\r',
  });
  assert.equal(mock.requests.length, 1);
  assert.ok(mock.requests[0].text().includes('filename="a%22bc%5Cd"\r\n'));
});

test("RES-023 assets.upload rejects a non-IO non-path value before I/O", async (t) => {
  const mock = createMockHttp(t);
  await rejectsWith(
    () => makeClient().assets.upload(42),
    TypeError,
    "file must be an IO or a path",
  );
  assert.equal(mock.requests.length, 0);
});

test("RES-024 assets.upload does not retry a 503", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/assets", {
    status: 503,
    body: { status: "error", errors: "Unavailable" },
  });
  await rejectsWith(
    () => makeClient().assets.upload(binaryStream("abc")),
    ServerError,
    "Unavailable",
  );
  assert.equal(mock.requests.length, 1);
});

test("RES-025 assets.upload raises on an HTTP 200 errors body", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/assets", { status: 200, body: { errors: ["x"] } });
  await rejectsWith(
    () => makeClient().assets.upload(binaryStream("abc")),
    UnprocessableEntityError,
    "x",
  );
  assert.equal(mock.requests.length, 1);
});

test("RES-026 assets.upload returns the unwrapped asset object", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/assets", {
    status: 201,
    body: { asset: ASSET, extra: "ignored" },
  });
  const result = await makeClient().assets.upload(binaryStream("abc"));
  assert.deepEqual(result, ASSET);
  assert.equal(mock.requests.length, 1);
});

test("assets.upload rejects a stream closed before end without making a request", async (t) => {
  const mock = createMockHttp(t);
  const stream = new Readable({ read() { this.destroy(); } });
  await assert.rejects(makeClient().assets.upload(stream), /premature close/i);
  await assert.rejects(makeClient().assets.upload(stream), /premature close/i);
  assert.equal(mock.requests.length, 0);
});

test("assets.upload reuses the original multipart body after a 429", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/assets", [
    { status: 429, body: { errors: ["rate limited"] } },
    { status: 201, body: { asset: ASSET } },
  ]);
  const client = new GistClient({ accessToken: "tok", pause: () => {} });
  const stream = binaryStream("original bytes");
  assert.deepEqual(await client.assets.upload(stream), ASSET);
  assert.equal(mock.requests.length, 2);
  assert.match(mock.requests[0].text(), /original bytes/);
  assert.deepEqual(mock.requests[1].body, mock.requests[0].body);
  assert.equal(mock.requests[1].headers["content-type"], mock.requests[0].headers["content-type"]);
});

test("assets.upload rejects exhausted and text-decoded streams before I/O", async (t) => {
  const mock = createMockHttp(t);
  const ended = binaryStream("already read");
  ended.resume();
  await once(ended, "end");
  const decoded = binaryStream(Buffer.from([255, 216])).setEncoding("utf8");
  for (const stream of [ended, decoded]) {
    await assert.rejects(makeClient().assets.upload(stream), /binary stream/);
  }
  assert.equal(mock.requests.length, 0);
});
