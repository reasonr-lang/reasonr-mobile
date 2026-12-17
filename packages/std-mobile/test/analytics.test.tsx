// The primitives of reports on the phone (plan 0047): charts, the funnel,
// the pivot table, the period and the download.
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { primitives } from "@tycheg/reasonr-std-mobile";
import { num, pivot, presets } from "../src/analytics";
import { rr, Screen } from "./helpers";

const P = primitives as Record<string, (p: any) => any>;
const field = (path: string) => Object.assign((r: any) => r[path], { field: path });
const days = [
  { day: "2026-12-01", classCode: "economy", rides: 4, fares: "40.50" },
  { day: "2026-12-01", classCode: "comfort", rides: 1, fares: "20.00" },
  { day: "2026-12-02", classCode: "economy", rides: 2, fares: "18.00" },
];
const value = (id: string) => screen.getByTestId(id).props.accessibilityValue?.text;

describe("reports on the phone", () => {
  it("sums series by x and reads decimals", () => {
    expect(pivot(days, field("day"), [{ name: "rides", get: field("rides") }]).values).toEqual([[5, 2]]);
    expect([num("1.5"), num(undefined)]).toEqual([1.5, 0]);
  });

  it("presets start the week on Monday and end the months on their last day", () => {
    const p = Object.fromEntries(presets(new Date(2026, 11, 17)).map((x) => [x.key, [x.from, x.to]]));
    expect(p.thisWeek).toEqual(["2026-12-14", "2026-12-20"]);
    expect(p.lastMonth).toEqual(["2026-11-01", "2026-11-30"]);
    expect(p.lastQuarter).toEqual(["2026-07-01", "2026-09-30"]);
    expect(p.thisYear).toEqual(["2026-01-01", "2026-12-31"]);
  });

  it("LineChart and BarChart: a point or a bar per x and series", async () => {
    const common = { hasMore: false, loading: false, loadMore: () => {} };
    await render(<Screen>
      <P.LineChart {...common} data={days} x={field("day")} y={field("rides")} rr={rr("T.Line")} />
      <P.BarChart {...common} data={{ items: days, next: null }} x={field("day")} y={field("rides")} y2={field("fares")} stacked rr={rr("T.Bars")} />
    </Screen>);
    expect(value("point:rides:2026-12-01")).toBe("5");
    expect(value("bar:fares:2026-12-01")).toBe("60.5");
    expect(screen.getByText("fares")).toBeTruthy();
  });

  it("a chart reads every page", async () => {
    const loadMore = jest.fn();
    await render(<Screen><P.BarChart data={{ items: days, next: "c" }} hasMore loading={false} loadMore={loadMore} x={field("day")} y={field("rides")} rr={rr("T.B")} /></Screen>);
    await waitFor(() => expect(loadMore).toHaveBeenCalledTimes(1));
  });

  it("Funnel: each stage with its share of the first", async () => {
    await render(<Screen><P.Funnel data={[{ s: "booked", n: 10 }, { s: "done", n: 4 }]} stage={field("s")} amount={field("n")}
      hasMore={false} loading={false} loadMore={() => {}} rr={rr("T.F")} /></Screen>);
    expect(value("stage:done")).toBe("4");
    expect(screen.getByText("done: 4 · 40%")).toBeTruthy();
  });

  it("PivotTable: the crossings, the totals, more rows", async () => {
    const more = jest.fn();
    await render(<Screen><P.PivotTable data={{ items: days, next: "c" }} rows={field("day")} columns={field("classCode")} amount={field("rides")}
      hasMore loading={false} loadMore={more} rr={rr("T.P")} /></Screen>);
    const cells = (k: string) => screen.getByTestId("line:" + k).children.map((c: any) => c.props.children);
    expect(cells("2026-12-02")).toEqual(["2026-12-02", 2, "", 2]);
    expect(cells("total")).toEqual(["Total", 6, 1, 7]);
    await fireEvent.press(screen.getByTestId("more:T.P"));
    expect(more).toHaveBeenCalled();
  });

  it("PeriodInput: a preset sets from and to", async () => {
    const onChange = jest.fn();
    await render(<Screen><P.PeriodInput value={{ from: "2026-12-01", to: "2026-12-31" }} onChange={onChange} rr={rr("T.Period")} /></Screen>);
    expect(screen.getByText("2026-12-01 – 2026-12-31")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("preset:thisYear"));
    const y = new Date().getFullYear();
    expect(onChange).toHaveBeenCalledWith({ from: `${y}-01-01`, to: `${y}-12-31` });
  });

  it("ExportButton: asks for its format, shows a rejection", async () => {
    const download = jest.fn().mockResolvedValue(undefined);
    await render(<Screen><P.ExportButton download={download} format="csv" loading={false} errors={[{ name: "tooHeavy", text: "Too heavy" }]} rr={rr("T.X")} /></Screen>);
    await fireEvent.press(screen.getByTestId("download:csv"));
    expect(download).toHaveBeenCalledWith("csv");
    expect(screen.getByText("Too heavy")).toBeTruthy();
  });
});
