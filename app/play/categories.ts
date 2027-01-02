import type { FormatId } from "./types";
import { hasTrivia } from "../topicDraft/trivia/pools";

export type CategoryDefaults = {
  teamSize: number;
  missionId: string;
  rankSize: number;
  timerSeconds: number;
  /** Default auction budget: ~$5 per slot, tuned per category. */
  budget: number;
};

export type Category = {
  id: string;
  title: string;
  blurb: string;
  /** Best draft types for this topic, first is the one-tap default. */
  recommended: { format: FormatId; why: string }[];
  defaults: CategoryDefaults;
  /** Not listed as a topic. */
  hidden?: boolean;
};

export const CATEGORIES: Category[] = [
  {
    id: "fictional", title: "All Fictional Characters", blurb: "Heroes, villains, anime, games, Disney, movies and Pokémon in one pool.",
    recommended: [{ format: "spin", why: "Roll random fighters from every universe" }, { format: "auction", why: "Bid across franchises, blind if you dare" }],
    defaults: { teamSize: 6, missionId: "all-around", rankSize: 8, timerSeconds: 20, budget: 30 },
  },
  {
    id: "superheroes", title: "Superheroes", blurb: "Marvel, DC and indie heroes.",
    recommended: [{ format: "loadout", why: "Build a kit to beat any boss you name" }, { format: "snake", why: "Classic squad draft" }],
    defaults: { teamSize: 5, missionId: "alien-invasion", rankSize: 6, timerSeconds: 30, budget: 25 },
  },
  {
    id: "villains", title: "Villains", blurb: "The deadliest rogues gallery.",
    recommended: [{ format: "auction", why: "Bid for the biggest threats" }, { format: "snake", why: "Draft your crime syndicate" }],
    defaults: { teamSize: 5, missionId: "tournament", rankSize: 6, timerSeconds: 30, budget: 25 },
  },
  {
    id: "heroes-villains", title: "Heroes & Villains", blurb: "One big pool, both sides.",
    recommended: [{ format: "spin", why: "Anything can show up" }, { format: "position", why: "Mix sides across roles" }],
    defaults: { teamSize: 6, missionId: "all-around", rankSize: 8, timerSeconds: 20, budget: 30 },
  },
  {
    id: "anime", title: "Anime", blurb: "Fighters, rivals and sidekicks.",
    recommended: [{ format: "blind", why: "Rank who hits hardest" }, { format: "position", why: "Hero, Rival, Mentor, Sidekick" }],
    defaults: { teamSize: 5, missionId: "tournament", rankSize: 8, timerSeconds: 25, budget: 25 },
  },
  {
    id: "pokemon", title: "Pokémon", blurb: "Build a team of six.",
    recommended: [{ format: "spin", why: "Roll your party" }, { format: "snake", why: "Draft a champion six" }],
    defaults: { teamSize: 6, missionId: "tournament", rankSize: 8, timerSeconds: 20, budget: 30 },
  },
  {
    id: "videogames", title: "Video Game Icons", blurb: "Mascots, heroes and bosses.",
    recommended: [{ format: "spin", why: "Quick-fire random picks" }, { format: "snake", why: "Draft your co-op squad" }],
    defaults: { teamSize: 4, missionId: "space-war", rankSize: 6, timerSeconds: 20, budget: 20 },
  },
  {
    id: "disney", title: "Disney & Pixar", blurb: "Magic, heart and a few villains.",
    recommended: [{ format: "blind", why: "Rank the most magical" }, { format: "position", why: "Cast your fairy-tale crew" }],
    defaults: { teamSize: 4, missionId: "all-around", rankSize: 6, timerSeconds: 25, budget: 20 },
  },
  {
    id: "movies", title: "Movie Icons", blurb: "Action stars to monsters.",
    recommended: [{ format: "auction", why: "Bid like a studio head" }, { format: "position", why: "Cast the perfect heist crew" }],
    defaults: { teamSize: 5, missionId: "heist", rankSize: 8, timerSeconds: 30, budget: 25 },
  },
  {
    id: "history", title: "Historical Figures", blurb: "Leaders, geniuses and icons.",
    recommended: [{ format: "position", why: "Fill a cabinet" }, { format: "blind", why: "Rank the greatest minds" }],
    defaults: { teamSize: 5, missionId: "dinner-party", rankSize: 6, timerSeconds: 30, budget: 25 },
  },
  {
    id: "football", title: "International Football", blurb: "World Cup legends and today\u2019s stars.",
    recommended: [{ format: "position", why: "Choose your starting XI by position" }, { format: "auction", why: "Bid for the biggest names" }],
    defaults: { teamSize: 5, missionId: "world-cup-final", rankSize: 8, timerSeconds: 25, budget: 25 },
  },
  {
    id: "films", title: "Films", blurb: "Classics, blockbusters and cult hits.",
    recommended: [{ format: "blind", why: "Rank the best of the best" }, { format: "position", why: "Plan a perfect movie marathon" }],
    defaults: { teamSize: 5, missionId: "crowd-favourite", rankSize: 8, timerSeconds: 25, budget: 25 },
  },
  {
    id: "shows", title: "TV Shows", blurb: "Binge-worthy series, all genres.",
    recommended: [{ format: "blind", why: "Rank the greatest series" }, { format: "snake", why: "Draft your ultimate watchlist" }],
    defaults: { teamSize: 5, missionId: "rewatch-king", rankSize: 8, timerSeconds: 25, budget: 25 },
  },
  {
    id: "nba", title: "NBA", blurb: "All-time greats with real heights, teams and best seasons.",
    recommended: [{ format: "auction", why: "Bid blind on clues: height, team colours, best season" }, { format: "snake", why: "Draft your all-time starting five" }],
    defaults: { teamSize: 5, missionId: "all-around-basketball", rankSize: 8, timerSeconds: 25, budget: 25 },
  },
  {
    id: "food", title: "Food", blurb: "Dishes from every kitchen in the world.",
    recommended: [{ format: "position", why: "Plan a five-course menu" }, { format: "blind", why: "Rank the tastiest" }],
    defaults: { teamSize: 5, missionId: "food-festival", rankSize: 8, timerSeconds: 25, budget: 25 },
  },
  {
    id: "geography", title: "Geography", blurb: "Countries, from superpowers to island hideaways.",
    recommended: [{ format: "auction", why: "Bid for the best places on Earth" }, { format: "position", why: "Build your dream world tour" }],
    defaults: { teamSize: 5, missionId: "dream-holiday", rankSize: 8, timerSeconds: 25, budget: 25 },
  },
  {
    id: "flags", title: "Flags", blurb: "The world\u2019s flags, judged on design.",
    recommended: [{ format: "blind", why: "Rank each flag as it flies in" }, { format: "keep", why: "Keep the best, bin the rest" }],
    defaults: { teamSize: 5, missionId: "design-award", rankSize: 8, timerSeconds: 20, budget: 25 },
  },
  {
    id: "books", title: "Books", blurb: "Classics, page-turners and epic series.",
    recommended: [{ format: "snake", why: "Draft your dream bookshelf" }, { format: "blind", why: "Rank the greatest reads" }],
    defaults: { teamSize: 5, missionId: "book-club", rankSize: 8, timerSeconds: 25, budget: 25 },
  },
  {
    id: "music", title: "Music", blurb: "Legends, bands and today\u2019s hitmakers.",
    recommended: [{ format: "position", why: "Book a festival lineup" }, { format: "auction", why: "Bid like a record label" }],
    defaults: { teamSize: 5, missionId: "headline-festival", rankSize: 8, timerSeconds: 25, budget: 25 },
  },
  {
    id: "mythology", title: "Mythology", blurb: "Gods, heroes and monsters from myths around the world.",
    recommended: [{ format: "snake", why: "Draft your own pantheon" }, { format: "auction", why: "Bid for the mightiest gods" }],
    defaults: { teamSize: 5, missionId: "ragnarok", rankSize: 8, timerSeconds: 25, budget: 25 },
  },
  {
    id: "animals", title: "Animals", blurb: "Predators, giants and the toughest little creatures alive.",
    recommended: [{ format: "blind", why: "Rank the deadliest as they appear" }, { format: "position", why: "Build the ultimate animal squad" }],
    defaults: { teamSize: 5, missionId: "rule-savanna", rankSize: 8, timerSeconds: 20, budget: 25 },
  },
  {
    id: "celebrities", title: "Celebrities", blurb: "Music, film, TV and sport\u2019s biggest names.",
    recommended: [{ format: "auction", why: "Bid on the A-list" }, { format: "position", why: "Cast your dream line-up" }],
    defaults: { teamSize: 5, missionId: "awards-night", rankSize: 8, timerSeconds: 25, budget: 25 },
  },
  {
    id: "nfl", title: "NFL", blurb: "Gridiron greats by position, with real teams, colleges and eras.",
    recommended: [{ format: "position", why: "Fill QB, RB, WR, TE and a defender" }, { format: "auction", why: "Bid blind on clues: college, team colours, era" }],
    defaults: { teamSize: 5, missionId: "super-bowl", rankSize: 8, timerSeconds: 25, budget: 25 },
  },
  {
    id: "nba-teams", title: "NBA Teams", blurb: "All 30 franchises, from dynasties to rebuilds.",
    recommended: [{ format: "blind", why: "Rank the franchises as they appear" }, { format: "snake", why: "Draft the teams you'd back" }],
    defaults: { teamSize: 5, missionId: "dynasty", rankSize: 8, timerSeconds: 20, budget: 25 },
  },
  {
    id: "nfl-teams", title: "NFL Teams", blurb: "All 32 franchises, from the Packers to the Texans.",
    recommended: [{ format: "blind", why: "Rank the franchises as they appear" }, { format: "keep", why: "Keep the teams you'd back, bin the rest" }],
    defaults: { teamSize: 5, missionId: "dynasty", rankSize: 8, timerSeconds: 20, budget: 25 },
  },
  {
    id: "football-clubs", title: "Football Clubs", blurb: "Europe’s giants and the world’s best-loved clubs.",
    recommended: [{ format: "auction", why: "Bid like a billionaire owner" }, { format: "blind", why: "Rank the biggest clubs" }],
    defaults: { teamSize: 5, missionId: "dynasty", rankSize: 8, timerSeconds: 25, budget: 25 },
  },
  {
    id: "cartoons", title: "Cartoons", blurb: "Cartoon characters old and new, from Looney Tunes to Rick and Morty.",
    recommended: [{ format: "blind", why: "Rank who would win as they appear" }, { format: "snake", why: "Draft your Saturday-morning squad" }],
    defaults: { teamSize: 5, missionId: "tournament", rankSize: 8, timerSeconds: 25, budget: 25 },
  },
  {
    id: "cartoon-shows", title: "Cartoon Shows", blurb: "Animated series, from Saturday mornings to prime time.",
    recommended: [{ format: "blind", why: "Rank the greatest cartoons" }, { format: "snake", why: "Draft your after-school lineup" }],
    defaults: { teamSize: 5, missionId: "rewatch-king", rankSize: 8, timerSeconds: 25, budget: 25 },
  },
  {
    id: "tv-characters", title: "TV Characters", blurb: "Leads, villains and fan favourites from the biggest TV series.",
    recommended: [{ format: "spin", why: "Spin a show, draft from its cast" }, { format: "snake", why: "Draft your dream ensemble" }],
    defaults: { teamSize: 5, missionId: "tournament", rankSize: 8, timerSeconds: 25, budget: 25 },
  },
  {
    id: "superhero-titles", title: "Superhero Films & Shows", blurb: "Marvel, DC and the rest, on the big and small screen.",
    recommended: [{ format: "blind", why: "Rank the best superhero stories" }, { format: "snake", why: "Draft your watchlist" }],
    defaults: { teamSize: 5, missionId: "rewatch-king", rankSize: 8, timerSeconds: 25, budget: 25 },
  },
  {
    id: "anime-series", title: "Anime Series", blurb: "The shows themselves: shōnen hits, classics and slice of life.",
    recommended: [{ format: "blind", why: "Rank the best anime" }, { format: "position", why: "Plan the perfect anime marathon" }],
    defaults: { teamSize: 5, missionId: "crowd-favourite", rankSize: 8, timerSeconds: 25, budget: 25 },
  },
  {
    id: "desserts", title: "Desserts", blurb: "Cakes, pastries, ices and sweets from around the world.",
    recommended: [{ format: "position", why: "Build the perfect dessert table" }, { format: "blind", why: "Rank the sweetest treats" }],
    defaults: { teamSize: 5, missionId: "birthday-party", rankSize: 8, timerSeconds: 20, budget: 25 },
  },
];

/** Spin Draft is the default way in for every topic; each topic's other best fits follow it. */
for (const c of CATEGORIES) {
  const spin = c.recommended.find((r) => r.format === "spin");
  c.recommended = [spin ?? { format: "spin", why: "Roll random options and pick — the fastest way in" }, ...c.recommended.filter((r) => r.format !== "spin")];
}

export const category = (id: string) => CATEGORIES.find((c) => c.id === id);

/** A stat draft offered under its topic. The first ones play on the TopPic engine (Spin Draft on the wheel, no login);
 * the season-by-season rooms that came first still have their own pages and need an account. */
export type ClassicDraft = { title: string; blurb: string; href: string; premium?: boolean };

/** Classic stat drafts offered under each topic. They sit beside the topic's other draft types instead of in a separate row. */
export const CLASSIC_DRAFTS: Record<string, ClassicDraft[]> = {
  nba: [
    { title: "NBA stat draft", blurb: "Spin an era and a team, then draft from who really played there. Solo, pass the phone or a live room.", href: "/play/spin?pool=nba" },
    { title: "Live NBA room", blurb: "Spin and draft with friends on their own devices. No login.", href: "/play/spin?pool=nba&online=1" },
    { title: "Season-by-season NBA draft", blurb: "The first stat draft: every season's numbers. Needs a login.", href: "/draft/new" },
  ],
  nfl: [
    { title: "NFL stat draft", blurb: "Spin an era and a team, then draft the gridiron greats who played there.", href: "/play/spin?pool=nfl" },
    { title: "Live NFL room", blurb: "Spin and draft with friends on their own devices. No login.", href: "/play/spin?pool=nfl&online=1" },
    { title: "Season-by-season NFL draft", blurb: "The first NFL stat draft. Needs a login.", href: "/draft/new?league=NFL" },
  ],
  cartoons: [
    { title: "Cartoon stat draft", blurb: "Spin a show and draft from its cast, or switch to drafting the shows themselves.", href: "/play/spin?pool=cartoons" },
    { title: "Live Cartoon room", blurb: "Spin and draft with friends on their own devices. No login.", href: "/play/spin?pool=cartoons&online=1" },
    { title: "Community-scored Cartoon draft", blurb: "The first Cartoon draft, scored by player votes. Needs a premium plan.", href: "/draft/new?league=CARTOON", premium: true },
  ],
};

/** Topics that only have a classic stat draft (no pool of characters for the other draft types). NFL and Cartoons
 * now have pools of their own, so none are left; the list stays for any league added before its pool. */
export const CLASSIC_ONLY: Omit<Category, "recommended" | "defaults">[] = [];

/** Old topic ids that moved, so saved links still land on the right page. */
export const TOPIC_ALIASES: Record<string, string> = { cartoon: "cartoons" };

/** A topic's icon is drawn by `TopicIcon` from its id; its colour comes from the section it sits in. */
export type Topic = { id: string; title: string; blurb: string };
/** Topics grouped under a main heading on the home page, in display order. */
export const TOPIC_GROUPS: { id: string; title: string; blurb: string; tint: "characters" | "sports" | "screen" | "world"; ids: string[] }[] = [
  { id: "characters", title: "Characters", blurb: "Heroes, villains and icons from every universe.", tint: "characters", ids: ["fictional", "superheroes", "villains", "heroes-villains", "anime", "pokemon", "videogames", "disney", "movies", "mythology", "cartoons", "tv-characters"] },
  { id: "sports", title: "Sports", blurb: "Real players, real stats.", tint: "sports", ids: ["nba", "nfl", "football", "nba-teams", "nfl-teams", "football-clubs"] },
  { id: "entertainment", title: "Entertainment", blurb: "What you watch, read and listen to.", tint: "screen", ids: ["films", "shows", "cartoon-shows", "anime-series", "superhero-titles", "music", "books", "celebrities"] },
  { id: "world", title: "The World", blurb: "Places, flags, food, animals and the people who made history.", tint: "world", ids: ["geography", "flags", "food", "desserts", "history", "animals"] },
];
const HOME_ORDER = TOPIC_GROUPS.flatMap((g) => g.ids);
/** Every topic in one list: draft pools and classic leagues side by side. */
export const TOPICS: Topic[] = [...CATEGORIES.filter((c) => !c.hidden), ...CLASSIC_ONLY]
  .sort((a, b) => (HOME_ORDER.indexOf(a.id) + 1 || 99) - (HOME_ORDER.indexOf(b.id) + 1 || 99));
export const topic = (id: string): Topic | undefined => TOPICS.find((t) => t.id === id);
/** The section colour for a topic's icon. */
export const topicTint = (id: string) => TOPIC_GROUPS.find((g) => g.ids.includes(id))?.tint ?? "neutral";
export const topicsIn = (groupId: string): Topic[] => TOPIC_GROUPS.find((g) => g.id === groupId)?.ids.map((id) => topic(id)).filter((t): t is Topic => !!t) ?? [];

export const FORMAT_WHY: Record<FormatId, string> = {
  snake: "Take turns picking",
  spin: "Choose 1 of a few random options",
  auction: "Bid on random characters",
  loadout: "Build a kit to beat a boss",
  position: "Assign a random hand to roles",
  blind: "Rank each reveal on the spot",
  keep: "Keep or delete every reveal",
  feud: "Name the survey's top answers",
  jeopardy: "Choose clues, win the board",
  imposter: "Find the one who doesn't know the secret",
  vote: "Vote together, read the room",
  insync: "Give one clue, tune in together",
  partytrivia: "Answer fast, alone or in teams",
  mafia: "Find the mafia before they outnumber you",
  vowelplay: "Name it with the vowels missing",
  vowelparty: "Race to name it with the vowels missing",
  pecking: "Guess where things rank",
  sayless: "Describe it in as few words as you can",
  npat: "Fill in a name, place, animal and thing for a letter",
  dodge: "Guess what they will say, then don't say it",
  toprung: "Climb 12 rungs together; one wrong answer and you fall",
  mindlink: "Type one word that links them all, until the room thinks alike",
  degrees: "Link two people in the fewest steps, all at once",
  turncoat: "Argue your side, and find the one who is faking theirs",
  tallorder: "Hide words from your partner, and build a tower on every right answer",
  punchline: "Write the funniest answer, then vote for the best one",
  bluff: "Write a believable lie, then find the real fact",
};

/** Formats that make sense for a category (Loadout needs hero-ish items). */
export const LOADOUT_CATEGORIES = new Set(["superheroes", "villains", "heroes-villains", "anime", "movies", "videogames"]);
export function formatsFor(pool: string): FormatId[] {
  if (!CATEGORIES.some((c) => c.id === pool)) return [];
  const all: FormatId[] = ["snake", "spin", "auction", "position", "blind", "keep", ...(hasTrivia(pool) ? (["feud", "jeopardy"] as FormatId[]) : [])];
  return LOADOUT_CATEGORIES.has(pool) ? [...all, "loadout"] : all;
}
