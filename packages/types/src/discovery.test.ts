import bs58 from "bs58";
import nacl from "tweetnacl";
import { describe, expect, it } from "vitest";
import { verifyDiscoveryAttestation, verifyResourceDiscovery } from "./attestation.js";
import {
  buildAttestationMessage,
  buildDiscoveryDocument,
  normalizeOrigin,
} from "./discovery.js";

describe("discovery attestation", () => {
  it("normalizes origin stably", () => {
    expect(normalizeOrigin("https://api.example.com/")).toBe("https://api.example.com");
    expect(normalizeOrigin("https://api.example.com:443")).toBe("https://api.example.com");
    expect(normalizeOrigin("http://localhost:3000")).toBe("http://localhost:3000");
  });

  it("builds a deterministic message regardless of resource order", () => {
    const a = buildAttestationMessage({
      owner: "Owner111111111111111111111111111111111",
      origin: "https://api.example.com",
      signedAt: 1700000000,
      resources: [
        { slug: "b-slug", path: "/b" },
        { slug: "a-slug", path: "/a" },
      ],
    });
    const b = buildAttestationMessage({
      owner: "Owner111111111111111111111111111111111",
      origin: "https://api.example.com/",
      signedAt: 1700000000,
      resources: [
        { slug: "a-slug", path: "/a" },
        { slug: "b-slug", path: "/b" },
      ],
    });
    expect(a).toBe(b);
    expect(a).toContain("unbundled.endpoint.attest.v1");
    expect(a).toContain("a-slug /a");
    expect(a.indexOf("a-slug")).toBeLessThan(a.indexOf("b-slug"));
  });

  it("verifies a wallet signMessage-compatible signature", () => {
    const kp = nacl.sign.keyPair();
    const owner = bs58.encode(kp.publicKey);
    const signedAt = 1700000000;
    const resources = [{ slug: "weather-api-v3", path: "/weather", owner }];
    const message = buildAttestationMessage({
      owner,
      origin: "http://localhost:3000",
      signedAt,
      resources,
    });
    const sig = nacl.sign.detached(new TextEncoder().encode(message), kp.secretKey);
    const doc = buildDiscoveryDocument({
      origin: "http://localhost:3000",
      resources,
      attestation: {
        owner,
        signature: bs58.encode(sig),
        signedAt,
        message,
      },
    });

    expect(verifyDiscoveryAttestation(doc, owner)).toEqual({ ok: true });
    expect(
      verifyResourceDiscovery({ doc, owner, slug: "weather-api-v3" }),
    ).toEqual({ ok: true });
    expect(verifyResourceDiscovery({ doc, owner, slug: "missing" }).ok).toBe(false);
  });
});
