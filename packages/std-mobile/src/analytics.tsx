// The primitives of reports on the phone (compiler plan 0047): charts as
// columns of bars and points, the funnel, the pivot table, a period of
// dates with presets and a download. The same properties as the web's.
import { useEffect, useRef, type ReactNode } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { labelProps, tokens, useT, type Item, type Page } from "@tycheg/reasonr-mobile";

type Any = Record<string, any>;
type Get = ((row: Any) => unknown) & { field?: string };

const pageLimit = 40;
const palette = [tokens.accent, "#52c41a", "#fa8c16", "#eb2f96"];

function rowsOf(data: unknown): Any[] {
  return (Array.isArray(data) ? data : ((data as Page<Any> | undefined)?.items ?? [])) as Any[];
}

/** num reads an amount: decimals come as strings. */
export function num(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function text(v: unknown): string {
  return v === null || v === undefined ? "—" : String(v);
}

function useAllPages(p: Any) {
  const pages = useRef(0);
  useEffect(() => {
    if (!p.hasMore) pages.current = 0;
    else if (!p.loading && pages.current < pageLimit) {
      pages.current++;
      p.loadMore();
    }
  }, [p.hasMore, p.loading, p.data]);
}

interface Series {
  name: string;
  get: Get;
}

function seriesOf(p: Any, keys: string[]): Series[] {
  return keys
    .map((k) => p[k] as Get | undefined)
    .filter((g): g is Get => typeof g === "function")
    .map((g, i) => ({ name: (g.field ?? keys[i]).split(".").pop()!, get: g }));
}

/** pivot sums the series by x in the order x first comes. */
export function pivot(rows: Any[], x: Get, series: Series[]): { xs: string[]; values: number[][] } {
  const xs: string[] = [];
  const at = new Map<string, number>();
  const values: number[][] = series.map(() => []);
  for (const r of rows) {
    const k = text(x(r));
    let i = at.get(k);
    if (i === undefined) {
      i = xs.length;
      at.set(k, i);
      xs.push(k);
      values.forEach((v) => v.push(0));
    }
    series.forEach((s, j) => (values[j][i] += num(s.get(r))));
  }
  return { xs, values };
}

function Filters({ filters }: { filters?: Item[] }) {
  if (!filters?.length) return null;
  return (
    <View style={{ gap: 6, marginBottom: 8 }}>
      {filters.map((f) => (
        <View key={f.key}>
          <Text style={{ fontSize: 13, color: tokens.muted }}>{f.label}</Text>
          {f.node}
        </View>
      ))}
    </View>
  );
}

function Frame({ p, series, children }: { p: Any; series: Series[]; children: ReactNode }) {
  return (
    <View {...labelProps(p.rr.root)} style={{ marginVertical: 6 }}>
      <Filters filters={p.filters} />
      {p.caption ? <Text style={{ fontWeight: "600", marginBottom: 4 }}>{p.caption}</Text> : null}
      {children}
      {series.length > 1 && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 4 }}>
          {series.map((s, i) => (
            <View key={s.name} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <View style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: palette[i % palette.length] }} />
              <Text style={{ fontSize: 12 }}>{s.name}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const plot = 140;

/** Columns: an x per column, its series as bars side by side, stacked, or as points. */
function Columns({ xs, values, series, mode }: { xs: string[]; values: number[][]; series: Series[]; mode: "bars" | "stacked" | "points" }) {
  const max = Math.max(1, ...(mode === "stacked" ? xs.map((_, i) => values.reduce((a, vs) => a + vs[i], 0)) : values.flat()));
  const h = (v: number) => (v / max) * plot;
  return (
    <ScrollView horizontal>
      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 6, paddingBottom: 4 }}>
        {xs.map((x, i) => (
          <View key={x} style={{ alignItems: "center" }}>
            <View style={{ height: plot, width: mode === "bars" ? 10 * series.length + 4 : 18, flexDirection: mode === "stacked" ? "column-reverse" : "row",
              alignItems: mode === "stacked" ? "stretch" : "flex-end", justifyContent: "center", gap: mode === "bars" ? 2 : 0 }}>
              {values.map((vs, j) =>
                mode === "points" ? (
                  <View key={j} testID={`point:${series[j].name}:${x}`} accessibilityValue={{ text: String(vs[i]) }}
                    style={{ position: "absolute", bottom: h(vs[i]) - 3, left: 6, width: 6, height: 6, borderRadius: 3, backgroundColor: palette[j % palette.length] }} />
                ) : (
                  <View key={j} testID={`bar:${series[j].name}:${x}`} accessibilityValue={{ text: String(vs[i]) }}
                    style={{ height: h(vs[i]), width: mode === "stacked" ? undefined : 10, backgroundColor: palette[j % palette.length], borderRadius: 2 }} />
                ),
              )}
            </View>
            <Text style={{ fontSize: 10, color: tokens.muted }}>{x}</Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

function LineChart(p: Any) {
  useAllPages(p);
  const series = seriesOf(p, ["y", "y2", "y3"]);
  const { xs, values } = pivot(rowsOf(p.data), p.x, series);
  return <Frame p={p} series={series}><Columns xs={xs} values={values} series={series} mode="points" /></Frame>;
}

function BarChart(p: Any) {
  useAllPages(p);
  const series = seriesOf(p, ["y", "y2", "y3"]);
  const { xs, values } = pivot(rowsOf(p.data), p.x, series);
  return <Frame p={p} series={series}><Columns xs={xs} values={values} series={series} mode={p.stacked ? "stacked" : "bars"} /></Frame>;
}

function Funnel(p: Any) {
  useAllPages(p);
  const { xs, values } = pivot(rowsOf(p.data), p.stage, seriesOf(p, ["amount"]));
  const amounts = values[0] ?? [];
  const max = Math.max(1, ...amounts);
  const first = amounts[0] || 0;
  return (
    <Frame p={p} series={[]}>
      {xs.map((s, i) => (
        <View key={s} style={{ marginBottom: 4 }}>
          <Text style={{ fontSize: 13 }}>
            {s}: {amounts[i]}{first > 0 && i > 0 ? ` · ${Math.round((amounts[i] / first) * 100)}%` : ""}
          </Text>
          <View testID={`stage:${s}`} accessibilityValue={{ text: String(amounts[i]) }}
            style={{ height: 14, width: `${(amounts[i] / max) * 100}%`, minWidth: 2, backgroundColor: tokens.accent, borderRadius: 3 }} />
        </View>
      ))}
    </Frame>
  );
}

function PivotTable(p: Any) {
  const t = useT();
  const lines: string[] = [];
  const cols: string[] = [];
  const cells = new Map<string, number>();
  const lineTotal = new Map<string, number>();
  const colTotal = new Map<string, number>();
  let total = 0;
  for (const row of rowsOf(p.data)) {
    const l = text(p.rows(row));
    const c = text(p.columns(row));
    const v = num(p.amount(row));
    if (!lineTotal.has(l)) lines.push(l);
    if (!colTotal.has(c)) cols.push(c);
    cells.set(l + "\u0000" + c, (cells.get(l + "\u0000" + c) ?? 0) + v);
    lineTotal.set(l, (lineTotal.get(l) ?? 0) + v);
    colTotal.set(c, (colTotal.get(c) ?? 0) + v);
    total += v;
  }
  const cell = { width: 72, paddingVertical: 4, textAlign: "right" as const };
  const line = (key: string, head: string, values: (number | undefined)[], sum: number, bold = false) => (
    <View key={key} testID={"line:" + key} style={{ flexDirection: "row", borderBottomWidth: 1, borderColor: tokens.line }}>
      <Text style={{ width: 96, paddingVertical: 4, fontWeight: "600" }}>{head}</Text>
      {values.map((v, i) => <Text key={i} style={{ ...cell, fontWeight: bold ? "600" : "400" }}>{v ?? ""}</Text>)}
      <Text style={{ ...cell, fontWeight: "600" }}>{sum}</Text>
    </View>
  );
  return (
    <View {...labelProps(p.rr.root)} style={{ marginVertical: 6 }}>
      <Filters filters={p.filters} />
      {p.caption ? <Text style={{ fontWeight: "600", marginBottom: 4 }}>{p.caption}</Text> : null}
      <ScrollView horizontal>
        <View>
          <View style={{ flexDirection: "row" }}>
            <Text style={{ width: 96 }} />
            {cols.map((c) => <Text key={c} style={{ ...cell, fontWeight: "600" }}>{c}</Text>)}
            <Text style={{ ...cell, fontWeight: "600" }}>{t("total")}</Text>
          </View>
          {lines.map((l) => line(l, l, cols.map((c) => cells.get(l + "\u0000" + c)), lineTotal.get(l) ?? 0))}
          {line("total", t("total"), cols.map((c) => colTotal.get(c)), total, true)}
        </View>
      </ScrollView>
      {p.hasMore && (
        <Pressable {...labelProps(p.rr.more)} onPress={p.loadMore} style={{ paddingVertical: 8 }}>
          <Text style={{ color: tokens.accent }}>{t("more")}</Text>
        </Pressable>
      )}
    </View>
  );
}

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const at = (y: number, m: number, d: number) => new Date(y, m, d);

/** A period's presets in the phone's zone: the week from Monday, the months, the quarters, the year. */
export function presets(now: Date): { key: string; from: string; to: string }[] {
  const y = now.getFullYear();
  const m = now.getMonth();
  const d = now.getDate();
  const monday = d - ((now.getDay() + 6) % 7);
  const q = m - (m % 3);
  return [
    { key: "thisWeek", from: iso(at(y, m, monday)), to: iso(at(y, m, monday + 6)) },
    { key: "lastWeek", from: iso(at(y, m, monday - 7)), to: iso(at(y, m, monday - 1)) },
    { key: "thisMonth", from: iso(at(y, m, 1)), to: iso(at(y, m + 1, 0)) },
    { key: "lastMonth", from: iso(at(y, m - 1, 1)), to: iso(at(y, m, 0)) },
    { key: "thisQuarter", from: iso(at(y, q, 1)), to: iso(at(y, q + 3, 0)) },
    { key: "lastQuarter", from: iso(at(y, q - 3, 1)), to: iso(at(y, q, 0)) },
    { key: "thisYear", from: iso(at(y, 0, 1)), to: iso(at(y, 11, 31)) },
  ];
}

function PeriodInput({ value, onChange, error, rr }: Any) {
  const t = useT();
  const v = value as { from?: string; to?: string } | undefined;
  return (
    <View {...labelProps(rr.root)}>
      <Text style={{ fontSize: 16, paddingVertical: 6 }}>{v?.from && v?.to ? `${v.from} – ${v.to}` : "—"}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {presets(new Date()).map((p) => {
          const on = v?.from === p.from && v?.to === p.to;
          return (
            <Pressable key={p.key} testID={"preset:" + p.key} accessibilityRole="button" onPress={() => onChange({ from: p.from, to: p.to })}
              style={{ borderWidth: 1, borderColor: on ? tokens.accent : tokens.line, borderRadius: 14, paddingVertical: 4, paddingHorizontal: 10 }}>
              <Text style={{ color: on ? tokens.accent : tokens.text, fontSize: 13 }}>{t(p.key)}</Text>
            </Pressable>
          );
        })}
      </View>
      {error ? <Text style={{ color: tokens.danger, fontSize: 13 }}>{error}</Text> : null}
    </View>
  );
}

function ExportButton(p: Any) {
  const t = useT();
  const format = String(p.format || "xlsx");
  return (
    <View {...labelProps(p.rr.root)} style={{ marginVertical: 6 }}>
      <Filters filters={p.filters} />
      <Pressable testID={"download:" + format} accessibilityRole="button" disabled={p.loading} onPress={() => void p.download(format)}
        style={{ borderWidth: 1, borderColor: tokens.line, borderRadius: 8, paddingVertical: 10, paddingHorizontal: 14, opacity: p.loading ? 0.6 : 1 }}>
        <Text style={{ textAlign: "center" }}>{p.caption ?? t("export")} ({format.toUpperCase()})</Text>
      </Pressable>
      {(p.errors ?? []).map((e: Any, i: number) => <Text key={i} style={{ color: tokens.danger }}>{e.text ?? e.name}</Text>)}
    </View>
  );
}

export const analytics = { LineChart, BarChart, Funnel, PivotTable, PeriodInput, ExportButton };
