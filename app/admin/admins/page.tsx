// app/admin/admins/page.tsx
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ShieldOff } from "lucide-react";
import { useAuth } from "../../hooks/useAuth";
import { API_URL } from "../../play/onlineApi";

type Staff = { id: string; email: string; name: string | null; isAdmin: boolean; isOwner: boolean };
type Change = { userId: string; byId: string; action: "admin" | "unadmin" | "owner" | "unowner" | "ban" | "unban" | "erase"; createdAt: string; name: string | null; email: string; byName: string | null };
const SAY: Record<Change["action"], string> = { admin: "made an admin", unadmin: "no longer an admin", owner: "made an owner", unowner: "no longer an owner", ban: "banned", unban: "unbanned", erase: "deleted for good" };

async function call<T>(token: string, path: string, body?: unknown): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  try {
    const res = await fetch(`${API_URL}/admin${path}`, {
      method: body ? "POST" : "GET",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    return res.ok ? { ok: true, data } : { ok: false, error: data.error || "Something went wrong. Try again." };
  } catch {
    return { ok: false, error: "Can't reach the server. Check your connection." };
  }
}

/** Who runs the site. Every admin can see the list; owners add and remove admins and owners. */
export default function AdminsPage() {
  const { user, token } = useAuth();
  const [staff, setStaff] = useState<Staff[] | null>(null);
  const [log, setLog] = useState<Change[]>([]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"admin" | "owner">("admin");
  const [confirm, setConfirm] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const owner = !!user?.isOwner;

  const load = useCallback(async () => {
    if (!token) return;
    const [s, l] = await Promise.all([call<{ admins: Staff[] }>(token, "/admins"), call<{ changes: Change[] }>(token, "/admins/log")]);
    if (s.ok) setStaff(s.data.admins); else setMsg({ ok: false, text: s.error });
    if (l.ok) setLog(l.data.changes);
  }, [token]);

  useEffect(() => {
    if (!user?.isAdmin) return;
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [user?.isAdmin, load]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!token || !email.trim()) return;
    const r = await call<{ admin: Staff }>(token, "/admins", { email, role });
    if (!r.ok) return setMsg({ ok: false, text: r.error });
    setMsg({ ok: true, text: `${r.data.admin.name || r.data.admin.email} is now ${role === "owner" ? "an owner" : "an admin"}. They see the admin menu the next time they open or reload the site.` });
    setEmail("");
    load();
  }

  async function revoke(s: Staff, what: "admin" | "owner") {
    if (!token) return;
    setConfirm(null);
    const r = await call<{ admin: Staff }>(token, `/admins/${s.id}/revoke`, { role: what });
    if (!r.ok) return setMsg({ ok: false, text: r.error });
    setMsg({ ok: true, text: `${s.name || s.email} is ${what === "owner" ? "no longer an owner" : "no longer an admin"}.` });
    load();
  }

  if (!user?.isAdmin) {
    return (
      <main className="flex min-h-screen items-center justify-center p-6 text-foreground">
        <div className="max-w-md space-y-4 text-center"><ShieldOff className="mx-auto h-10 w-10 text-amber-300" /><p className="text-lg font-semibold">Admin access only</p><Link href="/" className="text-secondary underline">Return home</Link></div>
      </main>
    );
  }

  const btn = "min-h-10 rounded-lg px-3 text-sm font-semibold";
  return (
    <main className="min-h-screen p-6 text-foreground">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="space-y-1">
          <h1 className="text-3xl font-bold text-secondary">Admins</h1>
          <p className="max-w-[65ch] text-sm text-muted-foreground">Admins use this hub. Owners are admins who also decide who is an admin or an owner. No one can change their own role, so there is always an owner. A change works at once; the person sees the admin menu the next time they open or reload the site.</p>
        </div>
        {msg && <p role={msg.ok ? "status" : "alert"} className={msg.ok ? "text-secondary" : "text-accent"}>{msg.text}</p>}

        {owner ? (
          <form onSubmit={add} className="flex flex-wrap items-end gap-3 rounded-xl border border-white/10 bg-card/70 p-4">
            <label className="w-full min-w-0 text-sm sm:w-auto sm:flex-1">Their account email<br /><input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" className="mt-1 min-h-10 w-full rounded-lg border border-white/10 bg-card px-3" /></label>
            <label className="text-sm">Role<br /><select value={role} onChange={(e) => setRole(e.target.value as "admin" | "owner")} className="mt-1 min-h-10 rounded-lg border border-white/10 bg-card px-3"><option value="admin">Admin</option><option value="owner">Owner</option></select></label>
            <button type="submit" className={`${btn} bg-primary text-white`}>Add</button>
            <p className="w-full text-xs text-muted-foreground">They need an account first: ask them to sign up, then add the email they used.</p>
          </form>
        ) : <p className="rounded-xl border border-white/10 bg-card/70 p-4 text-sm text-muted-foreground">Only owners can add or remove admins. Ask an owner below.</p>}

        {!staff ? <p className="text-muted-foreground">Loading…</p> : (
          <ul className="divide-y divide-white/5 rounded-xl border border-white/10">
            {staff.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
                <span className="min-w-0">
                  <span className="font-medium">{s.name || "No name"}</span>{s.id === user.id && <span className="text-muted-foreground"> (you)</span>}
                  <span className={`ml-2 rounded px-2 py-0.5 text-xs font-semibold ${s.isOwner ? "bg-primary/30 text-secondary" : "bg-white/10"}`}>{s.isOwner ? "Owner" : "Admin"}</span>
                  <span className="block break-all text-xs text-muted-foreground">{s.email}</span>
                </span>
                {owner && s.id !== user.id && (confirm === s.id ? (
                  <span className="flex flex-wrap items-center gap-2 text-sm">Remove {s.name || s.email} as admin?
                    <button type="button" onClick={() => revoke(s, "admin")} className={`${btn} bg-accent text-white`}>Remove</button>
                    <button type="button" onClick={() => setConfirm(null)} className={`${btn} bg-white/5`}>Keep</button>
                  </span>
                ) : (
                  <span className="flex flex-wrap gap-2">
                    {s.isOwner
                      ? <button type="button" onClick={() => revoke(s, "owner")} className={`${btn} bg-white/10`}>Make admin only</button>
                      : <button type="button" onClick={async () => { const r = await call<{ admin: Staff }>(token!, "/admins", { email: s.email, role: "owner" }); if (!r.ok) setMsg({ ok: false, text: r.error }); else { setMsg({ ok: true, text: `${s.name || s.email} is now an owner.` }); load(); } }} className={`${btn} bg-white/10`}>Make owner</button>}
                    <button type="button" onClick={() => setConfirm(s.id)} className={`${btn} bg-accent/80`}>Remove</button>
                  </span>
                ))}
              </li>
            ))}
          </ul>
        )}

        <section className="space-y-2">
          <h2 className="text-lg font-semibold">Changes (roles, bans and deletions)</h2>
          {!log.length ? <p className="text-sm text-muted-foreground">No changes yet.</p> : (
            <ul className="divide-y divide-white/5 rounded-xl border border-white/10 text-sm">
              {log.map((c, i) => (
                <li key={i} className="flex flex-wrap justify-between gap-2 p-2">
                  <span><span className="font-medium">{c.name || c.email || "A deleted account"}</span> {SAY[c.action]} by {c.byName || "an owner"}</span>
                  <span className="text-xs text-muted-foreground">{new Date(c.createdAt).toLocaleString()}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
