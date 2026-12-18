import assert from "node:assert/strict";
import test from "node:test";
import { inspect } from "node:util";
import { Page } from "@gistplatform/gist-api";

function fakeTransport(responses = {}) {
  const calls = [];
  return {
    calls,
    async followLink(link, options = {}) {
      calls.push({
        link,
        method: options.method ?? "GET",
        body: options.body ?? null,
        expect: options.expect,
      });
      if (!Object.prototype.hasOwnProperty.call(responses, link)) {
        throw new Error(`Unexpected link: ${link}`);
      }
      return responses[link];
    },
  };
}

async function collect(iterable) {
  const records = [];
  for await (const record of iterable) {
    records.push(record);
  }
  return records;
}

test("CORE-061 direct List wraps records and behaves like a collection", () => {
  const transport = fakeTransport();
  const body = {
    teams: [
      { id: 1, name: "Support" },
      { id: 2, name: "Sales" },
    ],
  };
  const page = new Page(transport, body, "teams");
  assert.equal(page.length, 2);
  assert.equal(page.records.length, 2);
  assert.ok(page.length > 0);
  assert.deepEqual(page.records[0], { id: 1, name: "Support" });
  assert.deepEqual([...page], body.teams);
  assert.deepEqual(Array.from(page).map((record) => record.id), [1, 2]);
  assert.deepEqual(page.records.map((record) => record.id), [1, 2]);
  assert.equal(transport.calls.length, 0);
});

test("CORE-062 list record copy returns a copy", () => {
  const page = new Page(fakeTransport(), { teams: [{ id: 1 }] }, "teams");
  const copy = page.records;
  copy.push({ id: 2 });
  assert.equal(page.length, 1);
  assert.deepEqual(page.records, [{ id: 1 }]);
});

test("CORE-063 non-array records value is treated as empty", () => {
  const page = new Page(fakeTransport(), { teams: {} }, "teams");
  assert.equal(page.length, 0);
  assert.deepEqual(page.records, []);
  assert.deepEqual([...page], []);
});

test("CORE-064 non-object body is treated as empty", () => {
  for (const body of [null, []]) {
    const page = new Page(fakeTransport(), body, "teams");
    assert.equal(page.length, 0);
    assert.deepEqual(page.records, []);
    assert.deepEqual([...page], []);
  }
});

test("CORE-065 list reads pagination metadata from pages", () => {
  const pages = { next: "https://api.getgist.com/teams?page=2" };
  const page = new Page(fakeTransport(), { teams: [], pages }, "teams");
  assert.deepEqual(page.pages, pages);
  assert.equal(page.hasNextPage(), true);
});

test("CORE-066 list falls back to page for pagination metadata", () => {
  const pageMetadata = { next: "https://api.getgist.com/teams?page=2" };
  const page = new Page(
    fakeTransport(),
    { teams: [], pages: null, page: pageMetadata },
    "teams",
  );
  assert.deepEqual(page.pages, pageMetadata);
  assert.equal(page.hasNextPage(), true);
});

test("CORE-067 list uses empty pages when metadata is absent", async () => {
  const transport = fakeTransport();
  const page = new Page(transport, { teams: [] }, "teams");
  assert.deepEqual(page.pages, {});
  assert.equal(page.hasNextPage(), false);
  assert.equal(await page.nextPage(), null);
  assert.equal(transport.calls.length, 0);
});

test("CORE-068 list requires next to be a non-empty string", () => {
  const cases = [
    ["", false],
    [123, false],
    ["https://api.getgist.com/teams?page=2", true],
  ];
  for (const [link, expected] of cases) {
    const page = new Page(fakeTransport(), { teams: [], pages: { next: link } }, "teams");
    assert.equal(page.hasNextPage(), expected);
  }
});

test("CORE-069 list next_page fetches through page request and keeps records key", async () => {
  const link = "/teams?page=2";
  const transport = fakeTransport({ [link]: { teams: [{ id: 2 }], pages: {} } });
  const page = new Page(
    transport,
    { teams: [{ id: 1 }], pages: { next: link } },
    "teams",
  );
  const following = await page.nextPage();
  assert.ok(following instanceof Page);
  assert.deepEqual(following.records, [{ id: 2 }]);
  assert.equal(following.hasNextPage(), false);
  assert.deepEqual(transport.calls, [
    { link, method: "GET", body: null, expect: "teams" },
  ]);
});

test("CORE-070 list next_page passes method and request body when following pages", async () => {
  const link = "/teams?page=2";
  const transport = fakeTransport({ [link]: { teams: [{ id: 2 }], pages: {} } });
  const page = new Page(
    transport,
    { teams: [{ id: 1 }], pages: { next: link } },
    "teams",
    { method: "POST", body: { a: 1 } },
  );
  const following = await page.nextPage();
  assert.deepEqual(following.records, [{ id: 2 }]);
  assert.deepEqual(transport.calls, [
    { link, method: "POST", body: { a: 1 }, expect: "teams" },
  ]);
});

test("CORE-071 list representation reports only size and has next page", () => {
  const page = new Page(
    fakeTransport(),
    {
      teams: [{ name: "Ada" }],
      pages: { next: "https://api.getgist.com/teams?page=2" },
    },
    "teams",
  );
  for (const text of [inspect(page), String(page)]) {
    assert.ok(text.includes("size=1"));
    assert.ok(text.includes("next_page=true"));
    assert.ok(!text.includes("Ada"));
  }
});

test("CORE-072 automatic iteration yields records from all pages in order", async () => {
  const page2 =
    "https://api.getgist.com/teams?page=2";
  const page3 =
    "https://api.getgist.com/teams?page=3";
  const transport = fakeTransport({
    [page2]: { teams: [{ id: 3 }], pages: { next: page3 } },
    [page3]: { teams: [{ id: 4 }], pages: {} },
  });
  const first = new Page(
    transport,
    { teams: [{ id: 1 }, { id: 2 }], pages: { next: page2 } },
    "teams",
  );
  const records = await collect(first.autoPagingIter());
  assert.deepEqual(records.map((record) => record.id), [1, 2, 3, 4]);
  assert.deepEqual(transport.calls, [
    { link: page2, method: "GET", body: null, expect: "teams" },
    { link: page3, method: "GET", body: null, expect: "teams" },
  ]);
});

test("CORE-073 automatic iteration returns a lazy iterator", async () => {
  const page2 = "https://api.getgist.com/teams?page=2";
  const transport = fakeTransport({
    [page2]: { teams: [{ id: 2 }], pages: {} },
  });
  const first = new Page(
    transport,
    { teams: [{ id: 1 }], pages: { next: page2 } },
    "teams",
  );
  const iterator = first.autoPagingIter();
  assert.equal(transport.calls.length, 0);
  const records = await collect(iterator);
  assert.deepEqual(records, [{ id: 1 }, { id: 2 }]);

  const earlyTransport = fakeTransport({
    [page2]: { teams: [{ id: 2 }], pages: {} },
  });
  const earlyPage = new Page(
    earlyTransport,
    { teams: [{ id: 1 }], pages: { next: page2 } },
    "teams",
  );
  for await (const record of earlyPage.autoPagingIter()) {
    assert.deepEqual(record, { id: 1 });
    break;
  }
  assert.equal(earlyTransport.calls.length, 0);
});

test("CORE-074 automatic iteration stops when the next link repeats the link just fetched", async () => {
  const link = "https://api.getgist.com/teams?page=2&repeat=1";
  const transport = fakeTransport({
    [link]: { teams: [{ id: 2 }], pages: { next: link } },
  });
  const page = new Page(
    transport,
    { teams: [{ id: 1 }], pages: { next: link } },
    "teams",
  );
  const records = await collect(page.autoPagingIter());
  assert.deepEqual(records, [{ id: 1 }, { id: 2 }]);
  assert.equal(transport.calls.length, 1);
});
