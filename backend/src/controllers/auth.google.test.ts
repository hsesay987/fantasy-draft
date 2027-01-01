import { beforeEach, expect, it, vi } from "vitest";

const h = vi.hoisted(() => { process.env.GOOGLE_CLIENT_ID = "test"; return { payload: {} as any, updates: [] as any[] }; });
vi.mock("google-auth-library", () => ({ OAuth2Client: class { async verifyIdToken() { return { getPayload: () => h.payload }; } } }));
vi.mock("../lib/prisma", () => ({
  default: {
    user: {
      findUnique: async () => ({ id: "u1", email: "a@example.com", emailVerified: false, passwordHash: "set by a stranger" }),
      update: async (a: any) => { h.updates.push(a.data); return { id: "u1", email: "a@example.com" }; },
    },
    verificationToken: { deleteMany: async () => ({}) },
    passwordResetToken: { deleteMany: async () => ({}) },
  },
}));

import { googleAuth } from "./auth.controller";

const call = async () => {
  const res: any = { code: 200, status(c: number) { this.code = c; return this; }, json(b: any) { this.body = b; return this; } };
  await googleAuth({ body: { credential: "x" } } as any, res);
  return res;
};
beforeEach(() => { h.updates.length = 0; });

it("drops the password of an account whose email was never verified", async () => {
  h.payload = { email: "a@example.com", email_verified: true, sub: "1" };
  expect((await call()).body.token).toBeTruthy();
  expect(h.updates).toEqual([{ emailVerified: true, passwordHash: null }]);
});

it("refuses an email Google has not verified", async () => {
  h.payload = { email: "a@example.com", email_verified: false, sub: "1" };
  expect((await call()).code).toBe(400);
  expect(h.updates).toEqual([]);
});
