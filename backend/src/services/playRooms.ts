// Online rooms for the TopPic draft formats. Rooms live in memory (no database writes, no accounts):
// players join with a room code and get a private seat token. The server owns the game state and
// runs the exact same engines as the browser (backend/src/shared is generated from the web app).
// A room outlives its games: after one ends everyone goes back to the lobby, and the host can pick
// another game (or the same one again) without anyone having to rejoin.
import crypto from "crypto";
import { getIo } from "../socket";
import { trackServer } from "../lib/monitoring";
import { judge, type Verdict } from "./judge.service";
import type { QuizData } from "../shared/topicDraft/trivia/types";
import { applyAction, autoAction, buildTeams, currentTurn, initGame, isDone, npatIsDig, npatIsQuestion, npatPicked, QUICK_FORMATS, suggestion, timeoutAction, type Action, type GameState } from "../shared/topicDraft/core";
import { CATALOG_META, getCatalog } from "../shared/topicDraft/catalogs";
import type { GameSetup, FormatId } from "../shared/play/types";
import { DEFAULT_OPTS, PARTY_FORMATS } from "../shared/play/types";
import * as A from "../shared/topicDraft/formats/auction";
import * as B from "../shared/topicDraft/formats/blind";
import * as P from "../shared/topicDraft/formats/position";
import { vetoCount, vetoOn } from "../shared/topicDraft/veto";
import { spinKeysFor, UNLIMITED, type SpinKey } from "../shared/topicDraft/formats/wheel";
import { writeStory, type Story } from "./story.service";
import { cutAfter, eliminationOn, outSip, pickOut, roundOf, ELIMINATION_FORMATS } from "../shared/topicDraft/party/elimination";
import { addCalls, type DrinkState } from "../shared/topicDraft/party/drinks";
import * as IM from "../shared/topicDraft/formats/imposter";
import { ASK_POOL } from "../shared/topicDraft/imposter/asks";
import * as V from "../shared/topicDraft/formats/vote";
import * as IS from "../shared/topicDraft/formats/insync";
import * as PT from "../shared/topicDraft/formats/partytrivia";
import * as MF from "../shared/topicDraft/formats/mafia";
import * as VP from "../shared/topicDraft/formats/vowelplay";
import * as PK from "../shared/topicDraft/formats/pecking";
import * as SL from "../shared/topicDraft/formats/sayless";
import * as NP from "../shared/topicDraft/formats/npat";
import * as DIG from "../shared/topicDraft/formats/npatDig";
import * as DG from "../shared/topicDraft/formats/dodge";
import * as TR from "../shared/topicDraft/formats/toprung";
import * as ML from "../shared/topicDraft/formats/mindlink";
import * as TC from "../shared/topicDraft/formats/turncoat";
import * as PL from "../shared/topicDraft/formats/punchline";
import * as TO from "../shared/topicDraft/formats/tallorder";
import * as SB from "../shared/topicDraft/formats/bluff";
import * as DGR from "../shared/topicDraft/formats/degrees";
import { CHAIN_ROUNDS, CHAIN_SECONDS, dealMixed, PARTY_LINKS, type ChainDeal } from "../shared/topicDraft/chain/party";
import { checkPair, eraOf, levelOf } from "../shared/topicDraft/chain/deal";
import type { ChainGraph } from "../shared/topicDraft/chain/rules";
import { realChain } from "../shared/topicDraft/chain/rules";
import { chainIfLoaded } from "../shared/topicDraft/chain/topics";
import { ANSWER_MAX as ML_ANSWER_MAX, WORD_COUNTS as ML_WORD_COUNTS } from "../shared/topicDraft/mindlink/rules";
import { ANSWER_MAX as DODGE_ANSWER_MAX } from "../shared/topicDraft/dodge/rules";
import * as NQ from "../shared/topicDraft/formats/npatQuestion";
import { QUESTIONS_POOL } from "../shared/topicDraft/npat/questions";
import "../shared/topicDraft/party/vowelWords"; // loads the word list the Vowel Play engine deals from
import "../shared/topicDraft/pecking/lists"; // loads the ranked lists the Pecking Order engine deals from
import "../shared/topicDraft/tallorder/cards"; // loads the questions Tall Order deals
import "../shared/topicDraft/bluff/cards"; // loads the facts Stat Bluff deals
import "../shared/topicDraft/sayless/words"; // loads the words the Say Less engine deals from
import "../shared/topicDraft/trivia"; // loads the question bank quizzes fall back on
import "../shared/topicDraft/imposter/hints"; // loads the hints Imposter deals
import "../shared/topicDraft/npat/lists"; // loads the answer lists the NPAT engine checks and draws letters from
import { NPAT_CATEGORIES } from "../shared/topicDraft/npat/categories";
import { ANSWER_MAX as NPAT_ANSWER_MAX, digCountOk, QUESTION_DEFAULT_ROUNDS, QUESTION_MAX_ROUNDS, QUESTION_MIN_ROUNDS } from "../shared/topicDraft/npat/rules";
import { lettersAvailable } from "../shared/topicDraft/npat/source";
import type { NpatHistoryStore } from "./npatHistory.service";
import { NOT_PUBLISHED, PRIVATE_ONLY, isCustomDeckPool } from "./customDeck";
import { draftRoomSize, type SetupCustom } from "../shared/topicDraft/custom";
import { mixTitle, poolIdsFor, poolTitleFor } from "../shared/topicDraft/party/pools";
import { addGame, awardsFor, standings, type Awards, type Tournament } from "../shared/topicDraft/party/tournament";
import { GROUP_CALL } from "../shared/topicDraft/party/drinks";
import { teamsFor } from "../shared/topicDraft/party/teams";
import type { Item } from "../shared/topicDraft/types";

export const FORMAT_IDS: FormatId[] = ["snake", "spin", "auction", "loadout", "position", "blind", "keep", "feud", "jeopardy", "imposter", "vote", "insync", "partytrivia", "mafia", "vowelplay", "vowelparty", "pecking", "sayless", "npat", "dodge", "toprung", "mindlink", "degrees", "turncoat", "punchline", "tallorder", "bluff"];
/** Party games take a bigger group; drafts and trivia stay at six. */
const MAX_SEATS = 12;
const DRAFT_SEATS = 6;
/** Fewest players each game starts with; anything not listed needs 2. */
export const MIN_PLAYERS: Partial<Record<FormatId, number>> = { imposter: 3, mafia: MF.MIN_PLAYERS, dodge: 3, turncoat: TC.MIN_PLAYERS, punchline: PL.MIN_PLAYERS, tallorder: TO.MIN_PLAYERS, bluff: SB.MIN_PLAYERS };
/** An empty room (no game picked yet) takes the bigger party group; picking a draft caps it at six. */
/** Punch Line shows what players write to everyone in the room, so it plays with friends only for now. */
export const PUNCH_PRIVATE = "Punch Line can only be played in a private room for now.";
/** Tall Order shows typed answers to everyone too. */
export const TALL_PRIVATE = "Tall Order can only be played in a private room for now.";
/** Stat Bluff shows everyone's lies to the room. */
export const BLUFF_PRIVATE = "Stat Bluff can only be played in a private room for now.";
export const PRIVATE_FORMATS: Partial<Record<FormatId, string>> = { punchline: PUNCH_PRIVATE, tallorder: TALL_PRIVATE, bluff: BLUFF_PRIVATE };
const seatCap = (format: FormatId | undefined) => (format === "turncoat" ? TC.MAX_PLAYERS : !format || PARTY_FORMATS.has(format) ? MAX_SEATS : DRAFT_SEATS);
const MAX_ROOMS = 500;
const ROOM_TTL_MS = 6 * 60 * 60 * 1000;
const AFK_TURN_MS = 120_000;
/** A seat not heard from for this long doesn't hold the crown. Every phone polls every 2 seconds. */
const HOST_AWAY_MS = 45_000;
/** Longer in the lobby: a host who leaves the browser to text the code around must still have the room when they get back. */
const HOST_AWAY_LOBBY_MS = 5 * 60_000;

/** `lastSeen` stays on the server: nothing in a snapshot changes because a phone polled. */
type Seat = {
  name: string; token: string; left: boolean; lastSeen: number;
  /** The host's seat when it runs the night from a screen: keeps host controls, never plays. */ screen?: boolean;
  /** The account behind the seat (its name is then the username); guests have none. Server only. */ userId?: string;
  /** Hashed network address, so a kicked guest can't walk straight back in. Server only. */ addr?: string;
};
/** Who is taking a seat: a signed-in player (seated under their username) or a guest (typed name). */
export type Joiner = { userId?: string; username?: string | null; addr?: string };
/** A room strangers can find: public rooms are listed on Find a room; unlisted ones join by code only. */
export type Listing = { public: boolean; title: string; size: number; locked: boolean; autoStart: boolean };
/** An NBA, NFL or Cartoon stat draft room the host opened for this group (those rooms need accounts). */
type StatLink = { code: string; league: "NBA" | "NFL" | "CARTOON" };
type Room = {
  code: string;
  /** The game picked for the next (or current) round; null until the host picks one. */
  setup: GameSetup | null;
  seats: Seat[];
  status: "lobby" | "playing" | "done";
  state: GameState | null;
  turnMarker: string;
  turnStartedAt: number;
  /** Party games: when the host paused the game (wall clock), unset while it runs. */
  pausedAt?: number;
  /** Party games: total time this game has spent paused, in ms. The game's clock runs this far behind the wall. */
  pausedMs?: number;
  verdict: Verdict | null;
  version: number;
  createdAt: number;
  touchedAt: number;
  /** Games finished in this room, newest last. */
  /** `linked`: a one-team Mind Link game, and whether the room linked (it has no winner but is no tie). */
  /** `deck`: a community deck's title, since its pool is only a share code. */
  played: { format: FormatId; pool: string; title?: string; deck?: string; winner: string | null; linked?: boolean }[];
  /** Set once the host opens the room to strangers (public or unlisted, size, lock, auto-start). */
  listing?: Listing;
  /** Opened by matchmaking: the players are strangers. */
  matched?: boolean;
  /** Accounts and guest addresses the host removed: they can't rejoin this room. */
  kicked?: { users: string[]; addrs: string[] };
  /** Trivia already asked in this room, so the next board is different. */
  seen: string[];
  /** False once the current trivia board has been played, so a rematch gets new questions. */
  freshQuiz: boolean;
  statLink: StatLink | null;
  /** Who made the room, for counting its games against their daily cap ("u:<id>", "g:<id>" or "ip:<ip>"). */
  hostSubject?: string;
  /** The creator's tier when the room was made: Pro unlocks every setting (see plans.ts proOnlySetup). */
  hostTier?: "guest" | "free" | "pro";
  /** The account whose unpublished deck the room plays, so a rematch can load it again. Server only. */
  deckOwner?: string;
  /** Vowel Play and Say Less: recent guess times per seat name, for the rate limit. Lives and dies with the room. */
  guessAt?: Map<string, number[]>;
  /** Say Less: recent clue times per seat name, kept apart from guesses so one never uses up the other. */
  clueAt?: Map<string, number[]>;
  /** NPAT: recent answer times per seat name, for its own rate limit. */
  answerAt?: Map<string, number[]>;
  /** NPAT dig: the judge phase (game and category) the judge was last asked about, so it is asked once per phase. */
  judgeKey?: string;
  /** NPAT question style: when this room asked the judge, for its own hourly cap (see QUESTION_JUDGE_PER_HOUR). */
  questionJudgeAt?: number[];
  /** NPAT dig: when this room's judge calls started, in the current hour, so one room cannot run up the model bill. */
  judgeAt?: number[];
  /** Dodge and Mind Link: verdicts that came back while the game was paused, landed on resume if the room is still judging that key. */
  judgeHeld?: { key: string; land: () => void };
  /** Elimination mode: who went out of the current game, in order, with the round and the place they went out in. */
  out?: { name: string; round: number; place: number }[];
  /** Drafts: the play-by-play under the result, once the AI has written it. */
  story?: Story | null;
  /** Elimination mode: points at the last round change (for the tie-break), and that round's counter. */
  outPrev?: Record<string, number>;
  outRound?: number;
  /** A tournament across games in this room. Stays visible once done, until a new one starts or the room closes. */
  tournament?: Tournament;
  /** Which tournament this is, so a late judge verdict never lands in a later one. */
  tournamentSeq?: number;
  /** Set when the host ends it early: nothing finishing later changes the totals. */
  tournamentEnded?: boolean;
};

const rooms = new Map<string, Room>();

/** Where finished NPAT games count their answers. The server sets the real store at start; tests pass a fake; null records nothing. */
let npatHistory: NpatHistoryStore | null = null;
export function setNpatHistory(h: NpatHistoryStore | null) {
  npatHistory = h;
}

/** What the room asks about dig answers not on the lists: verdicts in input order. The server sets the real one at start. */
export type NpatRoomJudge = { judge(items: { category: string; letter: string; text: string }[], opts?: { timeoutMs?: number }): Promise<{ ok: boolean; niche: number; reason?: string }[]> };
/** Question rounds: the judge decides every answer, so the model gets this long (under the round's own 12 s wait). */
const QUESTION_MODEL_MS = 10_000;
/** Null asks nothing: every unknown waits for the engine's own timeout (accepted unchecked). */
let npatJudge: NpatRoomJudge | null = null;
export function setNpatJudge(j: NpatRoomJudge | null) {
  npatJudge = j;
}

/**
 * What the room asks about close calls (Dodge, Mind Link) and, with `fit`, whether an answer belongs to its category
 * (Dodge): one verdict per item, in input order. The server sets the real one at start.
 */
export type RoomJudge = {
  judge(items: { category: string; a: string; b: string }[]): Promise<{ same: boolean; source?: string }[]>;
  fit?(items: { category: string; answer: string }[]): Promise<{ fits: boolean; source?: string }[]>;
};
/** Null asks nothing: close calls count as different (exact matches only), every answer fits, and the judge phase ends at once. */
let roomJudge: RoomJudge | null = null;
export function setRoomJudge(j: RoomJudge | null) {
  roomJudge = j;
}

const clean = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u001f\u007f<>]/g, " ").trim().slice(0, max);
const num = (v: unknown, lo: number, hi: number, d: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : d;
};
/** An integer clamped to lo..hi; anything that is not a number (null, "", text, objects) is `d`. */
const intIn = (v: unknown, lo: number, hi: number, d: number) => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : d;
};
const weights = (w: any, keys?: string[]) => {
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(w ?? {}).slice(0, 12)) {
    const key = clean(k, 24);
    if (key && (!keys || keys.includes(key))) out[key] = Math.min(10, Math.max(0, Number(v) || 0));
  }
  return out;
};

/** Validate and clamp a client-supplied setup. Players are filled in when the host starts. */
export function sanitizeSetup(input: any): GameSetup | null {
  if (!input || typeof input !== "object") return null;
  const format = input.format as FormatId;
  if (!FORMAT_IDS.includes(format)) return null;
  if (PARTY_FORMATS.has(format)) return sanitizeParty(format, input);
  const isLoadout = format === "loadout";
  const pool = isLoadout ? "loadout" : clean(input.pool, 30);
  const meta = CATALOG_META.find((m) => m.id === pool);
  // A community draft pool: the route loads its things and lenses (withCustom); nothing the client sends about them is kept.
  const communityPool = isCustomDeckPool(format, pool);
  if (!isLoadout && !communityPool && (!meta || meta.kind !== "character")) return null;

  const o = input.opts ?? {};
  const keys = meta?.statKeys ?? [];
  const custom: Item[] = (Array.isArray(o.customItems) && !communityPool ? o.customItems : []).slice(0, 10).flatMap((c: any, i: number) => {
    const name = clean(c?.name, 40);
    if (!name || !keys.length) return [];
    const stats = Object.fromEntries(keys.map((k) => [k, num(c?.stats?.[k], 10, 100, 60)]));
    if (Object.values(stats).reduce((a, b) => a + b, 0) > keys.length * 60) return [];
    return [{ id: `custom-${i}-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`, name, universe: clean(c?.universe, 24) || "Custom", archetype: "Custom", stats, tags: [], custom: true }];
  });

  let loadout: GameSetup["loadout"] = null;
  if (isLoadout) {
    const m = input.loadout;
    const itemPools = CATALOG_META.filter((x) => x.kind === "item");
    const slots = (Array.isArray(m?.slots) ? m.slots : []).slice(0, 7).flatMap((s: any, i: number) => {
      const pm = itemPools.find((x) => x.id === s?.pool);
      if (!pm) return [];
      const priceStat = pm.statKeys.includes(s?.priceStat) ? s.priceStat : pm.statKeys[0]!;
      return [{ id: clean(s?.id, 24) || `slot-${i}`, label: clean(s?.label, 24) || "Slot", pool: pm.id, priceStat, scoreWeights: weights(s?.scoreWeights, pm.statKeys) }];
    });
    if (slots.length < 2 || new Set(slots.map((s: any) => s.id)).size !== slots.length) return null;
    loadout = {
      id: clean(m?.id, 30) || "custom", title: clean(m?.title, 80) || "Loadout", blurb: clean(m?.blurb, 200),
      budget: num(m?.budget, 8, 80, 30), slots,
      boss: { name: clean(m?.boss?.name, 40) || "The Boss", blurb: clean(m?.boss?.blurb, 120), weaknesses: (Array.isArray(m?.boss?.weaknesses) ? m.boss.weaknesses : []).slice(0, 14).map((w: any) => clean(w, 24)).filter(Boolean) },
    };
  }

  const roles = (Array.isArray(input.roles) ? input.roles : []).slice(0, 8).map((r: any, i: number) => ({ id: clean(r?.id, 24) || `role-${i}`, label: clean(r?.label, 24) || "Role", weights: weights(r?.weights, keys) }));
  if (format === "position" && (roles.length < 2 || new Set(roles.map((r: any) => r.id)).size !== roles.length)) return null;

  const mission = isLoadout && loadout
    ? { id: loadout.id, title: loadout.title, blurb: loadout.blurb, weights: { power: 1 } }
    : { id: clean(input.mission?.id, 40) || "custom", title: clean(input.mission?.title, 80) || "Draft", blurb: clean(input.mission?.blurb, 200), weights: weights(input.mission?.weights, keys) };
  if (!isLoadout && !communityPool && !Object.keys(mission.weights).length) return null;

  const poolSize = getCatalog(pool).length + custom.length;
  const opts = {
    ...DEFAULT_OPTS,
    teamSize: num(o.teamSize, 2, 9, 5),
    order: (o.order === "linear" ? "linear" : "snake") as "linear" | "snake",
    timerSeconds: o.timerSeconds == null ? null : num(o.timerSeconds, 5, 120, 30),
    useRoles: !!o.useRoles, noDupUniverse: !!o.noDupUniverse,
    powerCap: o.powerCap == null ? null : num(o.powerCap, 100, 900, 400),
    bans: (Array.isArray(o.bans) ? o.bans : []).slice(0, 20).map((b: any) => clean(b, 60)),
    universes: (Array.isArray(o.universes) ? o.universes : []).slice(0, 12).map((u: any) => clean(u, 40)),
    customItems: custom,
    roll: !!o.roll, battle: !!o.battle, options: num(o.options, 2, 6, 3),
    rerolls: Number(o.rerolls) >= UNLIMITED ? UNLIMITED : num(o.rerolls, 0, 5, 1),
    ...spinOpts(pool, o),
    budget: num(o.budget, 10, 100, 20), lotSeconds: num(o.lotSeconds, 5, 30, 15),
    handExtra: num(o.handExtra, 0, 4, 2), rankSize: num(o.rankSize, 4, 10, 6),
    ...(vetoOn(format, o.veto) ? { veto: vetoCount(o.veto) } : {}),
  };
  if (!isLoadout && !communityPool && poolSize < DRAFT_SEATS * 2) return null;

  return { id: "", format, pool, players: [], aiPlayers: [], mission, mystery: !!input.mystery, loadout, roles: format === "position" ? roles : [], opts, seed: 0 };
}

/** A party game's topics, checked the way its setup checks them: de-duplicated, each a known id, no more than the format has. `null` when not valid. */
function partyPools(format: FormatId, asked: unknown[]): string[] | null {
  // A community deck plays alone; the route loads its contents (see customDeck.ts).
  if (asked.length === 1 && isCustomDeckPool(format, asked[0])) return [asked[0] as string];
  // NPAT also takes single categories as `cat:<id>`, mixed in with the sets.
  const valid = format === "npat" ? [...poolIdsFor(format), ...NPAT_CATEGORIES.map((c) => `cat:${c.id}`)] : poolIdsFor(format);
  if (!asked.length || asked.length > Math.max(1, valid.length)) return null;
  const pools = [...new Set(asked.map((p) => clean(p, 30)))];
  return pools.every((p) => valid.includes(p)) ? pools : null;
}

/** Spin Draft's wheel: only keys this topic can really spin on, each once. */
function spinOpts(pool: string, o: any): { spinOn?: SpinKey[]; respinKeep?: boolean } {
  const can = spinKeysFor(getCatalog(pool));
  const on = [...new Set((Array.isArray(o.spinOn) ? o.spinOn : []).filter((k: unknown) => can.includes(k as SpinKey)))] as SpinKey[];
  return on.length ? { spinOn: on, ...(o.respinKeep ? { respinKeep: true } : {}) } : {};
}

/** A draft's topic, checked the way its setup checks it: a character catalog with enough to draft from. */
const draftPoolOk = (pool: string) => CATALOG_META.some((m) => m.id === pool && m.kind === "character") && getCatalog(pool).length >= DRAFT_SEATS * 2;

/** The allowed value closest to what was asked (ties go to the smaller one), or `d` when nothing usable was asked. */
/** Six Degrees' rounds: the host's own pairs first, then pairs dealt to the room's settings. Says why when they can't all be filled. */
function degreesDeals(topics: { topic: string; g: ChainGraph }[], setup: GameSetup, seen: string[]): { deals: ChainDeal[]; error?: undefined } | { error: string; deals?: undefined } {
  const o = setup.opts, rounds = o.degRounds ?? 5, own: ChainDeal[] = [];
  for (const [a, b] of o.degPairs ?? []) {
    const { topic, g } = topics[0]!, r = checkPair(g, a, b, PARTY_LINKS);
    if ("error" in r) return r;
    own.push({ topic, a, b, best: r.best, host: true });
  }
  const dealt = own.length < rounds ? dealMixed(topics, rounds - own.length, [...seen, ...own.map((d) => `dc:${d.topic}:${d.a}:${d.b}`)], setup.seed, { level: o.degLevel, era: o.degEra, team: o.degTeam }) : [];
  const deals = [...own, ...dealt];
  if (deals.length < rounds) return { error: `Only ${deals.length} ${deals.length === 1 ? "pair fits" : "pairs fit"} those settings. Pick fewer rounds, an easier era or another team` };
  return { deals };
}

/** Six Degrees' settings. A team, and pairs the host typed, need one topic: a team's name or a person means nothing in another. */
function degreesOpts(o: Record<string, unknown>, pools: string[]) {
  const degRounds = nearest([...CHAIN_ROUNDS], o.degRounds, 5), one = pools.length === 1;
  const team = one && pools[0] !== "film" && pools[0] !== "tv" ? clean(o.degTeam, 60) : "";
  const pairs = one && Array.isArray(o.degPairs)
    ? o.degPairs.slice(0, degRounds).flatMap((p) => (Array.isArray(p) && p.length === 2 && p.every((x) => typeof x === "string" && x.length > 0 && x.length <= 40) ? [[p[0], p[1]] as [string, string]] : []))
    : [];
  return {
    degRounds, degSeconds: nearest([...CHAIN_SECONDS], o.degSeconds, 90), degLevel: levelOf(o.degLevel), degEra: eraOf(o.degEra),
    ...(team ? { degTeam: team } : {}), ...(pairs.length ? { degPairs: pairs } : {}),
  };
}

const nearest = (allowed: number[], asked: unknown, d: number) => {
  const n = asked == null || asked === "" ? NaN : Number(asked);
  return Number.isFinite(n) ? allowed.reduce((a, b) => (Math.abs(b - n) < Math.abs(a - n) ? b : a)) : d;
};

/** Party games: Imposter needs a character topic, vote games need a card deck, In-Sync a pair deck. Mafia has one fixed pool. */
function sanitizeParty(format: FormatId, input: any): GameSetup | null {
  // One id is checked the way it always was; several are each checked that way, de-duplicated, and capped by what the format has.
  const asked: unknown[] = format !== "mafia" && Array.isArray(input.pools) && input.pools.length ? input.pools : [input.pool];
  // A community NPAT deck is a list of questions, so it always plays in question style.
  const ownNpat = format === "npat" && asked.length === 1 && isCustomDeckPool(format, asked[0]);
  const o = { ...(input.opts ?? {}), ...(ownNpat ? { npatStyle: "question" } : {}) };
  let pools: string[];
  // Imposter question mode has no topic: it plays from the question bank, whatever topics came with it.
  const imposterAsks = format === "imposter" && o.imposterMode === "question";
  if (imposterAsks) {
    pools = [ASK_POOL];
  } else if (format === "mafia") {
    if (clean(input.pool, 30) !== "mafia") return null;
    pools = ["mafia"];
  } else {
    const ok = partyPools(format, asked);
    if (!ok) return null;
    // NPAT question style plays from the question bank, whatever topics came with it.
    pools = format === "npat" && o.npatStyle === "question" && !ownNpat ? [QUESTIONS_POOL] : ok;
  }
  const pool = pools[0]!;
  const teamed = format === "partytrivia" || format === "vowelparty" || format === "vote" || format === "imposter" || format === "pecking" || format === "sayless" || format === "npat"; // the others have no teams
  const teams = teamed ? num(o.teams, 0, 4, 0) : 0;
  const mapTeams = format === "tallorder" ? TO.MAX_PLAYERS / 2 : teams; // its map names partners, and the game itself makes the pairs
  const teamMap: Record<string, number> = {};
  if (mapTeams > 0 && o.teamMap && typeof o.teamMap === "object") {
    for (const [k, v] of Object.entries(o.teamMap).slice(0, MAX_SEATS)) {
      const name = clean(k, 20), t = Math.floor(Number(v));
      if (name && Number.isInteger(t) && t >= 0 && t < mapTeams) teamMap[name] = t;
    }
  }
  const mixed = mixTitle(pools.map((p) => poolTitleFor(format, p)));
  const title = format === "vowelplay" ? `Vowel Play: ${mixed}` : format === "vowelparty" ? `Vowel Party: ${mixed}` : format === "mafia" ? "Mafia" : format === "imposter" ? `Imposter: ${mixed}` : format === "insync" ? `In-Sync: ${mixed}` : format === "partytrivia" ? `Party Trivia: ${mixed}` : format === "pecking" ? `Pecking Order: ${mixed}` : format === "sayless" ? `Say Less: ${mixed}` : format === "npat" ? `NPAT: ${mixed}` : format === "dodge" ? `Miss Me With That… ${mixed}` : format === "toprung" ? `Top Rung: ${mixed}` : format === "mindlink" ? "Mind Link" : format === "turncoat" ? "Turncoat" : format === "punchline" ? "Punch Line" : format === "tallorder" ? "Tall Order" : format === "bluff" ? "Stat Bluff" : format === "degrees" ? `Six Degrees of ${mixed}` : mixed;
  const wanted = o.teamSize == null || o.teamSize === "" ? 15 : Number(o.teamSize);
  const opts = {
    ...DEFAULT_OPTS,
    timerSeconds: null,
    teamSize: format === "pecking" ? nearest([4, 6, 8, 10], o.teamSize, 6) : format === "vowelplay" ? ([10, 15, 20].reduce((a, b) => (Math.abs(b - wanted) < Math.abs(a - wanted) ? b : a), 15)) : format === "vowelparty" ? 10 : format === "imposter" ? num(o.teamSize, 1, 3, 2) : format === "partytrivia" ? ([10, 15, 20].reduce((a, b) => (Math.abs(b - Number(o.teamSize)) < Math.abs(a - Number(o.teamSize)) ? b : a))) : num(o.teamSize, 3, 15, 8),
    ending: (o.ending === "vote" ? "vote" : "guess") as "guess" | "vote",
    ...(format === "imposter" ? { imposterGets: (o.imposterGets === "decoy" || o.imposterGets === "nothing" ? o.imposterGets : "hint") as "hint" | "decoy" | "nothing" } : {}),
    ...(imposterAsks ? { imposterMode: "question" as const, imposterTalk: o.imposterTalk !== false, ending: "vote" as const } : {}),
    avoid: (Array.isArray(o.avoid) ? o.avoid : []).slice(0, 200).map((x: any) => clean(x, 40)),
    drinking: format === "vowelplay" || format === "toprung" || format === "mindlink" || format === "degrees" || format === "turncoat" || format === "punchline" || format === "tallorder" || format === "bluff" ? false : o.drinking === true,
    ...(ELIMINATION_FORMATS.has(format) && o.elimination === true ? { elimination: true } : {}),
    showVotes: o.showVotes !== false,
    teams,
    teamMap,
    vowelMode: (format === "vowelplay" && o.vowelMode === "duel" ? "duel" : "first") as "first" | "duel",
    // Buzz mode is in-person: only Party Trivia, Vowel Party and Say Less have it, every other format plays on phones.
    answer: ((format === "partytrivia" || format === "vowelparty" || format === "sayless") && o.answer === "buzz" ? "buzz" : "phones") as "phones" | "buzz",
    ...(format === "sayless" ? { saylessRounds: intIn(o.saylessRounds, 1, 10, 2), saylessWords: intIn(o.saylessWords, 2, 8, 3), saylessSlack: intIn(o.saylessSlack, 0, 15, 5), saylessGuard: o.saylessGuard === true } : {}),
    ...(format === "npat" ? {
      npatRounds: o.npatStyle === "question" ? intIn(o.npatRounds, QUESTION_MIN_ROUNDS, QUESTION_MAX_ROUNDS, QUESTION_DEFAULT_ROUNDS) : intIn(o.npatRounds, 1, 8, 3),
      npatSeconds: [45, 60, 90].includes(o.npatSeconds) ? (o.npatSeconds as number) : 60, npatHard: o.npatHard === true, npatStop: o.npatStop === true,
      ...(o.npatStyle === "dig" || o.npatStyle === "sheet" || o.npatStyle === "question" ? { npatStyle: o.npatStyle as "dig" | "sheet" | "question" } : {}),
    } : {}),
    ...(format === "dodge" ? { dodgeLaps: intIn(o.dodgeLaps, 1, 3, 1), dodgeSeconds: o.dodgeSeconds === 120 ? 120 : 20 } : {}),
    ...(format === "toprung" ? { trLives: intIn(o.trLives, 1, 5, 3) } : {}),
    ...(format === "turncoat" ? { tcRounds: nearest([...TC.ROUND_CHOICES], o.tcRounds, TC.DEFAULT_ROUNDS) } : {}),
    ...(format === "punchline" ? { plRounds: nearest([...PL.ROUND_CHOICES], o.plRounds, PL.DEFAULT_ROUNDS) } : {}),
    ...(format === "bluff" ? { sbRounds: nearest([...SB.ROUND_CHOICES], o.sbRounds, SB.DEFAULT_ROUNDS), sbSports: o.sbSports === true } : {}),
    ...(format === "degrees" ? degreesOpts(o, pools) : {}),
    ...(format === "mindlink" ? { mlMode: (o.mlMode === "points" ? "points" : "team") as "team" | "points", mlWords: intIn(o.mlWords, 2, 5, 2), mlStart: (o.mlStart === "typed" ? "typed" : "random") as "random" | "typed" } : {}),
    ...(format === "pecking" ? { peckMode: (o.peckMode === "rank" || o.peckMode === "name" ? o.peckMode : "mixed") as PK.PeckMode } : {}),
    vowelAnswer: (format === "vowelparty" ? (o.answer === "buzz" ? "voice" : "type") : o.vowelAnswer === "type" ? "type" : "voice") as "voice" | "type",
  };
  // A dig plays 5 to 10 categories, and they need a letter in common.
  if (format === "npat" && opts.npatStyle === "dig") {
    const cats = npatPicked(pools);
    if (!digCountOk(cats.length) || !lettersAvailable(cats, false).length) return null;
  }
  return { id: "", format, pool, pools, players: [], aiPlayers: [], mission: { id: "party", title, blurb: "", weights: { fun: 1 } }, mystery: false, loadout: null, roles: [], opts, seed: 0 };
}

const code = () => {
  const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let c = "";
  do c = Array.from(crypto.randomBytes(5), (b) => A[b % A.length]).join("");
  while (rooms.has(c));
  return c;
};

const emit = (r: Room) => getIo()?.to(`playroom:${r.code}`).emit("playroom:update", { version: r.version });
const bump = (r: Room) => {
  r.version++;
  r.touchedAt = Date.now();
  emit(r);
};

function turnMarker(setup: GameSetup, s: GameState): string {
  const t = currentTurn(setup, s) ?? "-";
  const n = (s as { turn?: number }).turn ?? (s as any).draft?.turn ?? (s as any).spin?.draft?.turn ?? 0;
  const x = s as { round?: number; resolved?: number; active?: number | null };
  return `${t}:${n}:${x.round ?? ""}:${x.resolved ?? ""}:${x.active ?? ""}`;
}

export function getRoom(c: string): Room | undefined {
  return rooms.get(String(c).toUpperCase());
}

/** A room can be opened with a game already picked, or empty so the host picks one in the lobby. */
/** A setup on a community deck gets the loaded deck and its title; without the deck it can't be played. */
/** Games that deal from a community draft pool rather than a party deck. */
const DRAFT_DECK_FORMATS = new Set<FormatId>(["snake", "spin", "auction", "blind", "keep"]);

function withCustom(setup: GameSetup, custom?: SetupCustom): GameSetup | { error: string } {
  if (!isCustomDeckPool(setup.format, setup.pool)) return setup;
  if (!custom) return { error: NOT_PUBLISHED };
  if (custom.draft || DRAFT_DECK_FORMATS.has(setup.format)) {
    const draft = custom.draft;
    if (!draft?.items.length || !draft.missions.length) return { error: NOT_PUBLISHED };
    const mission = draft.missions.find((m) => m.id === setup.mission.id) ?? draft.missions[0]!;
    // The things travel once, in opts.customItems; the stored deck keeps only its lenses, so snapshots don't carry them twice.
    return { ...setup, custom: { ...custom, draft: { items: [], missions: draft.missions } }, mission, opts: { ...setup.opts, customItems: draft.items } };
  }
  return { ...setup, custom, mission: { ...setup.mission, title: setup.mission.title.replace(setup.pool, custom.title) } };
}

export function createRoom(input: unknown, hostName: string, quiz?: QuizData, custom?: SetupCustom, who: Joiner = {}, host: { isPublic?: boolean; subject?: string; tier?: "guest" | "free" | "pro" } = {}): { room: Room; seat: Seat } | { error: string } {
  const asked = input == null ? null : sanitizeSetup(input);
  if (input != null && !asked) return { error: "Invalid game setup" };
  const made = asked ? withCustom(asked, custom) : null;
  if (made && "error" in made) return made;
  if (host.isPublic && (made as GameSetup | null)?.custom?.unpublished) return { error: PRIVATE_ONLY };
  const friendsOnly = made && PRIVATE_FORMATS[(made as GameSetup).format];
  if (host.isPublic && friendsOnly) return { error: friendsOnly };
  const setup = made as GameSetup | null;
  const name = seatName(hostName, who);
  if (!name) return { error: "Enter a name" };
  if (rooms.size >= MAX_ROOMS) return { error: "Server is busy, try again soon" };
  const seat: Seat = { name, token: crypto.randomBytes(16).toString("hex"), left: false, lastSeen: Date.now(), ...whoOf(who) };
  const room: Room = {
    code: code(), setup: setup && { ...setup, id: `room-${Date.now()}`, players: [name], ...(quiz ? { quiz } : {}) }, seats: [seat], status: "lobby", state: null,
    turnMarker: "", turnStartedAt: 0, verdict: null, version: 1, createdAt: Date.now(), touchedAt: Date.now(), played: [], seen: [], freshQuiz: !!quiz, statLink: null,
    hostSubject: host.subject, hostTier: host.tier,
    ...(host.isPublic && setup ? { listing: { public: true, title: `${name}'s room`, size: seatCap(setup.format), locked: false, autoStart: false } } : {}),
  };
  rooms.set(room.code, room);
  trackServer("room_created_server", { format: setup?.format ?? "none", pool: setup?.pool ?? "none" }, room.code);
  return { room, seat };
}

/**
 * The host is the first seat still at the table whose phone we have heard from lately, or failing that the first seat
 * still at the table. Never stored, so it follows anyone who leaves or goes quiet, and returns when they are back.
 */
/** Names of the seats that play: everyone but the screen host. */
const playerNames = (room: Room, includeLeft = true) => room.seats.filter((s) => !s.screen && (includeLeft || !s.left)).map((s) => s.name);

/** The only actions a screen seat may send: the host controls. */
export const HOST_ACTIONS = ["next", "skipTalk", "strike"];

const hostSeat = (room: Room, now = Date.now()) => {
  const away = room.status === "lobby" ? HOST_AWAY_LOBBY_MS : HOST_AWAY_MS;
  return room.seats.find((s) => !s.left && now - s.lastSeen <= away) ?? room.seats.find((s) => !s.left);
};

/** A phone with this token is awake. Changes nothing a client watches: no new version, and `touchedAt` is for real changes. */
export function seenSeat(room: Room, token: unknown, now = Date.now()) {
  const seat = seatFor(room, token);
  if (seat) seat.lastSeen = now;
}

export const isHost = (room: Room, token: unknown) => {
  const seat = seatFor(room, token);
  return !!seat && seat === hostSeat(room);
};

/**
 * A screen flag only lives on the seat that hosts: when the crown moves to someone else who is awake while the screen is
 * too, the flag goes and that seat plays from the next game. A screen that went quiet (a TV asleep) keeps its flag, so
 * it wakes as the screen again rather than as a player.
 */
function refreshScreen(room: Room, now = Date.now()) {
  const host = hostSeat(room, now);
  const away = room.status === "lobby" ? HOST_AWAY_LOBBY_MS : HOST_AWAY_MS;
  let changed = false;
  for (const s of room.seats) if (s.screen && s !== host && (s.left || now - s.lastSeen <= away)) { s.screen = false; changed = true; }
  if (changed && room.status !== "playing" && room.setup) room.setup = { ...room.setup, players: playerNames(room) };
  if (changed) bump(room);
}

/** The host switches between playing and running the night from a screen. Lobby only; the flag lives on one seat. */
export function setScreen(room: Room, token: unknown, on: unknown): { ok: true } | { error: string } {
  refreshScreen(room);
  if (!isHost(room, token)) return { error: "Only the host can do that" };
  if (room.status !== "lobby") return { error: "Switch this in the lobby" };
  if (typeof on !== "boolean") return { error: "Invalid choice" };
  const seat = seatFor(room, token)!;
  for (const s of room.seats) s.screen = false;
  if (on) seat.screen = true;
  if (room.setup) room.setup = { ...room.setup, players: playerNames(room) };
  bump(room);
  return { ok: true };
}

/** Back to the lobby: forget the last game's board and drop anyone who left during it. */
function resetToLobby(room: Room) {
  room.status = "lobby";
  room.pausedAt = undefined;
  room.pausedMs = 0;
  room.state = null;
  room.verdict = null;
  room.story = null;
  room.seats = room.seats.filter((s) => !s.left);
  if (room.setup) room.setup = { ...room.setup, players: playerNames(room) };
}

/** The host picks the next game (any time except mid-game). Trivia boards come in as `quiz`. */
export function setGame(room: Room, token: unknown, input: unknown, quiz?: QuizData, custom?: SetupCustom): { ok: true } | { error: string } {
  refreshScreen(room);
  if (!isHost(room, token)) return { error: "Only the host can pick the game" };
  if (room.status === "playing") return { error: "Finish this game first" };
  const asked = sanitizeSetup(input);
  if (!asked) return { error: "Invalid game setup" };
  const setup = withCustom(asked, custom);
  if ("error" in setup) return setup;
  if (room.listing?.public && setup.custom?.unpublished) return { error: PRIVATE_ONLY };
  if ((room.listing?.public || room.matched) && PRIVATE_FORMATS[setup.format]) return { error: PRIVATE_FORMATS[setup.format]! };
  resetToLobby(room);
  room.setup = { ...setup, id: `room-${Date.now()}`, players: playerNames(room), ...(quiz ? { quiz } : {}) };
  room.freshQuiz = !!quiz;
  room.statLink = null;
  bump(room);
  return { ok: true };
}

/**
 * One planned game: a format id (older clients), or `{ format, pools? }` with the topics picked for it.
 * Topics are checked as that game's setup checks them. Mafia and games without topics never take any.
 */
function planSlot(entry: unknown): { format: FormatId; pools: string[] | null } | { error: string } {
  const e = typeof entry === "string" ? { format: entry } : entry;
  if (!e || typeof e !== "object") return { error: "isn't a game" };
  const { format, pools } = e as { format?: unknown; pools?: unknown };
  if (typeof format !== "string" || !FORMAT_IDS.includes(format as FormatId)) return { error: "isn't a game we know" };
  const f = format as FormatId;
  if (pools == null) return { format: f, pools: null };
  if (!Array.isArray(pools)) return { error: "has topics that aren't a list" };
  if (!pools.length) return { error: "needs at least one topic, or none to pick it when it starts" };
  if (f === "mafia" || f === "loadout") return { error: "has no topics to pick" };
  if (PARTY_FORMATS.has(f)) {
    const ok = partyPools(f, pools);
    // A community deck plays alone; the room loads it when the host sets that game up.
    if (pools.some((p) => isCustomDeckPool(f, p)) && pools.length > 1) return { error: "has a community deck, which plays alone" };
    return ok ? { format: f, pools: ok } : { error: "has a topic that game doesn't have" };
  }
  const ids = [...new Set(pools.map((p) => clean(p, 30)))];
  if (ids.length > 1) return { error: "is a draft, which plays from one topic" };
  return ids.every(draftPoolOk) ? { format: f, pools: ids } : { error: "has a topic that game doesn't have" };
}

/** The host starts a tournament: 2 to 8 games, lobby only. Replaces a finished or earlier one. */
export function startTournament(room: Room, token: unknown, plan: unknown, cut: unknown = 0): { ok: true } | { error: string } {
  refreshScreen(room);
  if (!isHost(room, token)) return { error: "Only the host can do that" };
  if (room.status !== "lobby") return { error: "Start a tournament from the lobby" };
  if (!Array.isArray(plan) || plan.length < 2 || plan.length > 8) return { error: "Pick 2 to 8 games" };
  const slots: { format: FormatId; pools: string[] | null }[] = [];
  for (const [i, entry] of plan.entries()) {
    const slot = planSlot(entry);
    if ("error" in slot) return { error: `Game ${i + 1} ${slot.error}` };
    slots.push(slot);
  }
  const cutEach = [0, 1, 2].includes(Number(cut)) ? Number(cut) : 0;
  room.tournament = { plan: slots.map((s) => s.format), topics: slots.map((s) => s.pools), index: 0, games: [], totals: {}, done: false, ...(cutEach ? { cut: cutEach, out: [] } : {}) };
  room.tournamentSeq = (room.tournamentSeq ?? 0) + 1;
  room.tournamentEnded = false;
  bump(room);
  return { ok: true };
}

/** The host ends the tournament early: the leaderboard so far is final. */
export function endTournament(room: Room, token: unknown): { ok: true } | { error: string } {
  refreshScreen(room);
  if (!isHost(room, token)) return { error: "Only the host can do that" };
  if (!room.tournament) return { error: "No tournament running" };
  if (room.tournament.done) return { ok: true }; // already over: a draft verdict still pending must still count
  room.tournament = { ...room.tournament, done: true };
  room.tournamentEnded = true;
  bump(room);
  return { ok: true };
}

/** Players cut from the tournament (elimination): they watch and are not dealt into later games. */
const tournamentOut = (room: Room): string[] => (room.tournament && !room.tournament.done ? (room.tournament.out ?? []).map((o) => o.name) : []);

/** After a game's awards: cut the lowest totals, keeping ties at the line, never below 2 finalists. */
function cutTournament(room: Room) {
  const t = room.tournament;
  if (!t?.cut || t.done) return;
  const finalists = playerNames(room, false).filter((p) => !(t.out ?? []).some((o) => o.name === p));
  const cut = cutAfter(t.totals, finalists, t.cut);
  if (cut.length) room.tournament = { ...t, out: [...(t.out ?? []), ...cut.map((name) => ({ name, after: t.games.length }))] };
}

/** Records a finished game in the tournament and returns a way to credit its draft verdict later. */
function recordTournamentGame(room: Room, awards: Awards | null): number | null {
  const t = room.tournament;
  const setup = room.setup!;
  if (!t || t.done) return null;
  room.tournament = addGame(t, setup.format, setup.mission.title, awards);
  if (awards) cutTournament(room);
  return room.tournament.games.length - 1;
}

/** A draft's verdict arrived: credit it to the game that produced it, unless that tournament was replaced or ended early. */
function creditTournamentGame(room: Room, seq: number | undefined, idx: number, awards: Awards | null) {
  const t = room.tournament;
  if (!t || room.tournamentSeq !== seq || room.tournamentEnded || !t.games[idx] || t.games[idx]!.awards) return;
  const totals = { ...t.totals };
  for (const [p, n] of Object.entries(awards ?? {})) totals[p] = (totals[p] ?? 0) + n;
  const games = t.games.map((g, i) => (i === idx ? { ...g, awards } : g));
  room.tournament = { ...t, games, totals };
  if (awards && idx === games.length - 1) cutTournament(room); // a draft's verdict decides the cut after it
  bump(room);
}

/** After a game: everyone returns to the lobby, keeping the room, the seats and the last game picked. */
export function backToLobby(room: Room, token: unknown): { ok: true } | { error: string } {
  if (!isHost(room, token)) return { error: "Only the host can do that" };
  if (room.status !== "done") return { error: "The game is still running" };
  resetToLobby(room);
  bump(room);
  return { ok: true };
}

/** Point the group at an NBA, NFL or Cartoon stat draft room the host opened (null clears it). */
export function setStatLink(room: Room, token: unknown, link: unknown): { ok: true } | { error: string } {
  if (!isHost(room, token)) return { error: "Only the host can do that" };
  const l = link as Partial<StatLink> | null;
  if (l == null) room.statLink = null;
  else {
    const c = clean(l.code, 12).toUpperCase();
    if (!/^[A-Z0-9]{4,12}$/.test(c) || !["NBA", "NFL", "CARTOON"].includes(String(l.league))) return { error: "Invalid room" };
    room.statLink = { code: c, league: l.league as StatLink["league"] };
  }
  bump(room);
  return { ok: true };
}

/** A trivia game whose board was already played needs new questions before it starts again. */
export const needsQuiz = (room: Room) => !!room.setup && (room.setup.format === "jeopardy" || room.setup.format === "feud" || room.setup.format === "partytrivia" || room.setup.format === "toprung") && !room.freshQuiz;
/** Trivia already asked in this room (to avoid repeats on the next board). */
export const seenIn = (room: Room) => room.seen;

/** A signed-in player sits under their username; a guest under the name they typed. */
const seatName = (typed: string, who: Joiner) => clean(who.userId && who.username ? who.username : typed, 20);
const whoOf = (who: Joiner): Partial<Seat> => ({ ...(who.userId && who.username ? { userId: who.userId } : {}), ...(who.addr ? { addr: who.addr } : {}) });
/** The most players this room takes: the host's chosen size, never above the game's own limit. */
const roomCap = (room: Room) => Math.min(room.listing?.size ?? Infinity, seatCap(room.setup?.format));
const TITLE_MAX = 40;

/** The host opens the room to strangers, or changes how: public or unlisted, its name, size, lock and auto-start. */
export function setListing(room: Room, token: unknown, patch: Partial<Listing>): { ok: true } | { error: string } {
  if (!isHost(room, token)) return { error: "Only the host can change the room." };
  if (!room.setup) return { error: "Pick a game first, so players know what they're joining." };
  const cur = room.listing ?? { public: false, title: "", size: seatCap(room.setup.format), locked: false, autoStart: false };
  const next: Listing = {
    public: patch.public ?? cur.public,
    title: patch.title !== undefined ? clean(String(patch.title), TITLE_MAX) : cur.title,
    size: patch.size !== undefined ? Math.floor(Number(patch.size)) : cur.size,
    locked: patch.locked ?? cur.locked,
    autoStart: patch.autoStart ?? cur.autoStart,
  };
  const cap = seatCap(room.setup.format);
  const inRoom = room.seats.filter((s) => !s.left && !s.screen).length;
  const least = Math.max(2, inRoom, MIN_PLAYERS[room.setup.format] ?? 2);
  if (!Number.isFinite(next.size) || next.size > cap) return { error: `This game takes at most ${cap} players.` };
  if (next.size < least) return { error: `The room needs space for at least ${least} players.` };
  if (next.public && room.setup.custom?.unpublished) return { error: PRIVATE_ONLY };
  if (next.public && PRIVATE_FORMATS[room.setup.format]) return { error: PRIVATE_FORMATS[room.setup.format]! };
  if (next.public && !next.title) next.title = `${room.seats.find((s) => !s.left)?.name ?? "A"}'s room`;
  room.listing = next;
  bump(room);
  return { ok: true };
}

/** The host removes a player. That account (or that guest's network) can't rejoin this room. */
export function kickSeat(room: Room, token: unknown, name: unknown): { ok: true } | { error: string } {
  if (!isHost(room, token)) return { error: "Only the host can remove players." };
  const seat = room.seats.find((s) => !s.left && s.name === String(name ?? ""));
  if (!seat) return { error: "That player isn't in the room." };
  if (seat === seatFor(room, token)) return { error: "You can't remove yourself. Leave the room instead." };
  room.kicked ??= { users: [], addrs: [] };
  if (seat.userId) room.kicked.users.push(seat.userId);
  else if (seat.addr) room.kicked.addrs.push(seat.addr);
  leaveRoom(room, seat.token);
  return { ok: true };
}

/**
 * The host hands the crown to another player. The host is the first awake seat, so the new host moves to the front and
 * counts as awake now. The game itself (its players and their order) is untouched. A room a screen hosts stays as it is.
 */
export function handHost(room: Room, token: unknown, name: unknown): { ok: true } | { error: string } {
  if (!isHost(room, token)) return { error: "Only the host can do that" };
  const me = seatFor(room, token)!;
  if (me.screen) return { error: "A screen hosts this room. Turn the screen off first." };
  const seat = room.seats.find((s) => !s.left && !s.screen && s.name === String(name ?? ""));
  if (!seat) return { error: "That player isn't in the room" };
  if (seat === me) return { error: "You're already the host" };
  seat.lastSeen = Date.now();
  room.seats = [seat, ...room.seats.filter((s) => s !== seat)];
  bump(room);
  return { ok: true };
}

/** The host stops the game early, without a result, and everyone goes back to the room. */
export function endGame(room: Room, token: unknown): { ok: true } | { error: string } {
  if (!isHost(room, token)) return { error: "Only the host can do that" };
  if (room.status !== "playing") return { error: "No game is running" };
  resetToLobby(room);
  bump(room);
  return { ok: true };
}

/** The token of whoever hosts now, for starts the server makes itself (auto-start, matchmaking). */
export const hostToken = (room: Room) => hostSeat(room)?.token;
/** What a report needs to know about a seat: its account if it has one. */
export const seatInfo = (room: Room, name: string) => {
  const s = room.seats.find((x) => x.name === name);
  return s ? { name: s.name, userId: s.userId ?? null } : null;
};

/** A room set to auto-start that just filled up starts as if the host pressed Start. */
export const shouldAutoStart = (room: Room) =>
  !!room.listing?.autoStart && room.status !== "playing" && !!room.setup && room.seats.filter((s) => !s.left && !s.screen).length >= roomCap(room);

/** Find a room: public rooms, newest first. 18+ rooms (an 18+ community deck) only when the player turned 18+ on. */
export function publicRooms({ mature }: { mature: boolean }) {
  return [...rooms.values()]
    .filter((r) => r.listing?.public && r.setup && !r.setup.custom?.unpublished && !PRIVATE_FORMATS[r.setup.format] && r.seats.some((s) => !s.left) && (mature || !r.setup.custom?.mature))
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 100)
    .map((r) => {
      const players = r.seats.filter((s) => !s.left && !s.screen).length;
      const size = roomCap(r);
      return {
        code: r.code, title: r.listing!.title, game: r.setup!.mission.title, format: r.setup!.format,
        players, size, host: hostSeat(r)?.name ?? "", status: r.status, locked: r.listing!.locked, mature: !!r.setup!.custom?.mature,
        joinable: r.status !== "playing" && !r.listing!.locked && players < size,
      };
    });
}

/** Who made a room and how (listed publicly, tier), for the route's gates. */
export const roomHostInfo = (c: string) => { const r = getRoom(c); return r ? { isPublic: !!r.listing?.public, subject: r.hostSubject, tier: r.hostTier } : null; };

export function joinRoom(c: string, name: string, who: Joiner = {}): { room: Room; seat: Seat } | { error: string } {
  const room = getRoom(c);
  if (!room) return { error: "Room not found" };
  refreshScreen(room);
  if ((who.userId && room.kicked?.users.includes(who.userId)) || (who.addr && room.kicked?.addrs.includes(who.addr))) return { error: "The host removed you from this room." };
  if (room.listing?.locked) return { error: "This room is locked. The host isn't letting new players in." };
  if (room.status === "playing") return { error: "A game is running. You can join when it ends." };
  const n = seatName(name, who);
  if (!n) return { error: "Enter a name" };
  // Seats that walked out of the last game go when this join sends the room back to the lobby: their places and names are free.
  const seated = room.seats.filter((s) => !s.left);
  const cap = roomCap(room);
  if (seated.filter((s) => !s.screen).length >= cap) return { error: `Room is full (${cap} players${room.listing ? "" : " for this game"})` };
  if (who.userId && seated.some((s) => s.userId === who.userId)) return { error: "You're already in this room on another device." };
  if (seated.some((s) => s.name.toLowerCase() === n.toLowerCase())) return { error: "That name is taken" };
  const seat: Seat = { name: n, token: crypto.randomBytes(16).toString("hex"), left: false, lastSeen: Date.now(), ...whoOf(who) };
  room.seats.push(seat);
  if (room.status === "done") resetToLobby(room); // a newcomer after a game: everyone heads back to the lobby
  if (room.setup) room.setup.players = playerNames(room);
  bump(room);
  return { room, seat };
}

export const seatFor = (room: Room, token: unknown) => room.seats.find((s) => typeof token === "string" && s.token === token);

/** `quiz` is a new bank for this game. It joins the room only if the game really starts, so a refusal can't send it out with the results. */
export function startRoom(room: Room, token: unknown, quiz?: QuizData): { ok: true } | { error: string } {
  refreshScreen(room);
  if (!isHost(room, token)) return { error: "Only the host can start" };
  if (room.status === "playing") return { error: "Already started" };
  if (!room.setup) return { error: "Pick a game first" };
  // Every refusal comes before the room changes, so a refused Play again leaves the results on screen to show why.
  const here = playerNames(room, false).filter((p) => !tournamentOut(room).includes(p)); // cut players watch
  const min = MIN_PLAYERS[room.setup.format] ?? 2;
  if (here.length < min) return { error: `Need at least ${min} players` };
  if (here.length > seatCap(room.setup.format)) return { error: `This game takes up to ${seatCap(room.setup.format)} players` };
  // A seat with this exact name couldn't be told apart from the vote for nobody, so could never be voted out.
  if (room.setup.format === "mafia" && here.includes(MF.SKIP_VOTE)) return { error: `Mafia can't have a player named "${MF.SKIP_VOTE}". Rejoin with another name.` };
  // Same with sip cards on: a card to this seat would read as the call to the whole table.
  if (room.setup.opts.drinking && PARTY_FORMATS.has(room.setup.format) && here.includes(GROUP_CALL)) return { error: `Drinking mode can't have a player named "${GROUP_CALL}". Rejoin with another name.` };
  if (room.setup.format === "vowelplay" && room.setup.opts.vowelMode === "duel" && here.length !== 2) return { error: "Head to head takes exactly 2 players" };
  // A community draft pool gives each player 2 to 5 picks, sized for whoever is here now.
  let sized: Partial<GameSetup["opts"]> = {};
  if (room.setup.custom?.draft) {
    const fit = draftRoomSize(room.setup.opts.customItems.length, here.length);
    if ("error" in fit) return fit;
    sized = fit;
  }
  const setup = { ...room.setup, ...(quiz ? { quiz } : {}), players: here, seed: (Math.random() * 2 ** 31) | 0, opts: { ...room.setup.opts, ...sized } };
  // The screen host is no player: it can't sit in a team map, so a stale entry for its name goes.
  if (setup.opts.teamMap) setup.opts = { ...setup.opts, teamMap: Object.fromEntries(Object.entries(setup.opts.teamMap).filter(([n]) => here.includes(n))) };
  if (setup.format === "vote" || setup.format === "insync") setup.opts = { ...setup.opts, avoid: room.seen.slice(-200) }; // new cards on a rematch
  // A rematch prefers names this room has not played yet.
  if (setup.format === "vowelplay" || setup.format === "vowelparty") setup.opts = { ...setup.opts, avoid: room.seen.filter((x) => x.startsWith("vp:")).map((x) => x.slice(3)) };
  if (setup.format === "pecking") setup.opts = { ...setup.opts, avoid: room.seen.filter((x) => x.startsWith("pk:")) };
  if (setup.format === "sayless") setup.opts = { ...setup.opts, avoid: room.seen.filter((x) => x.startsWith("sl:")) }; // the engine skips these words
  if (setup.format === "npat") setup.opts = { ...setup.opts, avoid: room.seen.filter((x) => x.startsWith("np:") || x.startsWith("nq:")) }; // letters and questions already played go last
  if (setup.format === "dodge") setup.opts = { ...setup.opts, avoid: room.seen.filter((x) => x.startsWith("dg:")) }; // categories already played go last
  if (setup.format === "toprung") setup.opts = { ...setup.opts, avoid: room.seen.filter((x) => x.startsWith("tr:")) }; // questions already climbed
  if (setup.format === "turncoat") setup.opts = { ...setup.opts, avoid: room.seen.filter((x) => x.startsWith("tc:")) }; // questions already argued go last
  if (setup.format === "punchline") setup.opts = { ...setup.opts, avoid: room.seen.filter((x) => x.startsWith("pl:")) }; // cards already played go last
  if (setup.format === "tallorder") setup.opts = { ...setup.opts, avoid: room.seen.filter((x) => x.startsWith("to:")) }; // questions already asked go last
  if (setup.format === "bluff") setup.opts = { ...setup.opts, avoid: room.seen.filter((x) => x.startsWith("sb:")) }; // facts already played go last
  if (setup.format === "mindlink") setup.opts = { ...setup.opts, avoid: room.seen.filter((x) => x.startsWith("ml:")) }; // start words already dealt
  // One team has no per-player scores, so a tournament's Mind Link always plays points.
  if (setup.format === "mindlink" && room.tournament && !room.tournament.done) setup.opts = { ...setup.opts, mlMode: "points" };
  room.pausedAt = undefined;
  room.pausedMs = 0;
  // Six Degrees: the pairs come with their answers, so they go into the game's state (which is redacted) and never the setup.
  const topics = setup.format === "degrees" ? (setup.pools?.length ? setup.pools : [setup.pool]).map((topic) => ({ topic, g: chainIfLoaded(topic)! })) : [];
  if (topics.some((t) => !t.g)) return { error: "Still loading the players. Try again in a moment" };
  const dealt = topics.length ? degreesDeals(topics, setup, room.seen) : undefined;
  if (dealt?.error) return { error: dealt.error };
  const deals = dealt?.deals;
  const state = initGame(deals ? { ...setup, deals } : setup, Date.now());
  if (isDone(setup, state)) return { error: "No questions are available for this topic right now" }; // nothing to play
  if (room.status === "done") resetToLobby(room);
  room.setup = setup;
  room.state = state;
  room.status = "playing";
  room.out = [];
  room.story = null; // a new game: last game's story must not show under the next result
  room.outPrev = {};
  room.outRound = roundOf(setup.format, state);
  room.freshQuiz = false;
  room.guessAt = undefined;
  room.clueAt = undefined;
  room.answerAt = undefined;
  trackServer("room_started", { format: room.setup.format, pool: room.setup.pool, seats: room.seats.length }, room.code);
  room.turnMarker = turnMarker(room.setup, room.state);
  room.turnStartedAt = gameNow(room);
  bump(room);
  return { ok: true };
}

/**
 * The game's clock: the wall clock minus the time spent paused, standing still while paused. Every engine call and the
 * snapshot's `serverNow` use it, so each timer and countdown picks up after a pause with the time it had left.
 */
export const gameNow = (room: Room, wall = Date.now()): number => (room.pausedAt ?? wall) - (room.pausedMs ?? 0);

/** Leaving between games frees the seat (the next player in line becomes host); mid-game a bot takes over. */
/** Party games close a phase once every seat still present has acted. Only a real leave counts: a locked phone keeps its turn. */
function settleParty(room: Room, s: GameState, now: number): GameState {
  const gone = [...room.seats.filter((x) => x.left && !x.screen).map((x) => x.name), ...outNames(room)];
  switch (room.setup?.format) {
    case "partytrivia": return PT.settle(s as PT.PTState, gone, now);
    case "mafia": return MF.settle(s as MF.MafiaState, gone, now);
    case "vote": return V.settle(s as V.VoteState, gone, now);
    case "insync": return IS.settle(s as IS.InSyncState, gone, now);
    case "imposter": return IM.settle(s as IM.ImposterState, gone, now);
    case "vowelplay":
    case "vowelparty": return VP.settle(s as VP.VPState, gone, now);
    case "pecking": return PK.settle(s as PK.PeckState, gone, now);
    case "sayless": return SL.settle(s as SL.SLState, gone, now);
    case "dodge": return DG.settle(s as DG.DodgeState, gone, now);
    case "toprung": return TR.settle(s as TR.TRState, gone, now); // a climber who leaves walks
    case "mindlink": return ML.settle(s as ML.MLState, gone, now); // not waited for, not needed for a link
    case "turncoat": return TC.settle(s as TC.TurncoatState, gone, now); // calls the round off if the turncoat left
    case "punchline": return PL.settle(s as PL.PunchState, gone, now); // doesn't wait for anyone who left
    case "tallorder": return TO.settle(s as TO.TallState, gone, now); // their team's round is void
    case "bluff": return SB.settle(s as SB.BluffState, gone, now); // doesn't wait for anyone who left
    case "degrees": return DGR.settle(s as DGR.DegreesState, gone, now);
    case "npat": return npatIsDig(room.setup) ? DIG.settle(s as DIG.DigState, gone, now) : NP.settle(s as NP.NPState, gone, now);
    default: return s;
  }
}

export function leaveRoom(room: Room, token: unknown) {
  const seat = seatFor(room, token);
  if (!seat) return;
  refreshScreen(room);
  if (room.status === "playing") {
    seat.left = true;
    if (room.setup && PARTY_FORMATS.has(room.setup.format) && room.state) {
      const settled = settleParty(room, room.state, gameNow(room)); // the others may all have answered already
      if (settled !== room.state && room.seats.some((s) => !s.left)) commit(room, settled);
    }
  } else {
    room.seats = room.seats.filter((s) => s !== seat);
    if (room.setup) room.setup.players = playerNames(room);
  }
  // A screen left alone with a running game has nobody to show it to: close the room as if it were empty.
  if (room.seats.every((s) => s.left || (room.status === "playing" && s.screen))) {
    rooms.delete(room.code);
    getIo()?.to(`playroom:${room.code}`).emit("playroom:update", { version: -1 });
    return;
  }
  bump(room);
}

/** A reveal is the point of these games, so one eager tap can't clear it for the whole table. */
const HOST_MOVES_ON = new Set<FormatId>(["vote", "insync", "partytrivia", "pecking", "npat", "dodge", "toprung", "mindlink", "degrees", "turncoat", "punchline", "tallorder", "bluff"]);
const PECK_NAME_MAX = 60;
const VOWEL_GUESS_MAX = 60;
const VOWEL_GUESSES_PER_SECOND = 3;
/** Say Less clues: the engine trims a clue to 40 characters, but nothing longer than this reaches it. */
const SAY_CLUE_MAX = 60;
/** NPAT answers save as they are typed, so they come faster than guesses: 10 a second per seat. */
const NPAT_ANSWERS_PER_SECOND = 10;
/** What the describer's phone says when the engine refuses a clue, by the engine's reason. */
const SAY_REFUSED: Record<string, string> = { empty: "Type a clue", spaces: "One word only", contains: "That gives it away", contained: "That gives it away", plural: "That gives it away" };

/** True when this seat already sent `limit` (3 unless said) in the last second; otherwise counts this one. */
function tooFast(log: Map<string, number[]>, name: string, limit = VOWEL_GUESSES_PER_SECOND): boolean {
  const now = Date.now();
  const recent = (log.get(name) ?? []).filter((t) => now - t < 1000);
  if (recent.length >= limit) {
    log.set(name, recent);
    return true;
  }
  log.set(name, [...recent, now]);
  return false;
}
const ACTION_TYPES = new Set(["veto", "buzz", "spoke", "mark", "giveUp", "pick", "reroll", "auto", "bid", "pass", "nominate", "buy", "rollFor", "rerollSlot", "assign", "unassign", "autoAssign", "lock", "place", "choose", "answer", "clue", "accuse", "guess", "vote", "guessVote", "move", "next", "nightAct", "dayVote", "skipTalk", "finish", "walk", "lifeline", "strike", "hide"]);

export function act(room: Room, token: unknown, raw: any): { ok: boolean; error?: string; suggest?: string } {
  const seat = seatFor(room, token);
  if (!seat) return { ok: false, error: "Not in this room" };
  seat.lastSeen = Date.now();
  if (room.status !== "playing" || !room.state || !room.setup) return { ok: false, error: "Game is not running" };
  if (raw && (raw.type === "pause" || raw.type === "resume")) return setPaused(room, token, raw.type === "pause");
  if (room.pausedAt) return { ok: false, error: "The game is paused" };
  if (!raw || !ACTION_TYPES.has(raw.type)) return { ok: false, error: "Unknown action" };
  // Not in the game (the screen host, or a seat that stopped hosting a screen mid-game) means host controls only.
  if (!room.setup.players.includes(seat.name) && !HOST_ACTIONS.includes(raw.type)) return { ok: false, error: "Not allowed right now" };
  // Out of this game (elimination): watching only, though an out host still runs the host controls.
  if (outNames(room).includes(seat.name) && !(HOST_ACTIONS.includes(raw.type) && isHost(room, token))) return { ok: false, error: "You're out of this game" };
  if (raw.type === "skipTalk" && !isHost(room, token)) return { ok: false, error: "Only the host can skip the talk" };
  if (raw.type === "strike" && ((room.setup.format !== "punchline" && room.setup.format !== "bluff") || !isHost(room, token))) return { ok: false, error: "Only the host can strike an answer" };
  if (raw.type === "next" && (HOST_MOVES_ON.has(room.setup.format) || !room.setup.players.includes(seat.name)) && !isHost(room, token)) return { ok: false, error: "Only the host can move on" };
  // Typed guesses are cheap to flood: about 3 a second per seat, counted whether or not they are right.
  const format = room.setup.format;
  // Imposter: the guess is typed now, so cap its length (spelling help compares it with every name in the topic).
  if (raw.type === "guess" && format === "imposter" && (typeof raw.name !== "string" || raw.name.length > 60)) return { ok: false, error: "That guess is too long" };
  if (raw.type === "guess" && (format === "vowelplay" || format === "vowelparty" || format === "sayless")) {
    if (typeof raw.text !== "string" || raw.text.length > VOWEL_GUESS_MAX) return { ok: false, error: "That guess is too long" };
    if (tooFast((room.guessAt ??= new Map()), seat.name)) return { ok: false, error: "Slow down" };
  }
  // Say Less clues: same limit, on their own log. A refused clue counts too.
  if (raw.type === "clue" && format === "sayless") {
    if (typeof raw.text !== "string") return { ok: false, error: "Type a clue" };
    if (raw.text.length > SAY_CLUE_MAX) return { ok: false, error: "That clue is too long" };
    if (tooFast((room.clueAt ??= new Map()), seat.name)) return { ok: false, error: "Slow down" };
  }
  // Stat Bluff: a lie that is the truth (or too close to it) is refused here so the reason reaches the writer's phone.
  if (raw.type === "answer" && format === "bluff") {
    if (typeof raw.text !== "string" || raw.text.length > SB.MAX_LIE * 2) return { ok: false, error: "That lie is too long" };
    const st = room.state as SB.BluffState;
    const c = st.cards[st.round];
    const why = c && st.phase === "write" ? SB.refuse(c, raw.text) : null;
    if (why) return { ok: false, error: why };
  }
  if (raw.type === "mark" && format === "sayless" && raw.verdict !== "right" && raw.verdict !== "wrong") return { ok: false, error: "Not allowed right now" };
  // Pecking Order: the engine refuses bad answers too, but nothing malformed reaches it.
  if (room.setup.format === "pecking") {
    if (raw.type === "answer" && typeof raw.rank !== "number") return { ok: false, error: "Not allowed right now" };
    if (raw.type === "pick" && typeof raw.name !== "string") return { ok: false, error: "Not allowed right now" };
    if (raw.type === "pick" && raw.name.length > PECK_NAME_MAX) return { ok: false, error: "That name is too long" };
  }
  // NPAT: answers are checked here so the reason reaches the phone, then rate limited. A refused one counts too.
  if (format === "npat" && npatIsDig(room.setup)) {
    if (raw.type === "answer") {
      if (typeof raw.text !== "string") return { ok: false, error: "Type an answer" };
      if (raw.text.length > NPAT_ANSWER_MAX) return { ok: false, error: "That answer is too long" };
      if (tooFast((room.answerAt ??= new Map()), seat.name, NPAT_ANSWERS_PER_SECOND)) return { ok: false, error: "Slow down" };
    }
  } else if (format === "npat") {
    if (raw.type === "answer") {
      const cats = (room.state as NP.NPState).categories.length;
      if (!Number.isInteger(raw.cat) || raw.cat < 0 || raw.cat >= cats) return { ok: false, error: "No such category" };
      if (typeof raw.text !== "string") return { ok: false, error: "Type an answer" };
      if (raw.text.length > NPAT_ANSWER_MAX) return { ok: false, error: "That answer is too long" };
      if (tooFast((room.answerAt ??= new Map()), seat.name, NPAT_ANSWERS_PER_SECOND)) return { ok: false, error: "Slow down" };
    }
    if (raw.type === "vote" && typeof raw.ok !== "boolean") return { ok: false, error: "Vote yes or no" };
  }
  // Dodge: the same checks as a dig's answers, on the same log.
  if (format === "dodge" && raw.type === "answer") {
    if (typeof raw.text !== "string") return { ok: false, error: "Type an answer" };
    if (raw.text.length > DODGE_ANSWER_MAX) return { ok: false, error: "That answer is too long" };
    if (tooFast((room.answerAt ??= new Map()), seat.name, NPAT_ANSWERS_PER_SECOND)) return { ok: false, error: "Slow down" };
  }
  // Mind Link: the same checks as Dodge's answers, on the same log.
  if (format === "mindlink" && raw.type === "answer") {
    if (typeof raw.text !== "string") return { ok: false, error: "Type an answer" };
    if (raw.text.length > ML_ANSWER_MAX) return { ok: false, error: "That answer is too long" };
    if (tooFast((room.answerAt ??= new Map()), seat.name, NPAT_ANSWERS_PER_SECOND)) return { ok: false, error: "Slow down" };
  }
  if (format === "tallorder" && raw.type === "hide" && tooFast((room.answerAt ??= new Map()), seat.name, NPAT_ANSWERS_PER_SECOND)) return { ok: false, error: "Slow down" };
  if (format === "tallorder" && raw.type === "guess") {
    if (typeof raw.text !== "string") return { ok: false, error: "Type an answer" };
    if (raw.text.length > TO.MAX_GUESS * 2) return { ok: false, error: "That answer is too long" };
  }
  // Six Degrees: the phone builds the chain; the records here decide whether it is a real one.
  if (format === "degrees" && raw.type === "finish") {
    const s = room.state as DGR.DegreesState, deal = s.deals[s.round], graph = deal && chainIfLoaded(deal.topic);
    if (tooFast((room.answerAt ??= new Map()), seat.name)) return { ok: false, error: "Slow down" };
    if (!deal || !graph || !realChain(graph, [deal.a, deal.b], raw.chain, PARTY_LINKS)) return { ok: false, error: "That chain does not join up" };
  }
  // A vote picks up to the largest word count (5): anything else is refused before the engine sees it.
  if (format === "mindlink" && raw.type === "vote" && (!Array.isArray(raw.picks) || raw.picks.length > Math.max(...ML_WORD_COUNTS))) return { ok: false, error: "Pick from the list" };
  // The seat decides who is acting; clients can't act for someone else, set the clock or pick RNG seeds.
  const { seed: _seed, at: _at, now: _now, ...rest } = raw;
  // The engine ignores actions from non-players. Host actions (Mafia's skipTalk, moving on from a reveal, a dig's skip) don't depend on
  // who sends them, so the screen host's go in under the first player's name.
  const by = HOST_ACTIONS.includes(raw.type) && !room.setup.players.includes(seat.name) ? room.setup.players[0] ?? seat.name : seat.name;
  const action = { ...rest, by } as Action;
  const now = gameNow(room);
  // Spelling help: the engine refuses a near miss at no cost and notes it, and the suggestion goes back in this reply only
  // (Say Less and Vowel Play hide the word from guessers, so it is never in a snapshot).
  const suggest = suggestion(room.setup, room.state, action, now);
  const applied = applyAction(room.setup, room.state, action, now);
  if (applied === room.state) return { ok: false, error: "Not allowed right now" };
  if (suggest) {
    commit(room, settleParty(room, applied, now));
    return { ok: false, error: `Did you mean ${suggest}?`, suggest };
  }
  // Say Less refuses a clue with a new state (its reason, maybe a sip) so the describer's phone can say why: keep it, but it's still a no.
  if (format === "sayless" && raw.type === "clue") {
    const before = room.state as SL.SLState, after = applied as SL.SLState;
    if (after.refused && after.refused.seq !== before.refused?.seq && after.phase === before.phase && after.clues === before.clues) {
      commit(room, settleParty(room, applied, gameNow(room)));
      return { ok: false, error: SAY_REFUSED[after.refused.reason] ?? "Not allowed right now" };
    }
  }
  // Acting again means they are back at the table. Only an action that counted says so: this can change who hosts, and commit's bump tells the room.
  if (seat.left && PARTY_FORMATS.has(room.setup.format)) seat.left = false;
  const next = settleParty(room, applied, gameNow(room));
  commit(room, next);
  return { ok: true };
}

/** The host pauses or resumes a running party game. While paused, the game's clock stands still and nobody can act. */
export function setPaused(room: Room, token: unknown, on: boolean): { ok: boolean; error?: string } {
  if (room.status !== "playing" || !room.state || !room.setup) return { ok: false, error: "Game is not running" };
  if (!PARTY_FORMATS.has(room.setup.format)) return { ok: false, error: "Only party games can pause" };
  if (!isHost(room, token)) return { ok: false, error: "Only the host can pause" };
  const wall = Date.now();
  if (on === !!room.pausedAt) return { ok: true };
  if (on) room.pausedAt = wall;
  else {
    room.pausedMs = (room.pausedMs ?? 0) + (wall - room.pausedAt!);
    room.pausedAt = undefined;
    const held = room.judgeHeld;
    room.judgeHeld = undefined;
    if (held && roomJudgingKey(room) === held.key) held.land();
    askNpatJudge(room); // a verdict dropped while paused is asked for again
  }
  bump(room);
  return { ok: true };
}

function commit(room: Room, next: GameState) {
  const setup = room.setup!;
  room.state = eliminate(room, next);
  next = room.state;
  const marker = turnMarker(setup, next);
  if (marker !== room.turnMarker) {
    room.turnMarker = marker;
    room.turnStartedAt = gameNow(room);
  }
  if (isDone(setup, next)) finish(room);
  else {
    askNpatJudge(room);
    askDodgeJudge(room);
    askMindLinkJudge(room);
  }
  bump(room);
}

/** Players out of the current game (elimination mode). */
const outNames = (room: Room): string[] => (room.out ?? []).map((o) => o.name);

/**
 * Elimination mode: when the game's round counter moves on (and the game isn't over), the lowest active total goes out.
 * Out players are then treated like players who left (settle skips them) and their moves are refused.
 */
function eliminate(room: Room, s: GameState): GameState {
  const setup = room.setup!;
  if (!eliminationOn(setup, setup.players.length) || isDone(setup, s)) return s;
  const round = roundOf(setup.format, s);
  if (round <= (room.outRound ?? 0)) return s;
  const points = ((s as { points?: Record<string, number> }).points ?? {}) as Record<string, number>;
  const prev = room.outPrev ?? {};
  const gained = Object.fromEntries(Object.keys(points).map((p) => [p, (points[p] ?? 0) - (prev[p] ?? 0)]));
  const left = room.seats.filter((x) => x.left).map((x) => x.name);
  const active = setup.players.filter((p) => !outNames(room).includes(p) && !left.includes(p));
  room.outRound = round;
  room.outPrev = { ...points };
  const who = pickOut(points, gained, active);
  if (!who) return s;
  room.out = [...(room.out ?? []), { name: who, round, place: active.length }];
  const drinks = (s as { drinks?: DrinkState }).drinks;
  return drinks ? ({ ...s, drinks: addCalls(drinks, [outSip(who)], setup.players) } as GameState) : s;
}

/** Judge calls one room may make per hour. */
const ROOM_JUDGE_PER_HOUR = 60;
/**
 * The same for Dodge and Mind Link, which share one count. Dodge asks every round (does each answer fit?), so a room
 * that plays it for an hour still has asks left for Mind Link's close calls.
 */
const CLOSE_JUDGE_PER_HOUR = 140;
/**
 * Question style asks the judge every round (it has no lists to fall back on), so it keeps its own, larger budget:
 * a round is at least reel + answer + verdict (about 26 s), so back-to-back games make at most about 138 calls an hour.
 */
export const QUESTION_JUDGE_PER_HOUR = 150;

const judgeKeyOf = (s: DIG.DigState) => `${s.startedAt}:${s.seed}:${s.cat}`;

/**
 * NPAT dig: the first time a room is in a category's judge phase, ask the judge once about that category's unknown
 * answers. Its verdicts land only if the room is still judging that same category of the same game; anything later is
 * dropped. A judge that never answers is no problem: the engine's tick ends the phase at JUDGE_MS with its fallback.
 */
function askNpatJudge(room: Room) {
  const j = npatJudge;
  if (!j || room.status !== "playing" || !room.setup || !npatIsDig(room.setup)) return;
  const s = room.state as DIG.DigState;
  if (s.phase !== "judge" || s.done) return;
  const key = judgeKeyOf(s);
  if (room.judgeKey === key) return;
  room.judgeKey = key;
  const pending = DIG.pendingUnknowns(s);
  if (!pending.length) return;
  const nowMs = Date.now();
  const question = npatIsQuestion(room.setup);
  const recent = ((question ? room.questionJudgeAt : room.judgeAt) ?? []).filter((t) => nowMs - t < 3_600_000);
  if (question) room.questionJudgeAt = recent;
  else room.judgeAt = recent;
  if (recent.length >= (question ? QUESTION_JUDGE_PER_HOUR : ROOM_JUDGE_PER_HOUR)) return; // over the room's cap: the tick's fallback decides
  recent.push(nowMs);
  let call: Promise<unknown>;
  try {
    call = Promise.resolve(j.judge(pending.map(({ category, letter, text }) => ({ category, letter, text })), question ? { timeoutMs: QUESTION_MODEL_MS } : undefined));
  } catch (e) {
    console.error("NPAT room judge failed", e);
    return;
  }
  call.then((v) => {
    const cur = room.state as DIG.DigState | null;
    if (rooms.get(room.code) !== room || room.status !== "playing" || !room.setup || !npatIsDig(room.setup) || !cur || cur.phase !== "judge" || judgeKeyOf(cur) !== key) return;
    if (!Array.isArray(v)) return; // a bad shape: the tick's fallback decides
    const verdicts = pending.flatMap((u, i) => {
      const x = v[i] as { ok?: unknown; niche?: unknown; reason?: unknown } | undefined;
      if (!x || typeof x.ok !== "boolean") return [];
      return [{ player: u.player, ok: x.ok, niche: Number(x.niche) || 0, ...(typeof x.reason === "string" ? { reason: x.reason } : {}) }];
    });
    // Paused: drop the verdict but forget the ask, so resuming asks again (the phase's clock stood still meanwhile).
    if (room.pausedAt) { if (room.judgeKey === key) room.judgeKey = undefined; return; }
    const now = gameNow(room);
    const next = DIG.judged(cur, verdicts, now);
    if (next !== cur) commit(room, settleParty(room, next, now));
  }).catch((e) => console.error("NPAT room judge failed", e));
}

const dodgeKeyOf = (s: DG.DodgeState) => `dodge:${s.startedAt}:${s.round}`;
const mindLinkKeyOf = (s: ML.MLState) => `mindlink:${s.startedAt}:${s.round}`;

/** The judge key the room is waiting on right now (Dodge or Mind Link in their judge phase), or null. */
function roomJudgingKey(room: Room): string | null {
  if (rooms.get(room.code) !== room || room.status !== "playing" || !room.state) return null;
  const s = room.state as { phase?: string; done?: boolean };
  if (s.phase !== "judge" || s.done) return null;
  if (room.setup?.format === "dodge") return dodgeKeyOf(room.state as DG.DodgeState);
  if (room.setup?.format === "mindlink") return mindLinkKeyOf(room.state as ML.MLState);
  return null;
}

/**
 * Dodge and Mind Link: the first time a room is judging `key`, ask the room judge once about `items`. `land` gets one
 * verdict per item (null where nobody checked it: a fallback, a bad shape, no judge, the room's hourly cap or a failed
 * call) and runs only while the room is still judging that same key; a verdict that comes back while paused is held
 * and lands on resume.
 */
function askRoomJudge(room: Room, key: string, items: { category: string; a: string; b: string }[], land: (same: (boolean | null)[], fits: (boolean | null)[]) => void, fitItems: { category: string; answer: string }[] = []) {
  if (room.judgeKey === key) return;
  room.judgeKey = key;
  room.judgeHeld = undefined;
  if (!items.length && !fitItems.length) return;
  const settle = (same: (boolean | null)[], fits: (boolean | null)[]) => {
    if (roomJudgingKey(room) !== key) return; // a later round, game or room: dropped
    if (room.pausedAt) { room.judgeHeld = { key, land: () => land(same, fits) }; return; } // paused: they land on resume
    land(same, fits);
  };
  const j = roomJudge;
  const nowMs = Date.now();
  const recent = (room.judgeAt ?? []).filter((t) => nowMs - t < 3_600_000);
  room.judgeAt = recent;
  if (!j || recent.length >= CLOSE_JUDGE_PER_HOUR) return settle(items.map(() => null), fitItems.map(() => null)); // no judge, or over the cap
  recent.push(nowMs);
  // A failed ask, a fallback verdict or a bad shape means nobody checked it. One question failing leaves the other's answers standing.
  const ask = async <I>(list: I[], call: ((l: I[]) => Promise<unknown>) | undefined, field: "same" | "fits"): Promise<(boolean | null)[]> => {
    let v: unknown;
    try {
      if (list.length && call) v = await call(list);
    } catch (e) {
      console.error("Room judge failed", e);
    }
    return list.map((_, i) => {
      const x = Array.isArray(v) ? (v[i] as Record<string, unknown> | undefined) : undefined;
      const yes = x?.[field];
      return x && typeof yes === "boolean" && x.source !== "fallback" ? yes : null;
    });
  };
  Promise.all([ask(items, (l) => j.judge(l), "same"), ask(fitItems, j.fit && ((l) => j.fit!(l)), "fits")])
    .then(([same, fits]) => settle(same, fits))
    .catch((e) => console.error("Room judge failed", e));
}

/**
 * Dodge: ask about a round's close calls, and whether its answers fit the category, once. The verdicts (possibly none)
 * land and the judge phase ends there and then: nothing more is coming, so anything unchecked counts, as an exact-match-only
 * call. A judge that never answers is cut off by the engine's tick at JUDGE_MS.
 */
function askDodgeJudge(room: Room) {
  if (room.status !== "playing" || room.setup?.format !== "dodge") return;
  const s = room.state as DG.DodgeState;
  if (s.phase !== "judge" || s.done) return;
  const pending = DG.pendingPairs(s), fitting = DG.pendingFits(s);
  askRoomJudge(room, dodgeKeyOf(s), pending.map((p) => ({ category: p.category, a: p.chosen, b: p.answer })), (same, fits) => {
    const cur = room.state as DG.DodgeState;
    const now = gameNow(room);
    let next = DG.judged(cur, pending.flatMap((p, i) => (same[i] == null ? [] : [{ player: p.player, same: same[i]! }])), now);
    next = DG.checked(next, fitting.flatMap((p, i) => (fits[i] == null ? [] : [{ player: p.player, fits: fits[i]! }])), now);
    if (next.phase === "judge") next = DG.next(next, now);
    if (next !== cur) commit(room, settleParty(room, next, now));
  }, fitting.map((p) => ({ category: p.category, answer: p.answer })));
}

/**
 * Mind Link: ask about a round's close calls between group leads once, with the words in play as the judge's category.
 * Verdicts land by key and end the phase there and then; a pair nobody checked (no judge, over the cap, a failed call or
 * a fallback) stays apart, as Dodge's exact-match-only calls do. A judge that never answers is cut off at JUDGE_MS.
 */
function askMindLinkJudge(room: Room) {
  if (room.status !== "playing" || room.setup?.format !== "mindlink") return;
  const s = room.state as ML.MLState;
  if (s.phase !== "judge" || s.done) return;
  const pending = ML.pendingPairs(s);
  askRoomJudge(room, mindLinkKeyOf(s), pending.map((p) => ({ category: p.context, a: p.a, b: p.b })), (same) => {
    const cur = room.state as ML.MLState;
    const now = gameNow(room);
    // Nothing more is coming: an unchecked pair (null) counts as different and marks the round unchecked, so the phase ends now
    // (the tick at JUDGE_MS is the safety net).
    const next = ML.judged(cur, pending.map((p, i) => ({ key: p.key, same: same[i] ?? null })), now);
    if (next !== cur) commit(room, settleParty(room, next, now));
  });
}

/** The top scorer of a trivia game, or null on a tie. */
function triviaWinner(state: GameState): string | null {
  const ranked = Object.entries((state as { points: Record<string, number> }).points ?? {}).sort((a, b) => b[1] - a[1]);
  return ranked[0] && ranked[0][1] !== ranked[1]?.[1] ? ranked[0][0] : null;
}

/** A finished game as the room's history keeps it. A mixed game is named by all its topics, a community deck by its title. */
/** Where finished room games go for signed-in players' stats (gameStats.service recordStat; set by the server). */
export type ResultSink = (userId: string, r: { game: string; pool: string | null; result: "win" | "loss" | "done"; score: null }) => void;
let resultSink: ResultSink | null = null;
export const setResultSink = (fn: ResultSink | null) => { resultSink = fn; };

const STAT_POOL = /^[a-z0-9:-]{1,40}$/;
/**
 * Credit a finished room game to every seated player with an account: a win for the single winner, a loss for the
 * rest, or played for all when the game has no single winner (teams, sides, co-operative or a tie). A community deck
 * counts as the game with no topic; a mix of topics too.
 */
function creditSeats(room: Room, setup: GameSetup, winner: string | null) {
  if (!resultSink) return;
  const single = winner != null && setup.players.includes(winner) ? winner : null;
  const pool = setup.custom || (setup.pools?.length ?? 1) > 1 || !STAT_POOL.test(setup.pool) ? null : setup.pool;
  for (const seat of room.seats) {
    if (!seat.userId || seat.left || seat.screen || !setup.players.includes(seat.name)) continue;
    try {
      resultSink(seat.userId, { game: setup.format, pool, result: single == null ? "done" : seat.name === single ? "win" : "loss", score: null });
    } catch { /* stats never break a room */ }
  }
}

export function playedRecord(setup: GameSetup): Room["played"][number] {
  return { format: setup.format, pool: setup.pool, ...((setup.pools?.length ?? 1) > 1 ? { title: setup.mission.title } : {}), ...(setup.custom ? { deck: setup.custom.title } : {}), winner: null };
}

function finish(room: Room) {
  const setup = room.setup!;
  room.status = "done";
  if (room.pausedAt) { room.pausedMs = (room.pausedMs ?? 0) + (Date.now() - room.pausedAt); room.pausedAt = undefined; }
  trackServer("room_finished", { format: setup.format, pool: setup.pool, seats: room.seats.length, duration_s: Math.round((Date.now() - room.createdAt) / 1000), left: room.seats.filter((s) => s.left).length }, room.code);
  const { teams } = buildTeams(setup, room.state!);
  const seated = setup.players.filter((n) => room.seats.some((x) => x.name === n && !x.left && !x.screen));
  const record = playedRecord(setup);
  room.played = [...room.played, record].slice(-30);
  // Party games are scored by their own rules; no AI report.
  if (PARTY_FORMATS.has(setup.format)) {
    const teamed = setup.format === "partytrivia" && !!(room.state as PT.PTState).teams; // a team game has no single winner
    record.winner = (setup.format === "insync" && !(room.state as IS.InSyncState).points) || teamed ? null : triviaWinner(room.state!); // co-operative In-Sync (older games): no winner
    if (setup.format === "mafia") {
      const side = (room.state as MF.MafiaState).winner; // a side wins, not a player; a game everyone walked out of has no winner
      record.winner = side === "village" ? "Village" : side === "mafia" ? "Mafia" : null;
    }
    if (setup.format === "vowelplay" || setup.format === "vowelparty") {
      const vs = room.state as VP.VPState;
      const won = VP.winners(vs);
      record.winner = won.length === 1 ? won[0]! : null;
      // Only names that were played: a game that ended early leaves the rest to deal next time.
      room.seen = [...room.seen, ...vs.history.map((h) => `vp:${h.name}`)].slice(-400);
    }
    if (setup.format === "pecking") {
      record.winner = teamsFor(setup, setup.players) ? null : triviaWinner(room.state!); // a team game has no single winner
      room.seen = [...room.seen, ...PK.seenKeys(room.state as PK.PeckState)].slice(-400);
    }
    if (setup.format === "sayless") {
      const ss = room.state as SL.SLState;
      record.winner = ss.teams ? null : triviaWinner(ss); // the engine decides whether teams played; a team game has no single winner
      room.seen = [...room.seen, ...SL.seenKeys(ss)].slice(-400); // only words that were shown
    }
    if (setup.format === "npat" && npatIsDig(setup)) {
      const ds = room.state as DIG.DigState;
      const won = DIG.winners(ds);
      record.winner = !ds.teams && won.length === 1 ? won[0]! : null; // a team game, or a tie, has no single winner
      // Question style has no lists, so its answers feed neither the tiers nor the review queue.
      const question = npatIsQuestion(setup);
      room.seen = [...room.seen, ...(question ? NQ.seenKeys(ds) : DIG.seenKeys(ds))].slice(-400);
      if (!question) recordDigHistory(room, ds);
    } else if (setup.format === "npat") {
      const ns = room.state as NP.NPState;
      const won = NP.winners(ns);
      record.winner = !ns.teams && won.length === 1 ? won[0]! : null; // a team game, or a tie, has no single winner
      room.seen = [...room.seen, ...NP.seenKeys(ns)].slice(-400);
      recordNpatHistory(room, ns);
    }
    if (setup.format === "dodge") {
      const ds = room.state as DG.DodgeState;
      const won = DG.winners(ds);
      record.winner = won.length === 1 ? won[0]! : null;
      room.seen = [...room.seen, ...DG.seenKeys(ds)].slice(-400); // only categories that were played
    }
    if (setup.format === "mindlink") {
      const ms = room.state as ML.MLState;
      record.winner = ms.mode === "team" ? null : triviaWinner(ms); // one team wins or loses together
      if (ms.mode === "team") record.linked = ms.won;
      room.seen = [...room.seen, ...ML.seenKeys(ms)].slice(-400); // every word the chain used
    }
    if (setup.format === "turncoat") {
      record.winner = triviaWinner(room.state!);
      room.seen = [...room.seen, ...TC.seenKeys(room.state as TC.TurncoatState)].slice(-400);
    }
    if (setup.format === "punchline") {
      record.winner = triviaWinner(room.state!);
      room.seen = [...room.seen, ...PL.seenKeys(room.state as PL.PunchState)].slice(-400);
    }
    if (setup.format === "tallorder") room.seen = [...room.seen, ...TO.seenKeys(room.state as TO.TallState)].slice(-400); // pairs win together, so no single winner
    if (setup.format === "bluff") {
      record.winner = triviaWinner(room.state!);
      room.seen = [...room.seen, ...SB.seenKeys(room.state as SB.BluffState)].slice(-400);
    }
    if (setup.format === "degrees") {
      record.winner = triviaWinner(room.state!);
      room.seen = [...room.seen, ...DGR.seenKeys(room.state as DGR.DegreesState)].slice(-400); // only pairs that were played
    }
    if (setup.format === "toprung") {
      record.winner = triviaWinner(room.state!);
      // The questions asked, and the bank's categories so the trivia bank deals new ones on a rematch (as party trivia does).
      room.seen = [...room.seen, ...TR.seenKeys(room.state as TR.TRState), ...(setup.quiz?.categories ?? []).map((c) => `cat:${c.name}`)].slice(-400);
    }
    recordTournamentGame(room, awardsFor(setup, room.state!, seated));
    creditSeats(room, setup, record.winner);
    if (setup.format === "partytrivia") room.seen = [...room.seen, ...(setup.quiz?.categories ?? []).map((c) => `cat:${c.name}`)].slice(-400);
    if (setup.format === "insync") room.seen = [...room.seen, ...(room.state as IS.InSyncState).pairs.map((q) => q.id)].slice(-400);
    if (setup.format === "vote") room.seen = [...room.seen, ...(room.state as V.VoteState).cards.map((c) => c.id)].slice(-400);
    return;
  }
  // Trivia games show the right answers instead of an AI report.
  if (setup.format === "jeopardy" || setup.format === "feud") {
    record.winner = triviaWinner(room.state!);
    recordTournamentGame(room, awardsFor(setup, room.state!, seated));
    creditSeats(room, setup, record.winner);
    const s = room.state as { cats?: string[]; rounds?: { q: string }[] };
    room.seen = [...room.seen, ...(s.cats ?? []).map((c) => `cat:${c}`), ...(s.rounds ?? []).map((r) => r.q)].slice(-400);
    return;
  }
  const m = setup.mission;
  const state = room.state;
  const seq = room.tournamentSeq;
  const slot = recordTournamentGame(room, null); // credited when the verdict arrives
  judge({ game: setup.format, scenario: { title: m.title, blurb: m.blurb, weights: m.weights }, teams: teams as any })
    .then((v) => {
      record.winner = v?.winner ?? null;
      creditSeats(room, setup, record.winner);
      if (slot !== null) creditTournamentGame(room, seq, slot, awardsFor(setup, state, seated, v));
      if (room.state !== state) return; // the room already moved on to another game
      room.verdict = v;
      bump(room);
      // The play-by-play comes after the result, so the result never waits for it.
      if (v) void writeStory({ scenario: { title: m.title, blurb: m.blurb }, teams: teams as any, verdict: v, topic: setup.pool }).then((story) => {
        if (!story || room.state !== state) return;
        room.story = story;
        bump(room);
      }).catch(() => {});
    })
    .catch(() => {
      creditSeats(room, setup, null);
      if (slot !== null) creditTournamentGame(room, seq, slot, awardsFor(setup, state, seated));
      room.verdict = null;
    });
}

/**
 * A finished NPAT game counts its answers: each player's list answers by the entry's own name, and accepted unknowns as
 * `review:<category>` rows. The store keeps one count per player, answer and day. A failure is logged and never reaches the room.
 * Seats have no accounts, so a player is known by room and name.
 */
function recordNpatHistory(room: Room, s: NP.NPState) {
  const byPlayer = (p: string) => s.history.flatMap((r) => (r.answers[p] ?? []).map((a, i) => ({ a, category: s.categories[i]! })));
  recordAnswers(room, s.players, byPlayer, NP.reviewItems(s));
}

/** A finished dig counts its answers the way the sheet does: list answers by entry name, accepted unknowns as `review:<category>`. */
function recordDigHistory(room: Room, s: DIG.DigState) {
  const byPlayer = (p: string) => (s.results[p] ?? []).map((a, i) => ({ a, category: s.categories[i]! }));
  recordAnswers(room, s.players, byPlayer, DIG.reviewItems(s));
}

/** The sheet's and the dig's shared step: one `record` per player with their list answers and their review rows. */
function recordAnswers(room: Room, players: string[], answersOf: (p: string) => { a: { status: string; entry?: string }; category: string }[], review: { player: string; category: string; answer: string }[]) {
  const store = npatHistory;
  if (!store) return;
  const day = new Date().toISOString().slice(0, 10);
  const plays = new Map<string, { category: string; answer: string }[]>(players.map((p) => [p, answersOf(p).flatMap(({ a, category }) => (a.status === "ok" && a.entry ? [{ category, answer: a.entry }] : []))]));
  for (const x of review) plays.get(x.player)?.push({ category: `review:${x.category}`, answer: x.answer });
  for (const [p, list] of plays) {
    if (!list.length) continue;
    Promise.resolve().then(() => store.record(day, `guest:${room.code}:${p}`, list)).catch((e) => console.error("NPAT history record failed", e));
  }
}

/** What to do for a seat that left (or timed out) so the game never stalls. */
function autoplay(room: Room, name: string): Action | null {
  const s = room.state!;
  const { format } = room.setup!;
  if (format === "imposter") {
    const x = s as IM.ImposterState;
    if (x.phase === "clue" && IM.turnPlayer(x) === name) return { type: "clue", by: name, text: "" };
    return null; // votes and guesses run out on their own clocks
  }
  if (format === "vote" || format === "insync" || format === "partytrivia" || format === "mafia" || format === "vowelplay" || format === "vowelparty" || format === "pecking" || format === "sayless" || format === "npat" || format === "dodge" || format === "toprung" || format === "mindlink" || format === "degrees" || format === "turncoat" || format === "punchline" || format === "tallorder" || format === "bluff") return null; // every phase ends on its own clock; a bot answers blank
  if (format === "auction") {
    const a = s as A.AuctionState;
    if (a.nominate?.offer) return A.nominator(a) === name ? { type: "nominate", by: name, itemId: a.nominate.offer[0]! } : null;
    if (A.slotsLeft(a, name) <= 0 || a.passed[name] || a.bid.by === name) return null;
    if (a.bid.by == null && A.opener(a) !== name) return null;
    return { type: "pass", by: name };
  }
  if (format === "position") {
    const p = s as P.PositionState;
    return p.locked[name] ? null : { type: "autoAssign", by: name };
  }
  if (format === "blind") {
    const b = s as B.BlindState;
    if (B.turnPlayer(b) !== name) return null;
    return { type: "place", by: name, rank: B.freeRanks(b, name)[0]! };
  }
  const setup = room.setup!;
  if (QUICK_FORMATS.has(format)) return currentTurn(setup, s) === name ? autoAction(setup, s) : null;
  return currentTurn(setup, s) === name ? { type: "auto", by: name } : null;
}

/** Positions' whole-round clock: the pick timer for each role. */
export const positionMs = (setup: GameSetup) => (setup.opts.timerSeconds ?? 0) * 1000 * Math.max(1, setup.roles?.length ?? 1);

/** Called ~2x per second: auction clocks, turn timers, and bots for players who left. */
export function tickRooms(wall = Date.now()) {
  for (const [c, room] of rooms) {
    if (wall - room.touchedAt > ROOM_TTL_MS) {
      rooms.delete(c);
      continue;
    }
    refreshScreen(room, wall);
    if (room.status !== "playing" || !room.state || !room.setup || room.pausedAt) continue;
    const now = gameNow(room, wall);
    let s = room.state;
    const setup = room.setup;

    s = settleParty(room, s, now); // first, so a clock running out already knows who left
    s = applyAction(setup, s, { type: "tick" }, now);
    s = settleParty(room, s, now);

    const timer = setup.opts.timerSeconds;
    const turnBased = setup.format === "snake" || setup.format === "spin" || setup.format === "loadout";
    // Blind Rank: the pick timer runs per placement. Without one, a stalled player is auto-played after the AFK wait.
    const limit = (turnBased || setup.format === "blind") && timer ? timer * 1000 + 1500 : AFK_TURN_MS;
    if ((turnBased || QUICK_FORMATS.has(setup.format)) && now - room.turnStartedAt > limit) {
      const t = timeoutAction(setup, s) ?? (QUICK_FORMATS.has(setup.format) ? autoplay(room, currentTurn(setup, s) ?? "") : null);
      if (t) {
        s = applyAction(setup, s, t, now);
        if (!QUICK_FORMATS.has(setup.format)) {
          const who = (t as { by: string }).by;
          const seat = room.seats.find((x) => x.name === who);
          if (seat && !timer) seat.left = true; // AFK with no timer: bot takes over
        }
      }
    }
    // Positions: everyone fills their roles at once, against one clock of the timer per role. At the bell, each
    // player still filling gets their best fit for the open roles and is locked in, so nobody holds up the room.
    if (setup.format === "position" && timer && now - room.turnStartedAt > positionMs(setup) + 1500) {
      for (const p of setup.players) {
        if ((s as { locked: Record<string, boolean> }).locked[p]) continue;
        s = applyAction(setup, s, { type: "autoAssign", by: p }, now);
        s = applyAction(setup, s, { type: "lock", by: p }, now);
      }
    }
    for (const seat of room.seats.filter((x) => x.left && !x.screen)) {
      const a = autoplay(room, seat.name);
      if (a) {
        s = applyAction(setup, s, a, now);
        if (a.type === "autoAssign") s = applyAction(setup, s, { type: "lock", by: seat.name }, now);
      }
    }
    if (s !== room.state) commit(room, s);
  }
}

let timer: NodeJS.Timeout | null = null;
export function startTicker() {
  if (!timer) timer = setInterval(() => tickRooms(), 500);
}

/** Hide other players' private info until the game is over. */
function redact(room: Room, me: string | null): GameState | null {
  const s = room.state;
  if (!s) return null;
  // Vote games go through their redaction even when done: with Show votes off the final screen must stay secret too.
  if (room.setup?.format === "vote") return V.redactFor(s as V.VoteState, me, room.status === "done");
  if (room.setup?.format === "insync") return IS.redactFor(s as IS.InSyncState, me); // opens up by itself once the game is done
  if (room.setup?.format === "partytrivia") return PT.redactFor(s as PT.PTState, me) as unknown as GameState; // opens up by itself once the game is done
  if (room.setup?.format === "vowelplay" || room.setup?.format === "vowelparty") return VP.redactFor(s as VP.VPState, me) as unknown as GameState; // opens up by itself once the game is done, to the words played
  if (room.setup?.format === "sayless") return SL.redactFor(s as SL.SLState, me) as unknown as GameState; // never the deal or seed; the live word only to its describer
  if (room.setup?.format === "pecking") return PK.redactFor(s as PK.PeckState, me) as unknown as GameState; // never the pool; answers open up once asked
  if (room.setup?.format === "npat" && npatIsDig(room.setup)) return DIG.redactFor(s as DIG.DigState, me) as unknown as GameState; // own typing only while asking; a category's results from its verdict
  if (room.setup?.format === "npat") return NP.redactFor(s as NP.NPState, me) as unknown as GameState; // other players' answers only from their category's reveal
  if (room.setup?.format === "dodge") return DG.redactFor(s as DG.DodgeState, me) as unknown as GameState; // own typing only while answering; no answers until the reveal
  if (room.setup?.format === "mindlink") return ML.redactFor(s as ML.MLState, me) as unknown as GameState; // own typing only; never the deck, seed, closing round or votes
  if (room.setup?.format === "tallorder") return TO.redactFor(s as TO.TallState, me) as unknown as GameState; // the question goes to Builders only
  if (room.setup?.format === "punchline") return PL.redactFor(s as PL.PunchState, me) as unknown as GameState; // never who wrote what, or anyone's vote, before the reveal
  if (room.setup?.format === "bluff") return SB.redactFor(s as SB.BluffState, me) as unknown as GameState; // never the answer, who wrote what, or anyone's pick, before the reveal
  if (room.setup?.format === "turncoat") return TC.redactFor(s as TC.TurncoatState, me) as unknown as GameState; // never the turncoat, real picks or votes before the reveal, except your own
  if (room.setup?.format === "degrees") return DGR.redactFor(s as DGR.DegreesState, me) as unknown as GameState; // never later pairs or the open round's answer; others' chains from the reveal
  if (room.setup?.format === "toprung") return TR.redactFor(s as TR.TRState, me) as unknown as GameState; // never later questions, spares or the seed; the answer from the reveal
  if (room.setup?.format === "mafia") return MF.redactFor(s as MF.MafiaState, me) as unknown as GameState; // same
  if (room.status === "done" || !room.setup) return s;
  if (room.setup.format === "position") {
    const p = s as P.PositionState;
    return { ...p, hands: Object.fromEntries(Object.entries(p.hands).map(([k, v]) => [k, k === me ? v : v.map(() => "?")])), assign: Object.fromEntries(Object.entries(p.assign).map(([k, v]) => [k, k === me ? v : {}])), unused: [], roll: p.roll ? { ...p.roll, pool: [], offers: Object.fromEntries(Object.entries(p.roll.offers).map(([k, v]) => [k, k === me ? v : {}])) } : undefined };
  }
  if (room.setup.format === "imposter") return IM.redactFor(s as IM.ImposterState, me);
  if (room.setup.format === "blind") {
    const b = s as B.BlindState;
    return { ...b, ranks: Object.fromEntries(Object.entries(b.ranks).map(([k, v]) => [k, k === me ? v : v.map((x) => (x == null ? null : "?"))])) };
  }
  return s;
}

/** Sip cards are for people still at the table: drop calls addressed to a seat that left. */
function withoutLeftDrinks(room: Room, state: GameState | null): GameState | null {
  const drinks = state && "drinks" in state ? state.drinks : undefined;
  if (!drinks) return state;
  const left = new Set(room.seats.filter((s) => s.left).map((s) => s.name));
  return { ...state, drinks: { ...drinks, calls: drinks.calls.filter((c) => !left.has(c.to)) } } as GameState;
}

/** A community Say Less deck's words are secret: phones get the deck's name, never its words. */
function withoutCustomWords(setup: GameSetup | null): GameSetup | null {
  if (!setup?.custom?.words) return setup;
  const { words: _words, ...custom } = setup.custom;
  return { ...setup, custom };
}

function withoutQuiz(setup: GameSetup): GameSetup {
  if (setup.format !== "partytrivia" && setup.format !== "toprung") return setup;
  const { quiz: _quiz, ...rest } = setup;
  return rest;
}

/** Formats whose setup never sends its seed or avoid list, even when done. */
const keepsAvoid = (f: FormatId) => f === "vowelplay" || f === "vowelparty" || f === "pecking" || f === "sayless" || f === "npat" || f === "toprung" || f === "mindlink";

export function snapshot(room: Room, token: unknown) {
  const seat = seatFor(room, token);
  const host = hostSeat(room);
  // Anyone who isn't playing (the screen host) sees what a viewer with no seat sees, so no secret reaches them.
  const playing = !!seat && !seat.screen && (room.status === "lobby" || !!room.setup?.players.includes(seat.name));
  return {
    code: room.code,
    status: room.status,
    version: room.version,
    serverNow: gameNow(room),
    // When the current turn began on the game clock, so phones can draw the pick timer's countdown.
    turnStartedAt: room.turnStartedAt,
    paused: !!room.pausedAt,
    // The setup seed rebuilds every shuffle and hidden pick, so a running party game never sends it.
    // Party trivia also carries its question bank (with answers) in setup.quiz, which stays on the server until the game is done.
    // Vowel Play never sends the seed, even when done: with the bundled word lists it rebuilds the names a game ended before playing.
    // Vowel Play's avoid list holds names this room already played, and a rematch deals from it once a topic runs short, so it never leaves the server.
    // Pecking Order is the same: its avoid list holds items this room already asked, which a rematch falls back on.
    // Say Less too: with the bundled decks the seed rebuilds the words a game ended before playing.
    // Mind Link too: its avoid list holds the room's earlier words and the seed rebuilds the deck.
    // Top Rung too: its bank (setup.quiz) and the seed hold the spares and the rungs a game ended before climbing.
    setup: withoutCustomWords(room.setup && PARTY_FORMATS.has(room.setup.format) && (room.status !== "done" || keepsAvoid(room.setup.format))
      ? withoutQuiz({ ...room.setup, seed: 0, ...(keepsAvoid(room.setup.format) ? { opts: { ...room.setup.opts, avoid: [] } } : {}) })
      : room.setup),
    seats: room.seats.map((s) => ({ name: s.name, host: s === host, left: s.left, screen: !!s.screen, guest: !s.userId })),
    listing: room.listing ? { ...room.listing, size: roomCap(room) } : null,
    // Reels: only a private room (made by its host, never opened to strangers) can film anyone.
    filmable: !room.listing && !room.matched,
    screen: !!seat?.screen,
    me: seat?.name ?? null,
    state: withoutLeftDrinks(room, redact(room, playing ? seat!.name : null)),
    verdict: room.status === "done" ? room.verdict : null,
    story: room.status === "done" ? room.story ?? null : null,
    played: room.played,
    statLink: room.statLink,
    out: room.status === "lobby" ? [] : room.out ?? [],
    tournament: room.tournament && { ...room.tournament, standings: standings(room.tournament, playerNames(room, false)).filter((r) => !room.seats.some((x) => x.screen && x.name === r.name)) },
  };
}

export const _rooms = rooms; // tests
