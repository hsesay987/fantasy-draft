import type { Config, Item, Scenario } from "../topicDraft/types";
import type { LoadoutMission } from "../topicDraft/formats/loadout";
import type { Role } from "../topicDraft/formats/position";
import type { PeckMode } from "../topicDraft/formats/pecking";
import type { QuizData } from "../topicDraft/trivia/types";
import type { SetupCustom } from "../topicDraft/custom";
import type { ChainDeal } from "../topicDraft/chain/party";
import type { SpinKey } from "../topicDraft/formats/wheel";

export type FormatId = "snake" | "spin" | "auction" | "loadout" | "position" | "blind" | "keep" | "feud" | "jeopardy" | "imposter" | "vote" | "insync" | "partytrivia" | "mafia" | "vowelplay" | "vowelparty" | "pecking" | "sayless" | "npat" | "dodge" | "toprung" | "mindlink" | "degrees" | "turncoat" | "punchline" | "tallorder" | "bluff";

/** Party games: online only, played on phones in one room. `pool` is a topic (Imposter) or a card deck (vote games). */
/** Party games that show what players type to everyone, so they are for private rooms with friends only: never public rooms or matchmaking. */
export const PRIVATE_ONLY_FORMATS = new Set<FormatId>(["punchline", "tallorder", "bluff"]);

export const PARTY_FORMATS = new Set<FormatId>(["imposter", "vote", "insync", "partytrivia", "mafia", "vowelplay", "vowelparty", "pecking", "sayless", "npat", "dodge", "toprung", "mindlink", "degrees", "turncoat", "punchline", "tallorder", "bluff"]);

export type Opts = {
  teamSize: number;
  order: "snake" | "linear";
  timerSeconds: number | null;
  useRoles: boolean;
  noDupUniverse: boolean;
  powerCap: number | null;
  bans: string[];
  universes: string[];
  customItems: Item[];
  // random roll (Spin Draft always rolls; Classic and Loadout can opt in)
  roll: boolean;
  options: number;
  /** Respins per player; UNLIMITED (99, see formats/wheel.ts) never runs out. */
  rerolls: number;
  /** Spin Draft: what the wheel spins on each turn (era, team, show, position). Missing or empty: random options. */
  spinOn?: SpinKey[];
  /** Spin Draft on the wheel: a respin may keep part of the landing (the era, say) and spin the rest. */
  respinKeep?: boolean;
  // quiz formats: question texts seen recently on this device, so new games prefer fresh ones
  avoid: string[];
  // judging: also duel every pick against the other team under the mission
  battle: boolean;
  // auction
  budget: number;
  lotSeconds: number;
  /** Blind lots: bid on a few clues about the item and find out who it is when it sells. */
  blind: boolean;
  clues: number;
  // position
  handExtra: number;
  // blind
  rankSize: number;
  /** Imposter: "guess" lets the imposter name the secret any time; "vote" leaves it to the vote. */
  ending: "guess" | "vote";
  /** Party games: the lowest total goes out each round (see topicDraft/party/elimination.ts). */
  elimination?: boolean;
  /** Drafts (snake, spin, loadout, auction, keep): vetoes per player, 0 or missing for off. */
  veto?: number;
  /** Imposter: what the imposter is dealt. "decoy" is a look-alike pick and the imposter is not told. Missing = nothing. */
  imposterGets?: "hint" | "decoy" | "nothing";
  /** Imposter: "question" plays question mode (see formats/imposter.ts). Missing = the word game. */
  imposterMode?: "word" | "question";
  /** Imposter question mode: talk it over before moving on (2 minutes), or just read the answers (20 seconds). Missing = on. */
  imposterTalk?: boolean;
  /** Party games: sip cards on. Off by default. */
  drinking: boolean;
  /** Party games: show who voted what on the reveal. */
  showVotes: boolean;
  /** Party games: number of teams, 0 for none. */
  teams: number;
  /** Party games: player name to team index. */
  teamMap: Record<string, number>;
  /** Vowel Play: "first" takes the word for the first correct answer, "duel" is Head to head. */
  vowelMode: "first" | "duel";
  /** Pecking Order question kinds; absent means "mixed". */
  peckMode?: PeckMode;
  /** Say Less: how many times round the table, how many words per turn, and whether the par guard is on. */
  saylessRounds?: number;
  saylessWords?: number;
  saylessSlack?: number;
  saylessGuard?: boolean;
  /** Name Place Animal Thing: rounds (1 to 8, default 3; question style 3 to 12, default 8), seconds to write (45, 60 or 90, default 60), hard letters, and whether the first finisher stops the clock. */
  npatRounds?: number;
  npatSeconds?: number;
  npatHard?: boolean;
  npatStop?: boolean;
  /** Name Place Animal Thing: "dig" asks five categories one at a time (20 s each); "question" asks one open question a
   * round, each with its own letter (20 s each); "sheet" fills every category at once. Absent means sheet. */
  npatStyle?: "dig" | "sheet" | "question";
  /** Dodge: how many times each player is chosen (1 to 3, default 1). */
  dodgeLaps?: number;
  /** Dodge: seconds to answer each round, 20 (default) or 120. */
  dodgeSeconds?: number;
  /** Top Rung: misses each climber can take before falling (1 to 5, default 3). */
  trLives?: number;
  /** Mind Link: one team links together, or each player scores points; words in play (2 to 5, default 2); start words dealt or typed. */
  mlMode?: "team" | "points";
  mlWords?: number;
  mlStart?: "random" | "typed";
  /** Six Degrees: rounds (3, 5 or 8, default 5) and seconds a round (60, 90 or 120, default 90). */
  degRounds?: number;
  degSeconds?: number;
  /** Six Degrees: how hard the dealt pairs are, the first year both people must reach, and one team or club (one sports topic only). */
  degLevel?: "easy" | "normal" | "hard";
  degEra?: number;
  degTeam?: string;
  /** Six Degrees: pairs the host typed in, played first, one a round (one topic only). */
  degPairs?: [string, string][];
  /** Turncoat: rounds (2, 3 or 5, default 3). */
  tcRounds?: number;
  /** Punch Line: rounds (3, 5 or 8, default 5). */
  plRounds?: number;
  /** Stat Bluff: rounds (3, 5 or 8, default 5), and whether every second card is an NBA number card. */
  sbRounds?: number;
  sbSports?: boolean;
  /** Vowel Play: say it aloud and let the others judge, or type it. */
  vowelAnswer: "voice" | "type";
  /** Party games with one right answer: everyone answers on their phone, or buzz in at the table. */
  answer: "phones" | "buzz";
  /** Pool lists: the host's default for stat bars and for browsing the whole pool vs search only. Each viewer can change theirs. */
  poolStats?: boolean;
  poolView?: "browse" | "search";
};

export type GameSetup = {
  id: string;
  format: FormatId;
  pool: string;
  /** Party games: every topic or deck picked, in order. `pool` is `pools[0]`. Absent on older setups, which means `[pool]`. */
  pools?: string[];
  players: string[];
  aiPlayers: string[];
  mission: Scenario;
  mystery: boolean;
  loadout: LoadoutMission | null;
  roles: Role[];
  opts: Opts;
  /** Jeopardy and Family Feud: the questions for this game, chosen by the server so rooms share them. */
  quiz?: QuizData;
  /** Six Degrees: the pairs, dealt by the server as the game starts. Never sent out: they hold the answers. */
  deals?: ChainDeal[];
  /** A community deck (Vote, In Sync, Say Less, Dodge): the server loads it by slug and the engines deal from it. */
  custom?: SetupCustom;
  seed: number;
};

/** NPAT dig's starting five (Classic plus Food), and what a dig plays when its picks don't make five sharing a letter. */
export const NPAT_DIG_IDS = ["name", "place", "animal", "thing", "food"];

/** The pool ids a setup draws from: its `pools`, or just `pool` for one-topic setups. */
export const poolsOf = (setup: Pick<GameSetup, "pool" | "pools">): string[] => (setup.pools?.length ? setup.pools : [setup.pool]);

export const DEFAULT_OPTS: Opts = {
  teamSize: 5,
  order: "snake",
  timerSeconds: 30,
  useRoles: false,
  noDupUniverse: false,
  powerCap: null,
  bans: [],
  universes: [],
  customItems: [],
  roll: false,
  battle: false,
  avoid: [],
  options: 3,
  rerolls: 1,
  budget: 20,
  lotSeconds: 15,
  blind: false,
  clues: 3,
  handExtra: 2,
  rankSize: 6,
  ending: "guess",
  drinking: false,
  showVotes: true,
  teams: 0,
  teamMap: {},
  vowelMode: "first",
  vowelAnswer: "voice",
  answer: "phones",
};

export function snakeConfig(setup: GameSetup): Config {
  const o = setup.opts;
  return {
    teamSize: o.teamSize,
    players: setup.players,
    order: o.order,
    timerSeconds: o.timerSeconds,
    bans: o.bans,
    roles: o.useRoles ? ["Leader", "Tank", "Brain", "Striker", "Support", "Speedster", "Mystic", "Wildcard", "Backup"].slice(0, o.teamSize) : [],
    noDupUniverse: o.noDupUniverse,
    powerCap: o.powerCap,
    scenario: setup.mission.id,
    filters: { universes: o.universes },
  };
}
