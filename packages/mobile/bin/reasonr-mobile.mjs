#!/usr/bin/env node
// reasonr-mobile is the build tool of a platform's mobile interface
// (compiler plan 0044): what reasonr-ui does for the web.
//
//   reasonr-mobile manifest [--catalog dir] [-o reasonr-mobile.json]
//       the primitives the build implements: the standard catalog's
//       (@reasonr/std-mobile), the platform's own (catalog/*.tsx),
//       the apps' own (catalogs/<App>/*.tsx); the engine's check reads it
//       (ingress.ui.mobile)
//   reasonr-mobile types --model dir [--out types]
//       the interfaces of the primitives from the model (reasonr build --ui-types)
//   reasonr-mobile dev --app App [--engine url]
//       the app on the Android emulator against an engine (Expo)
//   reasonr-mobile test
//       the primitives' tests (jest)
//   reasonr-mobile build [--platform android|ios] [-o file]
//       the app's build for the emulator (build/app.apk) or the simulator
//       (build/app.app), its JavaScript inside: what reasonrd test --driver
//       mobile --app installs (Expo's prebuild, then Gradle or xcodebuild)
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, join, resolve } from "node:path";

const [cmd, ...args] = process.argv.slice(2);
const flag = (name, def) => {
  const i = args.indexOf(name);
  return i >= 0 && i + 1 < args.length ? args[i + 1] : def;
};
const require = createRequire(join(process.cwd(), "package.json"));

// primitivesIn lists a catalog's primitives: <Primitive>.tsx, and a bounded
// context's own in its folder, <Context>/<Primitive>.tsx (Booking.RideMap).
function primitivesIn(dir, prefix = "") {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory() && /^[A-Z]/.test(e.name) && !prefix) out.push(...primitivesIn(join(dir, e.name), e.name + "."));
    else if (/^[A-Z].*\.tsx$/.test(e.name) && !e.name.endsWith(".test.tsx")) out.push(prefix + basename(e.name, ".tsx"));
  }
  return out.sort();
}

function run(command, cmdArgs, env = {}) {
  process.exit(step(command, cmdArgs, env));
}

function step(command, cmdArgs, env = {}, cwd = undefined) {
  const r = spawnSync(command, cmdArgs, { stdio: "inherit", cwd, env: { ...process.env, ...env } });
  return r.status ?? 1;
}

// localHTTP lets the Android build reach the machine without TLS — the
// engine of reasonrd dev and test, the mobile driver's bridge — and nothing
// else: a network security config for localhost (adb reverse) and the
// emulator's address of the machine.
function localHTTP() {
  const res = "android/app/src/main/res/xml";
  mkdirSync(res, { recursive: true });
  writeFileSync(join(res, "reasonr_network.xml"), `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <domain-config cleartextTrafficPermitted="true">
    <domain includeSubdomains="false">localhost</domain>
    <domain includeSubdomains="false">127.0.0.1</domain>
    <domain includeSubdomains="false">10.0.2.2</domain>
  </domain-config>
</network-security-config>
`);
  const manifest = "android/app/src/main/AndroidManifest.xml";
  const m = readFileSync(manifest, "utf8");
  if (!m.includes("android:networkSecurityConfig")) {
    writeFileSync(manifest, m.replace("<application ", '<application android:networkSecurityConfig="@xml/reasonr_network" '));
  }
}

function build(platform, out) {
  if (platform !== "android" && platform !== "ios") {
    console.error("reasonr-mobile build: --platform android or ios");
    process.exit(2);
  }
  if (!existsSync(platform)) {
    // Prebuild rewrites the project's scripts for its own commands: the
    // project's package.json stays the project's.
    const pkg = readFileSync("package.json", "utf8");
    const code = step("npx", ["expo", "prebuild", "--platform", platform, "--no-install"], { CI: "1" });
    writeFileSync("package.json", pkg);
    if (code !== 0) process.exit(1);
  }
  mkdirSync(resolve(out, ".."), { recursive: true });
  if (platform === "android") {
    localHTTP();
    // The JavaScript bundled again each time: Gradle takes its bundle for
    // up to date when only node_modules changed (a new @reasonr/mobile),
    // and the app would keep the runtime of an earlier build.
    rmSync(join("android", "app", "build", "generated"), { recursive: true, force: true });
    if (step("./gradlew", ["assembleRelease", "-q"], {}, "android") !== 0) process.exit(1);
    cpSync("android/app/build/outputs/apk/release/app-release.apk", out);
  } else {
    const workspace = readdirSync("ios").find((f) => f.endsWith(".xcworkspace"));
    if (!workspace) {
      if (step("pod", ["install"], {}, "ios") !== 0) process.exit(1);
    }
    const ws = readdirSync("ios").find((f) => f.endsWith(".xcworkspace"));
    const scheme = basename(ws, ".xcworkspace");
    const derived = resolve("build", "ios-derived");
    if (step("xcodebuild", ["-workspace", join("ios", ws), "-scheme", scheme, "-configuration", "Release", "-sdk", "iphonesimulator",
      "-derivedDataPath", derived, "-quiet", "build"]) !== 0) process.exit(1);
    const products = join(derived, "Build", "Products", "Release-iphonesimulator");
    const app = readdirSync(products).find((f) => f.endsWith(".app"));
    rmSync(out, { recursive: true, force: true });
    cpSync(join(products, app), out, { recursive: true });
  }
  console.log(out);
}

switch (cmd) {
  case "manifest": {
    const std = JSON.parse(readFileSync(require.resolve("@reasonr/std-mobile/primitives.json"), "utf8")).std;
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
  case "build": {
    const platform = flag("--platform", "android");
    build(platform, resolve(flag("-o", join("build", platform === "ios" ? "app.app" : "app.apk"))));
    break;
  }
  default:
    console.error("reasonr-mobile: manifest, types, dev, test or build");
    process.exit(2);
}
