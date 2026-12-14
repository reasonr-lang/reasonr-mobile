// The test bridge: the deep link hands the app to the driver, whose open
// shows a screen signed in as the step's caller; the hooks answer, and the
// app API's answers reach the driver with the page's generation.
import { render, screen, waitFor } from "@testing-library/react-native";
import { Linking } from "react-native";
import { Root, parsePath, testLink } from "@tycheg/reasonr-mobile";
import { primitives } from "@tycheg/reasonr-std-mobile";
import manifest from "./fixtures/admin.manifest.json";
import ordersView from "./fixtures/admin.orders.json";

const o1 = "0b5f1f9e-9d0c-4a8e-8a51-2c3d4e5f6a7b";
const bridge = "http://localhost:4799";

function respond(body: unknown, status = 200) {
  const text = () => Promise.resolve(JSON.stringify(body));
  const r = { ok: status < 300, status, text, json: () => Promise.resolve(body) } as Response;
  r.clone = () => r;
  return Promise.resolve(r);
}

describe("the test bridge", () => {
  it("reads the deep link and the page's address", () => {
    expect(testLink("shop://test?bridge=" + encodeURIComponent(bridge))).toBe(bridge);
    expect(testLink("shop://orders/1")).toBe("");
    expect(parsePath("/ui/Admin")).toEqual({ app: "Admin" });
    expect(parsePath(`/ui/Admin/Ordering.Order?orderId=${encodeURIComponent(JSON.stringify(o1))}&n=2&_after=7`)).toEqual({
      app: "Admin", start: { screen: "Ordering.Order", params: { orderId: o1, n: 2 }, after: "7" },
    });
  });

  it("shows the driver's page and answers its commands", async () => {
    const commands: { id: number; op: string; args: Record<string, unknown> }[] = [
      { id: 1, op: "open", args: { base: "http://engine.test", path: "/ui/Admin/Ordering.AdminOrders", session: { authorization: "Test role=admin", me: "", label: "admin" } } },
    ];
    const done: Record<number, unknown> = {};
    const events: { kind: string; gen: number; method: string; url: string; status: number }[] = [];
    const auth: string[] = [];
    globalThis.fetch = jest.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      if (url.origin === bridge) {
        if (url.pathname === "/next") {
          const c = commands.shift();
          return c ? respond(c) : new Promise((r) => setTimeout(() => r(respond(null, 204)), 20));
        }
        const body = JSON.parse(String(init?.body));
        if (url.pathname === "/done") done[body.id] = body.result ?? body.error;
        if (url.pathname === "/event") events.push(body);
        return respond(null, 204);
      }
      auth.push(((init?.headers ?? {}) as Record<string, string>).Authorization ?? "");
      const p = url.pathname;
      if (p === "/app/_login") return respond({ test: true });
      if (p === "/app/Admin") return respond(manifest);
      if (p.startsWith("/app/Admin/screens/Ordering.AdminOrders.")) return respond(ordersView);
      if (p === "/app/Admin/Ordering.AdminOrders") {
        return respond({ nodes: { "3": { data: { items: [{ orderId: o1, status: "searching", price: { amount: "12.50", currency: "USD" }, placedAt: "2026-12-13T10:00:00Z" }], next: null } } } });
      }
      return respond({ error: "none" }, 404);
    }) as unknown as typeof fetch;
    jest.spyOn(Linking, "getInitialURL").mockResolvedValue("shop://test?bridge=" + encodeURIComponent(bridge));

    await render(<Root base="http://unused.test" app="Other" primitives={primitives} />);
    await waitFor(() => expect(screen.getByTestId("screen:Admin.Ordering.AdminOrders")).toBeTruthy());
    expect(done[1]).toBe(1);
    expect(auth).toContain("Test role=admin");
    await waitFor(() => expect(events.some((e) => e.kind === "response" && e.gen === 1 && e.url.startsWith("http://engine.test/app/Admin/Ordering.AdminOrders?"))).toBe(true));

    const result = screen.getByTestId(/^result:.*Order/).props.testID as string;
    commands.push(
      { id: 2, op: "receipts", args: {} },
      { id: 3, op: "value", args: { label: result } },
      { id: 4, op: "hasInput", args: { label: "input:nowhere" } },
    );
    await waitFor(() => expect(done[4]).toBe(false));
    expect(done[2]).toContain("screen:Ordering.AdminOrders");
    expect(JSON.parse(String(done[3])).items[0].orderId).toBe(o1);
  });
});
