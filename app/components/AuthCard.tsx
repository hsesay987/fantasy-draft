"use client";

// The pieces the sign-in, sign-up and password pages share, and the prompt shown on pages that need an account.
import { GoogleLogin } from "@react-oauth/google";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import type { InputHTMLAttributes, ReactNode } from "react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
const hasGoogle = Boolean(process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID);

/** Posts to an /auth route and returns its answer. Throws the server's message, or `fallback` when it sends none. */
export async function postAuth(route: string, body: Record<string, unknown>, fallback: string) {
  const res = await fetch(`${API_URL}/auth/${route}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || fallback);
  return data;
}

export function AuthCard({ title, lead, big = false, error, message, children }: { title: string; lead: string; big?: boolean; error: string | null; message: string | null; children: ReactNode }) {
  return (
    <main className="min-h-screen text-foreground flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-card/70 p-6">
        <h1 className={`${big ? "text-3xl font-extrabold" : "text-2xl font-bold"} text-secondary mb-2`}>{title}</h1>
        <p className="text-sm text-muted-foreground mb-6">{lead}</p>

        {error && (
          <div className="mb-4 rounded-lg bg-red-900/30 border border-red-500/50 px-3 py-2 text-sm text-red-200">
            ⚠ {error}
          </div>
        )}

        {message && (
          <div className="mb-4 rounded-lg bg-emerald-900/30 border border-emerald-500/50 px-3 py-2 text-sm text-emerald-200">
            {message}
          </div>
        )}

        {children}
      </div>
    </main>
  );
}

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "onChange"> & { onChange: (value: string) => void };

export const AuthInput = ({ onChange, className = "mb-3", ...rest }: InputProps) => (
  <input
    {...rest}
    onChange={(e) => onChange(e.target.value)}
    className={`w-full ${className} rounded-lg border border-white/10 bg-background px-3 py-2 text-sm`}
  />
);

/** A password box with the eye that shows what was typed. */
export function PasswordInput({ value, onChange, shown, onToggle, className }: { value: string; onChange: (value: string) => void; shown: boolean; onToggle: () => void; className: string }) {
  const Icon = shown ? EyeOff : Eye;
  return (
    <div className={`relative ${className}`}>
      <input
        type={shown ? "text" : "password"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Password"
        className="w-full rounded-lg border border-white/10 bg-background px-3 py-2 pr-10 text-sm"
      />
      <button type="button" onClick={onToggle} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-white">
        <Icon className="w-4 h-4" />
      </button>
    </div>
  );
}

export function AuthSubmit({ busy, busyText, disabled = false, onClick, children }: { busy: boolean; busyText: string; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button onClick={onClick} disabled={busy || disabled} className="w-full rounded-xl bg-primary hover:bg-[#8b5cf6] py-3 text-sm font-semibold disabled:opacity-60">
      {busy ? (
        <span className="flex items-center justify-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin" />
          {busyText}
        </span>
      ) : children}
    </button>
  );
}

/** "or", then Google's button. Nothing when Google sign-in isn't set up. */
export function GoogleOption({ onCredential, onError }: { onCredential: (credential: string | undefined) => void; onError: () => void }) {
  if (!hasGoogle) return null;
  return (
    <>
      <div className="my-4 flex items-center gap-3 text-xs text-muted-foreground">
        <div className="h-px flex-1 bg-white/10" />
        <span>or</span>
        <div className="h-px flex-1 bg-white/10" />
      </div>

      <div className="flex justify-center">
        <GoogleLogin onSuccess={(cred) => onCredential(cred.credential)} onError={onError} />
      </div>
    </>
  );
}

/** Shown in place of a page that needs an account. */
export function LoginWall({ children }: { children: ReactNode }) {
  const router = useRouter();
  return (
    <main className="min-h-screen flex items-center justify-center text-foreground p-6">
      <div className="max-w-md text-center space-y-3">
        <p className="text-lg font-semibold">{children}</p>
        <button onClick={() => router.push("/login")} className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold hover:bg-[#8b5cf6]">
          Go to login
        </button>
      </div>
    </main>
  );
}
