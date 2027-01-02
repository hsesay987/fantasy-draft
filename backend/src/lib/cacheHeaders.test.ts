import { describe, expect, it } from "vitest";
import { publicFor } from "./cacheHeaders";

function fakeRes(status: number) {
  const headers: Record<string, string> = {};
  const res: any = { statusCode: status, setHeader: (k: string, v: string) => { headers[k.toLowerCase()] = v; }, json: () => res };
  return { res, headers };
}

describe("publicFor", () => {
  it("lets browsers keep a good answer for the given seconds", () => {
    const { res, headers } = fakeRes(200);
    publicFor(60)({} as any, res, () => {});
    res.json({ ok: true });
    expect(headers["cache-control"]).toBe("public, max-age=60, stale-while-revalidate=120");
  });

  it("never lets an error be kept", () => {
    const { res, headers } = fakeRes(500);
    publicFor(60)({} as any, res, () => {});
    res.json({ error: "x" });
    expect(headers["cache-control"]).toBe("no-store");
  });
});
