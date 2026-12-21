// Each primitive of the mobile catalog: it shows its data, puts its labels
// where the test driver looks for them, and calls back the runtime.
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Text } from "react-native";
import { primitives } from "@reasonr/std-mobile";
import { rr, Screen } from "./helpers";

const P = primitives as Record<string, (p: any) => any>;
const cols = [{ key: "1", label: "Name", field: "name", render: (row: any) => <Text>{row.name}</Text> }];

describe("the mobile catalog", () => {
  it("Table: a row per item with its columns, opening a row, the next page", async () => {
    const open = jest.fn(), more = jest.fn();
    await render(<P.Table data={{ items: [{ id: "a", name: "Ann" }], next: "x" }} columns={cols} rr={rr("T.Rows")} onOpen={open} hasMore loadMore={more} />);
    expect(screen.getByText("Ann")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("item:T.Rows:a"));
    expect(open).toHaveBeenCalledWith({ id: "a", name: "Ann" });
    await fireEvent.press(screen.getByTestId("more:T.Rows"));
    expect(more).toHaveBeenCalled();
  });

  it("List: the rows of a list, labelled, with their actions", async () => {
    const actions = [{ key: "a", render: (row: any) => <Text>Remove {row.name}</Text> }];
    await render(<P.List data={[{ id: "b", name: "Bob" }]} rr={rr("T.L")} rowActions={actions}>{cols}</P.List>);
    expect(screen.getByTestId("item:T.L:b")).toBeTruthy();
    expect(screen.getByText("Bob")).toBeTruthy();
    expect(screen.getByText("Remove Bob")).toBeTruthy();
  });

  it("Card: its fields and actions, or the query's errors", async () => {
    const { rerender } = await render(<P.Card caption="Order" rr={rr("T.C")}>{[{ key: "1", label: "Status", node: <Text>open</Text> }]}</P.Card>);
    expect(screen.getByText("Order")).toBeTruthy();
    expect(screen.getByText("Status")).toBeTruthy();
    await rerender(<P.Card rr={rr("T.C")} errors={[{ name: "notFound", text: "No such order" }]} />);
    expect(screen.getByTestId("error:notFound")).toBeTruthy();
  });

  it("Form: submits, shows the command's errors by name", async () => {
    const submit = jest.fn().mockResolvedValue(false);
    await render(<P.Form caption="Book" rr={rr("T.F")} submit={submit} errors={["Enter the name"]} errorNames={["nameRequired"]}>{[]}</P.Form>);
    await fireEvent.press(screen.getByTestId("submit:T.F"));
    expect(submit).toHaveBeenCalled();
    expect(screen.getByTestId("error:nameRequired")).toBeTruthy();
  });

  it("Form with steps: one section a step, Back and Next, the last one submits", async () => {
    const submit = jest.fn().mockResolvedValue(true);
    const step = (key: string, label: string, input: string) => ({ key, label, node: <P.Section caption={label} rr={rr("T.S" + key)}>{[{ key: "i" + key, label: input, inputId: input, node: <Text>{input} input</Text> }]}</P.Section> });
    await render(<P.Form steps caption="Add" rr={rr("T.W")} submit={submit}>{[step("1", "Who", "Name"), step("2", "How to reach", "Phone")]}</P.Form>);
    expect(screen.getByText("Name input")).toBeTruthy();
    expect(screen.queryByText("Phone input")).toBeNull();
    expect(screen.queryByTestId("submit:T.W")).toBeNull();
    await fireEvent.press(screen.getByTestId("next"));
    expect(screen.getByText("Phone input")).toBeTruthy();
    expect(screen.getByText("Phone")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("submit:T.W"));
    expect(submit).toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId("back"));
    expect(screen.getByText("Name input")).toBeTruthy();
  });

  it("Edit and Confirm: a sheet opens with the form and closes when the command succeeds", async () => {
    for (const name of ["Edit", "Confirm"]) {
      const submit = jest.fn().mockResolvedValue(true);
      const Sheet = P[name];
      const { unmount } = await render(<Sheet caption="Cancel ride" rr={rr("T.E")} submit={submit}>{[{ key: "1", label: "Reason", node: <Text>why</Text> }]}</Sheet>);
      await fireEvent.press(screen.getByTestId("open:T.E"));
      expect(screen.getByTestId("sheet")).toBeTruthy();
      await fireEvent.press(screen.getByTestId("submit:T.E"));
      expect(submit).toHaveBeenCalled();
      expect(screen.queryByTestId("sheet")).toBeNull();
      await unmount();
    }
  });

  it("Button: runs its command", async () => {
    const submit = jest.fn();
    await render(<P.Button caption="Go online" rr={rr("T.B")} submit={submit} />);
    await fireEvent.press(screen.getByTestId("submit:T.B"));
    expect(submit).toHaveBeenCalled();
  });

  it("TextInput: the text entered; an optional one empty is none", async () => {
    const change = jest.fn();
    await render(<P.TextInput rr={{ root: rr("T.I").input("name") }} onChange={change} type="string?" />);
    await fireEvent.changeText(screen.getByTestId("input:T.I.name"), "Emma");
    await fireEvent.changeText(screen.getByTestId("input:T.I.name"), "");
    expect(change.mock.calls).toEqual([["Emma"], [null]]);
  });

  it("NumberInput: a number, an integer for int", async () => {
    const change = jest.fn();
    await render(<P.NumberInput rr={{ root: rr("T.N").input("n") }} onChange={change} type="int" />);
    await fireEvent.changeText(screen.getByTestId("input:T.N.n"), "4.7");
    expect(change).toHaveBeenLastCalledWith(4);
  });

  it("Checkbox: on and off", async () => {
    const change = jest.fn();
    await render(<P.Checkbox rr={{ root: rr("T.X").input("on") }} onChange={change} value={false} />);
    await fireEvent(screen.getByTestId("input:T.X.on"), "valueChange", true);
    expect(change).toHaveBeenCalledWith(true);
  });

  it("Select: the enumeration's values with their labels", async () => {
    const change = jest.fn();
    await render(<Screen><P.Select rr={{ root: rr("T.S").input("status") }} type="Status" value="open" onChange={change} /></Screen>);
    expect(screen.getByText("Done")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("input:T.S.status:done"));
    expect(change).toHaveBeenCalledWith("done");
  });

  it("Text, Tag, DateTime, Items: a field's value, labelled", async () => {
    await render(<Screen>
      <P.Text value="open" type="Status" rr={{ root: rr("T.t").input("a") }} />
      <P.Tag value="done" type="Status" rr={{ root: rr("T.g").input("b") }} />
      <P.DateTime value="2026-12-13T10:00:00Z" rr={{ root: rr("T.d").input("c") }} />
      <P.Items value={["open", "done"]} type="list<Status>" rr={{ root: rr("T.i").input("d") }} />
    </Screen>);
    expect(screen.getAllByText("Open").length).toBe(2); // the Text and the Items
    expect(screen.getByTestId("input:T.g.b")).toBeTruthy();
    expect(screen.getByTestId("input:T.d.c")).toBeTruthy();
    expect(screen.getAllByText("Done").length).toBe(2);
  });

  it("Menu, Link, Row, Stack, Section, Fields: their children; a link goes", async () => {
    const go = jest.fn();
    await render(<>
      <P.Menu>{[{ key: "1", node: <P.Link caption="Rides" go={go} rr={rr("T.k")} /> }]}</P.Menu>
      <P.Row rr={rr("T.r")}>{[{ key: "1", node: <Text>in a row</Text> }]}</P.Row>
      <P.Stack rr={rr("T.s")}>{[{ key: "1", node: <Text>stacked</Text> }]}</P.Stack>
      <P.Section caption="More" rr={rr("T.x")}>{[{ key: "1", node: <Text>section</Text> }]}</P.Section>
      <P.Fields rr={rr("T.f")}>{[{ key: "1", label: "Fare", node: <Text>12.50</Text> }]}</P.Fields>
    </>);
    await fireEvent.press(screen.getByText("Rides"));
    expect(go).toHaveBeenCalled();
    for (const t of ["in a row", "stacked", "section", "Fare", "12.50"]) expect(screen.getByText(t)).toBeTruthy();
  });
});

describe("the catalog's list", () => {
  it("primitives.json names exactly the primitives the catalog exports: the engine's check reads it", async () => {
    const listed = require("../primitives.json").std as string[];
    expect([...listed].sort()).toEqual(Object.keys(primitives).sort());
  });
});
