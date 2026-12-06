// app/admin/users/page.tsx
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ShieldOff } from "lucide-react";
import { useAuth } from "../../hooks/useAuth";
import { API_URL } from "../../play/onlineApi";

type UserRow = { id: string; email: string; name: string | null; isAdmin: boolean; isOwner: boolean; createdAt: string; emailVerified: boolean; subscriptionTier: string | null; google: boolean; games: number; lists: number };
type Page = { users: UserRow[]; total: number; page: number; pageSize: number };

/** Every account, newest first, for admins to look up. Read-only: roles are changed on the Admins page. */
export default function UsersPage() {
  const { user, token } = useAuth();
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Page | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Search after typing stops for a moment, from the first page.
  useEffect(() => {
    const t = setTimeout(() => { setSearch(q.trim()); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    if (!token || !user?.isAdmin) return;
    let live = true;
    const params = new URLSearchParams({ page: String(page), ...(search ? { q: search } : {}) });
    fetch(`${API_URL}/admin/users?${params}`, { headers: { Authorization: `Bearer ${token}` } })
      .then(async (res) => {
        const d = await res.json().catch(() => ({}));
        if (!live) return;
        if (res.ok) { setData(d); setError(null); } else setError(d.error || "Couldn't load users.");
      })
      .catch(() => { if (live) setError("Can't reach the server. Check your connection."); });
    return () => { live = false; };
  }, [token, user?.isAdmin, page, search]);

  if (!user?.isAdmin) {
    return (
      <main className="flex min-h-screen items-center justify-center p-6 text-foreground">
        <div className="max-w-md space-y-4 text-center"><ShieldOff className="mx-auto h-10 w-10 text-amber-300" /><p className="text-lg font-semibold">Admin access only</p><Link href="/" className="text-secondary underline">Return home</Link></div>
      </main>
    );
  }

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const btn = "min-h-10 rounded-lg bg-white/10 px-3 text-sm font-semibold disabled:opacity-40";
  return (
    <main className="min-h-screen p-6 text-foreground">
      <div className="mx-auto max-w-5xl space-y-5">
        <div className="space-y-1">
          <h1 className="text-3xl font-bold text-secondary">Users</h1>
          <p className="text-sm text-muted-foreground">Every account, newest first. To make someone an admin, use <Link href="/admin/admins" className="underline">Admins</Link>.</p>
        </div>
        <label className="block text-sm">Search by name or email<br />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or email" className="mt-1 min-h-10 w-full max-w-md rounded-lg border border-white/10 bg-card px-3" />
        </label>
        {error && <p role="alert" className="text-accent">{error}</p>}
        {!data ? <p className="text-muted-foreground">Loading…</p> : (
          <>
            <p className="text-sm text-muted-foreground">{data.total} {data.total === 1 ? "account" : "accounts"}{search ? ` matching "${search}"` : ""}</p>
            <div className="overflow-x-auto rounded-xl border border-white/10">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="bg-white/5 text-xs uppercase tracking-wide text-muted-foreground">
                  <tr><th className="p-2">Name</th><th className="p-2">Email</th><th className="p-2">Joined</th><th className="p-2">Sign-in</th><th className="p-2">Plan</th><th className="p-2 text-right">Games</th><th className="p-2 text-right">Lists</th></tr>
                </thead>
                <tbody>
                  {data.users.map((u) => (
                    <tr key={u.id} className="border-t border-white/5">
                      <td className="p-2 font-medium">{u.name || <span className="text-muted-foreground">No name</span>}
                        {(u.isOwner || u.isAdmin) && <span className={`ml-2 rounded px-1.5 py-0.5 text-xs font-semibold ${u.isOwner ? "bg-primary/30 text-secondary" : "bg-white/10"}`}>{u.isOwner ? "Owner" : "Admin"}</span>}
                      </td>
                      <td className="p-2 break-all">{u.email}{!u.emailVerified && <span className="block text-xs text-amber-300">Not verified</span>}</td>
                      <td className="p-2 tabular-nums text-muted-foreground">{new Date(u.createdAt).toLocaleDateString()}</td>
                      <td className="p-2 text-muted-foreground">{u.google ? "Google" : "Password"}</td>
                      <td className="p-2 text-muted-foreground">{u.subscriptionTier ?? "Free"}</td>
                      <td className="p-2 text-right tabular-nums">{u.games}</td>
                      <td className="p-2 text-right tabular-nums">{u.lists}</td>
                    </tr>
                  ))}
                  {!data.users.length && <tr><td colSpan={7} className="p-4 text-center text-muted-foreground">No accounts found.</td></tr>}
                </tbody>
              </table>
            </div>
            {pages > 1 && (
              <div className="flex items-center gap-3 text-sm">
                <button type="button" className={btn} disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</button>
                <span className="tabular-nums">Page {page} of {pages}</span>
                <button type="button" className={btn} disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>Next</button>
              </div>
            )}
          </>
        )}
      </div>
    </main>
  );
}
