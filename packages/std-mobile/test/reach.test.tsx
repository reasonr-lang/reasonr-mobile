// What the phone hides from a UI test, it holds (compiler plan 0067): "⋯"
// holds its actions, the bridge tells the driver what; a section's frame
// (plan 0066) shows its title and its members as links.
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Text } from "react-native";
import { primitives } from "@reasonr/std-mobile";
import { rr } from "./helpers";

const P = primitives as Record<string, (p: any) => any>;

describe("reaching on a phone", () => {
  beforeEach(() => {
    (globalThis as unknown as { __reasonr?: unknown }).__reasonr = { inputs: {}, values: {}, holders: {} };
  });

  it("More: ⋯ holds its actions and shows them when pressed", async () => {
    const actions = [{ key: "1", node: <Text testID="place:A.Cards:Card.Archive">Archive</Text>, labels: ["place:A.Cards:Card.Archive"] }];
    await render(<P.More rr={rr("A.Cards:More")}>{actions}</P.More>);
    const holders = (globalThis as unknown as { __reasonr: { holders: Record<string, string[]> } }).__reasonr.holders;
    const [id] = Object.entries(holders).find(([, held]) => held.includes("place:A.Cards:Card.Archive"))!;
    expect(screen.getByTestId(id)).toBeTruthy();
    await fireEvent.press(screen.getByTestId(id));
    expect(screen.getByTestId("place:A.Cards:Card.Archive")).toBeTruthy();
  });

  it("SectionTabs: the title, the members as links, the member", async () => {
    const go = jest.fn();
    const section = {
      name: "Settings", title: "Settings",
      members: [
        { screen: "N.Prefs", title: "Notifications", href: "", go, current: true, rr: { testID: "link:N.Prefs", accessibilityLabel: "link:N.Prefs" } },
        { screen: "O.Keys", title: "API keys", href: "", go, current: false, rr: { testID: "link:O.Keys", accessibilityLabel: "link:O.Keys" } },
      ],
    };
    await render(<P.SectionTabs section={section} rr={rr("A:Frame")}>{[{ key: "1", node: <Text>the member</Text> }]}</P.SectionTabs>);
    expect(screen.getByText("Settings")).toBeTruthy();
    expect(screen.getByText("the member")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("link:O.Keys"));
    expect(go).toHaveBeenCalled();
  });

  it("a control that calls a command carries the values it passes", () => {
    const a = rr("A.Chat:Message.Said").calls("rate", { id: "m1" }, { score: 1 });
    expect(a.testID).toBe('call:A.Chat:Message.Said.rate:m1|{"score":1}');
  });
});
