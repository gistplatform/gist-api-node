import assert from "node:assert/strict";
import test from "node:test";
import { ConnectionError, GistClient } from "@gistplatform/gist-api";
import { startClosingServer } from "./helpers/closing-server.mjs";

function pauseRecorder() {
  const pauses = [];
  return {
    pauses,
    pause(seconds) {
      pauses.push(seconds);
    },
  };
}

test("CORE-131 DELETE is not resent when connection closes without response", async () => {
  const server = await startClosingServer();
  try {
    const { pauses, pause } = pauseRecorder();
    const client = new GistClient({
      accessToken: "t",
      baseUrl: `http://127.0.0.1:${server.port}`,
      maxRetries: 2,
      pause,
    });
    await assert.rejects(
      () => client.contacts.delete(1),
      ConnectionError,
    );
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(server.acceptedCount(), 1);
    assert.deepEqual(pauses, []);
  } finally {
    await server.close();
  }
});

test("CORE-132 GET retries a closed connection exactly max_retries times", async () => {
  const server = await startClosingServer();
  try {
    const { pauses, pause } = pauseRecorder();
    const client = new GistClient({
      accessToken: "t",
      baseUrl: `http://127.0.0.1:${server.port}`,
      maxRetries: 2,
      pause,
      uniform: () => 0,
    });
    await assert.rejects(
      () => client.teams.list(),
      ConnectionError,
    );
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(server.acceptedCount(), 3);
    assert.equal(pauses.length, 2);
  } finally {
    await server.close();
  }
});

for (const mode of ["stall", "truncate"]) {
  test(`a ${mode} after connection retries GET but never POST`, async (t) => {
    const server = await startClosingServer((socket) => {
      socket.once("data", () => {
        socket.write("HTTP/1.1 200 OK\r\nContent-Length: 20\r\n\r\n{");
        if (mode === "truncate") socket.end();
      });
    });
    t.after(() => server.close());
    const client = new GistClient({
      accessToken: "test",
      baseUrl: `http://127.0.0.1:${server.port}`,
      maxRetries: 1,
      readTimeout: 0.1,
      pause: () => {},
    });
    const failure = mode === "stall" ? /read timeout/ : ConnectionError;
    await assert.rejects(client.contacts.create({ email: "a@example.com" }), failure);
    assert.equal(server.acceptedCount(), 1);
    await assert.rejects(client.teams.list(), failure);
    assert.equal(server.acceptedCount(), 3);
  });
}
