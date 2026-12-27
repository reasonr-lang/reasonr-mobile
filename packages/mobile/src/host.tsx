// The phone's host of the screens (compiler plan 0044): a label is the
// element's testID and its accessibility label (Appium finds an element by
// either, on Android and on iOS), a value a check reads its accessibility
// value; a box is a View, a link a pressable text, the automatic UI plain
// React Native.
import type { ReactNode } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { setHost, useLabel, type Attrs, type Host, type Item, type Node, type RR, type Value } from "@reasonr/core";
import { recordHolder, recordValue } from "./bridge";
import { Hint } from "./hints";
import { tokens } from "./theme";

/** The value attribute of a label: what a check of the driver reads. */
export const valueAttr = "rrValue";

function label(rr: string, value?: Value): Attrs {
  const a: Attrs = { testID: rr, accessibilityLabel: rr };
  if (value !== undefined) {
    a[valueAttr] = JSON.stringify(value);
    recordValue(rr, a[valueAttr]);
  }
  return a;
}

/** labelProps are a label's attributes as React Native's props. */
export function labelProps(a?: Attrs) {
  if (!a) return {};
  const out: Record<string, unknown> = { testID: a.testID, accessibilityLabel: a.accessibilityLabel };
  if (a[valueAttr] !== undefined) out.accessibilityValue = { text: a[valueAttr] };
  // A node's @hint (compiler plan 0059): the screen reader says it.
  if (a["data-rr-hint"] !== undefined) out.accessibilityHint = a["data-rr-hint"];
  return out;
}

function Box({ attrs, children }: { attrs?: Attrs; children?: ReactNode }) {
  return <View {...labelProps(attrs)}>{children}</View>;
}

function Link({ attrs, go, children }: { href: string; attrs: Attrs; go(): void; children?: ReactNode }) {
  return (
    <Pressable {...labelProps(attrs)} accessibilityRole="link" onPress={go} style={{ paddingVertical: 10 }}>
      <Text style={{ color: tokens.accent, fontSize: 16 }}>{children}</Text>
    </Pressable>
  );
}

/** The automatic UI: a primitive without an implementation (RFC §22.1). */
export function Auto(props: Record<string, any>) {
  const n = props.node as Node | undefined;
  const show = useLabel();
  const rr = props.rr as RR | undefined;
  if (n?.kind === "field" && n.input) {
    return (
      <View style={{ marginVertical: 6 }}>
        <Text style={{ color: tokens.muted }}>{props.caption}</Text>
        <TextInput {...labelProps(rr?.root)} value={props.value === undefined || props.value === null ? "" : String(props.value)}
          onChangeText={(t) => props.onChange?.(t)} style={{ borderWidth: 1, borderColor: tokens.line, borderRadius: 8, padding: 10 }} />
      </View>
    );
  }
  if (n?.kind === "field") return <Text {...labelProps(rr?.root)}>{show(n.fieldType, props.value)}</Text>;
  if (props.submit) {
    return (
      <View {...labelProps(rr?.root)}>
        {(props.children as Item[] | undefined)?.map((it) => <View key={it.key}>{it.node}</View>)}
        <Pressable {...labelProps(rr?.submit)} accessibilityRole="button" disabled={props.busy} onPress={() => void props.submit()}
          style={{ backgroundColor: tokens.accent, borderRadius: 8, padding: 12, marginTop: 8 }}>
          <Text style={{ color: "#fff", textAlign: "center" }}>{props.caption}</Text>
        </Pressable>
      </View>
    );
  }
  if (props.go) return <Link href="" attrs={rr?.root ?? {}} go={props.go}>{props.caption}</Link>;
  return (
    <View {...labelProps(rr?.root)}>
      {props.data !== undefined && <Text selectable>{JSON.stringify(props.data, null, 2)}</Text>}
      {Object.entries(props)
        .filter(([, v]) => Array.isArray(v) && v.length > 0 && (v[0] as Item).node !== undefined)
        .map(([k, v]) => <View key={k}>{(v as Item[]).map((it) => <View key={it.key}>{it.node}</View>)}</View>)}
    </View>
  );
}

/** SaveFile gives the user a downloaded file: the app's share sheet. */
export type SaveFile = (file: Blob, name: string) => Promise<void>;

let saveFile: SaveFile | null = null;

/** setSaveFile gives the downloads of reports (plan 0047) the phone's files: an app sets it (expo-sharing). */
export function setSaveFile(s: SaveFile | null) {
  saveFile = s;
}

/** The phone's host; the runtime sets it as the default on import. */
/**
 * holds labels a control that hides others (compiler plan 0067): its
 * testID names it, and the bridge tells the driver what it holds.
 */
function holds(labels: string[]): Attrs {
  let h = 0;
  for (const c of labels.join(" ")) h = (h * 31 + c.charCodeAt(0)) | 0;
  const id = "holds:" + (h >>> 0).toString(36);
  recordHolder(id, labels);
  return { testID: id, accessibilityLabel: id };
}

/** calls labels a control that calls a primitive's command: the values it passes in its testID. */
function calls(rr: string, values?: Record<string, Value>): Attrs {
  const id = values ? rr + "|" + JSON.stringify(values) : rr;
  return { testID: id, accessibilityLabel: id };
}

export const mobileHost: Host = {
  label,
  inputLabel: (rr) => label(rr),
  holds,
  calls,
  Box,
  Link,
  Auto,
  Hint,
  save: (file, name) => {
    if (!saveFile) return Promise.reject(new Error("this app saves no files"));
    return saveFile(file, name);
  },
};

// A read-only input (compiler plan 0068): it takes no touches. Assigned:
// the core before that release has no such field.
Object.assign(mobileHost, {
  ReadOnly: ({ children }: { children?: ReactNode }) => (
    <View pointerEvents="none" style={{ opacity: 0.6 }}>
      {children}
    </View>
  ),
});

setHost(mobileHost);
