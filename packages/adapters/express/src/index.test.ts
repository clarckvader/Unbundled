import { describe, expect, it, vi } from "vitest";

const protectResource = vi.fn();
vi.mock("@20thcenturyboys/unbundled-x402-core", () => ({ protectResource: (...args: unknown[]) => protectResource(...args) }));

const { withX402 } = await import("./index.js");

function mockRes() {
  const res: Record<string, unknown> = {};
  res.status = vi.fn(() => res);
  res.set = vi.fn(() => res);
  res.json = vi.fn(() => res);
  return res as unknown as {
    status: ReturnType<typeof vi.fn>;
    set: ReturnType<typeof vi.fn>;
    json: ReturnType<typeof vi.fn>;
  };
}

const CONFIG = { resource: "weather-api", owner: "8pBa2DGLjumBxgoA5XeW9kzDQEmW3CvLysojwTP5N56w" };

describe("withX402", () => {
  it("calls next() when protectResource allows access", async () => {
    protectResource.mockResolvedValue({ allow: true });
    const middleware = withX402(CONFIG);
    const next = vi.fn();
    const res = mockRes();

    await middleware({ method: "GET", headers: {} } as never, res as never, next);

    expect(next).toHaveBeenCalledOnce();
    expect(res.status).not.toHaveBeenCalled();
  });

  it("writes the status/headers/body when protectResource denies access", async () => {
    protectResource.mockResolvedValue({
      allow: false,
      status: 402,
      headers: { "content-type": "application/json" },
      body: { error: "payment_required" },
    });
    const middleware = withX402(CONFIG);
    const next = vi.fn();
    const res = mockRes();

    await middleware({ method: "GET", headers: {} } as never, res as never, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(402);
    expect(res.set).toHaveBeenCalledWith({ "content-type": "application/json" });
    expect(res.json).toHaveBeenCalledWith({ error: "payment_required" });
  });
});
