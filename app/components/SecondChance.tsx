"use client";

import { useState } from "react";
import { Crown, Tv } from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import { limitsFor, tierOf } from "../topicDraft/plans";
import { rewardedAdsOn, showRewardedAd } from "../lib/rewardedAd";
import { identityHeaders } from "../lib/plan";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

/**
 * "Second chance" after losing a solo or vs-AI game (never pass-and-play, online or a scored daily). Pro players get
 * one a day free; after that, and for everyone else, it costs one rewarded ad. Hidden when neither is possible.
 */
export function SecondChance({ onRetry, className = "" }: { onRetry: () => void; className?: string }) {
  const { user } = useAuth();
  // Pro gets a free retry a day (everyone does until Pro is on sale).
  const pro = limitsFor(tierOf(user)).retry > 0;
  const [state, setState] = useState<"idle" | "busy" | "none">("idle");
  if (!pro && !rewardedAdsOn()) return null;
  if (state === "none") return <p className={`text-xs text-muted-foreground ${className}`}>No ad available right now. Try again in a moment.</p>;

  async function go() {
    setState("busy");
    if (pro) {
      // The free daily retry: the API counts it, so it holds across devices.
      const free = await fetch(`${API_URL}/usage/retry`, { method: "POST", headers: identityHeaders() }).then((r) => r.ok).catch(() => false);
      if (free) { setState("idle"); return onRetry(); }
      if (!rewardedAdsOn()) { setState("none"); return; }
    }
    const earned = await showRewardedAd();
    if (earned) { setState("idle"); return onRetry(); }
    setState("none");
  }

  return (
    <button onClick={go} disabled={state === "busy"} className={`px-btn alt inline-flex items-center gap-2 ${className}`}>
      {pro ? <Crown className="h-4 w-4" aria-hidden /> : <Tv className="h-4 w-4" aria-hidden />}
      {state === "busy" ? "Loading…" : pro ? "Second chance" : "Watch an ad for a second chance"}
    </button>
  );
}
