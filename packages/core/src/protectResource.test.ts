import { beforeEach, describe, expect, it, vi } from "vitest";
import type { X402Config } from "@unbundled/types";

const fetchMaybeResourcePDA = vi.fn();
const fetchMaybeReceiptPDA = vi.fn();

vi.mock("@unbundled/types", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@unbundled/types")>();
  return {
    ...actual,
    fetchMaybeResourcePDA: (...args: unknown[]) => fetchMaybeResourcePDA(...args),
    fetchMaybeReceiptPDA: (...args: unknown[]) => fetchMaybeReceiptPDA(...args),
  };
});

const { protectResource } = await import("./protectResource.js");
const { clearCache } = await import("./cache.js");

const OWNER = "8pBa2DGLjumBxgoA5XeW9kzDQEmW3CvLysojwTP5N56w";
const BUYER = "FyUySeMqYMXLyJTKiaK1iVdM2d5qbPdafZ68AsRHRbrt";

const config: X402Config = {
  resource: "weather-api",
  owner: OWNER,
  network: "devnet",
  persistReceipt: true,
};

const activeResourceData = {
  owner: OWNER,
  slug: "weather-api",
  mint: "So11111111111111111111111111111111111111112",
  price: 1_000_000n,
  recipients: [],
  recipientCount: 1,
  active: true,
  totalRevenue: 0n,
  totalPurchases: 0n,
  createdAt: 0n,
  updatedAt: 0n,
  bump: 255,
};

function base64Payment(payer: string): string {
  return Buffer.from(JSON.stringify({ payer })).toString("base64");
}

beforeEach(() => {
  fetchMaybeResourcePDA.mockReset();
  fetchMaybeReceiptPDA.mockReset();
  clearCache();
});

describe("protectResource", () => {
  it("returns 404 when the resource does not exist", async () => {
    fetchMaybeResourcePDA.mockResolvedValue({ exists: false });

    const result = await protectResource({ method: "GET", headers: {}, config });

    expect(result.allow).toBe(false);
    if (!result.allow) expect(result.status).toBe(404);
  });

  it("returns 404 when the resource is inactive", async () => {
    fetchMaybeResourcePDA.mockResolvedValue({
      exists: true,
      data: { ...activeResourceData, active: false },
    });

    const result = await protectResource({ method: "GET", headers: {}, config });

    expect(result.allow).toBe(false);
    if (!result.allow) expect(result.status).toBe(404);
  });

  it("returns 402 with a challenge when there is no X-PAYMENT header", async () => {
    fetchMaybeResourcePDA.mockResolvedValue({ exists: true, data: activeResourceData });

    const result = await protectResource({ method: "GET", headers: {}, config });

    expect(result.allow).toBe(false);
    if (!result.allow) {
      expect(result.status).toBe(402);
      expect(result.body).toMatchObject({ error: "payment_required" });
    }
  });

  it("returns 402 when the claimed payer has no receipt", async () => {
    fetchMaybeResourcePDA.mockResolvedValue({ exists: true, data: activeResourceData });
    fetchMaybeReceiptPDA.mockResolvedValue({ exists: false });

    const result = await protectResource({
      method: "GET",
      headers: { "x-payment": base64Payment(BUYER) },
      config,
    });

    expect(result.allow).toBe(false);
    if (!result.allow) expect(result.status).toBe(402);
  });

  it("allows access when the payer's receipt exists", async () => {
    fetchMaybeResourcePDA.mockResolvedValue({ exists: true, data: activeResourceData });
    fetchMaybeReceiptPDA.mockResolvedValue({ exists: true, data: { resource: "x", buyer: BUYER } });

    const result = await protectResource({
      method: "GET",
      headers: { "X-Payment": base64Payment(BUYER) },
      config,
    });

    expect(result.allow).toBe(true);
  });
});
