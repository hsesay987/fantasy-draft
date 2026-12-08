import type { Metadata } from "next";
import { Archive } from "lucide-react";
import { PageHeader, PageShell } from "../../components/ui";
import { ArchiveList } from "./ArchiveList";

export const metadata: Metadata = {
  title: "Daily Archive: Play Past Puzzles",
  description: "Missed a day? Play past daily puzzles from TopPic's archive.",
  alternates: { canonical: "/daily/archive" },
};

export default function ArchivePage() {
  return (
    <PageShell width="lg" className="space-y-8">
      <PageHeader title="Daily archive" subtitle="Play the days you missed. Archive plays are just for you: they don't change the day's stats." icon={Archive} back={{ href: "/daily", label: "Today's dailies" }} />
      <ArchiveList />
    </PageShell>
  );
}
