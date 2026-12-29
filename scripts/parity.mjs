import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(SCRIPT_DIR, '..');
const INVENTORY_PATH = resolve(SCRIPT_DIR, 'inventory.json');
const CASE_PATTERN = /^(?:CORE|RES)-\d{3}$/;

function caseRange(prefix, first, last) {
  return Array.from(
    { length: last - first + 1 },
    (_, index) => `${prefix}-${String(first + index).padStart(3, '0')}`,
  );
}

export const OPERATION_COUNT = 148;
// Explicit ranges for implemented slices. Later slices may add noncontiguous
// ranges without weakening the exact expected set.
export const EXPECTED_CASE_RANGES = Object.freeze([
  Object.freeze({ prefix: 'CORE', first: 1, last: 132 }),
  Object.freeze({ prefix: 'RES', first: 1, last: 346 }),
]);
export const EXPECTED_CASES = Object.freeze(
  EXPECTED_CASE_RANGES.flatMap(({ prefix, first, last }) =>
    caseRange(prefix, first, last),
  ),
);

export class ParityError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ParityError';
  }
}

function compareCodeUnits(left, right) {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

function duplicates(values) {
  const counts = new Map();
  for (const value of values) {
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return [...counts.entries()]
    .filter(([, count]) => count > 1)
    .map(([value]) => value)
    .sort(compareCodeUnits);
}

function validateInventoryCompleteness(inventory, label) {
  const errors = [];
  if (inventory.operations.length !== OPERATION_COUNT) {
    errors.push(
      `expected ${OPERATION_COUNT} operations, found ${inventory.operations.length}`,
    );
  }
  const duplicateOperations = duplicates(inventory.operations);
  if (duplicateOperations.length > 0) {
    errors.push(`duplicate operations: ${duplicateOperations.join(', ')}`);
  }
  const duplicateCases = duplicates(inventory.cases);
  if (duplicateCases.length > 0) {
    errors.push(`duplicate cases: ${duplicateCases.join(', ')}`);
  }
  if (inventory.cases.length !== EXPECTED_CASES.length) {
    errors.push(`expected ${EXPECTED_CASES.length} cases, found ${inventory.cases.length}`);
  }
  const expectedCases = new Set(EXPECTED_CASES);
  const actualCases = new Set(inventory.cases);
  const missingCases = EXPECTED_CASES.filter((caseId) => !actualCases.has(caseId)).sort(
    compareCodeUnits,
  );
  const extraCases = [...actualCases]
    .filter((caseId) => !expectedCases.has(caseId))
    .sort(compareCodeUnits);
  if (missingCases.length > 0) {
    errors.push(`missing cases: ${missingCases.join(', ')}`);
  }
  if (extraCases.length > 0) {
    errors.push(`unexpected cases: ${extraCases.join(', ')}`);
  }
  if (errors.length > 0) {
    throw new ParityError(`invalid ${label}: ${errors.join('; ')}`);
  }
}

export function loadInventory(path = INVENTORY_PATH) {
  const inventoryPath = resolve(path);
  let raw;
  try {
    raw = JSON.parse(readFileSync(inventoryPath, 'utf8'));
  } catch (error) {
    throw new ParityError(`cannot load inventory ${inventoryPath}: ${error.message}`);
  }

  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new ParityError(`invalid inventory ${inventoryPath}: expected an object`);
  }
  const { operations, cases } = raw;
  if (!Array.isArray(operations) || !operations.every((operation) => typeof operation === 'string')) {
    throw new ParityError(`invalid inventory ${inventoryPath}: operations must be strings`);
  }
  if (!Array.isArray(cases) || !cases.every((caseId) => typeof caseId === 'string')) {
    throw new ParityError(`invalid inventory ${inventoryPath}: cases must be strings`);
  }

  const duplicateOperations = duplicates(operations);
  if (duplicateOperations.length > 0) {
    throw new ParityError(
      `duplicate inventory operations: ${duplicateOperations.join(', ')}`,
    );
  }
  const duplicateCases = duplicates(cases);
  if (duplicateCases.length > 0) {
    throw new ParityError(`duplicate inventory cases: ${duplicateCases.join(', ')}`);
  }

  const inventory = { operations: [...operations], cases: [...cases] };
  validateInventoryCompleteness(inventory, inventoryPath);
  return inventory;
}

export function parseContract(text) {
  const lines = text.split(/\r?\n/);
  const operationStart = lines.findIndex((line) => line.trim() === '## Operation inventory');
  if (operationStart === -1) {
    throw new ParityError("contract is missing the '## Operation inventory' section");
  }

  const operations = [];
  let index = operationStart + 1;
  while (index < lines.length && !lines[index].startsWith('## ')) {
    const line = lines[index];
    index += 1;
    if (!line.startsWith('|')) continue;
    const first = (line.split('|')[1] ?? '').trim();
    if (!first || first === 'Operation' || [...first].every((character) => '-: '.includes(character))) {
      continue;
    }
    operations.push(first);
  }
  if (operations.length === 0) {
    throw new ParityError('contract operation inventory has no entries');
  }
  const duplicateOperations = duplicates(operations);
  if (duplicateOperations.length > 0) {
    throw new ParityError(`duplicate contract operations: ${duplicateOperations.join(', ')}`);
  }

  const cases = [];
  for (const line of lines) {
    if (!line.startsWith('|')) continue;
    const first = (line.split('|')[1] ?? '').trim();
    if (!first.startsWith('CORE-') && !first.startsWith('RES-')) continue;
    if (!CASE_PATTERN.test(first)) {
      throw new ParityError(`invalid contract case ID: ${JSON.stringify(first)}`);
    }
    cases.push(first);
  }
  if (cases.length === 0) {
    throw new ParityError('contract named behavioural cases have no entries');
  }
  const duplicateCases = duplicates(cases);
  if (duplicateCases.length > 0) {
    throw new ParityError(`duplicate contract cases: ${duplicateCases.join(', ')}`);
  }

  return { operations, cases };
}

function sameOrderedList(left, right) {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

export function compareContractInventory(expected, contract) {
  const differences = [];
  if (!sameOrderedList(expected.operations, contract.operations)) {
    const expectedOperations = new Set(expected.operations);
    const contractOperations = new Set(contract.operations);
    const missing = expected.operations.filter((operation) => !contractOperations.has(operation));
    const extra = contract.operations.filter((operation) => !expectedOperations.has(operation));
    if (missing.length > 0) {
      differences.push(`operations missing from contract: ${missing.join(', ')}`);
    }
    if (extra.length > 0) {
      differences.push(`operations unexpected in contract: ${extra.join(', ')}`);
    }
    if (missing.length === 0 && extra.length === 0) {
      differences.push('operation order differs from inventory');
    }
  }
  if (!sameOrderedList(expected.cases, contract.cases)) {
    const expectedCases = new Set(expected.cases);
    const contractCases = new Set(contract.cases);
    const missing = expected.cases.filter((caseId) => !contractCases.has(caseId));
    const extra = contract.cases.filter((caseId) => !expectedCases.has(caseId));
    if (missing.length > 0) {
      differences.push(`cases missing from contract: ${missing.join(', ')}`);
    }
    if (extra.length > 0) {
      differences.push(`cases unexpected in contract: ${extra.join(', ')}`);
    }
    if (missing.length === 0 && extra.length === 0) {
      differences.push('case order differs from inventory');
    }
  }
  if (differences.length > 0) {
    throw new ParityError(`contract drift: ${differences.join('; ')}`);
  }
}

export function toNodePath(operation) {
  return operation
    .split('.')
    .map((segment) => segment.replace(/_([a-z0-9])/g, (_, character) => character.toUpperCase()))
    .join('.');
}

function toSnakeSegment(segment) {
  return segment.replace(/[A-Z]/g, (character) => `_${character.toLowerCase()}`);
}

function toCanonicalPath(nodePath) {
  return nodePath.split('.').map(toSnakeSegment).join('.');
}

function publicMembers(object) {
  const members = [];
  const seen = new Set();
  let current = object;
  while (
    current !== null &&
    current !== Object.prototype &&
    current !== Function.prototype
  ) {
    for (const name of Object.getOwnPropertyNames(current)) {
      if (seen.has(name)) continue;
      seen.add(name);
      if (name === 'constructor' || name.startsWith('_')) continue;
      const descriptor = Object.getOwnPropertyDescriptor(current, name);
      if (descriptor) members.push({ name, descriptor, owner: current });
    }
    current = Object.getPrototypeOf(current);
  }
  return members.sort((left, right) => compareCodeUnits(left.name, right.name));
}

function readMember(object, member) {
  try {
    if (Object.prototype.hasOwnProperty.call(member.descriptor, 'value')) {
      return member.descriptor.value;
    }
    if (typeof member.descriptor.get === 'function') {
      return member.descriptor.get.call(object);
    }
    return undefined;
  } catch (error) {
    throw new ParityError(
      `cannot inspect public member ${member.name}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

function isTraversableObject(value) {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    !(value instanceof Date) &&
    !(value instanceof Map) &&
    !(value instanceof Set)
  );
}

function referenceFor(object, member, nodePath) {
  if (member.owner === object) return nodePath;
  const constructorName = member.owner?.constructor?.name;
  if (constructorName && constructorName !== 'Object') {
    return `${constructorName}.prototype.${member.name}`;
  }
  return nodePath;
}

export function discoverOperationsOnClient(client) {
  if (client === null || typeof client !== 'object') {
    throw new ParityError('client instance is not an object');
  }

  const discovered = Object.create(null);
  const record = (nodePath, reference) => {
    const canonical = toCanonicalPath(nodePath);
    const existing = discovered[canonical];
    if (existing !== undefined) {
      throw new ParityError(
        `duplicate public method mapping for ${canonical}: ${existing} and ${reference}`,
      );
    }
    if (nodePath !== toNodePath(canonical)) {
      throw new ParityError(`invalid public method ${nodePath}: expected ${toNodePath(canonical)}`);
    }
    discovered[canonical] = reference;
  };

  const inspectResource = (resource, resourcePath) => {
    for (const member of publicMembers(resource)) {
      const value = readMember(resource, member);
      if (typeof value === 'function') {
        record(
          `${resourcePath}.${member.name}`,
          referenceFor(resource, member, `${resourcePath}.${member.name}`),
        );
      }
    }
  };

  const inspectGroup = (group, groupPath, isNamespace) => {
    for (const member of publicMembers(group)) {
      const value = readMember(group, member);
      const nodePath = `${groupPath}.${member.name}`;
      if (typeof value === 'function') {
        record(nodePath, referenceFor(group, member, nodePath));
      } else if (isNamespace && isTraversableObject(value)) {
        inspectResource(value, nodePath);
      }
    }
  };

  for (const member of publicMembers(client)) {
    if (member.name === "toString") continue;
    const value = readMember(client, member);
    const nodePath = `client.${member.name}`;
    if (typeof value === 'function') {
      record(nodePath, referenceFor(client, member, nodePath));
    } else if (isTraversableObject(value)) {
      inspectGroup(value, member.name, member.name === 'ecommerce');
    }
  }

  return discovered;
}

function leadingWhitespaceLength(line) {
  let index = 0;
  while (index < line.length && (line[index] === ' ' || line[index] === '\t')) index += 1;
  return index;
}

function decodeTapName(name) {
  return name.replace(/\\#/g, '#');
}

function tapDirective(rest) {
  const match = /(?:^|\s)#\s*(SKIP|TODO)\b/i.exec(rest);
  return match ? match[1].toUpperCase() : null;
}

export function parseTap(tapText) {
  const lines = String(tapText).split(/\r?\n/);
  const frames = [];
  const results = [];
  let yamlIndent = null;
  let yamlResult = null;

  for (const line of lines) {
    if (yamlIndent !== null) {
      const trimmed = line.trim();
      if (trimmed === '...' && leadingWhitespaceLength(line) === yamlIndent) {
        yamlIndent = null;
        yamlResult = null;
        continue;
      }
      if (yamlResult) {
        const typeMatch = /^type:\s*'?([^'\s]+)'?\s*$/.exec(trimmed);
        if (typeMatch) yamlResult.type = typeMatch[1];
      }
      continue;
    }

    const heading = /^([ \t]*)# Subtest: (.*)$/.exec(line);
    if (heading) {
      const indent = heading[1].length;
      const name = decodeTapName(heading[2]);
      if (frames.length > 0) {
        const top = frames[frames.length - 1];
        if (top.indent < indent) top.childCount += 1;
      }
      const ancestors = frames
        .filter((frame) => frame.indent < indent)
        .map((frame) => frame.name);
      frames.push({ indent, name, ancestors, childCount: 0 });
      yamlResult = null;
      continue;
    }

    if (yamlResult && line.trim() === '---') {
      yamlIndent = leadingWhitespaceLength(line);
      continue;
    }

    const point = /^([ \t]*)(not ok|ok) (\d+)(?: - (.*))?$/.exec(line);
    if (point) {
      const indent = point[1].length;
      while (frames.length > 0 && frames[frames.length - 1].indent > indent) {
        frames.pop();
      }
      const frame =
        frames.length > 0 && frames[frames.length - 1].indent === indent
          ? frames.pop()
          : null;
      if (!frame) continue;

      const rest = point[4] ?? '';
      const directive = tapDirective(rest);
      let status;
      if (directive === 'SKIP') status = 'skip';
      else if (directive === 'TODO') status = 'todo';
      else status = point[2] === 'ok' ? 'pass' : 'fail';

      const result = {
        name: frame.name,
        fullName: [...frame.ancestors, frame.name].join(' > '),
        status,
        type: null,
        childCount: frame.childCount,
        leaf: false,
      };
      results.push(result);
      yamlResult = result;
      continue;
    }
  }

  for (const result of results) {
    result.leaf = result.childCount === 0 && result.type !== 'suite';
  }
  return results;
}

export function findTestFiles(root = ROOT) {
  const rootPath = resolve(root);
  const testRoot = join(rootPath, 'test');
  let stats;
  try {
    stats = statSync(testRoot);
  } catch {
    throw new ParityError(`test directory not found: ${testRoot}`);
  }
  if (!stats.isDirectory()) {
    throw new ParityError(`test path is not a directory: ${testRoot}`);
  }

  const files = [];
  const walk = (directory) => {
    const entries = readdirSync(directory, { withFileTypes: true }).sort((left, right) =>
      compareCodeUnits(left.name, right.name),
    );
    for (const entry of entries) {
      const fullPath = join(directory, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === 'node_modules') continue;
        walk(fullPath);
      } else if (entry.isFile() && entry.name.endsWith('.test.mjs')) {
        files.push(relative(rootPath, fullPath).split(sep).join('/'));
      }
    }
  };
  walk(testRoot);
  return files.sort(compareCodeUnits);
}

function cleanTestEnvironment(baseEnvironment = process.env) {
  const environment = { ...baseEnvironment };
  delete environment.NODE_TEST_CONTEXT;
  delete environment.NODE_TEST_WORKER_ID;
  return environment;
}

export function runNodeTests(files, options = {}) {
  const { root = ROOT, env } = options;
  const sortedFiles = [...files].sort(compareCodeUnits);
  if (sortedFiles.length === 0) {
    throw new ParityError('no test files found');
  }
  const result = spawnSync(
    process.execPath,
    ['--test', '--test-reporter=tap', ...sortedFiles],
    {
      cwd: resolve(root),
      encoding: 'utf8',
      env: cleanTestEnvironment(env),
      maxBuffer: 64 * 1024 * 1024,
    },
  );
  if (result.error) {
    throw new ParityError(`cannot execute node:test: ${result.error.message}`);
  }
  const results = parseTap(result.stdout ?? '');
  const status = result.status ?? 1;
  if (status !== 0 && !results.some((testResult) => testResult.status === 'fail')) {
    const output = (result.stderr || result.stdout || '').trim();
    const tail = output.split(/\r?\n/).slice(-20).join('\n');
    throw new ParityError(`node:test failed (exit ${status}): ${tail}`);
  }
  if (results.length === 0) {
    throw new ParityError('node:test produced no test results');
  }
  return results;
}

export function collectTestResults(options = {}) {
  const { root = ROOT, files } = options;
  const selected = files === undefined ? findTestFiles(root) : files;
  return runNodeTests(selected, { root });
}

export function analyzeTests(inventory, results) {
  const expectedOperations = new Set(inventory.operations);
  const expectedCases = new Set(inventory.cases);
  const errors = [];
  const operationTests = new Map(inventory.operations.map((operation) => [operation, []]));
  const caseTests = new Map(inventory.cases.map((caseId) => [caseId, []]));
  let collected = 0;

  for (const result of results) {
    const id = result.fullName ?? result.name;
    if (result.status === 'skip') {
      errors.push(`skipped test: ${id}`);
    } else if (result.status === 'todo') {
      errors.push(`skipped test (todo): ${id}`);
    } else if (result.status === 'cancelled') {
      errors.push(`skipped test (cancelled): ${id}`);
    } else if (result.status === 'fail') {
      errors.push(`failing test: ${id}`);
    } else if (result.status !== 'pass') {
      errors.push(`unknown test status ${JSON.stringify(result.status)}: ${id}`);
    }

    const isLeaf = result.leaf ?? result.type !== 'suite';
    if (!isLeaf) continue;
    collected += 1;

    const leafName = result.name ?? '';
    const operationMatches = [...leafName.matchAll(/\[op:([^\]]*)\]/g)];
    const rawOperationTags = (leafName.match(/\[op:/g) ?? []).length;
    if (rawOperationTags !== operationMatches.length) {
      errors.push(`malformed operation tag on test ${id}`);
    }
    const operationCounts = new Map();
    for (const match of operationMatches) {
      const operation = match[1];
      operationCounts.set(operation, (operationCounts.get(operation) ?? 0) + 1);
      if (!expectedOperations.has(operation)) {
        errors.push(`unexpected operation mapping ${match[0]} on test ${id}`);
      }
    }
    for (const [operation, count] of operationCounts) {
      if (count > 1) {
        errors.push(`duplicate operation mapping ${operation} on test ${id}`);
      }
    }
    if (result.status === 'pass') {
      const recorded = new Set();
      for (const match of operationMatches) {
        const operation = match[1];
        if (!expectedOperations.has(operation) || recorded.has(operation)) continue;
        recorded.add(operation);
        operationTests.get(operation).push(id);
      }
    }

    const caseMatches = [
      ...leafName.matchAll(/(?<![A-Za-z0-9_])((?:CORE|RES)-[A-Za-z0-9]+)(?![A-Za-z0-9_])/g),
    ];
    const caseCounts = new Map();
    for (const match of caseMatches) {
      const token = match[1];
      if (!CASE_PATTERN.test(token)) {
        errors.push(`invalid case tag ${token} on test ${id}`);
        continue;
      }
      caseCounts.set(token, (caseCounts.get(token) ?? 0) + 1);
      if (!expectedCases.has(token)) {
        errors.push(`unexpected case mapping ${token} on test ${id}`);
      }
    }
    for (const [caseId, count] of caseCounts) {
      if (count > 1) {
        errors.push(`duplicate case mapping ${caseId} on test ${id}`);
      }
    }
    if (result.status === 'pass') {
      const recorded = new Set();
      for (const match of caseMatches) {
        const caseId = match[1];
        if (!CASE_PATTERN.test(caseId) || !expectedCases.has(caseId) || recorded.has(caseId)) {
          continue;
        }
        recorded.add(caseId);
        caseTests.get(caseId).push(id);
      }
    }
  }

  for (const operation of inventory.operations) {
    if (operationTests.get(operation).length === 0) {
      errors.push(`uncovered operation: ${operation}`);
    } else if (operationTests.get(operation).length > 1) {
      errors.push(`duplicate operation mapping ${operation}: ${operationTests.get(operation).join(', ')}`);
    }
  }
  for (const caseId of inventory.cases) {
    const tests = caseTests.get(caseId);
    if (tests.length === 0) {
      errors.push(`uncovered case: ${caseId}`);
    } else if (tests.length > 1) {
      errors.push(`duplicate case mapping ${caseId}: ${[...new Set(tests)].join(', ')}`);
    }
  }
  if (errors.length > 0) {
    throw new ParityError(errors.join('\n'));
  }

  const coveredOperationTests = {};
  for (const operation of inventory.operations) {
    coveredOperationTests[operation] = [...new Set(operationTests.get(operation))].sort(
      compareCodeUnits,
    );
  }
  const coveredCaseTests = {};
  for (const caseId of inventory.cases) {
    coveredCaseTests[caseId] = caseTests.get(caseId)[0];
  }
  return {
    collected,
    operationTests: coveredOperationTests,
    caseTests: coveredCaseTests,
  };
}

export function formatReport(inventory, discovered, coverage) {
  const lines = ['OPERATION PARITY'];
  for (const operation of inventory.operations) {
    const tests = coverage.operationTests[operation] ?? [];
    lines.push(
      `${operation} | node=${toNodePath(operation)} | ref=${discovered[operation] ?? ''} | tests=${tests.join(',')}`,
    );
  }
  lines.push('CASE PARITY');
  for (const caseId of inventory.cases) {
    lines.push(`${caseId} | test=${coverage.caseTests[caseId] ?? ''}`);
  }
  const totalOperations = inventory.operations.length;
  const totalCases = inventory.cases.length;
  lines.push(
    `SUMMARY: operations=${totalOperations}/${totalOperations}; cases=${totalCases}/${totalCases}; collected_tests=${coverage.collected}`,
  );
  lines.push('PARITY OK');
  return lines.join('\n');
}

export async function discoverClientOperations() {
  let namespace;
  try {
    namespace = await import('@gistplatform/gist-api');
  } catch (error) {
    throw new ParityError(
      `cannot import built package @gistplatform/gist-api: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  const GistClient = namespace.GistClient;
  if (typeof GistClient !== 'function') {
    throw new ParityError('built package @gistplatform/gist-api does not export GistClient');
  }
  let client;
  try {
    client = new GistClient({ accessToken: 'parity-token' });
  } catch (error) {
    throw new ParityError(
      `cannot construct GistClient: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  try {
    return discoverOperationsOnClient(client);
  } catch (error) {
    if (error instanceof ParityError) throw error;
    throw new ParityError(
      `cannot inspect GistClient: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

function readContractFile(contractPath) {
  try {
    return readFileSync(contractPath, 'utf8');
  } catch (error) {
    throw new ParityError(
      `cannot read contract ${contractPath}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

export async function runParity(options = {}) {
  const {
    inventory = loadInventory(),
    contractPath,
    collectResults,
    root = ROOT,
  } = options;
  const discover = options.discover ?? discoverClientOperations;

  if (contractPath !== undefined && contractPath !== null) {
    const contractInventory = parseContract(readContractFile(contractPath));
    compareContractInventory(inventory, contractInventory);
  }

  const discovered = await discover();
  validateDiscovery(inventory, discovered);
  const results = await (collectResults ? collectResults() : collectTestResults({ root }));
  const coverage = analyzeTests(inventory, results);
  return formatReport(inventory, discovered, coverage);
}

export async function main(argv = process.argv.slice(2), dependencies = {}) {
  if (argv.length > 1) {
    (dependencies.consoleError ?? console.error)(
      'usage: node scripts/parity.mjs [path-to-contract.md]',
    );
    return 2;
  }
  try {
    const inventory = dependencies.inventory ?? loadInventory();
    const contractPath = argv.length === 1 ? argv[0] : undefined;
    const output = await runParity({
      inventory,
      contractPath,
      discover: dependencies.discover,
      collectResults: dependencies.collectResults,
      root: dependencies.root,
    });
    (dependencies.consoleLog ?? console.log)(output);
    return 0;
  } catch (error) {
    (dependencies.consoleError ?? console.error)(
      `PARITY FAILED: ${error instanceof Error ? error.message : String(error)}`,
    );
    return 1;
  }
}

function isMainModule() {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    return realpathSync(entry) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return resolve(entry) === fileURLToPath(import.meta.url);
  }
}

if (isMainModule()) {
  process.exitCode = await main(process.argv.slice(2));
}

export function validateDiscovery(inventory, discovered) {
  const errors = [];
  const expected = new Set(inventory.operations);
  const missing = inventory.operations.filter(
    (operation) => !Object.prototype.hasOwnProperty.call(discovered, operation),
  );
  const extra = Object.keys(discovered)
    .filter((operation) => !expected.has(operation))
    .sort(compareCodeUnits);
  if (missing.length > 0) {
    errors.push(`missing operations: ${missing.join(', ')}`);
  }
  if (extra.length > 0) {
    const labels = extra.map((operation) =>
      discovered[operation] ? `${operation} (${discovered[operation]})` : operation,
    );
    errors.push(`unexpected operations: ${labels.join(', ')}`);
  }
  if (errors.length > 0) {
    throw new ParityError(errors.join('\n'));
  }
}
