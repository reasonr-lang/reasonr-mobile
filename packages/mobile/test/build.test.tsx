// reasonr-mobile build keeps the project's package.json: Expo's prebuild
// rewrites its scripts for its own commands, and 0.8.1's acceptance stage
// found the runtime's app changed by its build.
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";

const bin = resolve(__dirname, "..", "bin", "reasonr-mobile.mjs");

test("build keeps the project's package.json", () => {
  const dir = mkdtempSync(join(tmpdir(), "reasonr-mobile-build-"));
  const pkg = JSON.stringify({ name: "app", private: true, scripts: { android: "expo start --android" } }, null, 2) + "\n";
  writeFileSync(join(dir, "package.json"), pkg);
  // A stand-in npx: prebuild rewrites the scripts, as Expo's does, and fails.
  const npx = join(dir, "npx");
  writeFileSync(npx, `#!/bin/sh\necho '{"name":"app","scripts":{"android":"expo run:android"}}' > package.json\nexit 1\n`);
  chmodSync(npx, 0o755);
  const r = spawnSync(process.execPath, [bin, "build", "--platform", "android"], {
    cwd: dir,
    env: { ...process.env, PATH: dir + ":" + process.env.PATH },
    encoding: "utf8",
  });
  expect(r.status).toBe(1);
  expect(readFileSync(join(dir, "package.json"), "utf8")).toBe(pkg);
});
