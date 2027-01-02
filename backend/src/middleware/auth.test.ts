import { expect, it, vi } from "vitest";
import jwt from "jsonwebtoken";
vi.mock("../lib/prisma", () => ({ default: {} }));

import { authOptional, authRequired } from "./auth";
import { endSessionsBefore } from "../lib/sessions";
import { jwtSecret } from "../lib/jwtSecret";

const run = (guard: typeof authRequired, iat: number) => {
  const req: any = { headers: { authorization: `Bearer ${jwt.sign({ userId: "u1", iat }, jwtSecret())}` } };
  const res: any = { code: 200, status(c: number) { this.code = c; return this; }, json() { return this; } };
  guard(req, res, () => {});
  return { code: res.code, userId: req.userId };
};

it("turns away a sign-in from before the password changed, and takes a newer one", () => {
  const now = Math.floor(Date.now() / 1000);
  expect(run(authRequired, now - 60)).toEqual({ code: 200, userId: "u1" });
  endSessionsBefore("u1", new Date(now * 1000));
  expect(run(authRequired, now - 60)).toEqual({ code: 401, userId: undefined });
  expect(run(authOptional, now - 60).userId).toBeUndefined();
  expect(run(authRequired, now)).toEqual({ code: 200, userId: "u1" });
});
