// app/admin/rankings/page.tsx: rankings data moved into the community hub's tabs.
import { redirect } from "next/navigation";

export default function RankingsDataPage() {
  redirect("/admin/community#tuning");
}
