// Rewarded ads through Google Ad Manager (GPT). Off until NEXT_PUBLIC_REWARDED_AD_UNIT names an ad unit
// (for example "/1234567/toppic_rewarded"); AdSense has no rewarded format for the web.

/* eslint-disable @typescript-eslint/no-explicit-any */
const UNIT = process.env.NEXT_PUBLIC_REWARDED_AD_UNIT;
export const rewardedAdsOn = (): boolean => !!UNIT;

let loading: Promise<any> | null = null;
function gpt(): Promise<any> {
  if (loading) return loading;
  loading = new Promise((resolve, reject) => {
    const w = window as any;
    w.googletag = w.googletag || { cmd: [] };
    const s = document.createElement("script");
    s.src = "https://securepubads.g.doubleclick.net/tag/js/gpt.js";
    s.async = true;
    s.onload = () => resolve(w.googletag);
    s.onerror = () => { loading = null; reject(new Error("Ad script blocked")); };
    document.head.appendChild(s);
  });
  return loading;
}

/**
 * Show one rewarded ad. Resolves true only when Ad Manager says the reward was earned (the viewer watched it through);
 * false when it was closed early, none was available, or ads are blocked.
 */
export async function showRewardedAd(timeoutMs = 10_000): Promise<boolean> {
  if (!UNIT || typeof window === "undefined") return false;
  let tag: any;
  try { tag = await gpt(); } catch { return false; }
  return new Promise<boolean>((resolve) => {
    let granted = false, slot: any = null, done = false;
    const finish = (v: boolean) => {
      if (done) return;
      done = true;
      try { if (slot) tag.destroySlots([slot]); } catch { /* already gone */ }
      resolve(v);
    };
    // No ad to show within the timeout (no fill, blocked) counts as no reward.
    const timer = setTimeout(() => finish(false), timeoutMs);
    tag.cmd.push(() => {
      slot = tag.defineOutOfPageSlot(UNIT, tag.enums.OutOfPageFormat.REWARDED);
      if (!slot) { clearTimeout(timer); return finish(false); }
      slot.addService(tag.pubads());
      const pubads = tag.pubads();
      pubads.addEventListener("rewardedSlotReady", (e: any) => { if (e.slot === slot) { clearTimeout(timer); e.makeRewardedVisible(); } });
      pubads.addEventListener("rewardedSlotGranted", (e: any) => { if (e.slot === slot) granted = true; });
      pubads.addEventListener("rewardedSlotClosed", (e: any) => { if (e.slot === slot) finish(granted); });
      pubads.addEventListener("slotRenderEnded", (e: any) => { if (e.slot === slot && e.isEmpty) { clearTimeout(timer); finish(false); } });
      tag.enableServices();
      tag.display(slot);
    });
  });
}
