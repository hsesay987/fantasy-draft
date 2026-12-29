// app/signup/page.tsx
"use client";

import { useState } from "react";
import { UsernameField, useUsernameCheck } from "../components/UsernameField";
import { useRouter } from "next/navigation";
import { AuthCard, AuthInput, AuthSubmit, GoogleOption, PasswordInput, postAuth } from "../components/AuthCard";
import { useAuth } from "../hooks/useAuth";
import { useTurnstile } from "../components/Turnstile";

export default function SignupPage() {
  const router = useRouter();
  const { setAuth } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const nameState = useUsernameCheck(username);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const human = useTurnstile();

  async function handleSignup() {
    setLoading(true);
    setMessage(null);
    setError(null);

    if (nameState.status !== "free") {
      setError(nameState.reason || "Pick a username first.");
      setLoading(false);
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match");
      setLoading(false);
      return;
    }

    try {
      await postAuth("signup", { email, password, name, username, turnstileToken: human.token }, "Signup failed");

      setMessage(
        "✅ Account created! Check your email to verify before logging in."
      );
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
      human.reset();
    }
  }

  async function handleGoogle(credential: string | undefined) {
    if (!credential) {
      setError("Google sign-up failed. Please try again.");
      return;
    }
    setLoading(true);
    setError(null);
    setMessage(null);
    try {
      const data = await postAuth("google", { credential }, "Google signup failed");
      setAuth(data.token, data.user);
      router.push("/");
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthCard big title="Sign Up" lead="Create an account to save drafts and play online." error={error} message={message}>
      <div className="mb-3">
        <UsernameField value={username} onChange={setUsername} state={nameState} />
      </div>
      <AuthInput value={name} onChange={setName} placeholder="Name (optional)" />
      <AuthInput type="email" value={email} onChange={setEmail} placeholder="Email" />
      <PasswordInput value={password} onChange={setPassword} shown={showPassword} onToggle={() => setShowPassword(!showPassword)} className="mb-3" />
      <AuthInput type={showPassword ? "text" : "password"} value={confirmPassword} onChange={setConfirmPassword} placeholder="Confirm password" className="mb-4" />

      {human.widget}
      <AuthSubmit busy={loading} busyText="Creating account..." disabled={!human.ready} onClick={handleSignup}>Create Account</AuthSubmit>
      <GoogleOption onCredential={handleGoogle} onError={() => setError("Google sign-up failed. Please try again.")} />

      <p className="mt-4 text-xs text-muted-foreground">
        Already have an account?{" "}
        <button onClick={() => router.push("/login")} className="underline hover:text-white">
          Log in
        </button>
      </p>
    </AuthCard>
  );
}
