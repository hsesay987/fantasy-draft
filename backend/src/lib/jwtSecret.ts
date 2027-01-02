/** The key that signs sign-in tokens. Production must set its own: this repo is public, so anyone could forge tokens with the fallback. */
export function jwtSecret(env: NodeJS.ProcessEnv = process.env): string {
  if (env.JWT_SECRET) return env.JWT_SECRET;
  if (env.NODE_ENV === "production") throw new Error("JWT_SECRET is not set");
  return "dev-secret";
}
