// app/login/page.tsx
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "../hooks/useAuth";
import { AuthCard, AuthInput, AuthSubmit, GoogleOption, PasswordInput, postAuth } from "../components/AuthCard";

/** Where to go after signing in: the page that sent them here (`?next=/creations`), only ever a path on this site. */
function nextPath() {
  const n = typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("next");
  return n && n.startsWith("/") && !n.startsWith("//") && !n.startsWith("/\\") ? n : "/";
}

export default function LoginPage() {
  const router = useRouter();
  const { setAuth } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [info, setInfo] = useState<string | null>(null);

  /** Runs one request with the button busy, showing its error if it fails. */
  async function run(work: () => Promise<void>) {
    setLoading(true);
    setError(null);
    setInfo(null);
    try {
      await work();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  const signIn = (route: string, body: Record<string, unknown>, fallback: string) =>
    run(async () => {
      const data = await postAuth(route, body, fallback);
      setAuth(data.token, data.user);
      router.push(nextPath());
    });

  const handleLogin = () => signIn("login", { email, password }, "Login failed");

  function handleGoogle(credential: string | undefined) {
    if (!credential) return setError("Google sign-in failed. Please try again.");
    void signIn("google", { credential }, "Google login failed");
  }

  function handleResendVerification() {
    if (!email) return setError("Enter your email first.");
    void run(async () => {
      const data = await postAuth("resend-verification", { email }, "Unable to resend email.");
      setInfo(data.message || "Verification email sent.");
    });
  }

  return (
    <AuthCard big title="Log In" lead="Log in to save drafts and play online." error={error} message={info}>
      <AuthInput type="email" value={email} onChange={setEmail} placeholder="Email" />
      <PasswordInput value={password} onChange={setPassword} shown={showPassword} onToggle={() => setShowPassword((v) => !v)} className="mb-1" />
      <div className="mb-4 flex justify-end">
        <button onClick={() => router.push("/forgot-password")} className="text-xs text-secondary hover:text-white underline">
          Forgot password?
        </button>
      </div>

      <AuthSubmit busy={loading} busyText="Logging in..." onClick={handleLogin}>Log In</AuthSubmit>
      <GoogleOption onCredential={handleGoogle} onError={() => setError("Google login failed. Please try again.")} />

      <div className="mt-4 text-xs text-muted-foreground space-y-1">
        <p>
          Need a new verification email?{" "}
          <button onClick={handleResendVerification} className="underline hover:text-white" disabled={loading}>
            Resend
          </button>
        </p>
      </div>

      <p className="mt-4 text-xs text-muted-foreground">
        No account?{" "}
        <button onClick={() => router.push("/signup")} className="underline hover:text-white">
          Sign up
        </button>
      </p>
    </AuthCard>
  );
}
