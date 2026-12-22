// The tours on the phone (compiler plan 0059, R5): a first visit's tour
// starts once and opens its step's screen, a step that acts waits for the
// place's command, the help button starts a tour again.
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Api, keepTours, startable, Tours, type Manifest } from "@reasonr/mobile";

const manifest = {
  version: 1, app: "Driver", lang: "en", title: "Driver", platforms: ["mobile"], screens: { "Dispatch.Duty": "h1" },
  tours: [
    { name: "FirstShift", title: "Your first shift", app: "Driver", first: true, steps: [
      { screen: "Dispatch.Duty", text: "Your shift" },
      { screen: "Dispatch.Duty", node: 3, place: "Driver.Duty:Unit.GoAvailable", text: "Go on duty", do: true, then: "You are on duty" },
    ] },
    { name: "ByHand", app: "Driver", steps: [{ screen: "Dispatch.Duty", text: "Only from the menu" }] },
  ],
} as unknown as Manifest;

describe("the tours on the phone", () => {
  it("starts the tours of a first visit, not those done", () => {
    expect(startable(manifest.tours!, [], { done: [], skipped: [] }).map((t) => t.name)).toEqual(["FirstShift"]);
    expect(startable(manifest.tours!, [], { done: ["FirstShift"], skipped: [] })).toEqual([]);
  });

  it("plays a tour: its screen opened, a step that waits for the command, done once", async () => {
    const navigate = jest.fn();
    const { rerender, unmount } = await render(<Tours manifest={manifest} user="d1" screen="" navigate={navigate} />);
    expect(navigate).toHaveBeenCalledWith("Dispatch.Duty");
    await rerender(<Tours manifest={manifest} user="d1" screen="Dispatch.Duty" navigate={navigate} />);
    expect(screen.getByText("Your shift")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("tour:next"));
    expect(screen.getByText("Go on duty")).toBeTruthy();
    // The command at the step's place, accepted: the step says its then.
    const fetch = jest.fn().mockResolvedValue({ ok: true, status: 200, headers: { get: () => null }, text: async () => '{"status":"accepted"}' });
    (globalThis as { fetch?: unknown }).fetch = fetch;
    await act(async () => {
      await new Api("http://engine", { authorization: "Test role=driver", label: "d1" }).command("Driver", "Dispatch.Duty", 3, null, {});
    });
    expect(screen.getByText("You are on duty")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("tour:next"));
    expect(screen.queryByTestId("tour:step")).toBeNull();
    await unmount();
    // Done: it does not start again; the help button plays it.
    await render(<Tours manifest={manifest} user="d1" screen="Dispatch.Duty" navigate={navigate} />);
    expect(screen.queryByTestId("tour:step")).toBeNull();
    await fireEvent.press(screen.getByTestId("help"));
    await fireEvent.press(screen.getByTestId("help:tour:ByHand"));
    expect(screen.getByText("Only from the menu")).toBeTruthy();
  });
});

describe("the tours' progress in the model", () => {
  it("waits for TourProgress, starts nothing taken elsewhere, records each tour", async () => {
    let answer: (v: { done: string[]; skipped: string[] }) => void = () => {};
    const save = jest.fn().mockResolvedValue(true);
    const stop = keepTours({ load: () => new Promise((r) => (answer = r)), save });
    await render(<Tours manifest={manifest} user="d2" screen="Dispatch.Duty" navigate={() => {}} />);
    expect(screen.queryByTestId("tour:step")).toBeNull();
    await act(async () => answer({ done: [], skipped: [] }));
    expect(screen.getByText("Your shift")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("tour:skip"));
    expect(save).toHaveBeenCalledWith("FirstShift", true);
    stop();
  });
});

describe("hints on the phone", () => {
  it("the help mode marks a node with a hint; a tap shows it", async () => {
    const { Hint, showHints } = jest.requireActual("@reasonr/mobile") as typeof import("@reasonr/mobile");
    const { Text } = jest.requireActual("react-native") as typeof import("react-native");
    await render(<><Tours manifest={{ ...manifest, tours: [] } as Manifest} user="d3" screen="Dispatch.Duty" navigate={() => {}} />
      <Hint hint="Go on duty to get offers"><Text>Duty</Text></Hint></>);
    expect(screen.queryByTestId("hint")).toBeNull();
    // No tours, but a hint: the help button is there with the help mode.
    await fireEvent.press(screen.getByTestId("help"));
    await fireEvent.press(screen.getByTestId("help:hints"));
    await fireEvent.press(screen.getByTestId("hint"));
    expect(screen.getByTestId("hint:text").props.children).toBe("Go on duty to get offers");
    await act(async () => showHints(false));
    expect(screen.queryByTestId("hint")).toBeNull();
  });

  it("a node's hint is its accessibility hint", () => {
    const { labelProps } = jest.requireActual("@reasonr/mobile") as typeof import("@reasonr/mobile");
    expect(labelProps({ testID: "place:Driver.Duty:Unit.GoAvailable", "data-rr-hint": "Go on duty to get offers" })).toMatchObject({ accessibilityHint: "Go on duty to get offers" });
  });
});
