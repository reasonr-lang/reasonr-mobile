// The assistant's chat on the phone: an answer with its instruction's
// link, a proposed command run once the user confirms it.
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { AssistantChat, type Api } from "@tycheg/reasonr-mobile";

describe("the assistant's chat on the phone", () => {
  it("answers with a link, proposes a command and runs it once confirmed", async () => {
    const assistant = jest.fn()
      .mockResolvedValueOnce({ reply: "I will assign car 101.", links: [{ title: "Assigning a car", url: "https://docs/assign.en.md" }],
        proposal: { id: "p1", tool: "Dispatch.Job.Assign", title: "Assign a unit", args: {} } })
      .mockResolvedValueOnce({ reply: "Done: Assign a unit." });
    await render(<AssistantChat api={{ assistant } as unknown as Api} />);
    await fireEvent.press(screen.getByTestId("assistant:open"));
    await fireEvent.changeText(screen.getByTestId("assistant:input"), "assign car 101");
    await fireEvent.press(screen.getByTestId("assistant:send"));
    await waitFor(() => expect(screen.getByText("I will assign car 101.")).toBeTruthy());
    expect(screen.getByText("Assigning a car")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("assistant:confirm"));
    await waitFor(() => expect(screen.getByText("Done: Assign a unit.")).toBeTruthy());
    expect(assistant).toHaveBeenLastCalledWith({ confirm: "p1" });
    expect(screen.queryByTestId("assistant:confirm")).toBeNull();
  });
});
