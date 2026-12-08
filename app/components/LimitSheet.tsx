"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Crown, LogIn } from "lucide-react";
import { Modal } from "./ui/Modal";
import { useAuth } from "../hooks/useAuth";
import { onLimit, type Limited } from "../lib/plan";
import { PRO_LAUNCHED, PRO_PERKS, PRO_PRICE } from "../topicDraft/plans";

/**
 * Opens wherever a cap or a Pro setting stops something: guests are offered an account, accounts are offered Pro.
 * Until Pro is on sale nothing is capped, so only the sign-in gates open it and Pro is not offered.
 */
export function LimitSheet() {
  const { user } = useAuth();
  const path = usePathname();
  const [hit, setHit] = useState<Limited | null>(null);
  useEffect(() => onLimit(setHit), []);
  return (
    <Modal open={!!hit} onClose={() => setHit(null)} title={user && PRO_LAUNCHED ? "Go Pro" : "Keep playing"}>
      <p className="text-sm text-muted-foreground">{hit?.reason}</p>
      {PRO_LAUNCHED && <ul className="mt-3 space-y-1 text-sm">
        {PRO_PERKS.slice(0, 5).map((p) => <li key={p} className="flex gap-2"><Crown className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" aria-hidden />{p}</li>)}
      </ul>}
      <div className="mt-4 flex flex-wrap gap-2">
        {!user && (
          <Link onClick={() => setHit(null)} href={`/login?next=${encodeURIComponent(path)}`} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 text-sm font-semibold">
            <LogIn className="h-4 w-4" aria-hidden /> Sign in for more
          </Link>
        )}
        {PRO_LAUNCHED && <Link onClick={() => setHit(null)} href={user ? "/account/subscription" : `/signup?next=${encodeURIComponent("/account/subscription")}`} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-white">
          <Crown className="h-4 w-4" aria-hidden /> Pro · {PRO_PRICE.monthly}
        </Link>}
      </div>
    </Modal>
  );
}
