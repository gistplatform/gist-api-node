// Verifies the packed ESM and CommonJS consumers in isolated offline installs.
//
// Run after `npm run build`: npm run verify invokes this script after parity.
// The package is packed with lifecycle scripts disabled into a temp directory,
// checked for its published files and metadata, then installed offline twice
// with scripts disabled. Each consumer runs its runtime fixture and strict
// TypeScript .mts/.cts fixture using the repository's local TypeScript.
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(SCRIPT_DIR, "..");
const FIXTURES_ROOT = join(ROOT, "fixtures", "consumers");
const NPM_COMMAND = process.platform === "win32" ? "npm.cmd" : "npm";

export const REQUIRED_DIST_FILES = Object.freeze([
  "dist/cjs/index.d.ts",
  "dist/cjs/index.js",
  "dist/cjs/package.json",
  "dist/esm/index.d.ts",
  "dist/esm/index.js",
  "dist/esm/package.json",
]);

export const REQUIRED_PACKAGE_FILES = Object.freeze([
  "dist",
  "README.md",
  "CHANGELOG.md",
  "LICENSE",
]);

const DOC_FILES = Object.freeze(["README.md", "CHANGELOG.md", "LICENSE"]);
const FORBIDDEN_PACKED_PREFIXES = Object.freeze([
  "src/",
  "test/",
  "tests/",
  "fixtures/",
  "scripts/",
  "docs/",
  ".github/",
  "coverage/",
  "node_modules/",
]);
const CONSUMERS = Object.freeze([
  { format: "esm", runtime: "consumer.mjs", types: "consumer.mts" },
  { format: "cjs", runtime: "consumer.cjs", types: "consumer.cts" },
]);
const MANIFEST_FIELDS = [
  "name",
  "version",
  "license",
  "main",
  "module",
  "types",
  "exports",
  "engines",
];

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function requireManifestValue(actual, expected, label) {
  if (actual !== expected) {
    throw new Error(
      `package manifest ${label} must be ${JSON.stringify(expected)}`,
    );
  }
}

export function validatePackageManifest(manifest) {
  if (!isPlainObject(manifest)) {
    throw new Error("package manifest must be an object");
  }
  requireManifestValue(manifest.name, "@gistplatform/gist-api", "name");
  if (typeof manifest.version !== "string" || manifest.version.trim() === "") {
    throw new Error("package manifest version must be a non-empty string");
  }
  requireManifestValue(manifest.license, "MIT", "license");
  if (
    !isPlainObject(manifest.engines) ||
    manifest.engines.node !== ">=22"
  ) {
    throw new Error('package manifest engines.node must be ">=22"');
  }
  requireManifestValue(manifest.main, "./dist/cjs/index.js", "main");
  requireManifestValue(manifest.module, "./dist/esm/index.js", "module");
  requireManifestValue(manifest.types, "./dist/cjs/index.d.ts", "types");

  if (!isPlainObject(manifest.exports) || !isPlainObject(manifest.exports["."])) {
    throw new Error('package manifest exports["."] must be an object');
  }
  const rootExport = manifest.exports["."];
  if (!isPlainObject(rootExport.import)) {
    throw new Error('package manifest exports["."].import must be an object');
  }
  if (!isPlainObject(rootExport.require)) {
    throw new Error('package manifest exports["."].require must be an object');
  }
  requireManifestValue(
    rootExport.import.types,
    "./dist/esm/index.d.ts",
    'exports["."].import.types',
  );
  requireManifestValue(
    rootExport.import.default,
    "./dist/esm/index.js",
    'exports["."].import.default',
  );
  requireManifestValue(
    rootExport.require.types,
    "./dist/cjs/index.d.ts",
    'exports["."].require.types',
  );
  requireManifestValue(
    rootExport.require.default,
    "./dist/cjs/index.js",
    'exports["."].require.default',
  );
  requireManifestValue(
    manifest.exports["./package.json"],
    "./package.json",
    'exports["./package.json"]',
  );

  if (!Array.isArray(manifest.files)) {
    throw new Error("package manifest files must be an array");
  }
  for (const entry of REQUIRED_PACKAGE_FILES) {
    if (!manifest.files.includes(entry)) {
      throw new Error(
        `package manifest files must include ${JSON.stringify(entry)}`,
      );
    }
  }
  if (
    manifest.dependencies !== undefined &&
    (!isPlainObject(manifest.dependencies) ||
      Object.keys(manifest.dependencies).length > 0)
  ) {
    throw new Error(
      "package manifest must not declare runtime dependencies",
    );
  }
}

export function validatePackedFiles(files, options = {}) {
  if (
    !Array.isArray(files) ||
    !files.every((file) => typeof file === "string")
  ) {
    throw new Error("packed files must be an array of strings");
  }
  const expectedDistFiles = options.expectedDistFiles ?? [];
  const presentDocs = options.presentDocs ?? [];
  const packed = new Set(files);
  const requireFile = (file) => {
    if (!packed.has(file)) {
      throw new Error(`packed files must include ${JSON.stringify(file)}`);
    }
  };

  requireFile("package.json");
  for (const file of REQUIRED_DIST_FILES) requireFile(file);
  for (const file of expectedDistFiles) requireFile(file);
  for (const file of presentDocs) requireFile(file);

  for (const file of files) {
    for (const prefix of FORBIDDEN_PACKED_PREFIXES) {
      if (file === prefix.slice(0, -1) || file.startsWith(prefix)) {
        throw new Error(
          `packed files must not include packed path ${JSON.stringify(file)}`,
        );
      }
    }
  }

  const allowed = new Set([
    "package.json",
    ...REQUIRED_DIST_FILES,
    ...expectedDistFiles,
    ...presentDocs,
  ]);
  for (const file of files) {
    if (!allowed.has(file)) {
      throw new Error(
        `packed files must not include unexpected path ${JSON.stringify(file)}`,
      );
    }
  }
}

function runCommand(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: options.cwd ?? ROOT,
    encoding: "utf8",
    env: options.env ?? process.env,
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.error) {
    throw new Error(`cannot run ${command}: ${result.error.message}`);
  }
  if (result.status !== 0) {
    const output = `${result.stdout ?? ""}${result.stderr ?? ""}`.trim();
    throw new Error(
      `command failed (${result.status}): ${command} ${args.join(" ")}` +
        (output === "" ? "" : `\n${output}`),
    );
  }
  return result;
}

function offlineEnv() {
  return {
    ...process.env,
    npm_config_offline: "true",
    npm_config_ignore_scripts: "true",
    npm_config_audit: "false",
    npm_config_fund: "false",
    npm_config_update_notifier: "false",
  };
}

function listFilesRecursive(directory) {
  const files = [];
  const entries = readdirSync(directory, { withFileTypes: true }).sort(
    (left, right) => (left.name < right.name ? -1 : left.name > right.name ? 1 : 0),
  );
  for (const entry of entries) {
    const fullPath = join(directory, entry.name);
    if (entry.isDirectory()) {
      for (const nested of listFilesRecursive(fullPath)) {
        files.push(`${entry.name}/${nested}`);
      }
    } else if (entry.isFile()) {
      files.push(entry.name);
    }
  }
  return files;
}

function readManifest(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function localTypeScriptBin() {
  const require = createRequire(import.meta.url);
  const packagePath = require.resolve("typescript/package.json");
  return join(dirname(packagePath), "bin", "tsc");
}

function verifyConsumer({
  format,
  runtime,
  types,
  tarballPath,
  expectedManifest,
  tempRoot,
  tscPath,
}) {
  const consumerDir = join(tempRoot, `${format}-consumer`);
  mkdirSync(consumerDir, { recursive: true });
  writeFileSync(
    join(consumerDir, "package.json"),
    `${JSON.stringify(
      {
        name: `gist-api-node-${format}-consumer`,
        version: "0.0.0",
        private: true,
        type: format === "esm" ? "module" : "commonjs",
      },
      null,
      2,
    )}\n`,
  );

  copyFileSync(join(FIXTURES_ROOT, format, runtime), join(consumerDir, runtime));
  // Compile the same public contract under each module resolution mode.
  copyFileSync(join(FIXTURES_ROOT, "types.ts"), join(consumerDir, types));

  runCommand(
    NPM_COMMAND,
    [
      "install",
      "--offline",
      "--ignore-scripts",
      "--no-audit",
      "--no-fund",
      "--no-package-lock",
      "--loglevel=error",
      tarballPath,
    ],
    { cwd: consumerDir, env: offlineEnv() },
  );

  const installedManifestPath = join(
    consumerDir,
    "node_modules",
    "@gistplatform",
    "gist-api",
    "package.json",
  );
  const installedManifest = readManifest(installedManifestPath);
  validatePackageManifest(installedManifest);
  for (const field of MANIFEST_FIELDS) {
    if (!isDeepStrictEqual(installedManifest[field], expectedManifest[field])) {
      throw new Error(
        `installed ${format} consumer manifest field ${JSON.stringify(field)} differs from the repository package.json`,
      );
    }
  }

  runCommand(process.execPath, [runtime], { cwd: consumerDir });
  runCommand(
    process.execPath,
    [
      tscPath,
      "--noEmit",
      "--strict",
      "--target",
      "ES2022",
      "--lib",
      "ES2022",
      "--module",
      "NodeNext",
      "--moduleResolution",
      "NodeNext",
      "--types",
      "node",
      "--typeRoots",
      join(ROOT, "node_modules", "@types"),
      types,
    ],
    { cwd: consumerDir },
  );
  return `${format}: runtime + strict types ok`;
}

function checkConsumers(tarballPath, manifest) {
  const tscPath = localTypeScriptBin();
  const tempRoot = mkdtempSync(join(tmpdir(), "gist-api-node-install-"));
  try {
    return CONSUMERS.map((consumer) =>
      verifyConsumer({
        ...consumer,
        tarballPath,
        expectedManifest: manifest,
        tempRoot,
        tscPath,
      }),
    );
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
}

export function verifyPackedConsumers(options = {}) {
  const root = options.root ?? ROOT;
  const manifestPath = join(root, "package.json");
  const manifest = readManifest(manifestPath);
  validatePackageManifest(manifest);

  const distPath = join(root, "dist");
  if (!existsSync(distPath)) {
    throw new Error(`dist directory not found: ${distPath} (run npm run build first)`);
  }
  const expectedDistFiles = listFilesRecursive(distPath).map(
    (file) => `dist/${file}`,
  );
  const presentDocs = DOC_FILES.filter((file) => existsSync(join(root, file)));
  const tempRoot = mkdtempSync(join(tmpdir(), "gist-api-node-verify-"));
  const packDir = join(tempRoot, "pack");
  mkdirSync(packDir);

  try {
    const packResult = runCommand(
      NPM_COMMAND,
      [
        "pack",
        "--ignore-scripts",
        "--json",
        "--pack-destination",
        packDir,
      ],
      { cwd: root, env: offlineEnv() },
    );
    let packInfo;
    try {
      packInfo = JSON.parse(packResult.stdout);
    } catch (error) {
      throw new Error(
        `cannot parse npm pack JSON: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    if (!Array.isArray(packInfo) || packInfo.length !== 1) {
      throw new Error("npm pack must report exactly one package");
    }
    const packed = packInfo[0];
    if (typeof packed.filename !== "string" || !Array.isArray(packed.files)) {
      throw new Error("npm pack JSON is missing filename or files");
    }
    const tarballPath = join(packDir, packed.filename);
    if (!existsSync(tarballPath)) {
      throw new Error(`packed tarball not found: ${tarballPath}`);
    }
    const packedFiles = packed.files.map((file) => file.path);
    validatePackedFiles(packedFiles, { expectedDistFiles, presentDocs });
    if (packed.name !== manifest.name || packed.version !== manifest.version) {
      throw new Error("npm pack name or version differs from package.json");
    }

    const consumerResults = checkConsumers(tarballPath, manifest);
    return {
      tarball: packed.filename,
      files: packedFiles.length,
      docs: presentDocs,
      consumers: consumerResults,
    };
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
}

async function main() {
  try {
    if (process.argv[2] === "--tarball") {
      if (process.argv.length !== 4) throw new Error("Expected one tarball path");
      const archive = resolve(process.argv[3]);
      const manifest = readManifest(join(ROOT, "package.json"));
      validatePackageManifest(manifest);
      console.log(checkConsumers(archive, manifest).join("; "));
      return 0;
    }
    const result = verifyPackedConsumers();
    console.log(
      `PACKED CONSUMERS OK: tarball=${result.tarball}; files=${result.files}; docs=${result.docs.join(",") || "none"}; ${result.consumers.join("; ")}`,
    );
    return 0;
  } catch (error) {
    console.error(
      `PACKED CONSUMERS FAILED: ${error instanceof Error ? error.message : String(error)}`,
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
  process.exitCode = await main();
}
