import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { GistClient } from "@gistplatform/gist-api";
import { createMockHttp } from "./helpers/mock-http.mjs";
import { main } from "../scripts/smoke.mjs";

const FAKE_TOKEN = "fake-secret-token";
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
const COUNT_RE = /^counts: passed=(\d+) failed=(\d+) skipped=(\d+)$/m;
const COLLECTIONS_UPDATE_SKIP =
  "skip: collections.update: the API returns 500 until convertfox-external-api#97 is fixed";

function formEncode(value) {
  const safe = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789*-._";
  const parts = [];
  for (const byte of Buffer.from(value, "utf8")) {
    const char = String.fromCharCode(byte);
    if (safe.includes(char)) {
      parts.push(char);
    } else if (byte === 0x20) {
      parts.push("+");
    } else {
      parts.push(`%${byte.toString(16).toUpperCase().padStart(2, "0")}`);
    }
  }
  return parts.join("");
}

function json(body, status = 200) {
  return { status, headers: { "content-type": "application/json" }, body };
}

function body(record) {
  try {
    const parsed = record.json();
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function capture() {
  let output = "";
  return {
    write(chunk) {
      output += String(chunk);
      return true;
    },
    get text() {
      return output;
    },
  };
}

function counts(output) {
  const match = COUNT_RE.exec(output);
  assert.ok(match, `missing counts line in output:\n${output}`);
  return {
    passed: Number(match[1]),
    failed: Number(match[2]),
    skipped: Number(match[3]),
  };
}

class FakeGist {
  constructor() {
    this.overrides = new Map();
    this.tokenInfo = { workspace_id: "4uowcpnl", token_type: "Bearer", expires_in: 0 };
    this.contact = { id: 101 };
    this.company = { id: 501 };
    this.deal = { id: 603 };
    this.deleteStarted = false;
    this.postDeleteFinds = 0;
    this.neverFindDeleted = false;
    this.duplicateNextPage = false;
    this.emptyNewsCenters = false;
    this.contactsHasNext = true;
    this.searchHasNext = true;
    this.emptyCampaigns = false;
  }
}

function installFake(mock, fake) {
  const registered = new Set();
  const connectFailure = () => ({
    failure: {
      phase: "connect",
      error: Object.assign(new Error("connect ECONNREFUSED 127.0.0.1"), {
        code: "ECONNREFUSED",
      }),
    },
  });

  function route(method, path, handler) {
    const key = `${method} ${path}`;
    if (registered.has(key)) {
      return;
    }
    registered.add(key);
    mock.on(method, path, (record) => {
      const auth = record.headers.authorization;
      if (auth === "Bearer bad") {
        return json(
          { errors: [{ code: "unauthorized", message: "Invalid token" }] },
          401,
        );
      }
      if (auth === "Bearer x") {
        return connectFailure();
      }
      if (auth !== `Bearer ${FAKE_TOKEN}`) {
        return json({ errors: "unexpected authorization" }, 500);
      }
      const override = fake.overrides.get(key);
      if (override !== undefined) {
        return typeof override === "function"
          ? override(record, { route })
          : override;
      }
      return handler(record);
    });
  }

  route("GET", "/token/info", () => json(fake.tokenInfo));

  route("GET", "/teammates", (record) => {
    const email = new URL(record.url).searchParams.get("email");
    if (email) {
      return json({ teammate: { id: 42, email } });
    }
    return json({ teammates: [{ id: 42, email: "support@example.com" }] });
  });
  route("GET", "/teammates?email=support%40example.com", () =>
    json({ teammate: { id: 42, email: "support@example.com" } }),
  );
  route("GET", "/teammates/42", () =>
    json({ teammate: { id: 42, email: "support@example.com" } }),
  );
  route("GET", "/teams", () => json({ teams: [{ id: 7, name: "Support" }] }));
  route("GET", "/teams/7", () => json({ team: { id: 7, name: "Support" } }));
  route("GET", "/segments", () => json({ segments: [{ id: 21 }], pages: {} }));
  route("GET", "/segments/21", () => json({ segment: { id: 21 } }));
  route("GET", "/forms", () => json({ forms: [{ id: 22 }], page: {} }));
  route("GET", "/forms?form_id=22", () => json({ form: { id: 22 } }));
  route("GET", "/campaigns", () =>
    json({
      campaigns: fake.emptyCampaigns ? [] : [{ id: 31, name: "Existing campaign" }],
      page: {},
    }),
  );
  route("GET", "/campaigns/31", () =>
    json({ campaign: { id: 31, name: "Existing campaign" } }),
  );
  route("POST", "/campaigns", (record) =>
    json({ campaign: { id: body(record).id ?? 31 } }),
  );
  route("GET", "/subscription_types", () =>
    json({ subscription_types: [{ id: 23 }] }),
  );
  route("GET", "/subscription_types/23", () =>
    json({ subscription_type: { id: 23 } }),
  );
  route("GET", "/events?event_type=all", () =>
    json({ events: [{ id: 41 }], pages: {} }),
  );
  route("POST", "/events", (record) =>
    json({ event: { id: 42, name: body(record).event_name } }, 201),
  );

  route("POST", "/contacts", (record) => {
    const requestBody = body(record);
    fake.contact = { id: 101, ...requestBody };
    if (typeof requestBody.email === "string") {
      const email = requestBody.email;
      route("GET", `/contacts?email=${formEncode(email)}`, () =>
        json({ contact: fake.contact }),
      );
    }
    return json({ contact: fake.contact }, 201);
  });
  route("GET", "/contacts?per_page=2", () =>
    json({
      contacts: [{ id: 100 }],
      pages: fake.contactsHasNext
        ? { next: "https://api.getgist.com/contacts?page=2" }
        : {},
    }),
  );
  route("GET", "/contacts?page=2", () =>
    json({
      contacts: [{ id: fake.duplicateNextPage ? 100 : 102 }],
      pages: {},
    }),
  );
  route("GET", "/contacts/101", () => {
    if (fake.deleteStarted) {
      fake.postDeleteFinds += 1;
      if (!fake.neverFindDeleted && fake.postDeleteFinds > 2) {
        return json(
          {
            errors: [
              { code: "not_found", message: "Contact not found" },
            ],
          },
          404,
        );
      }
    }
    return json({ contact: fake.contact });
  });
  route("DELETE", "/contacts/101", () => {
    fake.deleteStarted = true;
    fake.postDeleteFinds = 0;
    return json({ contact: fake.contact });
  });
  route("POST", "/contacts/101/companies", () =>
    json({ company: { id: 501 } }),
  );
  route("GET", "/contacts/101/companies", () =>
    json({ companies: [{ id: 501 }] }),
  );
  route("DELETE", "/contacts/101/companies/501", () =>
    json({ company: { id: 501 } }),
  );

  route("POST", "/conversations", (record) =>
    json({ conversation: { id: 201, ...body(record) } }, 201),
  );
  route("POST", "/conversations/search?per_page=1", () =>
    json({
      conversations: [{ id: 202 }],
      pages: fake.searchHasNext
        ? {
            next: "https://api.getgist.com/conversations/search?page=2&per_page=1",
          }
        : {},
    }),
  );
  route("POST", "/conversations/search?page=2&per_page=1", () =>
    json({ conversations: [{ id: 203 }], pages: {} }),
  );
  route("GET", "/conversations/201/messages?with_notes=true", () =>
    json({
      messages: [{ id: 301 }, { id: 302 }, { id: 303 }],
      pages: {},
    }),
  );
  route("POST", "/conversations/201/messages", (record) =>
    json({ message: { id: 301, ...body(record) } }, 201),
  );
  route("PATCH", "/conversations/201/assign", (record) =>
    json({ conversation: { id: 201, ...body(record) } }),
  );
  route("PATCH", "/conversations/201", (record) =>
    json({ conversation: { id: 201, ...body(record) } }),
  );
  route("POST", "/conversations/201/tags", (record) =>
    json({
      conversation: {
        id: 201,
        tags: [{ id: 401, name: body(record).tags }],
      },
    }),
  );
  route("DELETE", "/conversations/201/tags", () =>
    json({ conversation: { id: 201, tags: [] } }),
  );

  route("POST", "/tags", (record) => {
    const requestBody = body(record);
    if ("contacts" in requestBody) {
      return json({
        tag: {
          id: 1001,
          name: requestBody.name,
          contacts: requestBody.contacts,
        },
      });
    }
    if ("id" in requestBody) {
      return json({ tag: { id: requestBody.id, name: requestBody.name } });
    }
    return json({ tag: { id: 1001, name: requestBody.name } }, 201);
  });
  route("DELETE", "/tags/1001", () => json({ tag: { id: 1001 } }));

  route("POST", "/companies", (record) => {
    const requestBody = body(record);
    fake.company = { id: 501, ...requestBody };
    if (typeof requestBody.external_id === "string") {
      const externalId = requestBody.external_id;
      route("GET", `/companies?external_id=${formEncode(externalId)}`, () =>
        json({ company: fake.company }),
      );
    }
    return json({ company: fake.company }, 201);
  });
  route("GET", "/companies?per_page=5", () =>
    json({ companies: [fake.company], pages: {} }),
  );
  route("GET", "/companies/501", () => json({ company: fake.company }));
  route("PATCH", "/companies/501", (record) => {
    fake.company = { ...fake.company, ...body(record) };
    return json({ company: fake.company });
  });
  route("GET", "/companies/501/contacts", () =>
    json({ contacts: [{ id: 101 }], pages: {} }),
  );
  route("GET", "/company_properties", () =>
    json({ company_properties: [] }),
  );

  const notesRoute = (parent, noteId) => {
    route("GET", `/${parent}/notes`, () =>
      json({ notes: [{ id: noteId }], pages: {} }),
    );
    route("POST", `/${parent}/notes`, (record) =>
      json({ note: { id: noteId, ...body(record) } }, 201),
    );
    route("GET", `/${parent}/notes/${noteId}`, () =>
      json({ note: { id: noteId } }),
    );
    route("PATCH", `/${parent}/notes/${noteId}`, (record) =>
      json({ note: { id: noteId, ...body(record) } }),
    );
    route("DELETE", `/${parent}/notes/${noteId}`, () =>
      json({ note: { id: noteId } }),
    );
  };
  notesRoute("contacts/101", 1101);
  notesRoute("companies/501", 1102);

  route("POST", "/pipelines", (record) =>
    json({ pipeline: { id: 601, ...body(record) } }, 201),
  );
  route("GET", "/pipelines/601", () => json({ pipeline: { id: 601 } }));
  route("PATCH", "/pipelines/601", (record) =>
    json({ pipeline: { id: 601, ...body(record) } }),
  );
  route("GET", "/pipelines", () =>
    json({ pipelines: [{ id: 601 }], total_count: 1 }),
  );
  route("DELETE", "/pipelines/601", () => json({ pipeline: { id: 601 } }));
  route("POST", "/pipelines/601/stages", (record) =>
    json({ stage: { id: 602, ...body(record) } }, 201),
  );
  route("GET", "/pipelines/601/stages", () =>
    json({ stages: [{ id: 602 }], total_count: 1 }),
  );
  route("GET", "/pipelines/601/stages/602", () =>
    json({ stage: { id: 602 } }),
  );
  route("PATCH", "/pipelines/601/stages/602", (record) =>
    json({ stage: { id: 602, ...body(record) } }),
  );
  route("DELETE", "/pipelines/601/stages/602", () =>
    json({ stage: { id: 602 } }),
  );
  route("POST", "/deals", (record) => {
    const requestBody = body(record);
    fake.deal = { id: 603, ...requestBody };
    if (typeof requestBody.external_id === "string") {
      const externalId = requestBody.external_id;
      route("GET", `/deals?external_id=${formEncode(externalId)}`, () =>
        json({ deal: fake.deal }),
      );
    }
    return json({ deal: fake.deal }, 201);
  });
  route("GET", "/deals?pipeline_id=601", () =>
    json({ deals: [{ id: 603 }], pages: {} }),
  );
  route("GET", "/deals/603", () => json({ deal: { id: 603 } }));
  route("PATCH", "/deals/603", (record) =>
    json({ deal: { id: 603, ...body(record) } }),
  );
  route("DELETE", "/deals/603", () => json({ deal: { id: 603 } }));

  route("POST", "/assets", () =>
    json(
      {
        asset: {
          url: "https://cdn.example.com/asset.png",
          content_type: "image/png",
          size: 3,
        },
      },
      201,
    ),
  );

  route("POST", "/collections", (record) =>
    json({ collection: { id: 701, ...body(record) } }, 201),
  );
  route("GET", "/collections", () =>
    json({ collections: [{ id: 701 }], page: {} }),
  );
  route("GET", "/collections/701", () =>
    json({ collection: { id: 701 } }),
  );
  route("DELETE", "/collections/701", () =>
    json({ message: "Category deleted successfully." }),
  );
  route("POST", "/articles", (record) => {
    const requestBody = body(record);
    const title = requestBody.translations?.en?.title;
    if (typeof title === "string") {
      route("GET", `/articles/search?search_text=${formEncode(title)}`, () =>
        json({ articles: [{ id: 801 }], page: {} }),
      );
    }
    return json({ article: { id: 801, ...requestBody } }, 201);
  });
  route("GET", "/articles/settings", () =>
    json({ knowledgebase_setting: { enabled: true } }),
  );
  route("GET", "/articles", () =>
    json({ articles: [{ id: 801 }], page: {} }),
  );
  route("GET", "/articles/801", () => json({ article: { id: 801 } }));
  route("PATCH", "/articles/801", (record) =>
    json({ article: { id: 801, ...body(record) } }),
  );
  route("DELETE", "/articles/801", () =>
    json({ message: "Article deleted successfully." }),
  );

  route("GET", "/news_centers", () =>
    json({
      news_centers: fake.emptyNewsCenters ? [] : [{ id: 901 }],
    }),
  );
  route("GET", "/news_centers/901", () =>
    json({ news_center: { id: 901 } }),
  );
  route("POST", "/news_centers/901/news_items", (record) =>
    json({ news_item: { id: 902, ...body(record) } }, 201),
  );
  route("GET", "/news_centers/901/news_items", () =>
    json({ news_items: [{ id: 902 }], page: {} }),
  );
  route("GET", "/news_centers/901/news_items/902", () =>
    json({ news_item: { id: 902 } }),
  );
  route("PATCH", "/news_centers/901/news_items/902", (record) =>
    json({ news_item: { id: 902, ...body(record) } }),
  );
  route("DELETE", "/news_centers/901/news_items/902", () =>
    json({ message: "News item deleted successfully." }),
  );

  route("GET", "/ecommerce/stores", () =>
    json({ ecommerce_stores: [] }),
  );
  route("POST", "/ecommerce/stores", (record) =>
    json(
      { ecommerce_store: { store_id: "store-1", ...body(record) } },
      201,
    ),
  );
  route("GET", "/ecommerce/stores/store-1", () =>
    json({ ecommerce_store: { store_id: "store-1" } }),
  );
  route("PATCH", "/ecommerce/stores/store-1", (record) =>
    json({
      ecommerce_store: { store_id: "store-1", ...body(record) },
    }),
  );
  route("POST", "/ecommerce/stores/store-1/customers", (record) => {
    const requestBody = body(record);
    const customerId = requestBody.customer_id;
    route("GET", `/ecommerce/stores/store-1/customers/${customerId}`, () =>
      json({ ecommerce_customer: { id: customerId, ...requestBody } }),
    );
    route(
      "PATCH",
      `/ecommerce/stores/store-1/customers/${customerId}`,
      (updateRecord) =>
        json({
          ecommerce_customer: {
            id: customerId,
            ...requestBody,
            ...body(updateRecord),
          },
        }),
    );
    for (const method of ["POST", "DELETE"]) {
      route(
        method,
        `/ecommerce/stores/store-1/customers/${customerId}/cart`,
        (cartRecord) =>
          json({
            ecommerce_cart: { id: customerId, ...body(cartRecord) },
          }),
      );
    }
    return json(
      { ecommerce_customer: { id: customerId, ...requestBody } },
      201,
    );
  });
  route("POST", "/ecommerce/stores/store-1/categories", (record) => {
    const requestBody = body(record);
    const categoryId = requestBody.category_id;
    route("GET", `/ecommerce/stores/store-1/categories/${categoryId}`, () =>
      json({ ecommerce_category: { id: categoryId, ...requestBody } }),
    );
    route(
      "PATCH",
      `/ecommerce/stores/store-1/categories/${categoryId}`,
      (updateRecord) =>
        json({
          ecommerce_category: {
            id: categoryId,
            ...requestBody,
            ...body(updateRecord),
          },
        }),
    );
    return json(
      { ecommerce_category: { id: categoryId, ...requestBody } },
      201,
    );
  });
  route("POST", "/ecommerce/stores/store-1/products", (record) => {
    const requestBody = body(record);
    const productId = requestBody.product_id;
    route("GET", `/ecommerce/stores/store-1/products/${productId}`, () =>
      json({ ecommerce_product: { id: productId, ...requestBody } }),
    );
    route(
      "PATCH",
      `/ecommerce/stores/store-1/products/${productId}`,
      (updateRecord) =>
        json({
          ecommerce_product: {
            id: productId,
            ...requestBody,
            ...body(updateRecord),
          },
        }),
    );
    route(
      "POST",
      `/ecommerce/stores/store-1/products/${productId}/variants`,
      (variantRecord) => {
        const variantBody = body(variantRecord);
        const variantId = variantBody.product_variant_id;
        route(
          "GET",
          `/ecommerce/stores/store-1/products/${productId}/variants/${variantId}`,
          () =>
            json({
              ecommerce_product_variant: {
                id: variantId,
                ...variantBody,
              },
            }),
        );
        route(
          "PATCH",
          `/ecommerce/stores/store-1/products/${productId}/variants/${variantId}`,
          (updateRecord) =>
            json({
              ecommerce_product_variant: {
                id: variantId,
                ...variantBody,
                ...body(updateRecord),
              },
            }),
        );
        return json(
          { ecommerce_product_variant: { id: variantId, ...variantBody } },
          201,
        );
      },
    );
    return json(
      { ecommerce_product: { id: productId, ...requestBody } },
      201,
    );
  });
  route("POST", "/ecommerce/stores/store-1/orders", (record) => {
    const requestBody = body(record);
    const orderId = requestBody.order_id;
    route("PATCH", `/ecommerce/stores/store-1/orders/${orderId}`, (updateRecord) =>
      json({
        ecommerce_order: {
          id: orderId,
          ...requestBody,
          ...body(updateRecord),
        },
      }),
    );
    return json(
      { ecommerce_order: { id: orderId, ...requestBody } },
      201,
    );
  });
}

async function runWithMock(
  mock,
  fake,
  { token = FAKE_TOKEN, env = {}, sleeps = [] } = {},
) {
  const out = capture();
  const err = capture();
  const envObject = { ...env };
  if (token !== null) {
    envObject.GIST_API_KEY = token;
  }
  const code = await main({
    env: envObject,
    stdout: out,
    stderr: err,
    sleep: async (seconds) => {
      sleeps.push(seconds);
    },
    createClient: (options) =>
      new GistClient({ ...options, pause: () => {} }),
  });
  return { code, out: out.text, err: err.text, mock, sleeps };
}

async function runMain(t, fake, options = {}) {
  const mock = createMockHttp(t);
  installFake(mock, fake);
  return await runWithMock(mock, fake, { ...options, sleeps: [] });
}

function assertNoLeak(output, extra = []) {
  assert.ok(!output.includes(FAKE_TOKEN), "token leaked in output");
  assert.doesNotMatch(output, /\n\s+at \S+/, "stack trace leaked in output");
  for (const text of extra) {
    assert.ok(!output.includes(text), `sensitive text leaked: ${text}`);
  }
}

test("CLI requires GIST_API_KEY without network", async (t) => {
  const fake = new FakeGist();
  const result = await runMain(t, fake, {
    token: null,
    env: {
      GIST_API_BASE_URL: "https://evil.example",
      GIST_API_KEY_FILE: "/nonexistent/secret",
    },
  });

  assert.equal(result.code, 2);
  assert.equal(result.out, "");
  assert.match(result.err, /GIST_API_KEY/);
  assert.equal(result.mock.requests.length, 0);
  assert.deepEqual(result.sleeps, []);
  assert.ok(!result.err.includes("/nonexistent/secret"));
  assert.ok(!result.err.includes("evil.example"));

  const spawned = spawnSync(
    process.execPath,
    [fileURLToPath(new URL("../scripts/smoke.mjs", import.meta.url))],
    {
      env: {
        PATH: process.env.PATH ?? "",
        GIST_API_BASE_URL: "https://evil.example",
        GIST_API_KEY_FILE: "/nonexistent/secret",
      },
      encoding: "utf8",
    },
  );
  assert.equal(spawned.status, 2);
  assert.equal(spawned.stdout, "");
  assert.match(spawned.stderr, /GIST_API_KEY/);
  assert.ok(!spawned.stderr.includes("/nonexistent/secret"));
  assert.ok(!spawned.stderr.includes("evil.example"));
  assert.doesNotMatch(spawned.stderr, /\n\s+at \S+/);
});

test("wrong or missing workspace aborts before any write", async (t) => {
  const tokenInfos = [
    { workspace_id: "wrong-workspace" },
    {},
    { workspace_id: "" },
    { workspace_id: 4 },
    { workspace_id: "4uowcpnl " },
    { errors: ["Something went wrong"] },
  ];

  const mock = createMockHttp(t);
  for (const tokenInfo of tokenInfos) {
    mock.reset();
    const fake = new FakeGist();
    fake.tokenInfo = tokenInfo;
    installFake(mock, fake);
    const result = await runWithMock(mock, fake);

    assert.notEqual(result.code, 0);
    assert.equal(result.out, "");
    assert.equal(mock.requests.length, 1);
    const request = mock.requests[0];
    assert.equal(request.method, "GET");
    assert.equal(request.path, "/token/info");
    assert.equal(request.hostname, "api.getgist.com");
    assert.equal(request.headers.authorization, `Bearer ${FAKE_TOKEN}`);
    assert.ok(
      !mock.requests.some((item) =>
        ["POST", "PATCH", "DELETE"].includes(item.method),
      ),
    );
    assertNoLeak(result.out + result.err, ["Something went wrong"]);
    assert.deepEqual(result.sleeps, []);
    assert.equal(result.err, tokenInfo.errors ? "abort: token_info failed\n" : "abort: workspace identity mismatch\n");
  }
});

test("token_info failure aborts safely with no writes", async (t) => {
  const fake = new FakeGist();
  fake.overrides.set("GET /token/info", () =>
    json(
      {
        errors: [
          { code: "unauthorized", message: "secret token error body" },
        ],
      },
      401,
    ),
  );
  const result = await runMain(t, fake);

  assert.equal(result.code, 1);
  assert.equal(result.out, "");
  assert.equal(result.err, "abort: token_info failed\n");
  assert.equal(result.mock.requests.length, 1);
  assert.equal(result.mock.requests[0].method, "GET");
  assert.equal(result.mock.requests[0].path, "/token/info");
  assert.ok(
    !result.mock.requests.some((item) =>
      ["POST", "PATCH", "DELETE"].includes(item.method),
    ),
  );
  assertNoLeak(result.out + result.err, ["secret token error body"]);
  assert.deepEqual(result.sleeps, []);
});

test("invalid token aborts locally without echoing the value", async (t) => {
  const fake = new FakeGist();
  const secret = "top-secret\r\nInjected: nope";
  const result = await runMain(t, fake, { token: secret });

  assert.equal(result.code, 1);
  assert.equal(result.out, "");
  assert.equal(result.err, "abort: smoke failed\n");
  assert.equal(result.mock.requests.length, 0);
  assert.ok(!(result.out + result.err).includes("top-secret"));
  assert.ok(!(result.out + result.err).includes("Injected"));
});

test("full smoke lifecycle reports safe counts, ids and skips", async (t) => {
  const fake = new FakeGist();
  const result = await runMain(t, fake, {
    env: { GIST_API_BASE_URL: "https://evil.example" },
  });
  const { mock, out, err, sleeps } = result;

  assert.equal(result.code, 0);
  assert.equal(err, "");
  const totals = counts(out);
  assert.ok(totals.passed > 100);
  assert.equal(totals.failed, 0);
  assert.equal(totals.skipped, 1);
  assert.ok(out.includes(COLLECTIONS_UPDATE_SKIP));
  assert.ok(
    !mock.requests.some(
      (request) =>
        request.method === "PATCH" &&
        request.path === "/collections/701",
    ),
  );

  const mainRequests = mock.requests.filter(
    (request) =>
      request.headers.authorization === `Bearer ${FAKE_TOKEN}`,
  );
  assert.equal(mainRequests[0].method, "GET");
  assert.equal(mainRequests[0].path, "/token/info");
  assert.equal(mainRequests[0].hostname, "api.getgist.com");
  assert.equal(
    mainRequests.filter(
      (request) =>
        request.method === "GET" && request.path === "/token/info",
    ).length,
    2,
  );
  assert.ok(
    mainRequests.every(
      (request) =>
        request.hostname === "api.getgist.com" &&
        request.protocol === "https:",
    ),
  );

  const requiredIds = {
    contact: "101",
    conversation: "201",
    message: "301",
    conversation_tag: "401",
    company: "501",
    contact_note: "1101",
    company_note: "1102",
    pipeline: "601",
    stage: "602",
    deal: "603",
    collection: "701",
    article: "801",
    news_item: "902",
    ecommerce_store: "store-1",
    tag: "1001",
  };
  for (const [label, value] of Object.entries(requiredIds)) {
    assert.ok(
      out.includes(`id: ${label}=${value}`),
      `missing id line for ${label}`,
    );
  }
  for (const label of [
    "ecommerce_customer",
    "ecommerce_category",
    "ecommerce_product",
    "ecommerce_variant",
    "ecommerce_order",
  ]) {
    assert.match(
      out,
      new RegExp(`^id: ${label}=t3test-node-[a-z0-9]+-`, "m"),
    );
  }

  const bodyText = Buffer.concat(
    mock.requests
      .filter(
        (request) =>
          request.headers.authorization === `Bearer ${FAKE_TOKEN}`,
      )
      .map((request) => request.body),
  ).toString("utf8");
  const customerPost = mainRequests.find(
    (request) => request.method === "POST" && request.path === "/ecommerce/stores/store-1/customers",
  );
  assert.ok(customerPost);
  assert.ok(!bodyText.includes("gist-api-smoke"));
  for (const request of mainRequests) {
    const decodedPath = decodeURIComponent(request.path);
    for (const text of [request.body.toString("utf8"), decodedPath]) {
      for (const email of text.match(/[\w.+-]+@[\w.-]+/g) ?? []) {
        assert.ok(
          email.endsWith("@example.com") ||
            (request === customerPost && email === body(customerPost).email_address),
          `unexpected email: ${email}`,
        );
      }
    }
  }

  const contactPosts = mainRequests.filter(
    (request) => request.method === "POST" && request.path === "/contacts",
  );
  assert.equal(contactPosts.length, 2);
  const firstContact = body(contactPosts[0]);
  const emailMatch =
    /^t3test-node-([a-z0-9]+)-contact@example\.com$/.exec(
      firstContact.email,
    );
  assert.ok(emailMatch, `unexpected contact email: ${firstContact.email}`);
  const runId = emailMatch[1];
  assert.equal(body(customerPost).email_address, `t3test-node-${runId}-customer@mailinator.com`);
  assert.equal(firstContact.name, `t3test-node-${runId}-contact`);
  assert.equal(
    body(contactPosts[1]).name,
    `t3test-node-${runId}-contact-updated`,
  );
  assert.ok(bodyText.includes(`t3test-node-${runId}-`));

  const searchRequests = mainRequests.filter(
    (request) =>
      request.method === "POST" &&
      request.path.startsWith("/conversations/search"),
  );
  assert.equal(searchRequests.length, 2);
  assert.deepEqual(body(searchRequests[0]), body(searchRequests[1]));
  assert.ok(searchRequests[1].path.includes("page=2"));
  assert.ok(searchRequests[1].path.includes("per_page=1"));

  assert.equal(fake.postDeleteFinds, 3);
  assert.deepEqual(
    sleeps.filter((pause) => pause === 2),
    [2, 2],
  );

  const unreachableRequests = mock.requests.filter(
    (request) => request.headers.authorization === "Bearer x",
  );
  assert.equal(unreachableRequests.length, 3);
  assert.ok(
    unreachableRequests.every(
      (request) =>
        request.hostname === "127.0.0.1" &&
        request.path === "/teammates",
    ),
  );

  const badTokenRequests = mock.requests.filter(
    (request) => request.headers.authorization === "Bearer bad",
  );
  assert.equal(badTokenRequests.length, 1);
  assert.equal(badTokenRequests[0].path, "/teammates");

  const assetRequest = mainRequests.find(
    (request) => request.method === "POST" && request.path === "/assets",
  );
  assert.ok(assetRequest, "missing asset upload request");
  assert.match(
    assetRequest.headers["content-type"],
    /^multipart\/form-data; boundary=GistAPI-/,
  );
  assert.equal(
    assetRequest.headers["content-length"],
    String(assetRequest.body.length),
  );
  assert.ok(
    assetRequest.body
      .toString("utf8")
      .includes(`filename="t3test-node-${runId}-asset.png"`),
  );
  assert.ok(assetRequest.body.includes("Content-Type: image/png"));
  assert.ok(assetRequest.body.includes(PNG));

  const combined = out + err;
  assertNoLeak(combined, [
    "@example.com",
    "@mailinator.com",
    "Invalid token",
    "Contact not found",
    "wrong",
  ]);
});

test("absent data skips match Ruby without failure", async (t) => {
  const fake = new FakeGist();
  fake.contactsHasNext = false;
  fake.searchHasNext = false;
  fake.emptyCampaigns = true;
  fake.emptyNewsCenters = true;
  const result = await runMain(t, fake);

  assert.equal(result.code, 0);
  assert.equal(result.err, "");
  const totals = counts(result.out);
  assert.equal(totals.failed, 0);
  assert.equal(totals.skipped, 7);
  for (const line of [
    COLLECTIONS_UPDATE_SKIP,
    "skip: contacts.list next_page: there is no next page",
    "skip: campaigns.find: the list is empty",
    "skip: news_items: there is no news center",
    "skip: conversations.search next_page: there is no next page",
    "skip: campaigns.subscribe: no campaign",
    "skip: campaigns.unsubscribe: no campaign",
  ]) {
    assert.ok(result.out.includes(line), `missing skip line: ${line}`);
  }
  assert.ok(
    !result.mock.requests.some((request) =>
      request.path.startsWith("/news_centers/901/news_items"),
    ),
  );
});

test("failed prerequisite remains failure not skip", async (t) => {
  const fake = new FakeGist();
  fake.overrides.set("POST /contacts", () => json({ contact: {} }, 201));
  const result = await runMain(t, fake);

  assert.notEqual(result.code, 0);
  const totals = counts(result.out);
  assert.ok(totals.failed > 0);
  assert.ok(!result.out.includes("contact was not created"));
  assert.ok(!result.out.includes("skip: contacts.find:"));
  assertNoLeak(result.out + result.err);
});

test("teammates server error has no 111 exemption", async (t) => {
  const fake = new FakeGist();
  fake.overrides.set("GET /teammates/42", () =>
    json(
      { errors: [{ code: "internal", message: "secret backend body" }] },
      500,
    ),
  );
  const result = await runMain(t, fake);

  assert.notEqual(result.code, 0);
  const totals = counts(result.out);
  assert.ok(totals.failed >= 1);
  assert.ok(result.out.includes("failed: teammates.find"));
  assert.ok(!result.out.includes("skip: teammates.find:"));
  assertNoLeak(result.out + result.err, [
    "secret backend body",
    "ServerError",
    "HTTP 500",
  ]);
});

test("async contact deletion polls and fails when contact never disappears", async (t) => {
  const fake = new FakeGist();
  fake.neverFindDeleted = true;
  const result = await runMain(t, fake);

  assert.notEqual(result.code, 0);
  const totals = counts(result.out);
  assert.ok(totals.failed >= 1);
  assert.equal(fake.postDeleteFinds, 10);
  assert.deepEqual(
    result.sleeps.filter((pause) => pause === 2),
    new Array(10).fill(2),
  );
  assertNoLeak(result.out + result.err, ["Contact not found"]);
});

test("pagination and update assertions are enforced", async (t) => {
  const fake = new FakeGist();
  fake.duplicateNextPage = true;
  fake.overrides.set("PATCH /companies/501", () =>
    json({ company: { id: 501, name: "wrong company name" } }),
  );
  const result = await runMain(t, fake);

  assert.notEqual(result.code, 0);
  const totals = counts(result.out);
  assert.ok(totals.failed >= 2);
  assertNoLeak(result.out + result.err, ["wrong company name"]);
});

test("contact upsert update assertion is enforced", async (t) => {
  const fake = new FakeGist();
  const calls = [];
  fake.overrides.set("POST /contacts", (record, { route }) => {
    const requestBody = body(record);
    calls.push(requestBody);
    if (calls.length === 1) {
      route(
        "GET",
        `/contacts?email=${formEncode(requestBody.email)}`,
        () => json({ contact: { id: 101, email: requestBody.email } }),
      );
      return json({ contact: { id: 101, ...requestBody } }, 201);
    }
    return json(
      { contact: { id: 101, name: "wrong upsert name" } },
      201,
    );
  });
  const result = await runMain(t, fake);

  assert.notEqual(result.code, 0);
  const totals = counts(result.out);
  assert.ok(totals.failed >= 1);
  assert.equal(calls.length, 2);
  assert.match(calls[0].name, /^t3test-node-[a-z0-9]+-contact$/);
  assert.match(
    calls[1].name,
    /^t3test-node-[a-z0-9]+-contact-updated$/,
  );
  assertNoLeak(result.out + result.err, ["wrong upsert name"]);
});
