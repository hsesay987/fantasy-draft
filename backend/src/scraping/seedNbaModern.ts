import { loadAdvanced } from "./loaders/loadAdvanced";
import { loadPer36 } from "./loaders/loadPer36";
import { loadPlayByPlay } from "./loaders/loadPlayByPlay";
import { loadAllStar } from "./loaders/loadAllStar";
import { loadEndOfSeasonTeams } from "./loaders/loadEndOfSeasonTeams";
import { loadAwardsVoting } from "./loaders/loadAwardsVoting";

async function main() {
  await loadAdvanced("src/data/Advanced.csv");
  await loadPer36("src/data/Per_36_Minutes.csv");
  await loadPlayByPlay("src/data/Play_By_Play.csv");
  await loadAllStar("src/data/All_Star_Selections.csv");
  await loadEndOfSeasonTeams("src/data/End_of_Season_Teams.csv");
  await loadAwardsVoting("src/data/Player_Award_Shares.csv");

  console.log("✅ NBA advanced seed complete");
}

main();
