"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogIn } from "lucide-react";

/** Shown in place of something only signed-in players can do. Signing in comes back to this page. */
export function SignInGate({ what }: { what: string }) {
  const path = usePathname();
  return (
    <div className="surface flex flex-col items-start gap-3 p-5">
      <p className="text-sm text-muted-foreground">Sign in to {what}. It&apos;s free, and it keeps everything you make in one place.</p>
      <div className="flex gap-2">
        <Link href={`/login?next=${encodeURIComponent(path)}`} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-white">
          <LogIn className="h-4 w-4" /> Sign in
        </Link>
        <Link href="/signup" className="inline-flex min-h-11 items-center rounded-xl border border-white/10 bg-white/5 px-4 text-sm font-semibold">Create an account</Link>
      </div>
    </div>
  );
}
