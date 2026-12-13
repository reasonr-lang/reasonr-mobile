#!/usr/bin/env node
// reasonr-mobile is the build tool of a platform's mobile interface
// (compiler plan 0044): what reasonr-ui does for the web.
//
//   reasonr-mobile manifest [--catalog dir] [-o reasonr-mobile.json]
//       the primitives the build implements: the standard catalog's
//       (@tycheg/reasonr-std-mobile), the platform's own (catalog/*.tsx),
//       the apps' own (catalogs/<App>/*.tsx); the engine's check reads it
//       (ingress.ui.mobile)
//   reasonr-mobile types --model dir [--out types]
//       the interfaces of the primitives from the model (reasonr build --ui-types)
//   reasonr-mobile dev --app App [--engine url]
//       the app on the Android emulator against an engine (Expo)
//   reasonr-mobile test
//       the primitives' tests (jest)
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, join, resolve } from "node:path";

const [cmd, ...args] = process.argv.slice(2);
const flag = (name, def) => {
  const i = args.indexOf(name);
  return i >= 0 && i + 1 < args.length ? args[i + 1] : def;
};
const require = createRequire(join(process.cwd(), "package.json"));

function primitivesIn(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => /^[A-Z].*\.tsx$/.test(f) && !f.endsWith(".test.tsx"))
    .map((f) => basename(f, ".tsx"))
    .sort();
}

function run(command, cmdArgs, env = {}) {
  const r = spawnSync(command, cmdArgs, { stdio: "inherit", env: { ...process.env, ...env } });
  process.exit(r.status ?? 1);
}

switch (cmd) {
  case "manifest": {
    const std = JSON.parse(readFileSync(require.resolve("@tycheg/reasonr-std-mobile/primitives.json"), "utf8")).std;
    const out = { std, primitives: primitivesIn(resolve(flag("--catalog", "catalog"))), apps: {} };
    const apps = resolve("catalogs");
    if (existsSync(apps)) {
      for (const app of readdirSync(apps)) out.apps[app] = { primitives: primitivesIn(join(apps, app)) };
    }
    const file = flag("-o", "reasonr-mobile.json");
    writeFileSync(file, JSON.stringify(out, null, 2) + "\n");
    console.log(file);
    break;
  }
  case "types": {
    const model = flag("--model");
    if (!model) {
      console.error("reasonr-mobile types: --model dir (the model's sources)");
      process.exit(2);
    }
    // The same interfaces as the web's (decision M3 of plan 0044).
    run("reasonr", ["build", "--ui-types", "--ui-dir", flag("--out", "types"), model]);
    break;
  }
  case "dev": {
    const app = flag("--app");
    if (!app) {
      console.error("reasonr-mobile dev: --app App (the model's app)");
      process.exit(2);
    }
    run("npx", ["expo", "start", "--android"], { EXPO_PUBLIC_APP: app, EXPO_PUBLIC_ENGINE: flag("--engine", "http://10.0.2.2:8080") });
    break;
  }
  case "test":
    run("npx", ["jest", ...args]);
    break;
  default:
    console.error("reasonr-mobile: manifest, types, dev or test");
    process.exit(2);
}
