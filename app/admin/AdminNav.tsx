"use client";
// The admin hub's menu: a column beside the page on wide screens, a scrolling row above it on phones.
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "../hooks/useAuth";

const GROUPS: { title: string; items: [string, string][] }[] = [
  { title: "Site", items: [["/admin", "Overview"], ["/admin#feedback", "Feedback"], ["/admin#ads", "Ads"], ["/admin/users", "Users"], ["/admin/reports", "Reports"], ["/admin/admins", "Admins"]] },
  { title: "Content", items: [["/admin/trivia", "Trivia"], ["/admin/community#games", "Games and decks"], ["/admin/community#lists", "Ranked lists"]] },
  { title: "Rankings", items: [["/admin/community#tuning", "Stat tuning"], ["/admin/community#data", "Rankings data"]] },
];

export default function AdminNav() {
  const { user } = useAuth();
  const path = usePathname();
  const [hash, setHash] = useState("");

  useEffect(() => {
    const read = () => setHash(window.location.hash);
    const t = setTimeout(read, 0);
    window.addEventListener("hashchange", read);
    return () => { clearTimeout(t); window.removeEventListener("hashchange", read); };
  }, [path]);

  if (!user?.isAdmin) return null;
  // The community page opens on its first tab when there's no hash.
  const here = path === "/admin/community" && !hash ? "/admin/community#games" : `${path}${path === "/admin" && hash !== "#feedback" && hash !== "#ads" ? "" : hash}`;
  return (
    <nav aria-label="Admin" className="border-b border-white/10 lg:sticky lg:top-0 lg:h-screen lg:w-56 lg:shrink-0 lg:overflow-y-auto lg:border-b-0 lg:border-r">
      <div className="flex gap-4 overflow-x-auto px-4 py-3 lg:flex-col lg:gap-5 lg:px-4 lg:py-6">
        <p className="hidden text-xs font-semibold uppercase tracking-widest text-secondary lg:block">Admin hub</p>
        {GROUPS.map((g) => (
          <div key={g.title} className="flex shrink-0 gap-1 lg:flex-col">
            <p className="hidden px-3 text-xs uppercase tracking-wide text-muted-foreground lg:block">{g.title}</p>
            {g.items.map(([href, label]) => {
              const on = href === here;
              const cls = `block min-h-10 whitespace-nowrap rounded-lg px-3 py-2 text-sm ${on ? "bg-white/15 font-semibold text-foreground" : "text-muted-foreground hover:bg-white/5 hover:text-foreground"}`;
              // Same page, other section: a plain link, so the browser's hashchange tells the page.
              return href.split("#")[0] === path
                ? <a key={href} href={href} aria-current={on ? "page" : undefined} className={cls}>{label}</a>
                : <Link key={href} href={href} aria-current={on ? "page" : undefined} className={cls}>{label}</Link>;
            })}
          </div>
        ))}
      </div>
    </nav>
  );
}
