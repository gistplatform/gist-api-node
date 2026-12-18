// Offline HTTP mock for resource and transport tests.
//
// Patches node:http.request and node:https.request so requests made by the SDK
// never leave the process. Routes match an exact method and request path
// (including any query string). Each recorded request exposes the method,
// protocol, hostname, port, path, full URL, lowercase headers and raw body.
import { EventEmitter } from "node:events";
import http from "node:http";
import https from "node:https";

function toBuffer(value, encoding) {
  if (value === undefined || value === null) {
    return Buffer.alloc(0);
  }
  if (Buffer.isBuffer(value)) {
    return value;
  }
  if (value instanceof Uint8Array) {
    return Buffer.from(value);
  }
  return Buffer.from(String(value), encoding ?? "utf8");
}

function encodeBody(body) {
  if (body === undefined) {
    return Buffer.alloc(0);
  }
  if (typeof body === "string") {
    return Buffer.from(body, "utf8");
  }
  if (body instanceof Uint8Array) {
    return Buffer.from(body);
  }
  const encoded = JSON.stringify(body);
  return encoded === undefined ? Buffer.alloc(0) : Buffer.from(encoded, "utf8");
}

function defaultPort(protocol) {
  return protocol === "https:" ? 443 : 80;
}

function normalizeHeaders(headers) {
  const result = {};
  if (headers === null || headers === undefined) {
    return result;
  }
  for (const [key, value] of Object.entries(headers)) {
    if (value === undefined) {
      continue;
    }
    result[String(key).toLowerCase()] = Array.isArray(value) ? value.map(String) : String(value);
  }
  return result;
}

function buildUrl(protocol, hostname, port, path) {
  const host = hostname.includes(":") && !hostname.startsWith("[") ? `[${hostname}]` : hostname;
  const defaultPortNumber = defaultPort(protocol);
  const portPart = port === defaultPortNumber ? "" : `:${port}`;
  return `${protocol}//${host}${portPart}${path}`;
}

function parseRequestOptions(protocol, args) {
  const first = args[0];
  if (typeof first === "string" || first instanceof URL) {
    const url = typeof first === "string" ? new URL(first) : first;
    const options = typeof args[1] === "object" && args[1] !== null ? { ...args[1] } : {};
    const callback = typeof args[1] === "function" ? args[1] : typeof args[2] === "function" ? args[2] : undefined;
    return {
      options: {
        ...options,
        protocol: options.protocol ?? url.protocol,
        hostname: options.hostname ?? url.hostname,
        port: options.port ?? (url.port || defaultPort(url.protocol)),
        path: options.path ?? `${url.pathname}${url.search}`,
      },
      callback,
    };
  }
  const options = first && typeof first === "object" ? first : {};
  const callback = typeof args[1] === "function" ? args[1] : undefined;
  return { options, callback };
}

export function createMockHttp(t) {
  const routes = new Map();
  const requests = [];
  const unexpected = [];
  const originalHttpRequest = http.request;
  const originalHttpsRequest = https.request;

  function keyFor(method, path) {
    return `${String(method).toUpperCase()} ${path}`;
  }

  function on(method, path, outcome) {
    const key = keyFor(method, path);
    if (!routes.has(key)) {
      routes.set(key, []);
    }
    const entries = routes.get(key);
    const outcomes = Array.isArray(outcome) ? outcome : [outcome];
    for (const item of outcomes) {
      entries.push(typeof item === "function" ? { handler: item } : { outcome: item });
    }
    return mock;
  }

  function takeOutcome(record) {
    const entries = routes.get(keyFor(record.method, record.path));
    if (!entries || entries.length === 0) {
      unexpected.push(record);
      return {
        outcome: {
          status: 500,
          headers: { "content-type": "application/json" },
          body: { error: `Unhandled mock HTTP request: ${record.method} ${record.path}` },
        },
      };
    }
    const entry = entries[0];
    if (entry.handler) {
      try {
        const result = entry.handler(record);
        return { outcome: result };
      } catch (error) {
        return { failure: { phase: "request", error } };
      }
    }
    entries.shift();
    return { outcome: entry.outcome };
  }

  function processOutcome(state, outcome) {
    if (state.destroyed) {
      return;
    }
    let resolved = outcome;
    if (resolved && typeof resolved.then === "function") {
      resolved.then(
        (value) => processOutcome(state, value),
        (error) => applyFailure(state, { phase: "request", error }),
      );
      return;
    }
    if (resolved && typeof resolved === "object" && !Array.isArray(resolved) && "fail" in resolved) {
      applyFailure(state, resolved);
      return;
    }
    if (resolved && typeof resolved === "object" && !Array.isArray(resolved) && "failure" in resolved) {
      applyFailure(state, resolved.failure);
      return;
    }
    applyResponse(state, resolved ?? {});
  }

  function applyFailure(state, failure) {
    const cause = failure.error ?? failure.fail;
    const error = cause instanceof Error ? cause : new Error(String(cause));
    const phase = failure.phase ?? "request";
    if (phase === "connect" || phase === "tls") {
      setImmediate(() => {
        if (!state.destroyed) {
          state.req.emit("error", error);
        }
      });
      return;
    }
    emitConnected(state, () => {
      setImmediate(() => {
        if (!state.destroyed) {
          state.req.emit("error", error);
        }
      });
    });
  }

  function applyResponse(state, outcome) {
    const status = outcome.status ?? 200;
    const headers = normalizeHeaders(outcome.headers);
    let chunks;
    if (Array.isArray(outcome.chunks)) {
      chunks = outcome.chunks.map((chunk) => toBuffer(chunk));
    } else {
      const encoded = encodeBody(outcome.body);
      chunks = encoded.length === 0 ? [] : [encoded];
    }

    emitConnected(state, () => {
      setImmediate(() => {
        if (state.destroyed) {
          return;
        }
        const res = new EventEmitter();
        res.statusCode = status;
        res.statusMessage = outcome.statusMessage ?? "";
        res.headers = headers;
        res.rawHeaders = Object.entries(headers).flatMap(([name, value]) =>
          Array.isArray(value) ? value.flatMap((item) => [name, item]) : [name, value],
        );
        res.httpVersion = "1.1";
        res.complete = false;
        res.destroy = (error) => {
          if (error) {
            res.emit("error", error);
          }
        };
        res.resume = () => {};
        res.setEncoding = () => {};
        if (typeof state.callback === "function") {
          state.callback(res);
        }
        setImmediate(() => {
          if (state.destroyed) {
            return;
          }
          for (const chunk of chunks) {
            res.emit("data", chunk);
          }
          res.complete = true;
          res.emit("end");
          if (outcome.teardownError !== undefined) {
            setImmediate(() => {
              if (!state.destroyed) {
                state.req.emit("error", outcome.teardownError);
              }
            });
          }
        });
      });
    });
  }

  function emitConnected(state, after) {
    const socket = new EventEmitter();
    socket.connecting = true;
    socket.destroyed = false;
    socket.destroy = () => {
      state.destroyed = true;
      socket.destroyed = true;
      socket.emit("close", false);
    };
    socket.setTimeout = () => socket;
    socket.setNoDelay = () => socket;
    socket.setKeepAlive = () => socket;
    state.req.socket = socket;
    state.req.emit("socket", socket);
    socket.connecting = false;
    const eventName = state.protocol === "https:" ? "secureConnect" : "connect";
    socket.emit(eventName);
    after();
  }

  function createFakeRequest(protocol, defaultProtocolValue, args) {
    const parsed = parseRequestOptions(protocol, args);
    const options = parsed.options;
    const requestProtocol = String(options.protocol ?? defaultProtocolValue);
    const method = String(options.method ?? "GET").toUpperCase();
    const hostname = String(options.hostname ?? options.host ?? "localhost");
    const port = options.port !== undefined && options.port !== null && options.port !== ""
      ? Number(options.port)
      : defaultPort(requestProtocol);
    const path = String(options.path ?? "/");
    const rawHeaders = options.headers ?? {};
    const headers = normalizeHeaders(rawHeaders);

    const record = {
      method,
      protocol: requestProtocol,
      hostname,
      port,
      path,
      url: buildUrl(requestProtocol, hostname, port, path),
      headers,
      body: Buffer.alloc(0),
      text: () => record.body.toString("utf8"),
      json: () => JSON.parse(record.body.toString("utf8")),
    };
    requests.push(record);

    const req = new EventEmitter();
    const state = {
      req,
      callback: parsed.callback,
      record,
      protocol: requestProtocol,
      destroyed: false,
    };

    const bodyChunks = [];
    let ended = false;

    req.write = (chunk, encoding) => {
      if (chunk !== undefined && chunk !== null && typeof chunk !== "function") {
        bodyChunks.push(toBuffer(chunk, typeof encoding === "string" ? encoding : undefined));
      }
      return true;
    };
    req.end = (chunk, encoding, callback) => {
      if (typeof chunk === "function") {
        callback = chunk;
        chunk = undefined;
        encoding = undefined;
      } else if (typeof encoding === "function") {
        callback = encoding;
        encoding = undefined;
      }
      if (chunk !== undefined && chunk !== null) {
        bodyChunks.push(toBuffer(chunk, typeof encoding === "string" ? encoding : undefined));
      }
      if (!ended) {
        ended = true;
        record.body = Buffer.concat(bodyChunks);
        if (typeof callback === "function") {
          req.once("finish", callback);
        }
        setImmediate(() => {
          if (state.destroyed) {
            return;
          }
          req.emit("finish");
          const taken = takeOutcome(record);
          if (taken.failure) {
            applyFailure(state, taken.failure);
          } else {
            processOutcome(state, taken.outcome);
          }
        });
      }
      return req;
    };
    req.destroy = (error) => {
      if (state.destroyed) {
        return req;
      }
      state.destroyed = true;
      if (error) {
        setImmediate(() => req.emit("error", error));
      }
      return req;
    };
    req.abort = () => {
      req.destroy();
    };
    req.setTimeout = () => req;
    req.setHeader = () => {};
    req.getHeader = () => undefined;
    req.removeHeader = () => {};
    req.flushHeaders = () => {};
    req.setNoDelay = () => {};
    req.setSocketKeepAlive = () => {};
    req.socket = null;

    return req;
  }

  http.request = (...args) => createFakeRequest("http:", "http:", args);
  https.request = (...args) => createFakeRequest("https:", "https:", args);

  let restored = false;
  const mock = {
    requests,
    unexpected,
    on,
    route: on,
    restore() {
      if (restored) {
        return;
      }
      restored = true;
      http.request = originalHttpRequest;
      https.request = originalHttpsRequest;
    },
    reset() {
      routes.clear();
      requests.length = 0;
      unexpected.length = 0;
    },
  };

  if (t && typeof t.after === "function") {
    t.after(() => mock.restore());
  }

  return mock;
}
