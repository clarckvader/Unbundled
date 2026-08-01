import { beforeEach, describe, expect, it, vi } from "vitest";
import type { X402Config } from "@20thcenturyboys/unbundled-x402-types";

const fetchMaybeResourcePDA = vi.fn();
const fetchMaybeReceiptPDA = vi.fn();

vi.mock("@20thcenturyboys/unbundled-x402-types", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@20thcenturyboys/unbundled-x402-types")>();
  return {
    ...actual,
    fetchMaybeResourcePDA: (...args: unknown[]) => fetchMaybeResourcePDA(...args),
    fetchMaybeReceiptPDA: (...args: unknown[]) => fetchMaybeReceiptPDA(...args),
  };
});

const { protectResource, hasValidAccess } = await import("./protectResource.js");
const { clearCache } = await import("./cache.js");

const OWNER = "8pBa2DGLjumBxgoA5XeW9kzDQEmW3CvLysojwTP5N56w";
const BUYER = "FyUySeMqYMXLyJTKiaK1iVdM2d5qbPdafZ68AsRHRbrt";

const config: X402Config = {
  resource: "weather-api",
  owner: OWNER,
  network: "devnet",
  persistReceipt: true,
  clockSkewGraceSeconds: 120,
};

const THIRTY_DAYS = 30n * 24n * 60n * 60n;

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
  accessDuration: THIRTY_DAYS,
  totalRenewals: 0n,
  version: 1,
};

function nowSeconds(): bigint {
  return BigInt(Math.floor(Date.now() / 1000));
}

function receipt(expiresAt: bigint) {
  return {
    resource: "x",
    buyer: BUYER,
    amountPaid: 1_000_000n,
    paidAt: 0n,
    bump: 255,
    expiresAt,
    lastPaidAt: 0n,
    renewals: 0,
    version: 1,
  };
}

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

  it("returns 402 pointing at purchase_resource when the claimed payer has no receipt", async () => {
    fetchMaybeResourcePDA.mockResolvedValue({ exists: true, data: activeResourceData });
    fetchMaybeReceiptPDA.mockResolvedValue({ exists: false });

    const result = await protectResource({
      method: "GET",
      headers: { "x-payment": base64Payment(BUYER) },
      config,
    });

    expect(result.allow).toBe(false);
    if (!result.allow) {
      expect(result.status).toBe(402);
      expect(result.body).toMatchObject({ reason: "no_receipt" });
      expect((result.body as { accepts: { instruction: string }[] }).accepts[0].instruction).toBe(
        "purchase_resource",
      );
    }
  });

  it("allows access when the receipt has not expired yet", async () => {
    fetchMaybeResourcePDA.mockResolvedValue({ exists: true, data: activeResourceData });
    fetchMaybeReceiptPDA.mockResolvedValue({
      exists: true,
      data: receipt(nowSeconds() + THIRTY_DAYS),
    });

    const result = await protectResource({
      method: "GET",
      headers: { "X-Payment": base64Payment(BUYER) },
      config,
    });

    expect(result.allow).toBe(true);
  });

  it("allows access forever when the receipt is perpetual", async () => {
    fetchMaybeResourcePDA.mockResolvedValue({
      exists: true,
      data: { ...activeResourceData, accessDuration: 0n },
    });
    fetchMaybeReceiptPDA.mockResolvedValue({ exists: true, data: receipt(0n) });

    const result = await protectResource({
      method: "GET",
      headers: { "X-Payment": base64Payment(BUYER) },
      config,
    });

    expect(result.allow).toBe(true);
  });

  it("returns 402 pointing at renew_access when the receipt has expired", async () => {
    fetchMaybeResourcePDA.mockResolvedValue({ exists: true, data: activeResourceData });
    fetchMaybeReceiptPDA.mockResolvedValue({
      exists: true,
      data: receipt(nowSeconds() - THIRTY_DAYS),
    });

    const result = await protectResource({
      method: "GET",
      headers: { "X-Payment": base64Payment(BUYER) },
      config,
    });

    expect(result.allow).toBe(false);
    if (!result.allow) {
      expect(result.status).toBe(402);
      expect(result.body).toMatchObject({ reason: "access_expired" });
      expect((result.body as { accepts: { instruction: string }[] }).accepts[0].instruction).toBe(
        "renew_access",
      );
    }
  });
});

describe("hasValidAccess", () => {
  it("treats expiresAt === 0 as perpetual", () => {
    expect(hasValidAccess({ expiresAt: 0n }, { nowSeconds: nowSeconds() })).toBe(true);
  });

  it("tolerates small clock skew around the expiry boundary", () => {
    const now = nowSeconds();
    // Venció hace 30s: dentro del grace period por defecto de 120s.
    expect(hasValidAccess({ expiresAt: now - 30n }, { nowSeconds: now })).toBe(true);
    // Venció hace 10 minutos: fuera del grace period.
    expect(hasValidAccess({ expiresAt: now - 600n }, { nowSeconds: now })).toBe(false);
  });

  it("honours a custom grace period", () => {
    const now = nowSeconds();
    expect(hasValidAccess({ expiresAt: now - 30n }, { nowSeconds: now, graceSeconds: 0 })).toBe(
      false,
    );
  });
});
