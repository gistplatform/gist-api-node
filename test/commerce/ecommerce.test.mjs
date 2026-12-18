import assert from "node:assert/strict";
import test from "node:test";
import {
  GistClient,
  Page,
  UnprocessableEntityError,
} from "@gistplatform/gist-api";
import { createMockHttp } from "../helpers/mock-http.mjs";

// Binding adaptations: snake_case field names stay on the wire in one attrs object
// (Ruby keyword calls become create(storeId, { ... })), and local id failures reject
// with native TypeError/RangeError before any request instead of raising ArgumentError.
// Ruby fixture response bodies are passed through verbatim to prove envelope unwrapping
// preserves known and unknown keys.

const BASE_URL = "https://api.getgist.com";

function newClient() {
  return new GistClient({ accessToken: "tok" });
}

function assertBodyless(request, method, path) {
  assert.equal(request.method, method);
  assert.equal(request.path, path);
  assert.equal(request.url, `${BASE_URL}${path}`);
  assert.equal(request.body.length, 0);
  assert.equal(request.headers.authorization, "Bearer tok");
  assert.equal(request.headers.accept, "application/json");
  assert.equal(request.headers["content-type"], undefined);
  assert.equal(request.headers["content-length"], undefined);
}

function assertJsonRequest(request, method, path, body) {
  const expected = JSON.stringify(body);
  assert.equal(request.method, method);
  assert.equal(request.path, path);
  assert.equal(request.url, `${BASE_URL}${path}`);
  assert.equal(request.text(), expected);
  assert.equal(request.headers.authorization, "Bearer tok");
  assert.equal(request.headers.accept, "application/json");
  assert.equal(request.headers["content-type"], "application/json");
  assert.equal(request.headers["content-length"], String(Buffer.byteLength(expected)));
}

async function assertLocalError(call, ErrorType, message) {
  await assert.rejects(call, (error) => {
    assert.ok(
      error instanceof ErrorType,
      `expected ${ErrorType.name}, got ${error?.constructor?.name}: ${error?.message}`,
    );
    assert.equal(error.message, message);
    return true;
  });
}

async function assertUnprocessable200(call) {
  await assert.rejects(call, (error) => {
    assert.ok(error instanceof UnprocessableEntityError);
    assert.equal(error.status, 200);
    return true;
  });
}

test("ecommerce.stores.list requests stores and returns a Page RES-148 [op:ecommerce.stores.list]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/ecommerce/stores", {
    status: 200,
    body: {
      ecommerce_stores: [{ id: 1, name: "Shop" }],
      pages: {},
    },
  });
  const client = newClient();

  const page = await client.ecommerce.stores.list();

  assert.ok(page instanceof Page);
  assert.deepEqual(page.records, [{ id: 1, name: "Shop" }]);
  assert.deepEqual([...page], [{ id: 1, name: "Shop" }]);
  assert.deepEqual(page.pages, {});
  assert.equal(page.hasNextPage(), false);
  assert.equal(mock.requests.length, 1);
  assertBodyless(mock.requests[0], "GET", "/ecommerce/stores");
  assert.equal(mock.unexpected.length, 0);
});

test("ecommerce.stores.find unwraps, validates and encodes store_id RES-149 RES-150 RES-151 [op:ecommerce.stores.find]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/ecommerce/stores/1", {
    status: 200,
    body: { ecommerce_store: { id: 1, name: "Shop" } },
  });
  mock.on("GET", "/ecommerce/stores/s%2F1", {
    status: 200,
    body: { ecommerce_store: { id: "s/1" } },
  });
  const client = newClient();

  const store = await client.ecommerce.stores.find(1);
  assert.deepEqual(store, { id: 1, name: "Shop" });
  assert.equal(mock.requests.length, 1);
  assertBodyless(mock.requests[0], "GET", "/ecommerce/stores/1");

  await assertLocalError(
    () => client.ecommerce.stores.find(null),
    TypeError,
    "store_id is required",
  );
  await assertLocalError(
    () => client.ecommerce.stores.find("."),
    RangeError,
    "store_id is invalid",
  );
  assert.equal(mock.requests.length, 1);

  const encoded = await client.ecommerce.stores.find("s/1");
  assert.deepEqual(encoded, { id: "s/1" });
  assert.equal(mock.requests.length, 2);
  assertBodyless(mock.requests[1], "GET", "/ecommerce/stores/s%2F1");
  assert.equal(mock.unexpected.length, 0);
});

test("ecommerce.stores.create posts exact body and raises on a 200 errors body RES-152 RES-153 [op:ecommerce.stores.create]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/ecommerce/stores", [
    {
      status: 201,
      body: { ecommerce_store: { id: 1, name: "Shop" } },
    },
    {
      status: 200,
      body: { errors: ["x"] },
    },
  ]);
  const client = newClient();

  const attrs = { name: "Shop" };
  const store = await client.ecommerce.stores.create(attrs);
  assert.deepEqual(store, { id: 1, name: "Shop" });
  assert.deepEqual(attrs, { name: "Shop" });
  assert.equal(mock.requests.length, 1);
  assertJsonRequest(mock.requests[0], "POST", "/ecommerce/stores", { name: "Shop" });

  await assertUnprocessable200(() => client.ecommerce.stores.create({ name: "Shop" }));
  assert.equal(mock.requests.length, 2);
  assertJsonRequest(mock.requests[1], "POST", "/ecommerce/stores", { name: "Shop" });
  assert.equal(mock.unexpected.length, 0);
});

test("ecommerce.stores.update patches exact body and validates store_id RES-154 RES-155 [op:ecommerce.stores.update]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("PATCH", "/ecommerce/stores/1", {
    status: 200,
    body: { ecommerce_store: { id: 1, name: "Renamed" } },
  });
  const client = newClient();

  const attrs = { name: "Renamed" };
  const store = await client.ecommerce.stores.update(1, attrs);
  assert.deepEqual(store, { id: 1, name: "Renamed" });
  assert.deepEqual(attrs, { name: "Renamed" });
  assert.equal(mock.requests.length, 1);
  assertJsonRequest(mock.requests[0], "PATCH", "/ecommerce/stores/1", { name: "Renamed" });

  await assertLocalError(
    () => client.ecommerce.stores.update(null, { name: "x" }),
    TypeError,
    "store_id is required",
  );
  await assertLocalError(
    () => client.ecommerce.stores.update(".", { name: "x" }),
    RangeError,
    "store_id is invalid",
  );
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.unexpected.length, 0);
});

test("ecommerce.customers.find unwraps, encodes and validates both ids RES-156 RES-157 RES-158 RES-159 RES-160 RES-161 [op:ecommerce.customers.find]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/ecommerce/stores/1/customers/2", {
    status: 200,
    body: { ecommerce_customer: { id: 2, email_address: "a@example.com" } },
  });
  mock.on("GET", "/ecommerce/stores/1/customers/a%2Eb%40shop%2Ecom", {
    status: 200,
    body: { ecommerce_customer: { customer_id: "a.b@shop.com" } },
  });
  mock.on("GET", "/ecommerce/stores/s%2F1/customers/2", {
    status: 200,
    body: { ecommerce_customer: { id: 2 } },
  });
  mock.on("GET", "/ecommerce/stores/1/customers/c%2F2", {
    status: 200,
    body: { ecommerce_customer: { id: "c/2" } },
  });
  const client = newClient();
  const customers = client.ecommerce.customers;

  assert.deepEqual(await customers.find(1, 2), { id: 2, email_address: "a@example.com" });
  assert.equal(mock.requests.length, 1);
  assertBodyless(mock.requests[0], "GET", "/ecommerce/stores/1/customers/2");

  assert.deepEqual(await customers.find(1, "a.b@shop.com"), { customer_id: "a.b@shop.com" });
  assert.equal(mock.requests.length, 2);
  assertBodyless(mock.requests[1], "GET", "/ecommerce/stores/1/customers/a%2Eb%40shop%2Ecom");

  await assertLocalError(() => customers.find(null, 2), TypeError, "store_id is required");
  await assertLocalError(() => customers.find(".", 2), RangeError, "store_id is invalid");
  await assertLocalError(() => customers.find(1, null), TypeError, "id is required");
  await assertLocalError(() => customers.find(1, "."), RangeError, "id is invalid");
  assert.equal(mock.requests.length, 2);

  assert.deepEqual(await customers.find("s/1", 2), { id: 2 });
  assert.equal(mock.requests.length, 3);
  assertBodyless(mock.requests[2], "GET", "/ecommerce/stores/s%2F1/customers/2");

  assert.deepEqual(await customers.find(1, "c/2"), { id: "c/2" });
  assert.equal(mock.requests.length, 4);
  assertBodyless(mock.requests[3], "GET", "/ecommerce/stores/1/customers/c%2F2");
  assert.equal(mock.unexpected.length, 0);
});

test("ecommerce.customers.create posts exact body, validates store_id and raises on a 200 errors body RES-162 RES-163 RES-164 [op:ecommerce.customers.create]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/ecommerce/stores/1/customers", [
    {
      status: 201,
      body: { ecommerce_customer: { id: 2, email_address: "a@example.com" } },
    },
    {
      status: 200,
      body: { errors: ["x"] },
    },
  ]);
  const client = newClient();
  const customers = client.ecommerce.customers;

  const attrs = { email_address: "a@example.com" };
  assert.deepEqual(await customers.create(1, attrs), {
    id: 2,
    email_address: "a@example.com",
  });
  assert.deepEqual(attrs, { email_address: "a@example.com" });
  assert.equal(mock.requests.length, 1);
  assertJsonRequest(mock.requests[0], "POST", "/ecommerce/stores/1/customers", {
    email_address: "a@example.com",
  });

  await assertLocalError(
    () => customers.create(null, { email_address: "a@example.com" }),
    TypeError,
    "store_id is required",
  );
  await assertLocalError(
    () => customers.create(".", { email_address: "a@example.com" }),
    RangeError,
    "store_id is invalid",
  );
  assert.equal(mock.requests.length, 1);

  await assertUnprocessable200(() => customers.create(1, { email_address: "a@example.com" }));
  assert.equal(mock.requests.length, 2);
  assertJsonRequest(mock.requests[1], "POST", "/ecommerce/stores/1/customers", {
    email_address: "a@example.com",
  });
  assert.equal(mock.unexpected.length, 0);
});

test("ecommerce.customers.update patches exact body and validates store_id and id RES-165 RES-166 [op:ecommerce.customers.update]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("PATCH", "/ecommerce/stores/1/customers/2", {
    status: 200,
    body: { ecommerce_customer: { id: 2, email_address: "b@example.com" } },
  });
  const client = newClient();
  const customers = client.ecommerce.customers;

  assert.deepEqual(
    await customers.update(1, 2, { email_address: "b@example.com" }),
    { id: 2, email_address: "b@example.com" },
  );
  assert.equal(mock.requests.length, 1);
  assertJsonRequest(mock.requests[0], "PATCH", "/ecommerce/stores/1/customers/2", {
    email_address: "b@example.com",
  });

  await assertLocalError(
    () => customers.update(null, 2, { email_address: "b@example.com" }),
    TypeError,
    "store_id is required",
  );
  await assertLocalError(
    () => customers.update(".", 2, { email_address: "b@example.com" }),
    RangeError,
    "store_id is invalid",
  );
  await assertLocalError(
    () => customers.update(1, null, { email_address: "b@example.com" }),
    TypeError,
    "id is required",
  );
  await assertLocalError(
    () => customers.update(1, ".", { email_address: "b@example.com" }),
    RangeError,
    "id is invalid",
  );
  await assertLocalError(
    () => customers.update(null, ".", { email_address: "b@example.com" }),
    TypeError,
    "store_id is required",
  );
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.unexpected.length, 0);
});

test("ecommerce.orders.create posts exact body, validates store_id and raises on a 200 errors body RES-167 RES-168 RES-169 [op:ecommerce.orders.create]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/ecommerce/stores/1/orders", [
    {
      status: 201,
      body: { ecommerce_order: { id: 10, number: "1001" } },
    },
    {
      status: 200,
      body: { errors: ["x"] },
    },
  ]);
  const client = newClient();
  const orders = client.ecommerce.orders;

  assert.deepEqual(await orders.create(1, { number: "1001" }), { id: 10, number: "1001" });
  assert.equal(mock.requests.length, 1);
  assertJsonRequest(mock.requests[0], "POST", "/ecommerce/stores/1/orders", {
    number: "1001",
  });

  await assertLocalError(
    () => orders.create(null, { number: "1001" }),
    TypeError,
    "store_id is required",
  );
  await assertLocalError(
    () => orders.create(".", { number: "1001" }),
    RangeError,
    "store_id is invalid",
  );
  assert.equal(mock.requests.length, 1);

  await assertUnprocessable200(() => orders.create(1, { number: "1001" }));
  assert.equal(mock.requests.length, 2);
  assertJsonRequest(mock.requests[1], "POST", "/ecommerce/stores/1/orders", {
    number: "1001",
  });
  assert.equal(mock.unexpected.length, 0);
});

test("ecommerce.orders.update patches exact body, validates ids and encodes paths RES-170 RES-171 RES-172 [op:ecommerce.orders.update]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("PATCH", "/ecommerce/stores/1/orders/10", {
    status: 200,
    body: { ecommerce_order: { id: 10, status: "shipped" } },
  });
  mock.on("PATCH", "/ecommerce/stores/s%2F1/orders/o%2F2", {
    status: 200,
    body: { ecommerce_order: { id: "o/2", status: "shipped" } },
  });
  const client = newClient();
  const orders = client.ecommerce.orders;

  assert.deepEqual(await orders.update(1, 10, { status: "shipped" }), {
    id: 10,
    status: "shipped",
  });
  assert.equal(mock.requests.length, 1);
  assertJsonRequest(mock.requests[0], "PATCH", "/ecommerce/stores/1/orders/10", {
    status: "shipped",
  });

  await assertLocalError(
    () => orders.update(null, 10, { status: "shipped" }),
    TypeError,
    "store_id is required",
  );
  await assertLocalError(
    () => orders.update(".", 10, { status: "shipped" }),
    RangeError,
    "store_id is invalid",
  );
  await assertLocalError(
    () => orders.update(1, null, { status: "shipped" }),
    TypeError,
    "id is required",
  );
  await assertLocalError(
    () => orders.update(1, ".", { status: "shipped" }),
    RangeError,
    "id is invalid",
  );
  await assertLocalError(
    () => orders.update(null, ".", { status: "shipped" }),
    TypeError,
    "store_id is required",
  );
  assert.equal(mock.requests.length, 1);

  assert.deepEqual(await orders.update("s/1", "o/2", { status: "shipped" }), {
    id: "o/2",
    status: "shipped",
  });
  assert.equal(mock.requests.length, 2);
  assertJsonRequest(mock.requests[1], "PATCH", "/ecommerce/stores/s%2F1/orders/o%2F2", {
    status: "shipped",
  });
  assert.equal(mock.unexpected.length, 0);
});

test("ecommerce.products.find unwraps, encodes paths and validates both ids RES-173 RES-174 RES-175 [op:ecommerce.products.find]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/ecommerce/stores/1/products/3", {
    status: 200,
    body: { ecommerce_product: { id: 3, title: "Widget" } },
  });
  mock.on("GET", "/ecommerce/stores/s%2F1/products/p%2F2", {
    status: 200,
    body: { ecommerce_product: { id: "p/2" } },
  });
  const client = newClient();
  const products = client.ecommerce.products;

  assert.deepEqual(await products.find(1, 3), { id: 3, title: "Widget" });
  assert.equal(mock.requests.length, 1);
  assertBodyless(mock.requests[0], "GET", "/ecommerce/stores/1/products/3");

  await assertLocalError(() => products.find(null, 3), TypeError, "store_id is required");
  await assertLocalError(() => products.find(".", 3), RangeError, "store_id is invalid");
  await assertLocalError(() => products.find(1, null), TypeError, "id is required");
  await assertLocalError(() => products.find(1, "."), RangeError, "id is invalid");
  assert.equal(mock.requests.length, 1);

  assert.deepEqual(await products.find("s/1", "p/2"), { id: "p/2" });
  assert.equal(mock.requests.length, 2);
  assertBodyless(mock.requests[1], "GET", "/ecommerce/stores/s%2F1/products/p%2F2");
  assert.equal(mock.unexpected.length, 0);
});

test("ecommerce.products.create posts exact body, validates store_id and raises on a 200 errors body RES-176 RES-177 RES-178 [op:ecommerce.products.create]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/ecommerce/stores/1/products", [
    {
      status: 201,
      body: { ecommerce_product: { id: 3, title: "Widget" } },
    },
    {
      status: 200,
      body: { errors: ["x"] },
    },
  ]);
  const client = newClient();
  const products = client.ecommerce.products;

  assert.deepEqual(await products.create(1, { title: "Widget" }), {
    id: 3,
    title: "Widget",
  });
  assert.equal(mock.requests.length, 1);
  assertJsonRequest(mock.requests[0], "POST", "/ecommerce/stores/1/products", {
    title: "Widget",
  });

  await assertLocalError(
    () => products.create(null, { title: "Widget" }),
    TypeError,
    "store_id is required",
  );
  await assertLocalError(
    () => products.create(".", { title: "Widget" }),
    RangeError,
    "store_id is invalid",
  );
  assert.equal(mock.requests.length, 1);

  await assertUnprocessable200(() => products.create(1, { title: "Widget" }));
  assert.equal(mock.requests.length, 2);
  assertJsonRequest(mock.requests[1], "POST", "/ecommerce/stores/1/products", {
    title: "Widget",
  });
  assert.equal(mock.unexpected.length, 0);
});

test("ecommerce.products.update patches exact body and validates store_id and id RES-179 RES-180 [op:ecommerce.products.update]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("PATCH", "/ecommerce/stores/1/products/3", {
    status: 200,
    body: { ecommerce_product: { id: 3, title: "Gadget" } },
  });
  const client = newClient();
  const products = client.ecommerce.products;

  assert.deepEqual(await products.update(1, 3, { title: "Gadget" }), {
    id: 3,
    title: "Gadget",
  });
  assert.equal(mock.requests.length, 1);
  assertJsonRequest(mock.requests[0], "PATCH", "/ecommerce/stores/1/products/3", {
    title: "Gadget",
  });

  await assertLocalError(
    () => products.update(null, 3, { title: "Gadget" }),
    TypeError,
    "store_id is required",
  );
  await assertLocalError(
    () => products.update(".", 3, { title: "Gadget" }),
    RangeError,
    "store_id is invalid",
  );
  await assertLocalError(
    () => products.update(1, null, { title: "Gadget" }),
    TypeError,
    "id is required",
  );
  await assertLocalError(
    () => products.update(1, ".", { title: "Gadget" }),
    RangeError,
    "id is invalid",
  );
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.unexpected.length, 0);
});

test("ecommerce.variants.find unwraps, encodes paths and validates all ids RES-181 RES-182 RES-183 [op:ecommerce.variants.find]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/ecommerce/stores/1/products/2/variants/3", {
    status: 200,
    body: { ecommerce_product_variant: { id: 3, sku: "SKU-1" } },
  });
  mock.on("GET", "/ecommerce/stores/s%2F1/products/p%2F2/variants/v%2F3", {
    status: 200,
    body: { ecommerce_product_variant: { id: "v/3" } },
  });
  const client = newClient();
  const variants = client.ecommerce.variants;

  assert.deepEqual(await variants.find(1, 2, 3), { id: 3, sku: "SKU-1" });
  assert.equal(mock.requests.length, 1);
  assertBodyless(mock.requests[0], "GET", "/ecommerce/stores/1/products/2/variants/3");

  await assertLocalError(() => variants.find(null, 2, 3), TypeError, "store_id is required");
  await assertLocalError(() => variants.find(".", 2, 3), RangeError, "store_id is invalid");
  await assertLocalError(() => variants.find(1, null, 3), TypeError, "product_id is required");
  await assertLocalError(() => variants.find(1, ".", 3), RangeError, "product_id is invalid");
  await assertLocalError(() => variants.find(1, 2, null), TypeError, "id is required");
  await assertLocalError(() => variants.find(1, 2, "."), RangeError, "id is invalid");
  assert.equal(mock.requests.length, 1);

  assert.deepEqual(await variants.find("s/1", "p/2", "v/3"), { id: "v/3" });
  assert.equal(mock.requests.length, 2);
  assertBodyless(
    mock.requests[1],
    "GET",
    "/ecommerce/stores/s%2F1/products/p%2F2/variants/v%2F3",
  );
  assert.equal(mock.unexpected.length, 0);
});

test("ecommerce.variants.create posts exact body, validates ids and raises on a 200 errors body RES-184 RES-185 RES-186 [op:ecommerce.variants.create]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/ecommerce/stores/1/products/2/variants", [
    {
      status: 201,
      body: { ecommerce_product_variant: { id: 3, sku: "SKU-1" } },
    },
    {
      status: 200,
      body: { errors: ["x"] },
    },
  ]);
  const client = newClient();
  const variants = client.ecommerce.variants;

  assert.deepEqual(await variants.create(1, 2, { sku: "SKU-1" }), {
    id: 3,
    sku: "SKU-1",
  });
  assert.equal(mock.requests.length, 1);
  assertJsonRequest(
    mock.requests[0],
    "POST",
    "/ecommerce/stores/1/products/2/variants",
    { sku: "SKU-1" },
  );

  await assertLocalError(
    () => variants.create(null, 2, { sku: "SKU-1" }),
    TypeError,
    "store_id is required",
  );
  await assertLocalError(
    () => variants.create(".", 2, { sku: "SKU-1" }),
    RangeError,
    "store_id is invalid",
  );
  await assertLocalError(
    () => variants.create(1, null, { sku: "SKU-1" }),
    TypeError,
    "product_id is required",
  );
  await assertLocalError(
    () => variants.create(1, ".", { sku: "SKU-1" }),
    RangeError,
    "product_id is invalid",
  );
  assert.equal(mock.requests.length, 1);

  await assertUnprocessable200(() => variants.create(1, 2, { sku: "SKU-1" }));
  assert.equal(mock.requests.length, 2);
  assertJsonRequest(
    mock.requests[1],
    "POST",
    "/ecommerce/stores/1/products/2/variants",
    { sku: "SKU-1" },
  );
  assert.equal(mock.unexpected.length, 0);
});

test("ecommerce.variants.update patches exact body and validates store_id, product_id and id RES-187 RES-188 [op:ecommerce.variants.update]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("PATCH", "/ecommerce/stores/1/products/2/variants/3", {
    status: 200,
    body: { ecommerce_product_variant: { id: 3, price: "19.99" } },
  });
  const client = newClient();
  const variants = client.ecommerce.variants;

  assert.deepEqual(await variants.update(1, 2, 3, { price: "19.99" }), {
    id: 3,
    price: "19.99",
  });
  assert.equal(mock.requests.length, 1);
  assertJsonRequest(
    mock.requests[0],
    "PATCH",
    "/ecommerce/stores/1/products/2/variants/3",
    { price: "19.99" },
  );

  await assertLocalError(
    () => variants.update(null, 2, 3, { price: "19.99" }),
    TypeError,
    "store_id is required",
  );
  await assertLocalError(
    () => variants.update(".", 2, 3, { price: "19.99" }),
    RangeError,
    "store_id is invalid",
  );
  await assertLocalError(
    () => variants.update(1, null, 3, { price: "19.99" }),
    TypeError,
    "product_id is required",
  );
  await assertLocalError(
    () => variants.update(1, ".", 3, { price: "19.99" }),
    RangeError,
    "product_id is invalid",
  );
  await assertLocalError(
    () => variants.update(1, 2, null, { price: "19.99" }),
    TypeError,
    "id is required",
  );
  await assertLocalError(
    () => variants.update(1, 2, ".", { price: "19.99" }),
    RangeError,
    "id is invalid",
  );
  await assertLocalError(
    () => variants.update(null, ".", ".", { price: "19.99" }),
    TypeError,
    "store_id is required",
  );
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.unexpected.length, 0);
});

test("ecommerce.categories.find unwraps, encodes paths and validates both ids RES-189 RES-190 RES-191 [op:ecommerce.categories.find]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("GET", "/ecommerce/stores/1/categories/2", {
    status: 200,
    body: { ecommerce_category: { id: 2, name: "Sale" } },
  });
  mock.on("GET", "/ecommerce/stores/1/categories/c%2F2", {
    status: 200,
    body: { ecommerce_category: { id: "c/2" } },
  });
  const client = newClient();
  const categories = client.ecommerce.categories;

  assert.deepEqual(await categories.find(1, 2), { id: 2, name: "Sale" });
  assert.equal(mock.requests.length, 1);
  assertBodyless(mock.requests[0], "GET", "/ecommerce/stores/1/categories/2");

  await assertLocalError(() => categories.find(null, 2), TypeError, "store_id is required");
  await assertLocalError(() => categories.find(".", 2), RangeError, "store_id is invalid");
  await assertLocalError(() => categories.find(1, null), TypeError, "id is required");
  await assertLocalError(() => categories.find(1, "."), RangeError, "id is invalid");
  assert.equal(mock.requests.length, 1);

  assert.deepEqual(await categories.find(1, "c/2"), { id: "c/2" });
  assert.equal(mock.requests.length, 2);
  assertBodyless(mock.requests[1], "GET", "/ecommerce/stores/1/categories/c%2F2");
  assert.equal(mock.unexpected.length, 0);
});

test("ecommerce.categories.create posts exact body, validates store_id and raises on a 200 errors body RES-192 RES-193 RES-194 [op:ecommerce.categories.create]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/ecommerce/stores/1/categories", [
    {
      status: 201,
      body: { ecommerce_category: { id: 2, name: "Sale" } },
    },
    {
      status: 200,
      body: { errors: ["x"] },
    },
  ]);
  const client = newClient();
  const categories = client.ecommerce.categories;

  assert.deepEqual(await categories.create(1, { name: "Sale" }), { id: 2, name: "Sale" });
  assert.equal(mock.requests.length, 1);
  assertJsonRequest(mock.requests[0], "POST", "/ecommerce/stores/1/categories", {
    name: "Sale",
  });

  await assertLocalError(
    () => categories.create(null, { name: "Sale" }),
    TypeError,
    "store_id is required",
  );
  await assertLocalError(
    () => categories.create(".", { name: "Sale" }),
    RangeError,
    "store_id is invalid",
  );
  assert.equal(mock.requests.length, 1);

  await assertUnprocessable200(() => categories.create(1, { name: "Sale" }));
  assert.equal(mock.requests.length, 2);
  assertJsonRequest(mock.requests[1], "POST", "/ecommerce/stores/1/categories", {
    name: "Sale",
  });
  assert.equal(mock.unexpected.length, 0);
});

test("ecommerce.categories.update patches exact body and validates store_id and id RES-195 RES-196 [op:ecommerce.categories.update]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("PATCH", "/ecommerce/stores/1/categories/2", {
    status: 200,
    body: { ecommerce_category: { id: 2, name: "Clearance" } },
  });
  const client = newClient();
  const categories = client.ecommerce.categories;

  assert.deepEqual(await categories.update(1, 2, { name: "Clearance" }), {
    id: 2,
    name: "Clearance",
  });
  assert.equal(mock.requests.length, 1);
  assertJsonRequest(mock.requests[0], "PATCH", "/ecommerce/stores/1/categories/2", {
    name: "Clearance",
  });

  await assertLocalError(
    () => categories.update(null, 2, { name: "Clearance" }),
    TypeError,
    "store_id is required",
  );
  await assertLocalError(
    () => categories.update(".", 2, { name: "Clearance" }),
    RangeError,
    "store_id is invalid",
  );
  await assertLocalError(
    () => categories.update(1, null, { name: "Clearance" }),
    TypeError,
    "id is required",
  );
  await assertLocalError(
    () => categories.update(1, ".", { name: "Clearance" }),
    RangeError,
    "id is invalid",
  );
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.unexpected.length, 0);
});

test("ecommerce.carts.create posts exact body, validates ids and encodes path RES-197 RES-198 RES-199 [op:ecommerce.carts.create]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/ecommerce/stores/1/customers/2/cart", {
    status: 201,
    body: {
      ecommerce_cart: {
        customer_id: 2,
        line_items: [{ sku: "SKU-1", quantity: 1 }],
      },
    },
  });
  mock.on("POST", "/ecommerce/stores/s%2F1/customers/c%2F2/cart", {
    status: 201,
    body: { ecommerce_cart: { customer_id: "c/2" } },
  });
  const client = newClient();
  const carts = client.ecommerce.carts;

  const attrs = { line_items: [{ sku: "SKU-1", quantity: 1 }] };
  assert.deepEqual(await carts.create(1, 2, attrs), {
    customer_id: 2,
    line_items: [{ sku: "SKU-1", quantity: 1 }],
  });
  assert.deepEqual(attrs, { line_items: [{ sku: "SKU-1", quantity: 1 }] });
  assert.equal(mock.requests.length, 1);
  assertJsonRequest(mock.requests[0], "POST", "/ecommerce/stores/1/customers/2/cart", {
    line_items: [{ sku: "SKU-1", quantity: 1 }],
  });

  await assertLocalError(
    () => carts.create(null, 2, { line_items: [] }),
    TypeError,
    "store_id is required",
  );
  await assertLocalError(
    () => carts.create(".", 2, { line_items: [] }),
    RangeError,
    "store_id is invalid",
  );
  await assertLocalError(
    () => carts.create(1, null, { line_items: [] }),
    TypeError,
    "customer_id is required",
  );
  await assertLocalError(
    () => carts.create(1, ".", { line_items: [] }),
    RangeError,
    "customer_id is invalid",
  );
  assert.equal(mock.requests.length, 1);

  assert.deepEqual(await carts.create("s/1", "c/2", { line_items: [] }), {
    customer_id: "c/2",
  });
  assert.equal(mock.requests.length, 2);
  assertJsonRequest(
    mock.requests[1],
    "POST",
    "/ecommerce/stores/s%2F1/customers/c%2F2/cart",
    { line_items: [] },
  );
  assert.equal(mock.unexpected.length, 0);
});

test("ecommerce.carts.delete deletes bodyless, validates ids and raises on a 200 errors body RES-200 RES-201 RES-202 [op:ecommerce.carts.delete]", async (t) => {
  const mock = createMockHttp(t);
  mock.on("DELETE", "/ecommerce/stores/1/customers/2/cart", [
    {
      status: 200,
      body: { ecommerce_cart: { customer_id: 2, deleted: true } },
    },
    {
      status: 200,
      body: { errors: ["x"] },
    },
  ]);
  const client = newClient();
  const carts = client.ecommerce.carts;

  assert.deepEqual(await carts.delete(1, 2), { customer_id: 2, deleted: true });
  assert.equal(mock.requests.length, 1);
  assertBodyless(mock.requests[0], "DELETE", "/ecommerce/stores/1/customers/2/cart");

  await assertLocalError(
    () => carts.delete(null, 2),
    TypeError,
    "store_id is required",
  );
  await assertLocalError(
    () => carts.delete(".", 2),
    RangeError,
    "store_id is invalid",
  );
  await assertLocalError(
    () => carts.delete(1, null),
    TypeError,
    "customer_id is required",
  );
  await assertLocalError(
    () => carts.delete(1, "."),
    RangeError,
    "customer_id is invalid",
  );
  assert.equal(mock.requests.length, 1);

  await assertUnprocessable200(() => carts.delete(1, 2));
  assert.equal(mock.requests.length, 2);
  assertBodyless(mock.requests[1], "DELETE", "/ecommerce/stores/1/customers/2/cart");
  assert.equal(mock.unexpected.length, 0);
});

test("cart creation rejects an HTTP 200 error response without retrying", async (t) => {
  const mock = createMockHttp(t);
  mock.on("POST", "/ecommerce/stores/store/customers/customer/cart", {
    status: 200, body: { errors: ["x"] },
  });
  const attrs = { order_total: 10, line_items: [{ product_id: "p", quantity: 2, price: 5 }] };
  await assertUnprocessable200(() => newClient().ecommerce.carts.create("store", "customer", attrs));
  assert.equal(mock.requests.length, 1);
  assertJsonRequest(mock.requests[0], "POST", "/ecommerce/stores/store/customers/customer/cart", attrs);
});
