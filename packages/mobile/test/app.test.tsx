// The mobile runtime: the test sign-in, the app's menu, a screen with its
// data, its labels as the phone's testIDs, a command and its result.
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { App } from "@tycheg/reasonr-mobile";
import { primitives } from "@tycheg/reasonr-std-mobile";
import manifest from "./fixtures/admin.manifest.json";
import ordersView from "./fixtures/admin.orders.json";

const o1 = "0b5f1f9e-9d0c-4a8e-8a51-2c3d4e5f6a7b";
let calls: { method: string; url: string; auth?: string; body?: unknown }[] = [];

function respond(body: unknown, status = 200) {
  return Promise.resolve({ ok: status < 300, status, text: () => Promise.resolve(JSON.stringify(body)) } as Response);
}

beforeEach(() => {
  calls = [];
  globalThis.fetch = jest.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const headers = (init?.headers ?? {}) as Record<string, string>;
    calls.push({ method: init?.method ?? "GET", url: url.pathname + url.search, auth: headers.Authorization, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    const p = url.pathname;
    if (p === "/app/_login") return respond({ test: true });
    if (p === "/app/Admin") return respond(manifest);
    if (p.startsWith("/app/Admin/screens/Ordering.AdminOrders.")) return respond(ordersView);
    if (p === "/app/Admin/Ordering.AdminOrders") {
      return respond({ nodes: { "3": { data: { items: [{ orderId: o1, status: "searching", price: { amount: "12.50", currency: "USD" }, placedAt: "2026-12-13T10:00:00Z" }], next: null } } } });
    }
    if (init?.method === "POST") return respond({ status: "accepted", position: "7", notifications: [] });
    return respond({ error: "none" }, 404);
  }) as unknown as typeof fetch;
});

describe("the mobile runtime", () => {
  it("signs in as an actor in test mode, shows the menu and opens a screen with its data", async () => {
    await render(<App base="http://engine.test" app="Admin" primitives={primitives} />);
    await waitFor(() => expect(screen.getByTestId("login")).toBeTruthy());
    await fireEvent.changeText(screen.getByTestId("login:actor"), "Staff");
    await fireEvent.changeText(screen.getByTestId("login:id"), "s1");
    await fireEvent.changeText(screen.getByTestId("login:roles"), "admin");
    await fireEvent.press(screen.getByTestId("login:submit"));
    await waitFor(() => expect(screen.getByTestId("menu:Admin")).toBeTruthy());
    expect(calls.find((c) => c.url === "/app/Admin")?.auth).toBe("Test actor=Staff:s1, role=admin");
    await fireEvent.press(screen.getByTestId("link:Ordering.AdminOrders"));
    await waitFor(() => expect(screen.getByTestId("screen:Admin.Ordering.AdminOrders")).toBeTruthy());
    const result = screen.getByTestId(/^result:.*Order/);
    expect(JSON.parse(result.props.accessibilityValue.text).items[0].orderId).toBe(o1);
    expect(screen.getByTestId(`item:${result.props.testID.slice("result:".length)}:${o1}`)).toBeTruthy();
    await fireEvent.press(screen.getByTestId("back"));
    await waitFor(() => expect(screen.getByTestId("menu:Admin")).toBeTruthy());
  });

  // The core repeats a request the engine is out of reach for (retryWaits,
  // about 6 s in all) before the app says so.
  it("says what is wrong when the engine cannot be reached", async () => {
    globalThis.fetch = jest.fn(() => Promise.reject(new Error("network down"))) as unknown as typeof fetch;
    await render(<App base="http://engine.test" app="Admin" primitives={primitives} />);
    await waitFor(() => expect(screen.getByTestId("problem")).toBeTruthy(), { timeout: 10000 });
  }, 15000);
});
