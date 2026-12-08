// app/account/page.tsx
"use client";

import { useEffect, useState } from "react";
import { saveUsername, UsernameField, useUsernameCheck } from "../components/UsernameField";
import { useAuth } from "../hooks/useAuth";
import { useRouter } from "next/navigation";
import { CheckCircle, Loader2, MailWarning, ShieldCheck } from "lucide-react";
import { AvatarEditor } from "./AvatarEditor";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

export default function AccountPage() {
  const { user, token, setAuth } = useAuth();
  const router = useRouter();

  const [name, setName] = useState(user?.name || "");
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [sendingVerification, setSendingVerification] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [emailVerified, setEmailVerified] = useState<boolean | undefined>(
    user?.emailVerified
  );

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  useEffect(() => {
    setName(user?.name || "");
    setEmailVerified(user?.emailVerified);
  }, [user]);

  useEffect(() => {
    if (!token) return;

    setLoadingProfile(true);
    fetch(`${API_URL}/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => res.json())
      .then((data) => {
        if (data?.user) {
          setName(data.user.name || "");
          setEmailVerified(data.user.emailVerified);
          setAuth(token, data.user);
        }
      })
      .catch(() => setError("Failed to load account info."))
      .finally(() => setLoadingProfile(false));
  }, [token]);

  if (!token) {
    return (
      <main className="min-h-screen flex items-center justify-center text-foreground p-6">
        <div className="max-w-md text-center space-y-3">
          <p className="text-lg font-semibold">
            You need an account to manage settings.
          </p>
          <button
            onClick={() => router.push("/login")}
            className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold hover:bg-[#8b5cf6]"
          >
            Go to login
          </button>
        </div>
      </main>
    );
  }

  async function saveProfile() {
    setSavingProfile(true);
    setError(null);
    setStatus(null);
    try {
      const res = await fetch(`${API_URL}/auth/me`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ name }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed.");
      setAuth(token, data.user);
      setEmailVerified(data.user.emailVerified);
      setStatus("Profile updated.");
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleResendVerification() {
    setSendingVerification(true);
    setError(null);
    setStatus(null);
    try {
      const res = await fetch(`${API_URL}/auth/resend-verification`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: user?.email }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not send email.");
      setStatus(data.message || "Verification email sent.");
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSendingVerification(false);
    }
  }

  async function handleChangePassword() {
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setChangingPassword(true);
    setError(null);
    setStatus(null);
    try {
      const res = await fetch(`${API_URL}/auth/change-password`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not update password.");
      setStatus(data.message || "Password updated.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err: any) {
      setError(err.message);
    } finally {
      setChangingPassword(false);
    }
  }

  return (
    <main className="min-h-screen text-foreground flex items-center justify-center p-6">
      <div className="w-full max-w-3xl space-y-6">
        <div className="rounded-2xl border border-white/10 bg-card/70 p-6 shadow-xl">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs uppercase tracking-wider text-muted-foreground">
                Account
              </p>
              <h1 className="text-2xl font-semibold text-secondary">
                Settings
              </h1>
            </div>
            {emailVerified ? (
              <span className="inline-flex items-center gap-2 rounded-full bg-emerald-900/40 px-3 py-1 text-xs text-emerald-200 border border-emerald-700/50">
                <CheckCircle className="h-4 w-4" />
                Email verified
              </span>
            ) : (
              <span className="inline-flex items-center gap-2 rounded-full bg-amber-900/30 px-3 py-1 text-xs text-amber-200 border border-amber-600/60">
                <MailWarning className="h-4 w-4" />
                Verification needed
              </span>
            )}
          </div>

          <div className="mt-4 text-sm text-muted-foreground space-y-1">
            <p>Email: {user?.email}</p>
            {user?.isFounder && (
              <span className="inline-flex items-center gap-2 rounded-full bg-amber-900/40 px-3 py-1 text-xs font-semibold text-amber-100 border border-amber-600/50">
                <ShieldCheck className="h-4 w-4" />
                Founder — ad-free lifetime perks
              </span>
            )}
          </div>

          {(status || error) && (
            <div className="mt-4 space-y-2">
              {status && (
                <div className="rounded-lg bg-emerald-900/30 border border-emerald-500/40 px-3 py-2 text-sm text-emerald-100">
                  {status}
                </div>
              )}
              {error && (
                <div className="rounded-lg bg-red-900/30 border border-red-500/40 px-3 py-2 text-sm text-red-100">
                  {error}
                </div>
              )}
            </div>
          )}
        </div>

        <AvatarEditor />

        <div className="grid md:grid-cols-2 gap-6">
          <UsernameCard />
          <div className="rounded-2xl border border-white/10 bg-card/70 p-6 shadow-xl">
            <h2 className="text-lg font-semibold mb-4">Profile</h2>
            <label className="text-xs text-muted-foreground">Display name</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-2 w-full rounded-lg border border-white/10 bg-background px-3 py-2 text-sm"
              placeholder="Your name"
            />
            <button
              onClick={saveProfile}
              disabled={savingProfile || loadingProfile}
              className="mt-4 rounded-xl bg-primary hover:bg-[#8b5cf6] px-4 py-2 text-sm font-semibold disabled:opacity-60"
            >
              {savingProfile ? (
                <span className="flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Saving...
                </span>
              ) : (
                "Save changes"
              )}
            </button>
          </div>

          <div className="rounded-2xl border border-white/10 bg-card/70 p-6 shadow-xl">
            <h2 className="text-lg font-semibold mb-1">Email verification</h2>
            <p className="text-sm text-muted-foreground mb-4">
              We&apos;ll send a fresh link to {user?.email}.
            </p>
            <button
              onClick={handleResendVerification}
              disabled={sendingVerification || emailVerified}
              className="rounded-xl bg-white/10 px-4 py-2 text-sm font-semibold text-foreground hover:bg-muted disabled:opacity-60"
            >
              {sendingVerification ? (
                <span className="flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Sending...
                </span>
              ) : (
                "Resend verification email"
              )}
            </button>
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-card/70 p-6 shadow-xl">
          <div className="flex items-center gap-2 mb-2">
            <ShieldCheck className="h-5 w-5 text-secondary" />
            <h2 className="text-lg font-semibold">Reset password</h2>
          </div>
          <p className="text-xs text-muted-foreground mb-4">
            Enter your current password if you have one. If you signed up with
            Google and never set a password, leave the current password empty.
          </p>
          <div className="space-y-3">
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Current password"
              className="w-full rounded-lg border border-white/10 bg-background px-3 py-2 text-sm"
            />
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New password"
              className="w-full rounded-lg border border-white/10 bg-background px-3 py-2 text-sm"
            />
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Confirm new password"
              className="w-full rounded-lg border border-white/10 bg-background px-3 py-2 text-sm"
            />
          </div>
          <button
            onClick={handleChangePassword}
            disabled={changingPassword}
            className="mt-4 rounded-xl bg-primary hover:bg-[#8b5cf6] px-4 py-2 text-sm font-semibold disabled:opacity-60"
          >
            {changingPassword ? (
              <span className="flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin" />
                Updating...
              </span>
            ) : (
              "Update password"
            )}
          </button>
        </div>
      </div>
    </main>
  );
}

/** Your username: other players see it. Changeable once every 30 days (the server says when). */
function UsernameCard() {
  const { user, token, setAuth } = useAuth();
  const [value, setValue] = useState(user?.username ?? "");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const state = useUsernameCheck(value, token, user?.username);
  const changed = value.trim() !== (user?.username ?? "");

  async function save() {
    if (!token || !user) return;
    const r = await saveUsername(token, value);
    if (r.ok === false) return setMsg({ ok: false, text: r.error });
    setAuth(token, { ...user, username: r.username });
    setMsg({ ok: true, text: "Username saved." });
  }

  return (
    <div className="rounded-2xl border border-white/10 bg-card/70 p-6 shadow-xl md:col-span-2">
      <h2 className="text-lg font-semibold mb-1">Username</h2>
      <p className="mb-3 text-sm text-muted-foreground">Unique to you. You can change it once every 30 days.</p>
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1"><UsernameField id="account-username" value={value} onChange={(v) => { setValue(v); setMsg(null); }} state={state} /></div>
        <button onClick={save} disabled={!changed || state.status !== "free"} className="mb-6 rounded-xl bg-primary px-4 py-2 text-sm font-semibold hover:bg-[#8b5cf6] disabled:opacity-60">Save username</button>
      </div>
      {msg && <p role={msg.ok ? "status" : "alert"} className={`text-sm ${msg.ok ? "text-emerald-300" : "text-accent"}`}>{msg.text}</p>}
    </div>
  );
}
