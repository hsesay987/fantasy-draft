import type { Metadata } from "next";
import Link from "next/link";
import { Archive, CalendarDays } from "lucide-react";
import { PageHeader, PageShell } from "../components/ui";
import { DailyList } from "./DailyList";

export const metadata: Metadata = {
  title: "Daily Puzzles: A New Trivia Game Every Day",
  description: "Free daily trivia puzzles: Summit, Hot Air, Top Rung, Pecking Order, Costimation, Name Place Animal Thing, Pinpoint, Common Thread and Six Degrees of Basketball. Same puzzle for everyone, new every day.",
  alternates: { canonical: "/daily" },
};

/** The Daily tab: every puzzle that is the same for everyone today. */
export default function DailyPage() {
  return (
    <PageShell width="lg" className="space-y-8">
      <PageHeader title="Daily" subtitle="One puzzle each, the same for everyone, new every day. Compare your score once you finish." icon={CalendarDays} />
      <DailyList />
      <Link href="/daily/archive" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-5 font-semibold hover:bg-white/10"><Archive className="h-4 w-4" aria-hidden /> Play past dailies</Link>
    </PageShell>
  );
}
