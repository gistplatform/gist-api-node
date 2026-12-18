import assert from "node:assert/strict";
import test from "node:test";
import { ConnectionError } from "@gistplatform/gist-api";
import { Transport } from "../dist/esm/transport.js";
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
    const transport = new Transport({
      accessToken: "t",
      baseUrl: `http://127.0.0.1:${server.port}`,
      maxRetries: 0,
      pause,
    });
    await assert.rejects(
      () => transport.request("DELETE", "/contacts/1"),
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
    const transport = new Transport({
      accessToken: "t",
      baseUrl: `http://127.0.0.1:${server.port}`,
      maxRetries: 2,
      pause,
      uniform: () => 0,
    });
    await assert.rejects(
      () => transport.request("GET", "/teams"),
      ConnectionError,
    );
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(server.acceptedCount(), 3);
    assert.equal(pauses.length, 2);
  } finally {
    await server.close();
  }
});
