// The help mode on the phone (compiler plan 0059, R5): the help menu's
// "Show hints" marks every node with a @hint by a "?" beside it; a tap
// shows the hint under the node. The screen reader says a node's hint
// always (its accessibility hint).
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { tokens } from "./theme";

let shown = false;
let marked = 0;
const watchers = new Set<() => void>();
const changed = () => watchers.forEach((w) => w());
const subscribe = (w: () => void) => {
  watchers.add(w);
  return () => void watchers.delete(w);
};

/** showHints turns the help mode on or off. */
export function showHints(on: boolean): void {
  shown = on;
  changed();
}

/** useHints is the help mode, and whether the screen has a node with a hint. */
export function useHints(): { shown: boolean; any: boolean } {
  const s = useSyncExternalStore(subscribe, () => shown);
  const n = useSyncExternalStore(subscribe, () => marked);
  return { shown: s, any: n > 0 };
}

/** Hint holds a node with a hint: the host's Hint. */
export function Hint({ hint, children }: { hint: string; children?: ReactNode }) {
  const { shown: on } = useHints();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    marked++;
    changed();
    return () => {
      marked--;
      changed();
    };
  }, []);
  if (!on) return <>{children}</>;
  return (
    <View>
      {children}
      <Pressable testID="hint" accessibilityLabel="hint" accessibilityHint={hint} accessibilityRole="button" onPress={() => setOpen(!open)}
        style={{ position: "absolute", right: 0, top: 0, width: 22, height: 22, borderRadius: 11, backgroundColor: tokens.accent,
          alignItems: "center", justifyContent: "center" }}>
        <Text style={{ color: "#fff", fontWeight: "700", fontSize: 13 }}>?</Text>
      </Pressable>
      {open ? <Text testID="hint:text" accessibilityLabel="hint:text" style={{ color: tokens.muted, marginTop: 4 }}>{hint}</Text> : null}
    </View>
  );
}
