// The standard primitives the apps for phones need beyond the first
// catalog (compiler plan 0044, M3): the time left and the steps of a state,
// the pickers that search, the dates and the time of a ride, the files from
// the camera, the menu's groups. The same properties as the web's.
import { useEffect, useRef, useState } from "react";
import { Pressable, Text, TextInput as RNTextInput, View } from "react-native";
import { deviceToken, keepTours, labelProps, tokens, useLabel, useLang, useScreen, useT, type Item, type TourMarks } from "@reasonr/mobile";

type Any = Record<string, any>;

const inputStyle = { borderWidth: 1, borderColor: tokens.line, borderRadius: 8, padding: 10, backgroundColor: tokens.card, fontSize: 16 };

function Invalid({ error }: { error?: string }) {
  return error ? <Text style={{ color: tokens.danger, fontSize: 13 }}>{error}</Text> : null;
}

function children(items?: Item[]) {
  return (items ?? []).map((it) => <View key={it.key}>{it.node}</View>);
}

/** left formats the time to a moment: 1:05:09, 4:59, 0:07. */
export function left(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

/** Countdown: the time left to a moment, ticking. */
function Countdown({ value, rr }: Any) {
  const t = useT();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  if (!value) return null;
  const ms = new Date(String(value)).getTime() - now;
  return (
    <Text {...labelProps(rr.root)} style={{ fontSize: 20, fontVariant: ["tabular-nums"], color: ms <= 0 ? tokens.danger : tokens.text }}>
      {ms <= 0 ? t("overdue") : left(ms)}
    </Text>
  );
}

/** Stepper: an enumeration's values as steps, the value's the current one. */
function Stepper({ value, type, rr }: Any) {
  const label = useLabel();
  const env = useScreen();
  const name = String(type ?? "").replace(/\?$/, "");
  const values = env.view.types?.[name]?.values ?? [];
  const current = values.indexOf(value);
  return (
    <View {...labelProps(rr.root)} style={{ gap: 4 }}>
      {values.map((v, i) => (
        <View key={v} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: i <= current ? tokens.accent : tokens.line }} />
          <Text style={{ color: i === current ? tokens.text : tokens.muted, fontWeight: i === current ? "600" : "400" }}>{label(name, v)}</Text>
        </View>
      ))}
    </View>
  );
}

/** With: its children, under the data of its query. */
function With({ children: items }: Any) {
  return <View>{children(items)}</View>;
}

/** MenuGroup: a caption over its items. */
function MenuGroup({ caption, children: items, rr }: Any) {
  return (
    <View {...labelProps(rr?.root)} style={{ marginVertical: 6 }}>
      {caption ? <Text style={{ color: tokens.muted, fontSize: 13, textTransform: "uppercase" }}>{caption}</Text> : null}
      {children(items)}
    </View>
  );
}

/** A text the user types as a value: a date, a time, a duration. */
function Typed(placeholder: string, read: (s: string) => unknown, show: (v: unknown) => string) {
  return function Typed({ value, onChange, error, rr }: Any) {
    const [text, setText] = useState(value === undefined || value === null ? "" : show(value));
    return (
      <View>
        <RNTextInput {...labelProps(rr.root)} value={text} placeholder={placeholder} autoCapitalize="none" style={inputStyle}
          onChangeText={(t) => {
            setText(t);
            if (t === "") return onChange(undefined);
            const v = read(t);
            if (v !== undefined) onChange(v);
          }} />
        <Invalid error={error} />
      </View>
    );
  };
}

const date = (s: string) => (/^\d{4}-\d{2}-\d{2}$/.test(s) ? s : undefined);
const time = (s: string) => (/^\d{2}:\d{2}(:\d{2})?$/.test(s) ? (s.length === 5 ? s + ":00" : s) : undefined);
function instant(s: string) {
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString().replace(/\.\d{3}Z$/, "Z");
}

const DateInput = Typed("2026-12-31", date, String);
const TimeInput = Typed("18:30", time, (v) => String(v).slice(0, 5));
const DateTimeInput = Typed("2026-12-31 18:30", instant, (v) => new Date(String(v)).toISOString().slice(0, 16).replace("T", " "));
const DurationInput = Typed("90s, 15m, 2h", (s) => s, String);

/** WhenInput: now, or a time later (a ride booked ahead). */
function WhenInput({ value, onChange, error, rr }: Any) {
  const t = useT();
  const { lang } = useLang();
  const [later, setLater] = useState(!!value);
  const slots = Array.from({ length: 8 }, (_, i) => {
    const d = new Date(Date.now() + (i + 1) * 30 * 60_000);
    d.setMinutes(d.getMinutes() < 30 ? 30 : 60, 0, 0);
    return d;
  });
  const fmt = new Intl.DateTimeFormat(lang, { weekday: "short", hour: "numeric", minute: "2-digit" });
  const chip = (key: string, caption: string, on: boolean, press: () => void) => (
    <Pressable key={key} testID={`${rr.root.testID}:${key}`} accessibilityLabel={`${rr.root.testID}:${key}`} onPress={press}
      style={{ borderWidth: 1, borderColor: on ? tokens.accent : tokens.line, backgroundColor: on ? tokens.accent : tokens.card,
        borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6 }}>
      <Text style={{ color: on ? "#fff" : tokens.text }}>{caption}</Text>
    </Pressable>
  );
  return (
    <View {...labelProps(rr.root)} style={{ gap: 6 }}>
      <View style={{ flexDirection: "row", gap: 6 }}>
        {chip("now", t("now"), !later, () => { setLater(false); onChange(undefined); })}
        {chip("later", t("later"), later, () => { setLater(true); onChange(slots[0].toISOString().replace(/\.\d{3}Z$/, "Z")); })}
      </View>
      {later && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {slots.map((d) => {
            const v = d.toISOString().replace(/\.\d{3}Z$/, "Z");
            return chip(v, fmt.format(d), value === v, () => onChange(v));
          })}
        </View>
      )}
      <Invalid error={error} />
    </View>
  );
}

/** MultiSelect: an enumeration's values, any of them. */
function MultiSelect({ value, onChange, type, rr, error }: Any) {
  const label = useLabel();
  const env = useScreen();
  const name = String(type ?? "").replace(/^(list|set)<(.*)>\??$/, "$2");
  const values = env.view.types?.[name]?.values ?? [];
  const chosen: string[] = Array.isArray(value) ? value : [];
  return (
    <View {...labelProps(rr.root)} style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
      {values.map((v) => {
        const on = chosen.includes(v);
        return (
          <Pressable key={v} testID={`${rr.root.testID}:${v}`} accessibilityLabel={`${rr.root.testID}:${v}`}
            onPress={() => onChange(on ? chosen.filter((x) => x !== v) : [...chosen, v])}
            style={{ borderWidth: 1, borderColor: on ? tokens.accent : tokens.line, backgroundColor: on ? tokens.accent : tokens.card,
              borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6 }}>
            <Text style={{ color: on ? "#fff" : tokens.text }}>{label(name, v)}</Text>
          </Pressable>
        );
      })}
      <Invalid error={error} />
    </View>
  );
}

/**
 * Search: a text input whose typing runs a search, its rows below to
 * choose from. EntityPicker searches as it opens too (all the records), a
 * SuggestInput only once there is a text.
 */
function Search(p: Any & { find(text: string): Promise<Any[]>; onFocus: boolean; multiple: boolean }) {
  type Option = { value: string; label: string };
  const [text, setText] = useState("");
  const [options, setOptions] = useState<Option[]>([]);
  const labels = useRef<Record<string, string>>({});
  const asked = useRef(0);
  const load = async (t: string) => {
    const n = ++asked.current;
    if (!p.onFocus && !t.trim()) return setOptions([]);
    try {
      const rows = (await p.find(t)) ?? [];
      const opts = rows.map((r) => ({ value: String(p.keyOf(r)), label: String(p.label(r)) }));
      for (const o of opts) labels.current[o.value] = o.label;
      if (n === asked.current) setOptions(opts);
    } catch {
      if (n === asked.current) setOptions([]);
    }
  };
  const chosen: string[] = p.multiple ? (Array.isArray(p.value) ? p.value.map(String) : []) : p.value ? [String(p.value)] : [];
  const pick = (v: string) => {
    if (p.multiple) p.onChange(chosen.includes(v) ? chosen.filter((x) => x !== v) : [...chosen, v]);
    else {
      p.onChange(v);
      setText(labels.current[v] ?? v);
      setOptions([]);
    }
  };
  return (
    <View {...labelProps(p.rr.root)} style={{ gap: 4 }}>
      <RNTextInput testID={`${p.rr.root.testID}:text`} value={text} autoCapitalize="none" style={inputStyle} placeholder={p.caption}
        onFocus={() => void load(text)}
        onChangeText={(t) => { setText(t); void load(t); }} />
      {p.multiple && chosen.length > 0 && <Text style={{ color: tokens.muted }}>{chosen.map((v) => labels.current[v] ?? v).join(", ")}</Text>}
      {options.map((o) => (
        <Pressable key={o.value} testID={`${p.rr.root.testID}:${o.value}`} accessibilityLabel={`${p.rr.root.testID}:${o.value}`}
          onPress={() => pick(o.value)} style={{ paddingVertical: 8, paddingHorizontal: 10, backgroundColor: chosen.includes(o.value) ? tokens.background : tokens.card }}>
          <Text>{o.label}</Text>
        </Pressable>
      ))}
      <Invalid error={p.error} />
    </View>
  );
}

function EntityPicker(p: Any) {
  return <Search {...p} find={p.search} onFocus multiple={Array.isArray(p.value) || /^(set|list)</.test(String(p.type))} />;
}

function SuggestInput(p: Any) {
  return <Search {...p} find={p.suggest} onFocus={false} multiple={false} />;
}

/**
 * pickFile is how a phone gives FileInput a file: the camera or the
 * gallery. The app sets it (expo-image-picker); without it FileInput says
 * the phone has no way to pick one.
 */
export type PickFile = (from: "camera" | "gallery") => Promise<{ uri: string; name: string; type?: string } | null>;
let picker: PickFile | null = null;

/** setPickFile gives FileInput the phone's camera and gallery. */
export function setPickFile(p: PickFile | null) {
  picker = p;
}

/** FileInput: a photo from the camera or the gallery, stored for the command. */
function FileInput({ value, onChange, error, uploadFor, rr }: Any) {
  const t = useT();
  const { api } = useScreen();
  const [name, setName] = useState<string>((value as { name?: string } | undefined)?.name ?? "");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string>();
  const take = async (from: "camera" | "gallery") => {
    if (!picker) return setFailed(t("noFilePicker"));
    setBusy(true);
    setFailed(undefined);
    try {
      const f = await picker(from);
      if (!f) return;
      const blob = await (await fetch(f.uri)).blob();
      const up = await api.upload(blob, f.name, uploadFor);
      setName(up.name);
      onChange(up.file);
    } catch (e) {
      setFailed(String((e as Error).message ?? e));
    } finally {
      setBusy(false);
    }
  };
  const button = (key: "camera" | "gallery", caption: string) => (
    <Pressable testID={`${rr.root.testID}:${key}`} accessibilityLabel={`${rr.root.testID}:${key}`} disabled={busy} onPress={() => void take(key)}
      style={{ borderWidth: 1, borderColor: error || failed ? tokens.danger : tokens.line, borderRadius: 8, paddingVertical: 8, paddingHorizontal: 12 }}>
      <Text>{caption}</Text>
    </Pressable>
  );
  return (
    <View {...labelProps(rr.root)} style={{ gap: 6 }}>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {button("camera", t("takePhoto"))}
        {button("gallery", t("upload"))}
      </View>
      {name ? <Text>{name}</Text> : null}
      {failed ? <Text style={{ color: tokens.danger }}>{failed}</Text> : null}
      <Invalid error={error} />
    </View>
  );
}

export type GetPushToken = () => Promise<string | null>;
let pushToken: GetPushToken | null = null;

/**
 * setPushToken gives DevicePushToken the phone's push token (compiler plan 0053,
 * U4): the app asks the platform for it — expo-notifications'
 * getExpoPushTokenAsync, which the engine's push integration sends to
 * through Expo's service.
 */
export function setPushToken(p: GetPushToken | null) {
  pushToken = p;
}

/** DevicePushToken: the phone's push token; in test mode without one, a token the phone keeps. */
function DevicePushToken({ value, onChange, error, rr }: Any) {
  const t = useT();
  const { manifest } = useScreen();
  const [failed, setFailed] = useState<string>();
  useEffect(() => {
    // Only an untouched field asks the phone: one emptied on purpose stays empty.
    if (value !== undefined && value !== null) return;
    let stopped = false;
    (pushToken ? pushToken() : Promise.resolve(null))
      .catch((e: unknown) => {
        setFailed(String((e as Error).message ?? e));
        return null;
      })
      .then((token) => {
        if (stopped) return;
        if (token || manifest.test) onChange(token ?? deviceToken());
        else setFailed((f) => f ?? "no push token");
      });
    return () => {
      stopped = true;
    };
  }, [value, onChange, manifest.test]);
  return (
    <View {...labelProps(rr.root)} style={{ gap: 4 }}>
      <Text style={{ color: tokens.muted }}>{value ? t("pushReady") : t("pushAsking")}</Text>
      {failed ? <Text style={{ color: tokens.danger }}>{t("pushRefused").replace("{why}", failed)}</Text> : null}
      <Invalid error={error} />
    </View>
  );
}

/**
 * TourProgress (compiler plan 0059, R4): beside the menu, the tours'
 * keeper — their progress read by its query, each tour recorded by its
 * command; it shows nothing.
 */
function TourProgress({ progress, done, skipped, finish }: Any) {
  const props = useRef({ progress, done, skipped, finish });
  props.current = { progress, done, skipped, finish };
  useEffect(() => keepTours({
    load: async (): Promise<TourMarks> => {
      const p = props.current;
      const v = await p.progress();
      return { done: [...((p.done(v) as string[] | undefined) ?? [])], skipped: [...((p.skipped(v) as string[] | undefined) ?? [])] };
    },
    save: (tour: string, isSkipped: boolean) => props.current.finish(tour, isSkipped) as Promise<boolean>,
  }), []);
  return null;
}

/** The primitives of this file by their names in std/ui.rr. */
export const more = {
  Countdown, Stepper, With, MenuGroup,
  DateInput, TimeInput, DateTimeInput, DurationInput, WhenInput,
  MultiSelect, EntityPicker, SuggestInput, FileInput, DevicePushToken, TourProgress,
};
