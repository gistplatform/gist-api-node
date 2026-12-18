// Builds dist/esm (ES modules) and dist/cjs (CommonJS), each with its own type
// declarations and a package.json that tells Node which module format it holds.
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

// Through package.json: newer TypeScript packages don't export bin/tsc.
const tsc = join(dirname(createRequire(import.meta.url).resolve("typescript/package.json")), "bin", "tsc");
const builds = [
  { dir: "dist/esm", module: "ESNext", moduleResolution: "Bundler", type: "module" },
  { dir: "dist/cjs", module: "CommonJS", moduleResolution: "Bundler", type: "commonjs" },
];

rmSync("dist", { recursive: true, force: true });
for (const build of builds) {
  execFileSync(
    process.execPath,
    [tsc, "-p", "tsconfig.build.json", "--outDir", build.dir, "--module", build.module, "--moduleResolution", build.moduleResolution],
    { stdio: "inherit" },
  );
  mkdirSync(build.dir, { recursive: true });
  writeFileSync(`${build.dir}/package.json`, `${JSON.stringify({ type: build.type }, null, 2)}\n`);
}
