import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  validatePackageManifest,
  validatePackedFiles,
} from "../scripts/verify-consumers.mjs";

const REQUIRED_DIST = [
  "dist/cjs/index.d.ts",
  "dist/cjs/index.js",
  "dist/cjs/package.json",
  "dist/esm/index.d.ts",
  "dist/esm/index.js",
  "dist/esm/package.json",
];

function validManifest(overrides = {}) {
  return {
    name: "@gistplatform/gist-api",
    version: "1.0.0",
    license: "MIT",
    engines: { node: ">=22" },
    main: "./dist/cjs/index.js",
    module: "./dist/esm/index.js",
    types: "./dist/cjs/index.d.ts",
    exports: {
      ".": {
        import: {
          types: "./dist/esm/index.d.ts",
          default: "./dist/esm/index.js",
        },
        require: {
          types: "./dist/cjs/index.d.ts",
          default: "./dist/cjs/index.js",
        },
      },
      "./package.json": "./package.json",
    },
    files: ["dist", "README.md", "CHANGELOG.md", "LICENSE"],
    ...overrides,
  };
}

test("package metadata validation requires dual exports, files and no runtime dependencies", () => {
  assert.doesNotThrow(() => validatePackageManifest(validManifest()));
  assert.throws(
    () => validatePackageManifest(validManifest({ name: "other" })),
    /package manifest name must be "@gistplatform\/gist-api"/,
  );
  assert.throws(
    () =>
      validatePackageManifest(
        validManifest({
          exports: {
            ".": {
              import: {
                types: "./dist/esm/index.d.ts",
                default: "./dist/esm/index.js",
              },
            },
          },
        }),
      ),
    /package manifest exports\["\."\]\.require/,
  );
  assert.throws(
    () =>
      validatePackageManifest(
        validManifest({ files: ["dist", "README.md", "LICENSE"] }),
      ),
    /package manifest files must include "CHANGELOG\.md"/,
  );
  assert.throws(
    () =>
      validatePackageManifest(
        validManifest({ dependencies: { something: "1.0.0" } }),
      ),
    /package manifest must not declare runtime dependencies/,
  );
});

test("repository package manifest satisfies metadata validation", () => {
  const manifest = JSON.parse(
    readFileSync(new URL("../package.json", import.meta.url), "utf8"),
  );
  assert.doesNotThrow(() => validatePackageManifest(manifest));
});

test("packed file validation requires metadata, dist and present docs", () => {
  const base = ["package.json", ...REQUIRED_DIST];
  assert.doesNotThrow(() =>
    validatePackedFiles(base, {
      expectedDistFiles: REQUIRED_DIST,
      presentDocs: [],
    }),
  );
  assert.doesNotThrow(() =>
    validatePackedFiles([...base, "README.md", "CHANGELOG.md", "LICENSE"], {
      expectedDistFiles: REQUIRED_DIST,
      presentDocs: ["README.md", "CHANGELOG.md", "LICENSE"],
    }),
  );
  assert.throws(
    () => validatePackedFiles(REQUIRED_DIST),
    /packed files must include "package\.json"/,
  );
  assert.throws(
    () => validatePackedFiles(["package.json"]),
    /packed files must include "dist\//,
  );
  assert.throws(
    () =>
      validatePackedFiles(base, {
        expectedDistFiles: ["dist/esm/transport.js"],
      }),
    /packed files must include "dist\/esm\/transport\.js"/,
  );
  assert.throws(
    () =>
      validatePackedFiles(base, {
        presentDocs: ["README.md", "CHANGELOG.md", "LICENSE"],
      }),
    /packed files must include "README\.md"/,
  );
  assert.throws(
    () =>
      validatePackedFiles([...base, "README.md"], {
        presentDocs: ["README.md", "CHANGELOG.md", "LICENSE"],
      }),
    /packed files must include "CHANGELOG\.md"/,
  );
  assert.throws(
    () => validatePackedFiles("package.json"),
    /packed files must be an array of strings/,
  );
  assert.throws(
    () => validatePackedFiles([...base, "package-lock.json"]),
    /packed files must not include unexpected path "package-lock\.json"/,
  );
});

test("packed file validation rejects source, tests, fixtures, scripts, docs and workflows", () => {
  const base = ["package.json", ...REQUIRED_DIST];
  for (const entry of [
    "src/index.ts",
    "test/core-wiring.test.mjs",
    "fixtures/consumers/esm/consumer.mjs",
    "scripts/verify-consumers.mjs",
    "docs/contract.md",
    ".github/workflows/ci.yml",
    "coverage/lcov.info",
    "node_modules/typescript/index.js",
  ]) {
    assert.throws(
      () => validatePackedFiles([...base, entry]),
      /packed files must not include packed path/,
      entry,
    );
  }
});
