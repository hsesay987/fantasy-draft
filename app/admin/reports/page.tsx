// app/admin/reports/page.tsx
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ShieldOff } from "lucide-react";
import { useAuth } from "../../hooks/useAuth";
import { API_URL } from "../../play/onlineApi";

type Report = { id: string; roomCode: string; roomTitle: string | null; targetName: string | null; targetUserId: string | null; reporterName: string; reporterUserId: string | null; reason: string; createdAt: string; resolvedAt: string | null };

/**
 * Reports players made in online rooms: about another player, or about the room itself. Open ones first. A reported
 * player with an account can be banned on the Users page; guests have no account, so the report is the record.
 */
export default function ReportsPage() {
  const { user, token } = useAuth();
  const [all, setAll] = useState(false);
  const [reports, setReports] = useState<Report[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (!token || !user?.isAdmin) return;
    let live = true;
    fetch(`${API_URL}/admin/reports${all ? "?all=1" : ""}`, { headers: { Authorization: `Bearer ${token}` } })
      .then(async (res) => {
        const d = await res.json().catch(() => ({}));
        if (!live) return;
        if (res.ok) { setReports(d.reports); setError(null); } else setError(d.error || "Couldn't load reports.");
      })
      .catch(() => { if (live) setError("Can't reach the server. Check your connection."); });
    return () => { live = false; };
  }, [token, user?.isAdmin, all, reload]);

  async function resolve(id: string) {
    const res = await fetch(`${API_URL}/admin/reports/${id}/resolve`, { method: "POST", headers: { Authorization: `Bearer ${token}` } }).catch(() => null);
    if (!res?.ok) return setError("Couldn't mark it resolved. Try again.");
    setReload((n) => n + 1);
  }

  if (!user?.isAdmin) {
    return (
      <main className="flex min-h-screen items-center justify-center p-6 text-foreground">
        <div className="max-w-md space-y-4 text-center"><ShieldOff className="mx-auto h-10 w-10 text-amber-300" /><p className="text-lg font-semibold">Admin access only</p><Link href="/" className="text-secondary underline">Return home</Link></div>
      </main>
    );
  }

  return (
    <main className="min-h-screen p-6 text-foreground">
      <div className="mx-auto max-w-4xl space-y-5">
        <div className="space-y-1">
          <h1 className="text-3xl font-bold text-secondary">Reports</h1>
          <p className="text-sm text-muted-foreground">What players reported in online rooms. To remove someone with an account, find their username on <Link href="/admin/users" className="underline">Users</Link> and ban them. Guests have no account, so there is nothing to ban.</p>
        </div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> Show resolved reports too</label>
        {error && <p role="alert" className="text-accent">{error}</p>}
        {!reports ? <p className="text-muted-foreground">Loading…</p> : reports.length === 0 ? <p className="text-muted-foreground">{all ? "No reports yet." : "No open reports."}</p> : (
          <ul className="space-y-3">
            {reports.map((r) => (
              <li key={r.id} className={`space-y-2 rounded-xl border border-white/10 bg-card/70 p-4 ${r.resolvedAt ? "opacity-60" : ""}`}>
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span>{new Date(r.createdAt).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</span>
                  <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono">Room {r.roomCode}</span>
                  {r.roomTitle && <span>&ldquo;{r.roomTitle}&rdquo;</span>}
                  {r.resolvedAt && <span className="rounded bg-white/10 px-1.5 py-0.5">Resolved</span>}
                </div>
                <p className="text-sm">
                  <span className="font-semibold">{r.reporterName}</span>{!r.reporterUserId && <span className="text-muted-foreground"> (guest)</span>} reported{" "}
                  {r.targetName ? <><span className="font-semibold">{r.targetName}</span>{r.targetUserId ? <span className="text-muted-foreground"> (has an account)</span> : <span className="text-muted-foreground"> (guest)</span>}</> : "the room"}
                </p>
                <p className="whitespace-pre-wrap rounded-lg bg-black/30 px-3 py-2 text-sm">{r.reason}</p>
                {!r.resolvedAt && <button type="button" onClick={() => resolve(r.id)} className="min-h-10 rounded-lg bg-white/10 px-3 text-sm font-semibold">Mark resolved</button>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
