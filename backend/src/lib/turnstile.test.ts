import { describe, expect, it, vi } from "vitest";
import { verifyTurnstile } from "./turnstile";

const reply = (body: unknown, ok = true) => vi.fn(async () => ({ ok, status: ok ? 200 : 500, json: async () => body })) as any;

describe("verifyTurnstile", () => {
  it("passes everything when no secret is set", async () => {
    const f = reply({ success: false });
    expect(await verifyTurnstile(undefined, "1.2.3.4", undefined, f)).toBe(true);
    expect(f).not.toHaveBeenCalled();
  });
  it("rejects a missing token without calling Cloudflare", async () => {
    const f = reply({ success: true });
    expect(await verifyTurnstile("", "1.2.3.4", "s", f)).toBe(false);
    expect(await verifyTurnstile(42, "1.2.3.4", "s", f)).toBe(false);
    expect(f).not.toHaveBeenCalled();
  });
  it("follows Cloudflare's answer and sends the secret, token and IP", async () => {
    const yes = reply({ success: true });
    expect(await verifyTurnstile("tok", "1.2.3.4", "s", yes)).toBe(true);
    const sent = String((yes.mock.calls[0] as any[])[1].body);
    expect(sent).toContain("secret=s");
    expect(sent).toContain("response=tok");
    expect(sent).toContain("remoteip=1.2.3.4");
    expect(await verifyTurnstile("tok", "1.2.3.4", "s", reply({ success: false }))).toBe(false);
  });
  it("lets the request through when Cloudflare is down", async () => {
    expect(await verifyTurnstile("tok", "1.2.3.4", "s", reply({}, false))).toBe(true);
    expect(await verifyTurnstile("tok", "1.2.3.4", "s", vi.fn(async () => { throw new Error("net"); }) as any)).toBe(true);
  });
});
