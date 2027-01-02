import { expect, it } from "vitest";
import { jwtSecret } from "./jwtSecret";

it("uses the configured secret, and refuses to start production without one", () => {
  expect(jwtSecret({ NODE_ENV: "production", JWT_SECRET: "s" })).toBe("s");
  expect(jwtSecret({ NODE_ENV: "development" })).toBe("dev-secret");
  expect(() => jwtSecret({ NODE_ENV: "production" })).toThrow("JWT_SECRET");
});
