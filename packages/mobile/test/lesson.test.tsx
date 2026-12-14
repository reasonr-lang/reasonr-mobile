// A lesson on the phone: the panel shows the checklist's current step and
// the app signs in as its caller on its screen; an exam's step says only
// that it is the trainee's turn.
import { render, screen, waitFor } from "@testing-library/react-native";
import { LessonMode, lessonLink } from "@tycheg/reasonr-mobile";
import { primitives } from "@tycheg/reasonr-std-mobile";
import manifest from "./fixtures/admin.manifest.json";
import ordersView from "./fixtures/admin.orders.json";

function boardState(exam: boolean) {
  return {
    version: 3, exam, current: "An approved driver goes on duty", phase: "running", waiting: 2,
    tests: [{ name: "An approved driver goes on duty", lesson: "Your first shift" }],
    steps: [
      { n: 1, kind: "command", status: "done", system: true },
      { n: 2, kind: "command", status: "waiting", hint: "Open Shift and press Go on duty.", who: "Driver 9f1c", auth: "Test actor=Drivers.Driver:9f1c",
        places: [{ app: "Admin", screen: "Ordering.AdminOrders" }] },
    ],
  };
}

describe("a lesson on the phone", () => {
  it("reads the lesson's deep link", () => {
    expect(lessonLink("fareline-driver://test/lesson?board=http%3A%2F%2Flocalhost%3A7357&engine=http%3A%2F%2Flocalhost%3A8080")).toEqual({
      board: "http://localhost:7357", engine: "http://localhost:8080" });
    expect(lessonLink("fareline-driver://test?bridge=x")).toBeNull();
  });

  for (const exam of [false, true]) {
    it(exam ? "an exam's step without its text" : "shows the step's text and signs in as its caller", async () => {
      const asked: string[] = [];
      globalThis.fetch = jest.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        asked.push(url + " " + (((init?.headers ?? {}) as Record<string, string>).Authorization ?? ""));
        const ok = (b: unknown) => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(b), text: () => Promise.resolve(JSON.stringify(b)) } as Response);
        if (url.endsWith("/_manual/state")) return ok(boardState(exam));
        if (url.endsWith("/app/_login")) return ok({ test: true });
        if (url.endsWith("/app/Admin")) return ok(manifest);
        if (url.includes("/app/Admin/screens/")) return ok(ordersView);
        return ok({ nodes: {} });
      }) as unknown as typeof fetch;
      await render(<LessonMode board="http://localhost:7357" engine="http://engine.test" base="" app="Admin" primitives={primitives} />);
      await waitFor(() => expect(screen.getByTestId("lesson:hint").props.children).toBe(exam ? "Step 2: your turn in the app." : "Open Shift and press Go on duty."));
      await waitFor(() => expect(asked.some((a) => a.startsWith("http://engine.test/app/Admin Test actor=Drivers.Driver:9f1c"))).toBe(true));
    });
  }
});
