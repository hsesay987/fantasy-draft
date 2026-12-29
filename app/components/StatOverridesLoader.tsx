"use client";
// Games the browser runs itself (solo drafts, local party games) read the same catalogs as the server. This fetches
// the admin-approved stat changes for them once the page loads, so a solo draft scores with the same numbers as online play.
import { useEffect } from "react";
import { rankApi } from "../lib/communityApi";
import { feedStatOverrides } from "../topicDraft/statOverrideFeed";

export default function StatOverridesLoader() {
  useEffect(() => {
    let live = true;
    rankApi.statOverrides().then((r) => { if (live && r.ok) feedStatOverrides(r.data.overrides ?? []); });
    return () => { live = false; };
  }, []);
  return null;
}
