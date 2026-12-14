// A lesson on the phone (compiler plan 0045, T5): a deep link
// <scheme>://test/lesson?board=<checklist>&engine=<address> puts the app
// in the lesson mode of the manual driver (reasonrd test --driver manual
// --lessons). The panel over the app shows the lesson's current step —
// its text, or in an exam only that it is the trainee's turn — and the app
// signs in as the step's caller on its screen; the trainee does the step in
// the app, and the checklist sees it done.
import { useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import type { Session } from "@tycheg/reasonr-core";
import { App, type AppProps } from "./App";
import { tokens } from "./theme";

interface BoardStep {
  n: number;
  kind: string;
  hint?: string;
  who?: string;
  auth?: string;
  status: string;
  system?: boolean;
  places?: { app: string; screen?: string }[];
}

interface Board {
  version: number;
  exam?: boolean;
  current?: string;
  phase?: string;
  steps: BoardStep[];
  waiting?: number;
  tests: { name: string; lesson?: string }[];
}

/** lessonLink is the lesson mode's checklist and engine in a deep link, or null. */
export function lessonLink(url: string | null | undefined): { board: string; engine: string } | null {
  const m = url?.match(/^[a-z][a-z0-9+.-]*:\/\/test\/lesson\/?\?(.*)$/i);
  if (!m) return null;
  const q = new URLSearchParams(m[1]);
  const board = q.get("board");
  return board ? { board, engine: q.get("engine") ?? "" } : null;
}

/** me is the actor's id in a test sign-in: actor=Type:id. */
function me(auth: string): string | undefined {
  return auth.match(/actor=[^:,\s]+:([^,\s]+)/)?.[1];
}

/** LessonMode is the app with the lesson's panel over it. */
export function LessonMode({ board, engine, ...props }: AppProps & { board: string; engine: string }) {
  const [st, setSt] = useState<Board | null>(null);
  useEffect(() => {
    let stopped = false;
    const poll = async () => {
      while (!stopped) {
        try {
          const r = await fetch(board.replace(/\/$/, "") + "/_manual/state");
          if (r.ok) setSt((await r.json()) as Board);
        } catch {
          // the checklist is away: the panel says so below
        }
        await new Promise((d) => setTimeout(d, 1000));
      }
    };
    void poll();
    return () => {
      stopped = true;
    };
  }, [board]);
  const current = st?.steps.find((s) => s.n === st.waiting) ?? st?.steps.find((s) => s.status !== "done" && s.auth && !s.system);
  // Once the steps are done the app stays as the last one left it.
  const last = useRef<BoardStep | undefined>(undefined);
  if (current?.auth) last.current = current;
  const step = current ?? (st?.current ? last.current : undefined);
  const lesson = st?.tests.find((t) => t.name === st.current)?.lesson ?? st?.current ?? "";
  const place = step?.places?.find((p) => p.app === props.app) ?? step?.places?.[0];
  const session: Session | null = step?.auth ? { authorization: step.auth, label: step.who ?? "", me: me(step.auth) } : null;
  const done = st?.steps.filter((s) => s.status === "done").length ?? 0;
  const text = !st ? "Looking for the lesson…"
    : !st.current ? "Choose a lesson in the checklist."
    : !current ? "The lesson's steps are done: the checklist checks them."
    : st.exam ? "Step " + current.n + ": your turn in the app."
    : current.hint || "Step " + current.n + ".";
  return (
    <View style={{ flex: 1 }}>
      <App key={(session?.authorization ?? "") + (place?.screen ?? "")} {...props} base={engine || props.base}
        app={place?.app ?? props.app} session={session} start={place?.screen ? { screen: place.screen, params: {} } : undefined} />
      <View testID="lesson:panel" accessibilityLabel="lesson:panel"
        style={{ position: "absolute", left: 8, right: 8, top: 40, backgroundColor: tokens.text, borderRadius: 12, padding: 12, opacity: 0.95 }}>
        <Text style={{ color: "#fff", fontWeight: "600" }}>{lesson}{st?.exam ? " · exam" : ""}{st?.steps.length ? ` · ${done}/${st.steps.length}` : ""}</Text>
        <Text testID="lesson:hint" accessibilityLabel="lesson:hint" style={{ color: "#fff", marginTop: 4 }}>{text}</Text>
      </View>
    </View>
  );
}
