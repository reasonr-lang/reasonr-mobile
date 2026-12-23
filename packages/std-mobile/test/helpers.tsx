// The props a primitive gets from the runtime: rr labels from the phone's
// host, a screen around it for the ones that read the screen's types.
import type { ReactNode } from "react";
import { mobileHost, ScreenContext, type RR, type ScreenEnv } from "@reasonr/mobile";

export function rr(place: string): RR {
  const l = (s: string, v?: unknown) => mobileHost.label(s, v as never);
  return {
    root: l("place:" + place),
    submit: l("submit:" + place),
    open: l("open:" + place),
    more: l("more:" + place),
    input: (f) => l("input:" + place + "." + f),
    result: (v) => l("result:" + place, v),
    item: (row) => l("item:" + place + ":" + String((row as { id?: string }).id ?? "")),
    holds: (items) => mobileHost.holds!(items.flatMap((it) => it.labels ?? [])),
    calls: (param, row, values) => mobileHost.calls!("call:" + place + "." + param + (row === undefined ? "" : ":" + String((row as { id?: string }).id ?? "")), values as never),
  };
}

export const env = {
  view: { types: { Status: { values: ["open", "done"], labels: { open: "Open", done: "Done" } } } },
  manifest: { app: "T", lang: "en" },
} as unknown as ScreenEnv;

export function Screen({ children }: { children: ReactNode }) {
  return <ScreenContext.Provider value={env}>{children}</ScreenContext.Provider>;
}
