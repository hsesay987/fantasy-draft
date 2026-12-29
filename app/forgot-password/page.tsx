"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AuthCard, AuthInput, AuthSubmit, postAuth } from "../components/AuthCard";
import { useTurnstile } from "../components/Turnstile";

export default function ForgotPasswordPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const human = useTurnstile();

  async function handleSubmit() {
    setLoading(true);
    setError(null);
    setMessage(null);

    try {
      const data = await postAuth("forgot-password", { email, turnstileToken: human.token }, "Could not send reset email.");
      setMessage(data.message || "If the email exists, a reset link was sent.");
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
      human.reset();
    }
  }

  return (
    <AuthCard title="Forgot password" lead="Enter your email to receive a reset link." error={error} message={message}>
      <AuthInput type="email" value={email} onChange={setEmail} placeholder="Email" className="mb-4" />

      {human.widget}
      <AuthSubmit busy={loading} busyText="Sending..." disabled={!human.ready} onClick={handleSubmit}>Send reset link</AuthSubmit>

      <p className="mt-4 text-xs text-muted-foreground text-center">
        Remembered your password?{" "}
        <button onClick={() => router.push("/login")} className="underline hover:text-white">
          Back to login
        </button>
      </p>
    </AuthCard>
  );
}
