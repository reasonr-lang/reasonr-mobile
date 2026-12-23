// The test bridge (compiler plan 0044, M2): what the mobile driver cannot
// do through Appium alone. The web driver reaches the core's test hooks
// (globalThis.__reasonr) and the app API's answers in the browser; on a
// phone the app reaches the driver instead. A deep link in the engine's
// test mode, <scheme>://test?bridge=<driver's address>, starts it: the app
// asks the driver for commands (a long poll) and posts what it sees — the
// app API's answers, the exceptions it did not catch.
//
// A command's ops:
//   reset — a new generation, the app as it starts (a page of the driver
//     begins);
//   open {base, app, path, session} — a fresh app: the session signed in,
//     /ui/<app>/<screen>?<params> or the app's menu (/ui/<app>);
//   ids, target, zone, hasInput, setInput, receipts, value — the core's hooks.
// Each open is a generation: an answer to a request of an earlier one is
// not the new page's.
import { commandDone, type Session, type Value } from "@reasonr/core";
import { showHints } from "./hints";
import { forgetTours } from "./tours";

/** A page the driver opened: the app's props. */
export interface TestPage {
  gen: number;
  base: string;
  app: string;
  session: Session;
  start?: { screen: string; params: Record<string, Value>; after?: string };
}

interface Command {
  id: number;
  op: string;
  args: Record<string, unknown>;
}

interface Hooks {
  inputs: Record<string, (v: unknown) => void>;
  receipts?: { kind: string; name: string }[];
  values?: Record<string, string>;
  /** The holders on the screen by their labels (compiler plan 0067): what each holds. */
  holders?: Record<string, string[]>;
  ids?: string[];
  target?: unknown;
  /** The zone of the user a test plays: the app sends it as the device's. */
  zone?: string;
  /** A test drives the app: the device's own actions wait (drivenByTest). */
  driven?: boolean;
  /** The driver plays the tours (--tours): they start by themselves (toursStartThemselves). */
  tours?: boolean;
}

function hooks(): Hooks {
  const w = globalThis as unknown as { __reasonr?: Hooks };
  return (w.__reasonr ??= { inputs: {} });
}

/** testLink is the bridge's address in a deep link, or "". */
export function testLink(url: string | null | undefined): string {
  const m = url?.match(/^[a-z][a-z0-9+.-]*:\/\/test\/?\?(.*)$/i);
  if (!m) return "";
  return new URLSearchParams(m[1]).get("bridge") ?? "";
}

/** parsePath is a page's start from /ui/<app>/<screen>?<params>. */
export function parsePath(path: string): { app: string; start?: TestPage["start"] } {
  const [p, q = ""] = path.split("?");
  const parts = p.replace(/^\/ui\/?/, "").split("/").filter(Boolean).map(decodeURIComponent);
  if (parts.length < 2) return { app: parts[0] ?? "" };
  const params: Record<string, Value> = {};
  let after: string | undefined;
  new URLSearchParams(q).forEach((v, k) => {
    if (k === "_after") {
      after = v;
      return;
    }
    try {
      params[k] = JSON.parse(v) as Value;
    } catch {
      params[k] = v;
    }
  });
  return { app: parts[0], start: { screen: parts[1], params, after } };
}

/**
 * startBridge runs the bridge to the driver at url: open shows a page
 * through show. It returns the function that stops it.
 */
export function startBridge(url: string, show: (p: TestPage | null) => void): () => void {
  const post = globalThis.fetch.bind(globalThis);
  let gen = 0;
  let stopped = false;
  const send = (path: string, body: unknown) =>
    post(url + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => {});

  // The app API's answers, each with the generation that asked.
  const fetch0 = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const asked = gen;
    const resp = await fetch0(input, init);
    const target = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (!target.startsWith(url)) {
      resp.clone().text().then((body) => send("/event", { kind: "response", gen: asked, method: (init?.method ?? "GET").toUpperCase(), url: target, status: resp.status, body }), () => {});
    }
    return resp;
  }) as typeof fetch;

  // The exceptions the app did not catch fail the step, as a page's do.
  const eu = (globalThis as unknown as { ErrorUtils?: { getGlobalHandler(): (e: Error, fatal?: boolean) => void; setGlobalHandler(h: (e: Error, fatal?: boolean) => void): void } }).ErrorUtils;
  const handler = eu?.getGlobalHandler();
  eu?.setGlobalHandler((e, fatal) => {
    void send("/event", { kind: "thrown", gen, message: String(e?.message ?? e) });
    if (fatal) handler?.(e, fatal);
  });

  const run = (c: Command): unknown => {
    const h = hooks();
    const a = c.args;
    switch (c.op) {
      case "reset":
        gen++;
        forgetTours();
        showHints(false);
        (globalThis as unknown as { __reasonr?: Hooks }).__reasonr = { inputs: {}, values: {}, driven: true };
        show(null);
        return gen;
      case "open": {
        gen++;
        // The screen keeps the zone of the test's user, set before it opens.
        (globalThis as unknown as { __reasonr?: Hooks }).__reasonr = { inputs: {}, values: {}, driven: true, zone: h.zone, tours: h.tours };
        const { app, start } = parsePath(String(a.path));
        show({ gen, base: String(a.base), app, session: a.session as Session, start });
        return gen;
      }
      case "ids":
        h.ids = a.ids as string[];
        return null;
      case "target":
        h.target = a.target;
        return null;
      case "zone":
        h.zone = String(a.zone);
        return null;
      case "tours":
        h.tours = a.on === true;
        return null;
      case "command":
        // A tour's step whose inputs a person fills: its command taken as run (compiler plan 0059).
        commandDone({ app: String(a.app), screen: String(a.screen), node: Number(a.node) });
        return null;
      case "hasInput":
        return !!h.inputs[String(a.label)];
      case "setInput":
        h.inputs[String(a.label)](a.value);
        return null;
      case "receipts":
        return Array.isArray(h.receipts) ? h.receipts.map((r) => r.kind + ":" + r.name) : null;
      case "value":
        return h.values?.[String(a.label)] ?? "";
      case "holders": {
        // The holders of a label: the controls a UI test presses to reach it.
        const want = String(a.label);
        return Object.entries(h.holders ?? {}).filter(([, held]) => held.includes(want)).map(([id]) => id);
      }
      default:
        throw new Error("no op " + c.op);
    }
  };

  void (async () => {
    while (!stopped) {
      let c: Command | null = null;
      try {
        const resp = await post(url + "/next");
        if (resp.status === 200) c = (await resp.json()) as Command;
      } catch {
        await new Promise((r) => setTimeout(r, 500));
        continue;
      }
      if (!c) continue;
      try {
        await send("/done", { id: c.id, result: run(c) ?? null });
      } catch (e) {
        await send("/done", { id: c.id, error: String(e) });
      }
    }
  })();
  return () => {
    stopped = true;
    globalThis.fetch = fetch0;
    if (handler) eu?.setGlobalHandler(handler);
  };
}

/** recordHolder keeps what a holder holds where the bridge reads it (test mode only). */
export function recordHolder(id: string, labels: string[]): void {
  const h = (globalThis as unknown as { __reasonr?: Hooks }).__reasonr;
  if (!h) return;
  (h.holders ??= {})[id] = labels;
}

/** recordValue keeps a label's value where the bridge reads it (test mode only). */
export function recordValue(rr: string, json: string): void {
  const v = (globalThis as unknown as { __reasonr?: Hooks }).__reasonr?.values;
  if (v) v[rr] = json;
}
