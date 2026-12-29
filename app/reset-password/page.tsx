"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AuthCard, AuthInput, AuthSubmit, postAuth } from "../components/AuthCard";

function ResetPasswordContent() {
  const params = useSearchParams();
  const router = useRouter();
  const token = params.get("token");

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!token) {
      setError("Missing or invalid reset token.");
    }
  }, [token]);

  async function handleReset() {
    if (!token) {
      setError("Missing reset token.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setLoading(true);
    setError(null);
    setMessage(null);

    try {
      const data = await postAuth("reset-password", { token, password }, "Reset failed.");
      setMessage(data.message || "Password reset successful.");
      setTimeout(() => router.push("/login"), 1500);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthCard title="Reset password" lead="Choose a new password to finish resetting your account." error={error} message={message}>
      <AuthInput type="password" value={password} onChange={setPassword} placeholder="New password" />
      <AuthInput type="password" value={confirmPassword} onChange={setConfirmPassword} placeholder="Confirm new password" className="mb-4" />
      <AuthSubmit busy={loading} busyText="Resetting..." disabled={!token} onClick={handleReset}>Reset password</AuthSubmit>
    </AuthCard>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen text-foreground flex items-center justify-center p-6">
          <div className="w-full max-w-md rounded-2xl border border-white/10 bg-card/70 p-6 text-center text-sm text-muted-foreground">
            Loading reset form...
          </div>
        </main>
      }
    >
      <ResetPasswordContent />
    </Suspense>
  );
}
