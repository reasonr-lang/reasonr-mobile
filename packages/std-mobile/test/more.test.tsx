// The standard primitives the apps for phones need beyond the first
// catalog: each shows its value, puts its labels where the test driver
// looks for them and calls back the runtime.
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Text } from "react-native";
import { primitives, left, setPickFile, setPushToken } from "@reasonr/std-mobile";
import { ScreenContext, tourKeeper, type ScreenEnv } from "@reasonr/mobile";
import { env, rr, Screen } from "./helpers";

const P = primitives as Record<string, (p: any) => any>;

describe("the catalog for phones, more", () => {
  it("DevicePushToken: the phone's push token, else in test mode a token the phone keeps", async () => {
    const change = jest.fn();
    setPushToken(async () => "ExponentPushToken[abc]");
    await render(<Screen><P.DevicePushToken onChange={change} rr={rr("T.Token")} /></Screen>);
    await waitFor(() => expect(change).toHaveBeenCalledWith("ExponentPushToken[abc]"));
    setPushToken(null);
    const inTest = jest.fn();
    await render(<ScreenContext.Provider value={{ ...env, manifest: { ...env.manifest, test: true } } as ScreenEnv}><P.DevicePushToken onChange={inTest} rr={rr("T.Token")} /></ScreenContext.Provider>);
    await waitFor(() => expect(inTest).toHaveBeenCalled());
    expect(inTest.mock.calls[0][0]).toMatch(/^device-/);
    const none = jest.fn();
    await render(<Screen><P.DevicePushToken onChange={none} rr={rr("T.Token")} /></Screen>);
    await waitFor(() => expect(screen.getByText(/no push token/)).toBeTruthy());
    expect(none).not.toHaveBeenCalled();
  });

  it("Countdown: the time left, then overdue", async () => {
    expect(left(65_000)).toBe("1:05");
    expect(left(3_725_000)).toBe("1:02:05");
    const { rerender } = await render(<P.Countdown value={new Date(Date.now() + 90_500).toISOString()} rr={rr("T.Until")} />);
    expect(String(screen.getByTestId("place:T.Until").props.children)).toMatch(/^1:(30|29)$/);
    await rerender(<P.Countdown value={new Date(Date.now() - 1000).toISOString()} rr={rr("T.Until")} />);
    expect(screen.getByTestId("place:T.Until").props.children).toBe("Overdue");
  });

  it("Stepper: the enumeration's steps, the value's the current one", async () => {
    await render(<Screen><P.Stepper value="done" type="Status" rr={rr("T.Step")} /></Screen>);
    expect(screen.getByText("Open")).toBeTruthy();
    expect(screen.getByText("Done").props.style.fontWeight).toBe("600");
  });

  it("With and MenuGroup: their children, a group under its caption", async () => {
    await render(<P.With rr={rr("T.W")} loading={false}>{[{ key: "1", node: <Text>inside</Text> }]}</P.With>);
    expect(screen.getByText("inside")).toBeTruthy();
    await render(<P.MenuGroup caption="Money" collapsed={false} rr={rr("T.G")}>{[{ key: "1", node: <Text>Balance</Text> }]}</P.MenuGroup>);
    expect(screen.getByText("Money")).toBeTruthy();
    expect(screen.getByText("Balance")).toBeTruthy();
  });

  it("DateInput: a typed date once it is one", async () => {
    const change = jest.fn();
    await render(<P.DateInput onChange={change} rr={rr("T.D")} />);
    await fireEvent.changeText(screen.getByTestId("place:T.D"), "2026-12");
    expect(change).not.toHaveBeenCalled();
    await fireEvent.changeText(screen.getByTestId("place:T.D"), "2026-12-31");
    expect(change).toHaveBeenLastCalledWith("2026-12-31");
  });

  it("WhenInput: now, or a time later", async () => {
    const change = jest.fn();
    await render(<P.WhenInput onChange={change} rr={rr("T.When")} />);
    await fireEvent.press(screen.getByTestId("place:T.When:later"));
    expect(change).toHaveBeenLastCalledWith(expect.stringMatching(/^\d{4}-\d{2}-\d{2}T\d{2}:(00|30):00Z$/));
    await fireEvent.press(screen.getByTestId("place:T.When:now"));
    expect(change).toHaveBeenLastCalledWith(undefined);
  });

  it("MultiSelect: any of the values", async () => {
    const change = jest.fn();
    await render(<Screen><P.MultiSelect value={["open"]} type="set<Status>" onChange={change} rr={rr("T.M")} /></Screen>);
    await fireEvent.press(screen.getByTestId("place:T.M:done"));
    expect(change).toHaveBeenLastCalledWith(["open", "done"]);
  });

  it("EntityPicker: the records as it opens, the chosen one's key", async () => {
    const search = jest.fn().mockResolvedValue([{ id: "p1", name: "Week pass" }]);
    const change = jest.fn();
    await render(<P.EntityPicker search={search} keyOf={(r: any) => r.id} label={(r: any) => r.name} onChange={change} rr={rr("T.Pass")} />);
    await fireEvent(screen.getByTestId("place:T.Pass:text"), "focus");
    await waitFor(() => expect(screen.getByText("Week pass")).toBeTruthy());
    expect(search).toHaveBeenCalledWith("");
    await fireEvent.press(screen.getByTestId("place:T.Pass:p1"));
    expect(change).toHaveBeenCalledWith("p1");
  });

  it("SuggestInput: suggestions only once there is a text", async () => {
    const suggest = jest.fn().mockResolvedValue([{ id: "a", label: "Airport" }]);
    await render(<P.SuggestInput suggest={suggest} keyOf={(r: any) => r.id} label={(r: any) => r.label} onChange={jest.fn()} rr={rr("T.S")} />);
    const input = screen.getByTestId("place:T.S:text");
    await fireEvent(input, "focus");
    expect(suggest).not.toHaveBeenCalled();
    await fireEvent.changeText(input, "Air");
    await waitFor(() => expect(screen.getByText("Airport")).toBeTruthy());
  });

  it("FileInput: a photo from the camera, stored for the command", async () => {
    const change = jest.fn();
    const upload = jest.fn().mockResolvedValue({ file: "tok1", name: "license.jpg" });
    globalThis.fetch = jest.fn().mockResolvedValue({ blob: () => Promise.resolve(new Blob(["x"])) }) as unknown as typeof fetch;
    setPickFile(async () => ({ uri: "file:///license.jpg", name: "license.jpg", type: "image/jpeg" }));
    const withApi = { ...env, api: { upload } } as unknown as ScreenEnv;
    await render(<ScreenContext.Provider value={withApi}><P.FileInput onChange={change} rr={rr("T.Photo")} /></ScreenContext.Provider>);
    await fireEvent.press(screen.getByTestId("place:T.Photo:camera"));
    await waitFor(() => expect(change).toHaveBeenCalledWith("tok1"));
    expect(screen.getByText("license.jpg")).toBeTruthy();
    expect(upload.mock.calls[0][1]).toBe("license.jpg");
    setPickFile(null);
  });
  it("TourProgress: the tours' keeper while it stands, showing nothing", async () => {
    const finish = jest.fn().mockResolvedValue(true);
    const { toJSON, unmount } = await render(<P.TourProgress progress={async () => ({ took: ["FirstShift"], passed: [] })}
      done={(v: any) => v.took} skipped={(v: any) => v.passed} finish={finish} rr={rr("T.Tours")} />);
    expect(toJSON()).toBeNull();
    const k = tourKeeper()!;
    expect(await k.load()).toEqual({ done: ["FirstShift"], skipped: [] });
    await k.save("WhatsNew", true);
    expect(finish).toHaveBeenCalledWith("WhatsNew", true);
    await unmount();
    expect(tourKeeper()).toBeNull();
  });
});
