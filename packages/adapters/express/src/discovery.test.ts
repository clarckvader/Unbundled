import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@20thcenturyboys/unbundled-x402-core", () => ({
  protectResource: vi.fn(async () => ({ allow: true })),
}));

const {
  withX402,
  mountUnbundledDiscovery,
  clearDiscoveryRegistry,
  listDiscoveryResources,
} = await import("./index.js");

afterEach(() => {
  clearDiscoveryRegistry();
});

describe("discovery registration", () => {
  it("registers resources when withX402 is given a path", () => {
    const owner = "8pBa2DGLjumBxgoA5XeW9kzDQEmW3CvLysojwTP5N56w";
    withX402({ resource: "weather-api-v3", owner }, { path: "/weather" });
    expect(listDiscoveryResources()).toEqual([
      {
        slug: "weather-api-v3",
        path: "/weather",
        owner,
        network: "devnet",
      },
    ]);
  });

  it("mountUnbundledDiscovery serves the discovery JSON", async () => {
    const owner = "8pBa2DGLjumBxgoA5XeW9kzDQEmW3CvLysojwTP5N56w";
    withX402({ resource: "weather-api-v3", owner }, { path: "/weather" });

    type RouteHandler = (req: unknown, res: { json: (body: unknown) => void; setHeader: () => void }) => void;
    const routes = new Map<string, RouteHandler>();
    const app = {
      get(path: string, handler: RouteHandler) {
        routes.set(path, handler);
      },
    };

    mountUnbundledDiscovery(app as never, { origin: "http://localhost:3000" });

    const handler = routes.get("/.well-known/unbundled.json");
    expect(handler).toBeTypeOf("function");

    let body: unknown;
    handler?.(
      {},
      {
        setHeader: () => undefined,
        json: (value: unknown) => {
          body = value;
        },
      },
    );

    expect(body).toMatchObject({
      version: 1,
      origin: "http://localhost:3000",
      resources: [
        {
          slug: "weather-api-v3",
          path: "/weather",
          owner,
        },
      ],
    });
  });
});
