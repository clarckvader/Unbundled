import { describe, expect, it } from "vitest";
import { parseX402Config, X402ConfigSchema } from "./config.js";

describe("X402ConfigSchema", () => {
  it("accepts a minimal config and applies defaults", () => {
    const config = parseX402Config({
      resource: "weather-api",
      owner: "8pBa2DGLjumBxgoA5XeW9kzDQEmW3CvLysojwTP5N56w",
    });

    expect(config.resource).toBe("weather-api");
    expect(config.network).toBe("devnet");
    expect(config.persistReceipt).toBe(true);
  });

  it("rejects a missing resource with an actionable message", () => {
    expect(() => parseX402Config({ owner: "8pBa2DGLjumBxgoA5XeW9kzDQEmW3CvLysojwTP5N56w" })).toThrow(
      /resource/,
    );
  });

  it("rejects an owner that isn't a plausible base58 pubkey", () => {
    const result = X402ConfigSchema.safeParse({ resource: "weather-api", owner: "too-short" });
    expect(result.success).toBe(false);
  });

  it("rejects an invalid facilitatorUrl", () => {
    const result = X402ConfigSchema.safeParse({
      resource: "weather-api",
      owner: "8pBa2DGLjumBxgoA5XeW9kzDQEmW3CvLysojwTP5N56w",
      facilitatorUrl: "not-a-url",
    });
    expect(result.success).toBe(false);
  });
});
