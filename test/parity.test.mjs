import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  EXPECTED_CASES,
  OPERATION_COUNT,
  ParityError,
  analyzeTests,
  compareContractInventory,
  discoverOperationsOnClient,
  findTestFiles,
  formatReport,
  loadInventory,
  parseContract,
  parseTap,
  runNodeTests,
  runParity,
  toNodePath,
  validateDiscovery,
} from '../scripts/parity.mjs';

function withTempDir(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'gist-node-parity-'));
  try {
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function makeContractMarkdown(operations, cases) {
  return [
    '# Synthetic contract',
    '',
    '## Operation inventory',
    '',
    '| Operation | Verb |',
    '| --- | --- |',
    ...operations.map((operation) => `| ${operation} | GET |`),
    '',
    '## Named behavioural cases',
    '',
    '| Case ID | Behaviour |',
    '| --- | --- |',
    ...cases.map((caseId) => `| ${caseId} | synthetic behaviour |`),
    '',
  ].join('\n');
}

test('standalone inventory has 189 operations and 560 cases', () => {
  const inventory = loadInventory();

  assert.equal(OPERATION_COUNT, 189);
  assert.equal(inventory.operations.length, 189);
  assert.equal(new Set(inventory.operations).size, 189);
  assert.equal(inventory.operations[0], 'client.token_info');
  assert.equal(inventory.operations.at(-1), 'news_items.shipping_preview');
  assert.ok(inventory.operations.includes('contacts.find_by'));
  assert.ok(inventory.operations.includes('ecommerce.stores.list'));
  for (const operation of [
    'article_redirects.list',
    'article_redirects.find',
    'article_redirects.create',
    'article_redirects.update',
    'article_redirects.delete',
    'collections.contents',
    'collections.update_contents',
    'help_center.contents',
    'help_center.update_contents',
    'ticket_types.list',
    'ticket_types.find',
    'ticket_states.list',
    'tickets.list',
    'tickets.find',
    'tickets.search',
    'tickets.create',
    'conversations.convert_to_ticket',
    'tickets.update',
    'tickets.messages',
    'tickets.add_note',
    'tickets.assign',
    'tickets.change_status',
    'tickets.link',
    'tickets.unlink',
    'tickets.share',
    'tickets.delete',
    'ideas.list',
    'ideas.find',
    'ideas.create',
    'ideas.update',
    'ideas.status_preview',
    'ideas.change_status',
    'idea_issues.list',
    'idea_issues.search',
    'idea_issues.create',
    'idea_issues.update',
    'idea_issues.refresh',
    'idea_issues.status_event',
    'idea_issues.unlink',
    'insights.list',
    'insights.find',
    'insights.create',
    'insights.update',
    'insights.extract',
    'insights.extraction',
    'boards.list',
    'boards.find',
    'roadmap.list',
    'roadmap.find',
    'posts.list',
    'posts.find',
    'posts.create',
    'posts.update',
    'posts.preview',
    'posts.publish',
    'posts.unpublish',
    'posts.status_preview',
    'posts.change_status',
    'news_items.shipping_preview',
  ]) {
    assert.ok(inventory.operations.includes(operation));
  }

  assert.equal(inventory.cases.length, 560);
  assert.equal(new Set(inventory.cases).size, 560);
  assert.deepEqual(
    [...inventory.cases],
    Array.from({ length: 132 }, (_, index) => `CORE-${String(index + 1).padStart(3, '0')}`).concat(
      Array.from({ length: 428 }, (_, index) => `RES-${String(index + 1).padStart(3, '0')}`),
    ),
  );
  assert.deepEqual([...inventory.cases], [...EXPECTED_CASES]);
});

test('inventory loading rejects malformed and incomplete files', () => {
  withTempDir((dir) => {
    const malformed = join(dir, 'malformed.json');
    writeFileSync(malformed, '{');

    assert.throws(() => loadInventory(malformed), (error) => {
      assert.ok(error instanceof ParityError);
      assert.match(error.message, /^cannot load inventory /);
      return true;
    });

    const incomplete = join(dir, 'incomplete.json');
    writeFileSync(incomplete, JSON.stringify({ operations: ['contacts.list'], cases: [] }));

    assert.throws(() => loadInventory(incomplete), (error) => {
      assert.ok(error instanceof ParityError);
      assert.match(error.message, /invalid .*expected 189 operations, found 1/);
      assert.match(error.message, /expected 560 cases, found 0/);
      return true;
    });

    const duplicate = join(dir, 'duplicate.json');
    writeFileSync(
      duplicate,
      JSON.stringify({
        operations: ['contacts.list', 'contacts.list'],
        cases: [...EXPECTED_CASES],
      }),
    );

    assert.throws(() => loadInventory(duplicate), /duplicate inventory operations: contacts\.list/);

    const stale = join(dir, 'stale.json');
    writeFileSync(
      stale,
      JSON.stringify({
        operations: loadInventory().operations,
        cases: [...EXPECTED_CASES.slice(0, -1), 'RES-429'],
      }),
    );
    assert.throws(
      () => loadInventory(stale),
      (error) => {
        assert.ok(error instanceof ParityError);
        assert.match(error.message, /missing cases: RES-428/);
        assert.match(error.message, /unexpected cases: RES-429/);
        return true;
      },
    );
  });
});

test('contract parsing and comparison accept matching markdown', () => {
  const inventory = loadInventory();
  const contract = parseContract(makeContractMarkdown(inventory.operations, inventory.cases));

  assert.deepEqual([...contract.operations], [...inventory.operations]);
  assert.deepEqual([...contract.cases], [...inventory.cases]);
  assert.doesNotThrow(() => compareContractInventory(inventory, contract));
});

test('contract comparison reports operation and case drift', () => {
  const inventory = loadInventory();

  const missingOperation = inventory.operations.filter((operation) => operation !== 'contacts.list');
  assert.throws(
    () =>
      compareContractInventory(
        inventory,
        parseContract(makeContractMarkdown(missingOperation, inventory.cases)),
      ),
    /contract drift: operations missing from contract: contacts\.list/,
  );

  const extraOperation = [...inventory.operations, 'extra.operation'];
  assert.throws(
    () =>
      compareContractInventory(
        inventory,
        parseContract(makeContractMarkdown(extraOperation, inventory.cases)),
      ),
    /contract drift: operations unexpected in contract: extra\.operation/,
  );

  const reorderedOperations = [...inventory.operations];
  [reorderedOperations[0], reorderedOperations[1]] = [reorderedOperations[1], reorderedOperations[0]];
  assert.throws(
    () =>
      compareContractInventory(
        inventory,
        parseContract(makeContractMarkdown(reorderedOperations, inventory.cases)),
      ),
    /contract drift: operation order differs from inventory/,
  );

  const missingCase = inventory.cases.filter((caseId) => caseId !== 'CORE-001');
  assert.throws(
    () =>
      compareContractInventory(
        inventory,
        parseContract(makeContractMarkdown(inventory.operations, missingCase)),
      ),
    /contract drift: cases missing from contract: CORE-001/,
  );

  const extraCase = [...inventory.cases, 'CORE-999'];
  assert.throws(
    () =>
      compareContractInventory(
        inventory,
        parseContract(makeContractMarkdown(inventory.operations, extraCase)),
      ),
    /contract drift: cases unexpected in contract: CORE-999/,
  );

  const reorderedCases = [...inventory.cases];
  [reorderedCases[0], reorderedCases[1]] = [reorderedCases[1], reorderedCases[0]];
  assert.throws(
    () =>
      compareContractInventory(
        inventory,
        parseContract(makeContractMarkdown(inventory.operations, reorderedCases)),
      ),
    /contract drift: case order differs from inventory/,
  );
});

test('contract parsing rejects missing sections, duplicates and malformed case IDs', () => {
  assert.throws(() => parseContract('# no sections'), /missing the '## Operation inventory' section/);
  assert.throws(
    () =>
      parseContract(
        makeContractMarkdown(['contacts.list', 'contacts.list'], ['CORE-001']),
      ),
    /duplicate contract operations: contacts\.list/,
  );
  assert.throws(
    () => parseContract(makeContractMarkdown(['contacts.list'], ['CORE-001', 'CORE-001'])),
    /duplicate contract cases: CORE-001/,
  );
  assert.throws(
    () => parseContract(makeContractMarkdown(['contacts.list'], ['RES-12'])),
    /invalid contract case ID: "RES-12"/,
  );
  assert.throws(
    () => parseContract(makeContractMarkdown([], ['CORE-001'])),
    /contract operation inventory has no entries/,
  );
});

function buildSyntheticClient(operations, options = {}) {
  const {
    extraClientMethods = [],
    extraResourceMethods = {},
    extraMethodsByResource = {},
  } = options;
  const clientMethods = new Set([...extraClientMethods]);
  const resources = new Map();
  const ecommerceResources = new Map();

  const addResourceMethod = (resourceName, methodName) => {
    if (!resources.has(resourceName)) resources.set(resourceName, new Set());
    resources.get(resourceName).add(methodName);
  };

  for (const operation of operations) {
    const parts = toNodePath(operation).split('.');
    if (parts[0] === 'client') {
      clientMethods.add(parts[1]);
    } else if (parts[0] === 'ecommerce') {
      if (!ecommerceResources.has(parts[1])) ecommerceResources.set(parts[1], new Set());
      ecommerceResources.get(parts[1]).add(parts[2]);
    } else {
      addResourceMethod(parts[0], parts[1]);
    }
  }
  for (const [resourceName, methodNames] of Object.entries(extraResourceMethods)) {
    if (!resources.has(resourceName)) resources.set(resourceName, new Set());
    for (const methodName of methodNames) resources.get(resourceName).add(methodName);
  }
  for (const [resourceName, methodNames] of Object.entries(extraMethodsByResource)) {
    if (!resources.has(resourceName)) resources.set(resourceName, new Set());
    for (const methodName of methodNames) resources.get(resourceName).add(methodName);
  }

  const makeResource = (methodNames) => {
    const prototype = {};
    for (const methodName of methodNames) {
      prototype[methodName] = function fakeMethod() {};
    }
    return Object.create(prototype);
  };
  const resourceObjects = new Map(
    [...resources.entries()].map(([name, methods]) => [name, makeResource(methods)]),
  );
  const ecommerceObjects = new Map(
    [...ecommerceResources.entries()].map(([name, methods]) => [name, makeResource(methods)]),
  );
  const ecommercePrototype = {};
  for (const [name, resource] of ecommerceObjects) {
    Object.defineProperty(ecommercePrototype, name, {
      get() {
        return resource;
      },
      enumerable: true,
    });
  }
  const ecommerceNamespace = Object.create(ecommercePrototype);

  class FakeClient {
    constructor(optionsValue) {
      this.options = optionsValue;
    }

    get baseUrl() {
      return 'https://api.getgist.com';
    }

    toString() { return "FakeClient"; }
    _privateHelper() {}
  }
  for (const methodName of clientMethods) {
    FakeClient.prototype[methodName] = function fakeClientMethod() {};
  }
  for (const [name, resource] of resourceObjects) {
    Object.defineProperty(FakeClient.prototype, name, {
      get() {
        return resource;
      },
      enumerable: true,
    });
  }
  Object.defineProperty(FakeClient.prototype, 'ecommerce', {
    get() {
      return ecommerceNamespace;
    },
    enumerable: true,
  });

  return new FakeClient({ accessToken: 'parity-token' });
}

test('discovery walks public methods on prototypes and nested namespaces', () => {
  const inventory = loadInventory();
  const client = buildSyntheticClient(inventory.operations);
  const discovered = discoverOperationsOnClient(client);

  assert.deepEqual(
    Object.keys(discovered).sort(),
    [...inventory.operations].sort(),
  );
  assert.equal(Object.keys(discovered).length, 189);
  assert.match(discovered['client.token_info'], /^FakeClient\.prototype\.tokenInfo$/);
  assert.ok(discovered['contacts.find_by']);
  assert.ok(discovered['ecommerce.stores.list']);
  assert.doesNotThrow(() => validateDiscovery(inventory, discovered));
});

test('discovery fails on missing and unexpected public methods', () => {
  const inventory = loadInventory();

  const missingClient = buildSyntheticClient(
    inventory.operations.filter((operation) => operation !== 'contacts.find_by'),
  );
  const missingDiscovered = discoverOperationsOnClient(missingClient);
  assert.throws(
    () => validateDiscovery(inventory, missingDiscovered),
    /missing operations: contacts\.find_by/,
  );

  const unexpectedClient = buildSyntheticClient(inventory.operations, {
    extraClientMethods: ['getToken'],
    extraResourceMethods: { contacts: ['refresh'] },
  });
  const unexpectedDiscovered = discoverOperationsOnClient(unexpectedClient);
  assert.throws(
    () => validateDiscovery(inventory, unexpectedDiscovered),
    (error) => {
      assert.ok(error instanceof ParityError);
      assert.match(error.message, /unexpected operations: /);
      assert.match(error.message, /client\.get_token/);
      assert.match(error.message, /contacts\.refresh/);
      return true;
    },
  );

  assert.throws(
    () => validateDiscovery(inventory, { ...missingDiscovered, extra: 'extra.method' }),
    /unexpected operations: extra/,
  );
});

test('discovery rejects two public methods mapping to one operation', () => {
  const inventory = loadInventory();
  const client = buildSyntheticClient(inventory.operations, {
    extraMethodsByResource: { contacts: ['find_by'] },
  });

  assert.throws(
    () => discoverOperationsOnClient(client),
    /duplicate public method mapping for contacts\.find_by/,
  );
});

test('parseTap extracts executed leaf names and statuses from nested output', () => {
  const tap = [
    'TAP version 13',
    '# Subtest: alpha [op:client.token_info]',
    'ok 1 - alpha [op:client.token_info]',
    '  ---',
    '  duration_ms: 0.5',
    "  type: 'test'",
    '  ...',
    '# Subtest: skipped beta',
    'ok 2 - skipped beta # SKIP reason',
    '  ---',
    "  type: 'test'",
    '  ...',
    '# Subtest: todo gamma',
    'ok 3 - todo gamma # TODO',
    '  ---',
    "  type: 'test'",
    '  ...',
    '# Subtest: failing delta',
    'not ok 4 - failing delta',
    '  ---',
    "  type: 'test'",
    '  ...',
    '# Subtest: suite parent',
    '    # Subtest: nested leaf',
    '    ok 1 - nested leaf',
    '      ---',
    "      type: 'test'",
    '      ...',
    '    1..1',
    'ok 5 - suite parent',
    '  ---',
    "  type: 'suite'",
    '  ...',
    '# Subtest: outer',
    '    # Subtest: inner',
    '    ok 1 - inner',
    '      ---',
    "      type: 'test'",
    '      ...',
    '    1..1',
    'ok 6 - outer',
    '  ---',
    "  type: 'test'",
    '  ...',
    '# Subtest: escaped \\# hash',
    'ok 7 - escaped \\# hash',
    '  ---',
    "  type: 'test'",
    '  ...',
    '1..7',
  ].join('\n');

  const results = parseTap(tap);
  const leaves = results.filter((result) => result.leaf);

  assert.deepEqual(
    leaves.map((result) => [result.name, result.status, result.fullName]),
    [
      ['alpha [op:client.token_info]', 'pass', 'alpha [op:client.token_info]'],
      ['skipped beta', 'skip', 'skipped beta'],
      ['todo gamma', 'todo', 'todo gamma'],
      ['failing delta', 'fail', 'failing delta'],
      ['nested leaf', 'pass', 'suite parent > nested leaf'],
      ['inner', 'pass', 'outer > inner'],
      ['escaped # hash', 'pass', 'escaped # hash'],
    ],
  );
  const suite = results.find((result) => result.fullName === 'suite parent');
  assert.equal(suite.leaf, false);
  assert.equal(suite.type, 'suite');
  const parentTest = results.find((result) => result.fullName === 'outer');
  assert.equal(parentTest.leaf, false);
  assert.equal(parentTest.type, 'test');
});

test('findTestFiles returns sorted test files including direct children', () => {
  withTempDir((dir) => {
    mkdirSync(join(dir, 'test', 'nested'), { recursive: true });
    writeFileSync(join(dir, 'test', 'z.test.mjs'), '');
    writeFileSync(join(dir, 'test', 'a.test.mjs'), '');
    writeFileSync(join(dir, 'test', 'nested', 'b.test.mjs'), '');
    writeFileSync(join(dir, 'test', 'helper.mjs'), '');
    writeFileSync(join(dir, 'test', 'other.js'), '');

    assert.deepEqual(findTestFiles(dir), [
      'test/a.test.mjs',
      'test/nested/b.test.mjs',
      'test/z.test.mjs',
    ]);
    assert.throws(
      () => findTestFiles(join(dir, 'missing')),
      /test directory not found/,
    );
  });
});

test('runNodeTests executes real node:test files and parses their leaf results', () => {
  withTempDir((dir) => {
    mkdirSync(join(dir, 'test'), { recursive: true });
    writeFileSync(
      join(dir, 'test', 'a.test.mjs'),
      [
        "import test, { describe, it } from 'node:test';",
        "test('real leaf one', () => {});",
        "describe('parent suite', () => {",
        "  it('nested real leaf', () => {});",
        '});',
        "test('skipped leaf', { skip: 'reason' }, () => {});",
        "test('todo leaf', { todo: true }, () => {});",
        '',
      ].join('\n'),
    );
    writeFileSync(
      join(dir, 'test', 'b.test.mjs'),
      [
        "import test from 'node:test';",
        "test('real leaf two', () => {});",
        "test('failing leaf', () => { throw new Error('boom'); });",
        '',
      ].join('\n'),
    );

    const files = findTestFiles(dir);
    const results = runNodeTests(files, { root: dir });
    const byName = new Map(
      results.filter((result) => result.leaf).map((result) => [result.fullName, result.status]),
    );

    assert.equal(byName.get('real leaf one'), 'pass');
    assert.equal(byName.get('parent suite > nested real leaf'), 'pass');
    assert.equal(byName.get('real leaf two'), 'pass');
    assert.equal(byName.get('skipped leaf'), 'skip');
    assert.equal(byName.get('todo leaf'), 'todo');
    assert.equal(byName.get('failing leaf'), 'fail');
    assert.equal(results.find((result) => result.fullName === 'parent suite').leaf, false);
    assert.throws(() => runNodeTests([], { root: dir }), /no test files found/);
  });
});

function leafResult(name, status = 'pass', ancestors = []) {
  return {
    name,
    fullName: [...ancestors, name].join(' > '),
    status,
    type: 'test',
    leaf: true,
  };
}

function nonLeafResult(name, status = 'pass', type = 'suite', ancestors = []) {
  return {
    name,
    fullName: [...ancestors, name].join(' > '),
    status,
    type,
    leaf: false,
  };
}

function buildSyntheticResults(operations, cases) {
  const buckets = operations.map((operation) => ({ operation, cases: [] }));
  cases.forEach((caseId, index) => {
    buckets[index % operations.length].cases.push(caseId);
  });
  return buckets.map(({ operation, cases: bucketCases }) =>
    leafResult(`${bucketCases.join(' ')} [op:${operation}]`),
  );
}

test('coverage analysis accepts multiple tags per test and ignores non-leaf tags', () => {
  const inventory = {
    operations: ['contacts.list', 'contacts.find', 'contacts.find_by'],
    cases: ['CORE-001', 'RES-001', 'RES-002'],
  };
  const results = [
    leafResult('grouped CORE-001 RES-001 [op:contacts.list] [op:contacts.find]'),
    leafResult('lookup RES-002 [op:contacts.find_by]'),
    leafResult('helper observation'),
    nonLeafResult('suite CORE-001 [op:contacts.find_by]'),
  ];

  const coverage = analyzeTests(inventory, results);

  assert.equal(coverage.collected, 3);
  assert.deepEqual(coverage.operationTests['contacts.list'], [
    'grouped CORE-001 RES-001 [op:contacts.list] [op:contacts.find]',
  ]);
  assert.deepEqual(coverage.operationTests['contacts.find'], [
    'grouped CORE-001 RES-001 [op:contacts.list] [op:contacts.find]',
  ]);
  assert.deepEqual(coverage.operationTests['contacts.find_by'], [
    'lookup RES-002 [op:contacts.find_by]',
  ]);
  assert.equal(
    coverage.caseTests['CORE-001'],
    'grouped CORE-001 RES-001 [op:contacts.list] [op:contacts.find]',
  );
  assert.equal(
    coverage.caseTests['RES-001'],
    'grouped CORE-001 RES-001 [op:contacts.list] [op:contacts.find]',
  );
  assert.equal(coverage.caseTests['RES-002'], 'lookup RES-002 [op:contacts.find_by]');
});

test('coverage analysis fails on missing, unexpected, malformed and duplicate tags', () => {
  const inventory = {
    operations: ['contacts.list', 'contacts.find'],
    cases: ['CORE-001', 'RES-001'],
  };

  assert.throws(
    () =>
      analyzeTests(inventory, [
        leafResult('only list CORE-001 [op:contacts.list]'),
      ]),
    (error) => {
      assert.ok(error instanceof ParityError);
      assert.match(error.message, /uncovered operation: contacts\.find/);
      assert.match(error.message, /uncovered case: RES-001/);
      return true;
    },
  );

  assert.throws(
    () =>
      analyzeTests(inventory, [
        leafResult('bad CORE-001 RES-001 [op:contacts.list] [op:contacts.find] extra CORE-999'),
      ]),
    /unexpected case mapping CORE-999 on test /,
  );

  assert.throws(
    () =>
      analyzeTests(inventory, [
        leafResult(
          'bad CORE-001 RES-001 [op:contacts.list] [op:contacts.find] [op:contacts.findBy]',
        ),
      ]),
    /unexpected operation mapping \[op:contacts\.findBy\] on test /,
  );

  assert.throws(
    () =>
      analyzeTests(inventory, [
        leafResult('bad CORE-001 RES-001 [op:contacts.list] [op:contacts.find'),
      ]),
    /malformed operation tag on test /,
  );

  assert.throws(
    () =>
      analyzeTests(inventory, [
        leafResult('bad CORE-12 RES-001 [op:contacts.list] [op:contacts.find]'),
      ]),
    /invalid case tag CORE-12 on test /,
  );

  assert.throws(
    () =>
      analyzeTests(inventory, [
        leafResult('dup CORE-001 CORE-001 RES-001 [op:contacts.list] [op:contacts.find]'),
      ]),
    /duplicate case mapping CORE-001 on test /,
  );

  assert.throws(
    () =>
      analyzeTests(inventory, [
        leafResult(
          'dup CORE-001 RES-001 [op:contacts.list] [op:contacts.list] [op:contacts.find]',
        ),
      ]),
    /duplicate operation mapping contacts\.list on test /,
  );

  assert.throws(
    () =>
      analyzeTests(inventory, [
        leafResult('first CORE-001 [op:contacts.list]'),
        leafResult('second CORE-001 RES-001 [op:contacts.find]'),
      ]),
    /duplicate case mapping CORE-001: /,
  );

  assert.throws(
    () =>
      analyzeTests(inventory, [
        nonLeafResult('suite CORE-001 [op:contacts.list]'),
        leafResult('child [op:contacts.find]'),
      ]),
    (error) => {
      assert.match(error.message, /uncovered operation: contacts\.list/);
      assert.match(error.message, /uncovered case: CORE-001/);
      assert.match(error.message, /uncovered case: RES-001/);
      return true;
    },
  );
});

test('coverage analysis fails on skipped, todo, cancelled and failing tests', () => {
  const inventory = {
    operations: ['contacts.list'],
    cases: ['CORE-001'],
  };

  for (const [status, pattern] of [
    ['skip', /skipped test: /],
    ['todo', /skipped test \(todo\): /],
    ['cancelled', /skipped test \(cancelled\): /],
    ['fail', /failing test: /],
  ]) {
    assert.throws(
      () =>
        analyzeTests(inventory, [
          leafResult('tagged CORE-001 [op:contacts.list]', status),
          leafResult('untagged observation'),
        ]),
      pattern,
    );
  }

  assert.throws(
    () =>
      analyzeTests(inventory, [
        leafResult('tagged CORE-001 [op:contacts.list]'),
        leafResult('untagged skipped', 'skip'),
      ]),
    /skipped test: untagged skipped/,
  );
});

test('formatReport prints operation and case mappings with a summary', () => {
  const inventory = loadInventory();
  const discovered = discoverOperationsOnClient(buildSyntheticClient(inventory.operations));
  const coverage = analyzeTests(
    inventory,
    buildSyntheticResults(inventory.operations, inventory.cases),
  );

  const report = formatReport(inventory, discovered, coverage);

  assert.match(report, /^OPERATION PARITY\n/);
  assert.match(
    report,
    /client\.token_info \| node=client\.tokenInfo \| ref=FakeClient\.prototype\.tokenInfo \| tests=/,
  );
  assert.match(report, /contacts\.find_by \| node=contacts\.findBy \| ref=/);
  assert.match(report, /ecommerce\.stores\.list \| node=ecommerce\.stores\.list \| ref=/);
  assert.match(report, /CASE PARITY\n/);
  assert.match(report, /CORE-001 \| test=/);
  assert.match(report, /RES-310 \| test=/);
  assert.match(report, /RES-320 \| test=/);
  assert.match(report, /RES-328 \| test=/);
  assert.match(report, /RES-338 \| test=/);
  assert.match(report, /RES-339 \| test=/);
  assert.match(report, /RES-340 \| test=/);
  assert.match(report, /RES-341 \| test=/);
  assert.match(report, /RES-342 \| test=/);
  assert.match(report, /RES-343 \| test=/);
  assert.match(report, /RES-344 \| test=/);
  assert.match(report, /RES-345 \| test=/);
  assert.match(report, /RES-346 \| test=/);
  assert.match(report, /RES-347 \| test=/);
  assert.match(report, /RES-348 \| test=/);
  assert.match(report, /RES-349 \| test=/);
  assert.match(report, /RES-350 \| test=/);
  assert.match(report, /RES-351 \| test=/);
  assert.match(report, /RES-352 \| test=/);
  assert.match(report, /RES-353 \| test=/);
  assert.match(report, /RES-354 \| test=/);
  assert.match(report, /RES-355 \| test=/);
  assert.match(report, /RES-356 \| test=/);
  assert.match(report, /RES-357 \| test=/);
  assert.match(report, /RES-358 \| test=/);
  assert.match(report, /RES-359 \| test=/);
  assert.match(report, /RES-360 \| test=/);
  assert.match(report, /RES-361 \| test=/);
  assert.match(report, /RES-362 \| test=/);
  assert.match(report, /RES-363 \| test=/);
  assert.match(report, /RES-364 \| test=/);
  assert.match(report, /RES-365 \| test=/);
  assert.match(report, /RES-366 \| test=/);
  assert.match(report, /RES-367 \| test=/);
  assert.match(report, /RES-368 \| test=/);
  assert.match(report, /RES-369 \| test=/);
  assert.match(report, /RES-370 \| test=/);
  assert.match(report, /RES-371 \| test=/);
  assert.match(report, /RES-372 \| test=/);
  assert.match(report, /RES-373 \| test=/);
  assert.match(report, /RES-374 \| test=/);
  assert.match(report, /RES-375 \| test=/);
  assert.match(report, /RES-376 \| test=/);
  assert.match(report, /RES-377 \| test=/);
  assert.match(report, /RES-378 \| test=/);
  assert.match(report, /RES-379 \| test=/);
  assert.match(report, /RES-380 \| test=/);
  assert.match(report, /RES-381 \| test=/);
  assert.match(report, /RES-382 \| test=/);
  assert.match(report, /RES-383 \| test=/);
  assert.match(report, /RES-384 \| test=/);
  assert.match(report, /RES-385 \| test=/);
  assert.match(report, /RES-386 \| test=/);
  assert.match(report, /RES-387 \| test=/);
  assert.match(report, /RES-388 \| test=/);
  assert.match(report, /RES-389 \| test=/);
  assert.match(report, /RES-390 \| test=/);
  assert.match(report, /RES-391 \| test=/);
  assert.match(report, /RES-392 \| test=/);
  assert.match(report, /RES-393 \| test=/);
  assert.match(report, /RES-394 \| test=/);
  assert.match(report, /RES-395 \| test=/);
  assert.match(report, /RES-396 \| test=/);
  assert.match(report, /RES-397 \| test=/);
  assert.match(report, /RES-398 \| test=/);
  assert.match(report, /RES-399 \| test=/);
  assert.match(report, /RES-400 \| test=/);
  assert.match(report, /RES-401 \| test=/);
  assert.match(report, /RES-402 \| test=/);
  assert.match(report, /RES-403 \| test=/);
  assert.match(report, /RES-404 \| test=/);
  assert.match(report, /RES-405 \| test=/);
  assert.match(report, /RES-406 \| test=/);
  assert.match(report, /RES-407 \| test=/);
  assert.match(report, /RES-408 \| test=/);
  assert.match(report, /RES-409 \| test=/);
  assert.match(report, /RES-410 \| test=/);
  assert.match(report, /RES-411 \| test=/);
  assert.match(report, /RES-412 \| test=/);
  assert.match(report, /RES-413 \| test=/);
  assert.match(report, /RES-414 \| test=/);
  assert.match(report, /RES-415 \| test=/);
  assert.match(report, /RES-416 \| test=/);
  assert.match(report, /RES-417 \| test=/);
  assert.match(report, /RES-418 \| test=/);
  assert.match(report, /RES-419 \| test=/);
  assert.match(report, /RES-420 \| test=/);
  assert.match(report, /RES-421 \| test=/);
  assert.match(report, /RES-422 \| test=/);
  assert.match(report, /RES-423 \| test=/);
  assert.match(report, /RES-424 \| test=/);
  assert.match(report, /RES-425 \| test=/);
  assert.match(report, /RES-426 \| test=/);
  assert.match(report, /RES-427 \| test=/);
  assert.match(report, /RES-428 \| test=/);
  assert.match(
    report,
    /SUMMARY: operations=189\/189; cases=560\/560; collected_tests=189/,
  );
  assert.match(report, /PARITY OK$/);
});

test('runParity composes injected discovery, execution and optional contract', async () => {
  const inventory = {
    operations: ['contacts.list', 'contacts.find'],
    cases: ['CORE-001', 'RES-001'],
  };
  const discovered = {
    'contacts.list': 'Contacts.prototype.list',
    'contacts.find': 'Contacts.prototype.find',
  };
  const results = [
    leafResult('list CORE-001 [op:contacts.list]'),
    leafResult('find RES-001 [op:contacts.find]'),
  ];

  const output = await runParity({
    inventory,
    discover: async () => discovered,
    collectResults: () => results,
  });
  assert.match(output, /PARITY OK$/);

  const dir = mkdtempSync(join(tmpdir(), 'gist-node-parity-'));
  try {
    const contractPath = join(dir, 'contract.md');
    writeFileSync(contractPath, makeContractMarkdown(inventory.operations, inventory.cases));
    const text = await runParity({
      inventory,
      contractPath,
      discover: async () => discovered,
      collectResults: () => results,
    });
    assert.match(text, /PARITY OK$/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }

  await assert.rejects(
    runParity({
      inventory,
      discover: async () => discovered,
      collectResults: () => results,
      contractPath: join(tmpdir(), 'definitely-missing-contract-file.md'),
    }),
    /cannot read contract /,
  );
});

const MODULE_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function runCli(root, args = []) {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  delete env.NODE_TEST_WORKER_ID;
  return spawnSync(process.execPath, ['scripts/parity.mjs', ...args], {
    cwd: root,
    encoding: 'utf8',
    env,
    maxBuffer: 64 * 1024 * 1024,
  });
}

function makeFixtureClientSource(operations, options = {}) {
  const { extraClientMethods = [] } = options;
  const clientMethods = new Set();
  const topResources = new Map();
  const ecommerceResources = new Map();

  for (const operation of operations) {
    const parts = toNodePath(operation).split('.');
    if (parts[0] === 'client') {
      clientMethods.add(parts[1]);
    } else if (parts[0] === 'ecommerce') {
      if (!ecommerceResources.has(parts[1])) ecommerceResources.set(parts[1], new Set());
      ecommerceResources.get(parts[1]).add(parts[2]);
    } else {
      if (!topResources.has(parts[0])) topResources.set(parts[0], new Set());
      topResources.get(parts[0]).add(parts[1]);
    }
  }

  const lines = [
    'function makeResource(methods) {',
    '  const prototype = {};',
    '  for (const name of methods) prototype[name] = function () {};',
    '  return Object.create(prototype);',
    '}',
    'const clientResources = {',
  ];
  for (const [name, methods] of [...topResources.entries()].sort()) {
    lines.push(`  ${name}: makeResource(${JSON.stringify([...methods].sort())}),`);
  }
  lines.push('};', 'const ecommerceResources = {');
  for (const [name, methods] of [...ecommerceResources.entries()].sort()) {
    lines.push(`  ${name}: makeResource(${JSON.stringify([...methods].sort())}),`);
  }
  lines.push(
    '};',
    'export class GistClient {',
    '  constructor(options) {',
    "    if (!options || typeof options.accessToken !== 'string' || options.accessToken.length === 0) throw new TypeError('accessToken is required');",
    "    this.baseUrl = 'https://api.getgist.com';",
    '  }',
    '  get ecommerce() { return ecommerceResources; }',
  );
  for (const name of [...topResources.keys()].sort()) {
    lines.push(`  get ${name}() { return clientResources.${name}; }`);
  }
  lines.push('}');
  for (const method of [...clientMethods].sort()) {
    lines.push(`GistClient.prototype.${method} = function () {};`);
  }
  for (const method of [...extraClientMethods].sort()) {
    lines.push(`GistClient.prototype.${method} = function () {};`);
  }
  lines.push('');
  return lines.join('\n');
}

function makeFixtureTestSource(operations, cases, options = {}) {
  const buckets = operations.map((operation) => ({ operation, cases: [] }));
  cases.forEach((caseId, index) => {
    buckets[index % operations.length].cases.push(caseId);
  });
  const lines = ["import test from 'node:test';"];
  buckets.forEach((bucket, index) => {
    const name = `${bucket.cases.join(' ')} [op:${bucket.operation}]`.trim();
    const extraOptions = index === 0 && options.firstTestOptions ? `, ${options.firstTestOptions}` : '';
    lines.push(`test(${JSON.stringify(name)}${extraOptions}, () => {});`);
  });
  for (const line of options.extraTestLines ?? []) lines.push(line);
  lines.push('');
  return lines.join('\n');
}

function makeCliFixture(inventory, options = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'gist-node-parity-cli-'));
  mkdirSync(join(dir, 'scripts'), { recursive: true });
  copyFileSync(join(MODULE_ROOT, 'scripts', 'parity.mjs'), join(dir, 'scripts', 'parity.mjs'));
  copyFileSync(join(MODULE_ROOT, 'scripts', 'inventory.json'), join(dir, 'scripts', 'inventory.json'));

  if (options.includePackage !== false) {
    writeFileSync(
      join(dir, 'package.json'),
      JSON.stringify(
        {
          name: '@gistplatform/gist-api',
          version: '1.0.0',
          type: 'module',
          exports: './index.mjs',
        },
        null,
        2,
      ),
    );
    writeFileSync(
      join(dir, 'index.mjs'),
      makeFixtureClientSource(options.packageOperations ?? inventory.operations, options),
    );
  }
  if (options.includeTests !== false) {
    mkdirSync(join(dir, 'test'), { recursive: true });
    writeFileSync(
      join(dir, 'test', 'fixtures.test.mjs'),
      options.testSource ??
        makeFixtureTestSource(
          options.testOperations ?? inventory.operations,
          options.testCases ?? inventory.cases,
          options,
        ),
    );
  }
  return dir;
}

function withCliFixture(inventory, options, fn) {
  const dir = makeCliFixture(inventory, options);
  try {
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('CLI runs self-referenced synthetic package against explicit sorted tests', () => {
  const inventory = loadInventory();
  withCliFixture(inventory, {}, (dir) => {
    const result = runCli(dir);
    assert.equal(result.status, 0, result.stderr || result.stdout);
    assert.match(result.stdout, /^OPERATION PARITY\n/);
    assert.match(
      result.stdout,
      /client\.token_info \| node=client\.tokenInfo \| ref=GistClient\.prototype\.tokenInfo \| tests=/,
    );
    assert.match(result.stdout, /contacts\.find_by \| node=contacts\.findBy \| ref=/);
    assert.match(result.stdout, /ecommerce\.stores\.list \| node=ecommerce\.stores\.list \| ref=/);
    assert.match(
      result.stdout,
      /SUMMARY: operations=189\/189; cases=560\/560; collected_tests=189\nPARITY OK\n?$/,
    );

    writeFileSync(
      join(dir, 'contract.md'),
      makeContractMarkdown(inventory.operations, inventory.cases),
    );
    const contractResult = runCli(dir, ['contract.md']);
    assert.equal(contractResult.status, 0, contractResult.stderr || contractResult.stdout);
    assert.match(contractResult.stdout, /PARITY OK\n?$/);
  });
});

test('CLI fails on contract drift before discovery or test execution', () => {
  const inventory = loadInventory();
  withCliFixture(
    inventory,
    { includePackage: false, includeTests: false },
    (dir) => {
      writeFileSync(
        join(dir, 'drifted.md'),
        makeContractMarkdown(
          inventory.operations.filter((operation) => operation !== 'contacts.list'),
          inventory.cases,
        ),
      );
      const result = runCli(dir, ['drifted.md']);
      assert.equal(result.status, 1);
      assert.match(
        result.stderr,
        /^PARITY FAILED: contract drift: operations missing from contract: contacts\.list/m,
      );
    },
  );
});

test('CLI reports missing and unexpected public methods from the built package', () => {
  const inventory = loadInventory();
  withCliFixture(
    inventory,
    {
      packageOperations: inventory.operations.filter(
        (operation) => operation !== 'contacts.find_by',
      ),
    },
    (dir) => {
      const result = runCli(dir);
      assert.equal(result.status, 1);
      assert.match(result.stderr, /^PARITY FAILED: missing operations: contacts\.find_by/m);
    },
  );
  withCliFixture(
    inventory,
    {
      packageOperations: inventory.operations.filter(
        (operation) => operation !== 'tickets.search',
      ),
    },
    (dir) => {
      const result = runCli(dir);
      assert.equal(result.status, 1);
      assert.match(result.stderr, /^PARITY FAILED: missing operations: tickets\.search/m);
    },
  );
  withCliFixture(
    inventory,
    {
      packageOperations: inventory.operations.filter(
        (operation) => operation !== 'tickets.create',
      ),
    },
    (dir) => {
      const result = runCli(dir);
      assert.equal(result.status, 1);
      assert.match(result.stderr, /^PARITY FAILED: missing operations: tickets\.create/m);
    },
  );
  withCliFixture(
    inventory,
    {
      packageOperations: inventory.operations.filter(
        (operation) => operation !== 'tickets.change_status',
      ),
    },
    (dir) => {
      const result = runCli(dir);
      assert.equal(result.status, 1);
      assert.match(result.stderr, /^PARITY FAILED: missing operations: tickets\.change_status/m);
    },
  );
  for (const missing of [
    'tickets.link',
    'tickets.unlink',
    'tickets.share',
    'tickets.delete',
    'ideas.list',
    'ideas.find',
    'ideas.create',
    'ideas.update',
    'ideas.status_preview',
    'ideas.change_status',
    'idea_issues.list',
    'idea_issues.search',
    'idea_issues.create',
    'idea_issues.update',
    'idea_issues.refresh',
    'idea_issues.status_event',
    'idea_issues.unlink',
    'insights.list',
    'insights.find',
    'insights.create',
    'insights.update',
    'insights.extract',
    'insights.extraction',
    'boards.list',
    'boards.find',
    'roadmap.list',
    'roadmap.find',
    'posts.list',
    'posts.find',
    'posts.create',
    'posts.update',
    'posts.preview',
    'posts.publish',
    'posts.unpublish',
    'posts.status_preview',
    'posts.change_status',
    'news_items.shipping_preview',
  ]) {
    withCliFixture(
      inventory,
      {
        packageOperations: inventory.operations.filter(
          (operation) => operation !== missing,
        ),
      },
      (dir) => {
        const result = runCli(dir);
        assert.equal(result.status, 1);
        assert.match(
          result.stderr,
          new RegExp(
            `^PARITY FAILED: missing operations: ${missing.replace('.', '\\.')}`,
            'm',
          ),
        );
      },
    );
  }
  withCliFixture(
    inventory,
    { extraClientMethods: ['getToken'] },
    (dir) => {
      const result = runCli(dir);
      assert.equal(result.status, 1);
      assert.match(result.stderr, /^PARITY FAILED: unexpected operations: client\.get_token/m);
    },
  );
});

test('CLI fails on skipped, missing, duplicate and unexpected executed coverage', () => {
  const inventory = loadInventory();

  withCliFixture(inventory, { firstTestOptions: "{ skip: 'not ready' }" }, (dir) => {
    const result = runCli(dir);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /^PARITY FAILED: /);
    assert.match(result.stderr, /skipped test: /);
  });

  withCliFixture(
    inventory,
    { testCases: inventory.cases.slice(0, -1) },
    (dir) => {
      const result = runCli(dir);
      assert.equal(result.status, 1);
      assert.match(result.stderr, /^PARITY FAILED: /);
      assert.match(result.stderr, /uncovered case: RES-428/);
    },
  );

  withCliFixture(
    inventory,
    {
      extraTestLines: [
        `test(${JSON.stringify('duplicate CORE-001 [op:contacts.list]')}, () => {});`,
      ],
    },
    (dir) => {
      const result = runCli(dir);
      assert.equal(result.status, 1);
      assert.match(result.stderr, /^PARITY FAILED: /);
      assert.match(result.stderr, /duplicate case mapping CORE-001/);
    },
  );

  withCliFixture(
    inventory,
    {
      extraTestLines: [
        `test(${JSON.stringify('unexpected CORE-999 [op:contacts.findBy]')}, () => {});`,
      ],
    },
    (dir) => {
      const result = runCli(dir);
      assert.equal(result.status, 1);
      assert.match(result.stderr, /^PARITY FAILED: /);
      assert.match(result.stderr, /unexpected case mapping CORE-999/);
      assert.match(result.stderr, /unexpected operation mapping \[op:contacts\.findBy\]/);
    },
  );
});

test('CLI usage and missing built package fail clearly', () => {
  const inventory = loadInventory();
  withCliFixture(
    inventory,
    { includePackage: false, includeTests: false },
    (dir) => {
      const usage = runCli(dir, ['one.md', 'two.md']);
      assert.equal(usage.status, 2);
      assert.match(usage.stderr, /^usage: node scripts\/parity\.mjs \[path-to-contract\.md\]/);

      const missingPackage = runCli(dir);
      assert.equal(missingPackage.status, 1);
      assert.match(
        missingPackage.stderr,
        /^PARITY FAILED: cannot import built package @gistplatform\/gist-api/m,
      );
    },
  );
});

test('operation names map to lower camel case Node paths', () => {
  const expected = new Map([
    ['client.token_info', 'client.tokenInfo'],
    ['contacts.find_by', 'contacts.findBy'],
    ['contacts.delete_by', 'contacts.deleteBy'],
    ['contacts.batch_create', 'contacts.batchCreate'],
    ['contacts.remove_company', 'contacts.removeCompany'],
    ['conversations.team_counts', 'conversations.teamCounts'],
    ['conversations.teammate_counts', 'conversations.teammateCounts'],
    ['tags.tag_contacts', 'tags.tagContacts'],
    ['tags.untag_contacts', 'tags.untagContacts'],
    ['subscription_types.list', 'subscriptionTypes.list'],
    ['contact_notes.list', 'contactNotes.list'],
    ['company_notes.create', 'companyNotes.create'],
    ['company_properties.create', 'companyProperties.create'],
    ['news_centers.list', 'newsCenters.list'],
    ['news_items.delete', 'newsItems.delete'],
    ['news_items.shipping_preview', 'newsItems.shippingPreview'],
    ['article_redirects.list', 'articleRedirects.list'],
    ['article_redirects.delete', 'articleRedirects.delete'],
    ['collections.update_contents', 'collections.updateContents'],
    ['help_center.contents', 'helpCenter.contents'],
    ['help_center.update_contents', 'helpCenter.updateContents'],
    ['ticket_types.list', 'ticketTypes.list'],
    ['ticket_types.find', 'ticketTypes.find'],
    ['ticket_states.list', 'ticketStates.list'],
    ['tickets.list', 'tickets.list'],
    ['tickets.find', 'tickets.find'],
    ['tickets.search', 'tickets.search'],
    ['tickets.create', 'tickets.create'],
    ['conversations.convert_to_ticket', 'conversations.convertToTicket'],
    ['tickets.update', 'tickets.update'],
    ['tickets.messages', 'tickets.messages'],
    ['tickets.add_note', 'tickets.addNote'],
    ['tickets.assign', 'tickets.assign'],
    ['tickets.change_status', 'tickets.changeStatus'],
    ['tickets.link', 'tickets.link'],
    ['tickets.unlink', 'tickets.unlink'],
    ['tickets.share', 'tickets.share'],
    ['tickets.delete', 'tickets.delete'],
    ['ideas.list', 'ideas.list'],
    ['ideas.find', 'ideas.find'],
    ['ideas.create', 'ideas.create'],
    ['ideas.update', 'ideas.update'],
    ['ideas.status_preview', 'ideas.statusPreview'],
    ['ideas.change_status', 'ideas.changeStatus'],
    ['idea_issues.update', 'ideaIssues.update'],
    ['insights.list', 'insights.list'],
    ['insights.find', 'insights.find'],
    ['insights.create', 'insights.create'],
    ['insights.update', 'insights.update'],
    ['insights.extract', 'insights.extract'],
    ['insights.extraction', 'insights.extraction'],
    ['boards.list', 'boards.list'],
    ['boards.find', 'boards.find'],
    ['roadmap.list', 'roadmap.list'],
    ['roadmap.find', 'roadmap.find'],
    ['posts.list', 'posts.list'],
    ['posts.find', 'posts.find'],
    ['posts.create', 'posts.create'],
    ['posts.update', 'posts.update'],
    ['posts.preview', 'posts.preview'],
    ['posts.publish', 'posts.publish'],
    ['posts.unpublish', 'posts.unpublish'],
    ['posts.status_preview', 'posts.statusPreview'],
    ['posts.change_status', 'posts.changeStatus'],
    ['idea_issues.refresh', 'ideaIssues.refresh'],
    ['idea_issues.status_event', 'ideaIssues.statusEvent'],
    ['idea_issues.unlink', 'ideaIssues.unlink'],
    ['ecommerce.stores.list', 'ecommerce.stores.list'],
    ['ecommerce.variants.find', 'ecommerce.variants.find'],
  ]);

  for (const [operation, nodePath] of expected) {
    assert.equal(toNodePath(operation), nodePath);
  }

  const inventory = loadInventory();
  for (const operation of inventory.operations) {
    const nodePath = toNodePath(operation);
    assert.doesNotMatch(nodePath, /_/);
    assert.equal(nodePath.split('.').length, operation.split('.').length);
  }
});

test('CLI rejects methods under an unlisted resource', () => {
  const inventory = loadInventory();
  withCliFixture(inventory, { packageOperations: [...inventory.operations, 'unlisted.list'] }, (dir) => {
    const result = runCli(dir);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /unexpected operations: unlisted\.list/);
  });
});

test('a snake_case method cannot stand in for a camelCase method', () => {
  assert.throws(
    () => discoverOperationsOnClient({ contacts: { find_by() {} } }),
    /expected contacts\.findBy/,
  );
});

test('one operation cannot have two canonical test mappings', () => {
  assert.throws(
    () => analyzeTests({ operations: ['contacts.list'], cases: [] }, [
      leafResult('first [op:contacts.list]'),
      leafResult('second [op:contacts.list]'),
    ]),
    /duplicate operation mapping contacts\.list/,
  );
});
