import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/env", () => ({ env: { secretsKey: "test-secret-0123456789abcdef0123456789", anthropicKey: undefined } }));

const { maskSecret, openSecret, sealSecret } = await import("./secrets");

describe("tenant secrets", () => {
  const key = "sk-ant-api03-AbCdEfGhIjKlMnOpQrStUvWxYz0123456789-XyZ9";
  it("round-trips and never stores the plain value", () => {
    const sealed = sealSecret("org_a", "anthropic_api_key", key);
    expect(sealed).not.toContain(key);
    expect(sealed.startsWith("v1:")).toBe(true);
    expect(openSecret("org_a", "anthropic_api_key", sealed)).toBe(key);
    // a fresh IV each time
    expect(sealSecret("org_a", "anthropic_api_key", key)).not.toBe(sealed);
  });
  it("is bound to the company: a value copied to another tenant does not open", () => {
    const sealed = sealSecret("org_a", "anthropic_api_key", key);
    expect(openSecret("org_b", "anthropic_api_key", sealed)).toBeNull();
  });
  it("rejects tampered or malformed values", () => {
    const [v, iv, tag, ct] = sealSecret("org_a", "anthropic_api_key", key).split(":");
    const flipped = Buffer.from(ct!, "base64");
    flipped[0] = flipped[0]! ^ 1;
    expect(openSecret("org_a", "anthropic_api_key", [v, iv, tag, flipped.toString("base64")].join(":"))).toBeNull();
    expect(openSecret("org_a", "anthropic_api_key", "garbage")).toBeNull();
  });
  it("masks keys", () => {
    expect(maskSecret(key)).toBe("sk-ant-api03-…XyZ9");
    expect(maskSecret("short")).toBe("…");
  });
});
