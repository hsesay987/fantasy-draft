// Make TopPic's own rankings (games, topics, the things inside each topic) match what the site offers.
// Runs on every deploy after migrations (fly.toml release_command); safe to run again. Players' votes are kept.
//   npm run rankings:sync
import prisma from "../lib/prisma";
import { syncBuiltIns } from "../services/rankings.service";
import { prismaRankStore } from "../services/rankings.store";
import { builtInLists } from "../shared/topicDraft/rankings";

async function main() {
  const n = await syncBuiltIns(prismaRankStore, builtInLists());
  console.log(`rankings: ${n} built-in lists in step`);
}

main()
  .catch((e) => { console.error(e); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
