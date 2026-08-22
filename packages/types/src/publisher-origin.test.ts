import { describe, expect, it } from "vitest";
import { buildDiscoveryDocument } from "./discovery.js";
import { verifyPublisherBinding } from "./publisher-origin.js";

const owner = "HYRtkBWcVyuTJEFis1yjpUnHPW2UgtRQT4YijJe42XjK";

describe("publisher origin binding", () => {
  it("passes when discovery origin matches on-chain origin and slug is listed", () => {
    const doc = buildDiscoveryDocument({
      origin: "https://api.example.com",
      resources: [{ slug: "weather-api-v3", path: "/weather", owner }],
    });
    const result = verifyPublisherBinding({
      owner,
      slug: "weather-api-v3",
      discoveryDoc: doc,
      publisherOrigin: {
        discriminator: new Uint8Array(8),
        owner: owner as never,
        origin: "https://api.example.com",
        updatedAt: 1n,
        bump: 255,
        version: 1,
        reserved: new Uint8Array(32),
      },
    });
    expect(result).toEqual({ ok: true });
  });

  it("fails when slug is not listed", () => {
    const doc = buildDiscoveryDocument({
      origin: "https://api.example.com",
      resources: [{ slug: "other", path: "/x", owner }],
    });
    const result = verifyPublisherBinding({
      owner,
      slug: "weather-api-v3",
      discoveryDoc: doc,
      publisherOrigin: {
        discriminator: new Uint8Array(8),
        owner: owner as never,
        origin: "https://api.example.com",
        updatedAt: 1n,
        bump: 255,
        version: 1,
        reserved: new Uint8Array(32),
      },
    });
    expect(result.ok).toBe(false);
  });

  it("fails when on-chain origin is missing", () => {
    const doc = buildDiscoveryDocument({
      origin: "https://api.example.com",
      resources: [{ slug: "weather-api-v3", path: "/weather", owner }],
    });
    const result = verifyPublisherBinding({
      owner,
      slug: "weather-api-v3",
      discoveryDoc: doc,
      publisherOrigin: null,
    });
    expect(result).toEqual({
      ok: false,
      reason:
        "no on-chain publisher origin registered for this wallet — save API origin on-chain first",
    });
  });

  it("fails when origins mismatch", () => {
    const doc = buildDiscoveryDocument({
      origin: "https://live.example.com",
      resources: [{ slug: "weather-api-v3", path: "/weather", owner }],
    });
    const result = verifyPublisherBinding({
      owner,
      slug: "weather-api-v3",
      discoveryDoc: doc,
      publisherOrigin: {
        discriminator: new Uint8Array(8),
        owner: owner as never,
        origin: "https://other.example.com",
        updatedAt: 1n,
        bump: 255,
        version: 1,
        reserved: new Uint8Array(32),
      },
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toContain("does not match on-chain origin");
    }
  });
});
