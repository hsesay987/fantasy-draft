// app/admin/users/page.tsx
"use client";

import { Fragment, useEffect, useState } from "react";
import Link from "next/link";
import { ShieldOff } from "lucide-react";
import { useAuth } from "../../hooks/useAuth";
import { API_URL } from "../../play/onlineApi";

type UserRow = { id: string; email: string; name: string | null; username?: string | null; isAdmin: boolean; isOwner: boolean; bannedAt: string | null; banReason: string | null; createdAt: string; emailVerified: boolean; subscriptionTier: string | null; google: boolean; games: number; lists: number };
type Page = { users: UserRow[]; total: number; page: number; pageSize: number };

/**
 * Every account, newest first, for admins to look up. Admins can ban a player (they can't sign in, and their published
 * work is hidden until an unban) and owners can delete one for good. Roles are changed on the Admins page.
 */
export default function UsersPage() {
  const { user, token } = useAuth();
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Page | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [acting, setActing] = useState<{ id: string; kind: "ban" | "erase" } | null>(null);
  const [text, setText] = useState("");
  const [done, setDone] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  async function act(u: UserRow, kind: "ban" | "unban" | "erase") {
    if (!token) return;
    const res = await fetch(`${API_URL}/admin/users/${u.id}/${kind}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(kind === "ban" ? { reason: text } : kind === "erase" ? { confirm: text } : {}),
    }).catch(() => null);
    const d = res ? await res.json().catch(() => ({})) : { error: "Can't reach the server. Check your connection." };
    if (!res?.ok) return setError(d.error || "That didn't work. Try again.");
    const who = u.name || u.email;
    setDone(kind === "ban" ? `${who} is banned. Their published work is hidden.` : kind === "unban" ? `${who} is unbanned. Their work is back up.` : `${who}'s account and everything it made is deleted.`);
    setError(null);
    setActing(null);
    setText("");
    setReload((n) => n + 1);
  }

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
  }, [token, user?.isAdmin, page, search, reload]);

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
          <p className="text-sm text-muted-foreground">Every account, newest first. Ban stops someone signing in and hides their published games, decks and lists; Unban puts it all back.{user.isOwner ? " Delete for good erases the account and everything it made, and can't be undone." : ""} Admins and owners can&apos;t be removed here: take their role away on <Link href="/admin/admins" className="underline">Admins</Link> first.</p>
        </div>
        <label className="block text-sm">Search by username, name or email<br />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Username, name or email" className="mt-1 min-h-10 w-full max-w-md rounded-lg border border-white/10 bg-card px-3" />
        </label>
        {error && <p role="alert" className="text-accent">{error}</p>}
        {done && <p role="status" className="text-secondary">{done}</p>}
        {!data ? <p className="text-muted-foreground">Loading…</p> : (
          <>
            <p className="text-sm text-muted-foreground">{data.total} {data.total === 1 ? "account" : "accounts"}{search ? ` matching "${search}"` : ""}</p>
            <div className="overflow-x-auto rounded-xl border border-white/10">
              <table className="w-full min-w-[860px] text-left text-sm">
                <thead className="bg-white/5 text-xs uppercase tracking-wide text-muted-foreground">
                  <tr><th className="p-2">Name</th><th className="p-2">Email</th><th className="p-2">Joined</th><th className="p-2">Sign-in</th><th className="p-2">Plan</th><th className="p-2 text-right">Games</th><th className="p-2 text-right">Lists</th><th className="p-2">Remove</th></tr>
                </thead>
                <tbody>
                  {data.users.map((u) => (
                    <Fragment key={u.id}>
                    <tr className="border-t border-white/5">
                      <td className="p-2 font-medium">{u.username ? <>@{u.username}{u.name && <span className="block text-xs font-normal text-muted-foreground">{u.name}</span>}</> : u.name || <span className="text-muted-foreground">No username yet</span>}
                        {(u.isOwner || u.isAdmin) && <span className={`ml-2 rounded px-1.5 py-0.5 text-xs font-semibold ${u.isOwner ? "bg-primary/30 text-secondary" : "bg-white/10"}`}>{u.isOwner ? "Owner" : "Admin"}</span>}
                        {u.bannedAt && <span className="ml-2 rounded bg-accent/20 px-1.5 py-0.5 text-xs font-semibold text-accent">Banned</span>}
                        {u.bannedAt && <span className="block text-xs text-muted-foreground">Banned {new Date(u.bannedAt).toLocaleDateString()}{u.banReason ? `: ${u.banReason}` : ""}</span>}
                      </td>
                      <td className="p-2 break-all">{u.email}{!u.emailVerified && <span className="block text-xs text-amber-300">Not verified</span>}</td>
                      <td className="p-2 tabular-nums text-muted-foreground">{new Date(u.createdAt).toLocaleDateString()}</td>
                      <td className="p-2 text-muted-foreground">{u.google ? "Google" : "Password"}</td>
                      <td className="p-2 text-muted-foreground">{u.subscriptionTier ?? "Free"}</td>
                      <td className="p-2 text-right tabular-nums">{u.games}</td>
                      <td className="p-2 text-right tabular-nums">{u.lists}</td>
                      <td className="p-2">
                        {u.isAdmin || u.isOwner || u.id === user.id ? <span className="text-xs text-muted-foreground">–</span> : (
                          <span className="flex flex-wrap gap-2">
                            {u.bannedAt
                              ? <button type="button" onClick={() => act(u, "unban")} className="min-h-10 rounded-lg bg-white/10 px-3 text-sm font-semibold">Unban</button>
                              : <button type="button" onClick={() => { setActing({ id: u.id, kind: "ban" }); setText(""); }} className="min-h-10 rounded-lg bg-amber-400/20 px-3 text-sm font-semibold text-amber-200">Ban</button>}
                            {user.isOwner && <button type="button" onClick={() => { setActing({ id: u.id, kind: "erase" }); setText(""); }} className="min-h-10 rounded-lg bg-accent/80 px-3 text-sm font-semibold">Delete for good</button>}
                          </span>
                        )}
                      </td>
                    </tr>
                    {acting?.id === u.id && (
                      <tr className="bg-white/5">
                        <td colSpan={8} className="p-3">
                          <form onSubmit={(e) => { e.preventDefault(); act(u, acting.kind); }} className="flex flex-wrap items-end gap-2 text-sm">
                            <label className="min-w-0 flex-1">
                              {acting.kind === "ban" ? `Why ban ${u.name || u.email}? (optional, only admins see it)` : `Deleting ${u.name || u.email} can't be undone. Type their email to confirm:`}
                              <input autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder={acting.kind === "ban" ? "Reason" : u.email} className="mt-1 min-h-10 w-full rounded-lg border border-white/10 bg-card px-3" />
                            </label>
                            <button type="submit" disabled={acting.kind === "erase" && text.trim().toLowerCase() !== u.email.toLowerCase()} className={`min-h-10 rounded-lg px-3 font-semibold disabled:opacity-40 ${acting.kind === "ban" ? "bg-amber-400/30 text-amber-100" : "bg-accent text-white"}`}>{acting.kind === "ban" ? "Ban" : "Delete for good"}</button>
                            <button type="button" onClick={() => setActing(null)} className="min-h-10 rounded-lg bg-white/5 px-3 font-semibold">Cancel</button>
                          </form>
                        </td>
                      </tr>
                    )}
                    </Fragment>
                  ))}
                  {!data.users.length && <tr><td colSpan={8} className="p-4 text-center text-muted-foreground">No accounts found.</td></tr>}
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
