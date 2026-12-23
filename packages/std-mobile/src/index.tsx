// @reasonr/std-mobile is the standard catalog on React Native
// (compiler plan 0044, M3): each primitive takes the same properties as the
// web's (the interfaces of reasonr build --ui-types) and puts its rr labels
// on its elements with labelProps. A standard primitive it lacks shows as
// the runtime's automatic UI; the platform's check lists it (implemented).
import { useState, type ReactNode } from "react";
import { Modal, Pressable, ScrollView, Switch, Text, TextInput as RNTextInput, View } from "react-native";
import { drivenByTest, labelProps, tokens, useLabel, useScreen, useT, type Item, type Page, type Registry, type RowItem, type SectionFrame } from "@reasonr/mobile";
import { analytics } from "./analytics";
import { more } from "./more";

export { left, setPickFile, setPushToken, type GetPushToken, type PickFile } from "./more";

type Any = Record<string, any>;

function rowsOf(data: unknown): Any[] {
  if (Array.isArray(data)) return data as Any[];
  return ((data as Page<Any> | undefined)?.items ?? []) as Any[];
}

function Caption({ children }: { children?: ReactNode }) {
  return children ? <Text style={{ fontSize: 13, color: tokens.muted, marginBottom: 2 }}>{children}</Text> : null;
}

function ButtonView({ rr, caption, onPress, primary, danger, busy }: Any) {
  return (
    <Pressable {...labelProps(rr)} accessibilityRole="button" disabled={busy} onPress={onPress}
      style={{ backgroundColor: primary ? (danger ? tokens.danger : tokens.accent) : tokens.card, borderWidth: primary ? 0 : 1,
        borderColor: danger ? tokens.danger : tokens.line, borderRadius: 8, paddingVertical: 10, paddingHorizontal: 14, opacity: busy ? 0.6 : 1 }}>
      <Text style={{ color: primary ? "#fff" : danger ? tokens.danger : tokens.text, textAlign: "center" }}>{caption}</Text>
    </Pressable>
  );
}

function Errors({ errors, names }: { errors?: string[]; names?: string[] }) {
  if (!errors?.length) return null;
  return (
    <View style={{ marginVertical: 6 }}>
      {errors.map((e, i) => (
        <Text key={i} {...labelProps(names?.[i] ? { testID: "error:" + names[i], accessibilityLabel: "error:" + names[i] } : undefined)}
          style={{ color: tokens.danger }}>{e}</Text>
      ))}
    </View>
  );
}

function QueryErrors({ errors }: { errors?: { name: string; text?: string }[] }) {
  return <Errors errors={errors?.map((e) => e.text ?? e.name)} names={errors?.map((e) => e.name)} />;
}

// ---------------------------------------------------------------------------
// Navigation and layout

function Menu({ children }: { children?: Item[] }) {
  return <View style={{ gap: 4 }}>{(children ?? []).map((it) => <View key={it.key}>{it.node}</View>)}</View>;
}

// boxed is a layout container's elements: a form's inputs among them by
// their labels (a form's sections, a wizard's steps).
function boxed(list?: Item[]) {
  return ((list ?? []) as Item[]).map((it) => <View key={it.key}>{it.inputId ? <Caption>{it.label}</Caption> : null}{it.node}</View>);
}

function Stack(p: Any) {
  return <View {...labelProps(p.rr?.root)} style={{ gap: 8 }}>{boxed(p.children)}</View>;
}

function Row(p: Any) {
  return (
    <View {...labelProps(p.rr?.root)} style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {boxed(p.children)}
    </View>
  );
}

function Section(p: Any) {
  return (
    <View {...labelProps(p.rr?.root)} style={{ gap: 8, marginVertical: 6 }}>
      {p.caption ? <Text style={{ fontSize: 16, fontWeight: "600" }}>{p.caption}</Text> : null}
      {boxed(p.children)}
    </View>
  );
}

/**
 * More: the secondary actions behind "⋯" (compiler plan 0067). The list
 * stays mounted once rendered, so a dialog an action opens is not lost;
 * the button holds the actions' labels.
 */
function More(p: Any) {
  const [open, setOpen] = useState(false);
  const t = useT();
  const list = (p.children ?? []) as Item[];
  if (!list.length) return null;
  return (
    <View>
      <Pressable {...labelProps(p.rr?.holds?.(list))} accessibilityRole="button" accessibilityHint={t("moreActions")} onPress={() => setOpen(!open)}
        style={{ borderWidth: 1, borderColor: tokens.line, borderRadius: 8, paddingVertical: 8, paddingHorizontal: 14, alignSelf: "flex-start" }}>
        <Text style={{ color: tokens.text, fontSize: 18 }}>⋯</Text>
      </Pressable>
      <View style={open ? { gap: 6, marginTop: 6 } : { display: "none" }}>{list.map((it) => <View key={it.key}>{it.node}</View>)}</View>
    </View>
  );
}

/**
 * SectionTabs: a section's frame on a phone (compiler plan 0066) — its
 * title, its members as a row of links that scrolls, then the member.
 */
function SectionTabs(p: Any) {
  const section = p.section as SectionFrame;
  return (
    <View {...labelProps(p.rr?.root)} style={{ gap: 10 }}>
      {section.title ? <Text style={{ fontSize: 20, fontWeight: "600" }}>{section.title}</Text> : null}
      {section.members.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {section.members.map((m) => (
            <Pressable key={m.screen} {...labelProps(m.rr)} accessibilityRole="link" accessibilityState={{ selected: m.current }} onPress={m.go}
              style={{ paddingVertical: 8, paddingHorizontal: 12, borderRadius: 16, backgroundColor: m.current ? tokens.accent : tokens.card }}>
              <Text style={{ color: m.current ? "#fff" : tokens.text }}>{m.title}</Text>
            </Pressable>
          ))}
        </ScrollView>
      )}
      {((p.children ?? []) as Item[]).map((it) => <View key={it.key}>{it.node}</View>)}
    </View>
  );
}

function Link(p: Any) {
  return (
    <Pressable {...labelProps(p.rr?.root)} accessibilityRole="link" onPress={p.go} style={{ paddingVertical: 10 }}>
      <Text style={{ color: tokens.accent, fontSize: 16 }}>{p.caption}</Text>
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
// Data

/** Table on a phone is a list of rows: each row its columns, label: value. */
function Table(p: Any) {
  const rows = rowsOf(p.data);
  const t = useT();
  const columns = (p.columns ?? []) as RowItem<Any>[];
  return (
    <View {...labelProps(p.rr.root)} style={{ gap: 8 }}>
      {((p.filters ?? []) as Item[]).map((f) => <View key={f.key}><Caption>{f.label}</Caption>{f.node}</View>)}
      <QueryErrors errors={p.errors} />
      {rows.length === 0 && !p.loading && !p.errors?.length && <Text style={{ color: tokens.muted }}>{t("nothingYet")}</Text>}
      {rows.map((row, i) => (
        <Pressable key={i} {...labelProps(p.rr.item(row))} onPress={() => p.onOpen?.(row)} disabled={!p.onOpen}
          style={{ backgroundColor: tokens.card, borderRadius: 8, padding: 12, gap: 4 }}>
          {columns.map((c) => (
            <View key={c.key} style={{ flexDirection: "row", gap: 8 }}>
              {c.label ? <Text style={{ color: tokens.muted, minWidth: 96 }}>{c.label}</Text> : null}
              <View style={{ flex: 1 }}>{c.render(row, i)}</View>
            </View>
          ))}
          {((p.rowActions ?? []) as RowItem<Any>[]).length > 0 && (
            <View style={{ flexDirection: "row", gap: 8, marginTop: 6 }}>{(p.rowActions as RowItem<Any>[]).map((a) => <View key={a.key}>{a.render(row, i)}</View>)}</View>
          )}
        </Pressable>
      ))}
      {p.hasMore && <ButtonView rr={p.rr.more} caption={t("more")} onPress={p.loadMore} />}
    </View>
  );
}

function List(p: Any) {
  const rows = rowsOf(p.data);
  const t = useT();
  return (
    <View {...labelProps(p.rr.root)} style={{ gap: 6 }}>
      {p.caption ? <Text style={{ fontSize: 16, fontWeight: "600" }}>{p.caption}</Text> : null}
      <QueryErrors errors={p.errors} />
      {rows.map((row, i) => (
        <Pressable key={i} {...labelProps(p.rr.item(row))} onPress={() => p.onOpen?.(row)} disabled={!p.onOpen}
          style={{ backgroundColor: tokens.card, borderRadius: 8, padding: 12, flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {((p.children ?? []) as RowItem<Any>[]).map((c) => <View key={c.key}>{c.render(row, i)}</View>)}
          {((p.rowActions ?? []) as RowItem<Any>[]).length > 0 && (
            <View style={{ flexDirection: "row", gap: 8, width: "100%" }}>{(p.rowActions as RowItem<Any>[]).map((a) => <View key={a.key}>{a.render(row, i)}</View>)}</View>
          )}
        </Pressable>
      ))}
      {p.hasMore && <ButtonView rr={p.rr.more} caption={t("more")} onPress={p.loadMore} />}
    </View>
  );
}

function Card(p: Any) {
  const fields = (p.children ?? []) as Item[];
  return (
    <View {...labelProps(p.rr.root)} style={{ backgroundColor: tokens.card, borderRadius: 10, padding: 14, gap: 8 }}>
      {p.caption ? <Text style={{ fontSize: 16, fontWeight: "600" }}>{p.caption}</Text> : null}
      {p.errors?.length ? <QueryErrors errors={p.errors} /> : fields.map((f) => (
        <View key={f.key}><Caption>{f.label}</Caption>{f.node}</View>
      ))}
      {((p.actions ?? []) as Item[]).length > 0 && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 4 }}>{(p.actions as Item[]).map((a) => <View key={a.key}>{a.node}</View>)}</View>
      )}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Displaying fields

function TextView({ value, type, rr }: Any) {
  const label = useLabel();
  return <Text {...labelProps(rr.root)} style={{ fontSize: 16, color: tokens.text }}>{label(type, value)}</Text>;
}

function Tag({ value, type, rr }: Any) {
  const label = useLabel();
  if (value === null || value === undefined) return null;
  return (
    <Text {...labelProps(rr.root)} style={{ alignSelf: "flex-start", backgroundColor: tokens.background, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2 }}>
      {label(type, value)}
    </Text>
  );
}

function DateTime({ value, rr }: Any) {
  const label = useLabel();
  return <Text {...labelProps(rr.root)}>{label("timestamp", value)}</Text>;
}

function Items({ value, type, rr }: Any) {
  const label = useLabel();
  const elem = String(type ?? "").replace(/^(list|set)<(.*)>\??$/, "$2");
  return (
    <View {...labelProps(rr.root)} style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
      {((value ?? []) as unknown[]).map((v, i) => <Text key={i} style={{ backgroundColor: tokens.background, borderRadius: 6, paddingHorizontal: 8 }}>{label(elem, v)}</Text>)}
    </View>
  );
}

function Fields({ children, rr }: Any) {
  return (
    <View {...labelProps(rr.root)} style={{ gap: 6 }}>
      {((children ?? []) as Item[]).map((f) => <View key={f.key}><Caption>{f.label}</Caption>{f.node}</View>)}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Commands

function Fieldset({ children }: { children?: Item[] }) {
  return <View style={{ gap: 10 }}>{(children ?? []).map((f) => <View key={f.key}>{f.field || f.inputId ? <Caption>{f.label}</Caption> : null}{f.node}</View>)}</View>;
}

function Form(p: Any) {
  if (p.steps) return <StepForm {...p} />;
  return (
    <View {...labelProps(p.rr.root)} style={{ gap: 10 }}>
      <Fieldset>{p.children}</Fieldset>
      <Errors errors={p.errors} names={p.errorNames} />
      <ButtonView rr={p.rr.submit} primary caption={p.caption || "Submit"} busy={p.busy} onPress={() => void p.submit()} />
    </View>
  );
}

/** A wizard (Form with steps): each element a step, Back and Next, the last one submits; the values stay the form's. */
function StepForm(p: Any) {
  const t = useT();
  const list = (p.children ?? []) as Item[];
  const [current, setCurrent] = useState(0);
  const at = Math.min(current, Math.max(list.length - 1, 0));
  const last = at >= list.length - 1;
  return (
    <View {...labelProps(p.rr.root)} style={{ gap: 10 }}>
      <Caption>{`${at + 1} / ${list.length}${list[at]?.label ? " · " + list[at].label : ""}`}</Caption>
      <Fieldset>{list.slice(at, at + 1)}</Fieldset>
      <Errors errors={p.errors} names={p.errorNames} />
      <View style={{ flexDirection: "row", gap: 8 }}>
        {at > 0 && <ButtonView rr={{ testID: "back" }} caption={t("back")} onPress={() => setCurrent(at - 1)} />}
        {last
          ? <ButtonView rr={p.rr.submit} primary caption={p.caption || "Submit"} busy={p.busy} onPress={() => void p.submit()} />
          : <ButtonView rr={{ testID: "next" }} primary caption={t("next")} onPress={() => setCurrent(at + 1)} />}
      </View>
    </View>
  );
}

/** A button with a form in a sheet from the bottom: Edit and Confirm. */
function Sheet(p: Any & { danger?: boolean }) {
  const [open, setOpen] = useState(false);
  const fields = (p.children ?? []) as Item[];
  return (
    <View {...labelProps(p.rr.root)}>
      <ButtonView rr={p.rr.open} caption={p.caption} danger={p.danger} onPress={() => setOpen(true)} />
      {/* Without sliding while a UI test drives the app, as the web's dialogs open with reduced motion: a tap lands on the button. */}
      <Modal visible={open} transparent animationType={drivenByTest() ? "none" : "slide"} onRequestClose={() => setOpen(false)}>
        <View style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.3)" }}>
          <View testID="sheet" style={{ backgroundColor: tokens.card, borderTopLeftRadius: 16, borderTopRightRadius: 16, padding: 16, gap: 10 }}>
            <Text style={{ fontSize: 18, fontWeight: "600" }}>{p.caption}</Text>
            {fields.length > 0 && <Fieldset>{fields}</Fieldset>}
            <Errors errors={p.errors} names={p.errorNames} />
            <ButtonView rr={p.rr.submit} primary danger={p.danger} busy={p.busy} caption={p.danger ? "Confirm" : "Save"}
              onPress={async () => { if (await p.submit()) setOpen(false); }} />
            <ButtonView rr={{ testID: "sheet:close", accessibilityLabel: "sheet:close" }} caption="Cancel" onPress={() => setOpen(false)} />
          </View>
        </View>
      </Modal>
    </View>
  );
}

function Edit(p: Any) {
  return <Sheet {...p} />;
}

function Confirm(p: Any) {
  return <Sheet {...p} danger />;
}

function Button(p: Any) {
  return <View {...labelProps(p.rr.root)}><ButtonView rr={p.rr.submit} caption={p.caption} busy={p.busy} onPress={() => void p.submit()} /></View>;
}

// ---------------------------------------------------------------------------
// Input

const optional = (type: unknown) => /\?$/.test(String(type ?? ""));

const inputStyle = { borderWidth: 1, borderColor: tokens.line, borderRadius: 8, padding: 10, backgroundColor: tokens.card, fontSize: 16 };

function Invalid({ error }: { error?: string }) {
  return error ? <Text style={{ color: tokens.danger, fontSize: 13 }}>{error}</Text> : null;
}

function TextInput({ value, onChange, error, type, rr }: Any) {
  return (
    <View>
      <RNTextInput {...labelProps(rr.root)} value={value === undefined || value === null ? "" : String(value)} style={inputStyle}
        onChangeText={(t) => onChange(t === "" && optional(type) ? null : t)} />
      <Invalid error={error} />
    </View>
  );
}

function NumberInput({ value, onChange, error, type, rr }: Any) {
  const [text, setText] = useState(value === undefined || value === null ? "" : String(value));
  return (
    <View>
      <RNTextInput {...labelProps(rr.root)} value={text} keyboardType="decimal-pad" style={inputStyle}
        onChangeText={(t) => {
          setText(t);
          if (t === "") return onChange(optional(type) ? null : undefined);
          const n = Number(t.replace(",", "."));
          if (!Number.isNaN(n)) onChange(/^(int|bigint)/.test(String(type)) ? Math.trunc(n) : n);
        }} />
      <Invalid error={error} />
    </View>
  );
}

function Checkbox({ value, onChange, rr }: Any) {
  return <Switch {...labelProps(rr.root)} value={!!value} onValueChange={onChange} />;
}

/** Select: the values of an enumeration as choices; the runtime's labels. */
function Select({ value, onChange, type, rr, error }: Any) {
  const label = useLabel();
  const env = useScreen();
  const values = env.view.types?.[String(type ?? "").replace(/\?$/, "")]?.values ?? [];
  return (
    <View {...labelProps(rr.root)} style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
      {values.map((v) => (
        <Pressable key={v} testID={`${rr.root.testID}:${v}`} accessibilityLabel={`${rr.root.testID}:${v}`} onPress={() => onChange(v)}
          style={{ borderWidth: 1, borderColor: v === value ? tokens.accent : tokens.line, backgroundColor: v === value ? tokens.accent : tokens.card,
            borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6 }}>
          <Text style={{ color: v === value ? "#fff" : tokens.text }}>{label(type, v)}</Text>
        </Pressable>
      ))}
      <Invalid error={error} />
    </View>
  );
}

/** The standard primitives the mobile catalog implements. */
export const primitives: Registry = {
  Menu, Stack, Row, Section, Link, Toolbar: Row, More, SectionTabs,
  Table, List, Card,
  Text: TextView, Tag, DateTime, StateBadge: Tag, Items, Fields,
  Form, Edit, Confirm, Button,
  TextInput, NumberInput, Checkbox, Select,
  ...more,
  ...analytics,
};
