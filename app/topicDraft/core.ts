// Format-agnostic game core. Pure + JSON-serializable so the browser (local play)
// and the server (online rooms) run exactly the same rules.
import { afterPick, closeExpired, initVeto, newPick, veto, vetoCount, vetoOf, vetoOn, VETO_WAITS } from "./veto";
import type { GameSetup } from "../play/types";
import { NPAT_DIG_IDS, poolsOf, snakeConfig } from "../play/types";
import { toJudgeItem, type JudgeTeamInput } from "../play/judging";
import { getCatalog } from "./catalogs";
import { autoPick, init as initSnake, pick as snakePick, turnPlayer as snakeTurn } from "./engine";
import { scoreTeam } from "./scorer";
import * as spin from "./formats/spin";
import type { SpinKey } from "./formats/wheel";
import * as A from "./formats/auction";
import * as L from "./formats/loadout";
import * as P from "./formats/position";
import * as B from "./formats/blind";
import * as K from "./formats/keep";
import * as FD from "./formats/feud";
import * as J from "./formats/jeopardy";
import * as IM from "./formats/imposter";
import { ASK_PAIRS } from "./imposter/asks";
import * as V from "./formats/vote";
import * as IS from "./formats/insync";
import * as PT from "./formats/partytrivia";
import * as MF from "./formats/mafia";
import * as VP from "./formats/vowelplay";
import * as PK from "./formats/pecking";
import * as SL from "./formats/sayless";
import * as NP from "./formats/npat";
import * as DIG from "./formats/npatDig";
import * as DG from "./formats/dodge";
import * as TR from "./formats/toprung";
import * as DGR from "./formats/degrees";
import * as ML from "./formats/mindlink";
import * as TC from "./formats/turncoat";
import { TURNCOAT_QUESTIONS } from "./turncoat/questions";
import * as PL from "./formats/punchline";
import { PUNCH_CARDS } from "./punchline/cards";
import * as TO from "./formats/tallorder";
import { tallDeck } from "./tallorder/source";
import * as SB from "./formats/bluff";
import { bluffDecks } from "./bluff/source";
import { mixTitle } from "./party/mixTitle";
import { dodgeDeckOf } from "./dodge/decks";
import * as NQ from "./formats/npatQuestion";
import { NPAT_SETS, categoryOf, setOf } from "./npat/categories";
import { lettersAvailable } from "./npat/source";
import { digCountOk, QUESTION_DEFAULT_ROUNDS } from "./npat/rules";
import { listFor } from "./pecking/source";
import { deckOf } from "./party/decks";
import { insyncDeckOf } from "./party/insyncDecks";
import { bundledCategories, surveysFor } from "./trivia/source";
import { catalogMeta } from "./catalogs";
import type { Item, State } from "./types";
import { battle } from "./battle";

export type SnakeRun = { kind: "snake"; draft: State } | { kind: "spin"; spin: spin.SpinState };
export type GameState = SnakeRun | A.AuctionState | L.LoadoutState | P.PositionState | B.BlindState | K.KeepState | FD.FeudState | J.JeopardyState | IM.ImposterState | V.VoteState | IS.InSyncState | PT.PTState | MF.MafiaState | VP.VPState | PK.PeckState | SL.SLState | NP.NPState | DIG.DigState | DG.DodgeState | TR.TRState | ML.MLState | TC.TurncoatState | PL.PunchState | TO.TallState | SB.BluffState | DGR.DegreesState;

/** Every action says who is acting; the server checks that against the seat's token. */
export type Action =
  | { type: "pick"; by: string; itemId?: string; name?: string; role?: string }
  | { type: "reroll"; by: string; keep?: string[] }
  | { type: "auto"; by: string }
  | { type: "bid"; by: string; amount: number; seed?: number }
  | { type: "pass"; by: string }
  | { type: "nominate"; by: string; itemId: string }
  | { type: "tick" }
  | { type: "buy"; by: string; slotId: string; itemId: string; seed?: number }
  | { type: "rollFor"; by: string; slotId: string }
  | { type: "rerollSlot"; by: string; slotId: string }
  | { type: "assign"; by: string; roleId: string; itemId: string }
  | { type: "unassign"; by: string; roleId: string }
  | { type: "autoAssign"; by: string }
  | { type: "lock"; by: string }
  | { type: "place"; by: string; rank: number; seed?: number }
  | { type: "choose"; by: string; cell: number }
  | { type: "answer"; by: string; choice?: string | number; rank?: number; seed?: number; cat?: number; text?: string }
  | { type: "clue"; by: string; text: string }
  | { type: "accuse"; by: string; target: string }
  | { type: "guess"; by: string; name?: string; text?: string }
  | { type: "vote"; by: string; side?: string; ok?: boolean; picks?: string[] }
  | { type: "guessVote"; by: string; target: string; side: string }
  | { type: "move"; by: string; pos: number }
  | { type: "next"; by: string }
  | { type: "finish"; by: string; chain?: string[] }
  | { type: "nightAct"; by: string; target: string }
  | { type: "dayVote"; by: string; target: string }
  | { type: "skipTalk"; by: string }
  | { type: "buzz"; by: string }
  | { type: "spoke"; by: string }
  | { type: "mark"; by: string; verdict: "right" | "wrong" }
  | { type: "giveUp"; by: string }
  | { type: "walk"; by: string }
  | { type: "lifeline"; by: string; kind: string }
  | { type: "veto"; by: string }
  | { type: "strike"; by: string; cell: number }
  | { type: "hide"; by: string; cells: number[] };

export type Extra = { kind: "order"; title: string; names: string[] } | null;

/** The pool a setup drafts from (filters, bans and custom items applied for non-snake formats). */
export function poolFor(setup: GameSetup): Item[] {
  const o = setup.opts;
  const all = [...getCatalog(setup.pool), ...o.customItems];
  if (setup.format === "snake" || setup.format === "spin") return all;
  return all.filter((i) => !o.bans.includes(i.id) && (!o.universes.length || o.universes.includes(i.universe)));
}

const rolling = (s: GameSetup) => s.format === "spin" || s.opts.roll;

const triviaItem = (label: string, cat: string): Item => ({ id: `trivia-${label}`, name: label, universe: cat, archetype: "Trivia", stats: {}, tags: [] });
const quizRounds = (setup: GameSetup) => Math.max(3, Math.min(8, setup.opts.teamSize));

/** Hand-written trivia boards from every picked topic (one topic gives exactly that topic's). */
const bundledMix = (setup: GameSetup) => poolsOf(setup).flatMap((p) => bundledCategories(p));

export function initGame(setup: GameSetup, now: number): GameState {
  const s = initBase(setup, now);
  return vetoOn(setup.format, setup.opts.veto) ? ({ ...s, veto: initVeto(setup.players, vetoCount(setup.opts.veto), setup.aiPlayers) } as unknown as GameState) : s;
}

function initBase(setup: GameSetup, now: number): GameState {
  const o = setup.opts;
  const pool = poolFor(setup);
  switch (setup.format) {
    case "auction":
      return A.open(
        A.init({
          players: setup.players, budget: o.budget, teamSize: o.teamSize, poolIds: pool.map((i) => i.id), seed: setup.seed,
          baseMs: o.lotSeconds * 1000, bumpMs: Math.min(8000, o.lotSeconds * 500), openMs: Math.min(12000, Math.max(6000, o.lotSeconds * 600)),
          nominate: o.roll && !o.blind ? { n: Math.max(2, Math.min(4, o.options)) } : undefined,
        }),
        now
      );
    case "loadout":
      return L.init(setup.loadout!, setup.players, o.order, o.roll ? { n: o.options, rerolls: o.rerolls, seed: setup.seed } : undefined);
    case "position":
      return P.init({ players: setup.players, roles: setup.roles, poolIds: pool.map((i) => i.id), handSize: setup.roles.length + o.handExtra, rerolls: o.rerolls, seed: setup.seed, roll: o.roll ? { n: o.options } : undefined });
    case "blind":
      return B.init({ players: setup.players, poolIds: pool.map((i) => i.id), size: o.rankSize, weights: setup.mission.weights, seed: setup.seed });
    case "keep":
      return K.init({ players: setup.players, pool, teamSize: o.teamSize, weights: setup.mission.weights, seed: setup.seed });
    case "feud":
      return FD.init({ players: setup.players, surveys: setup.quiz?.surveys?.length ? setup.quiz.surveys : surveysFor(setup.pool), avoid: o.avoid, rounds: Math.min(5, quizRounds(setup)), seed: setup.seed });
    case "jeopardy":
      return J.init({ players: setup.players, categories: setup.quiz?.categories?.length ? setup.quiz.categories : bundledCategories(setup.pool), avoid: o.avoid, seed: setup.seed });
    case "imposter":
      if (o.imposterMode === "question") return IM.init({ players: setup.players, pool: [], topic: "Questions", rounds: o.teamSize, ending: "vote", mode: "question", asks: ASK_PAIRS, talk: o.imposterTalk !== false, drinking: o.drinking, seed: setup.seed, now });
      return IM.init({ players: setup.players, pool, topic: catalogMeta(setup.pool)?.title ?? setup.pool, topics: poolsOf(setup).length > 1 ? poolsOf(setup).map((id) => ({ id, title: catalogMeta(id)?.title ?? id, pool: poolFor({ ...setup, pool: id }) })) : undefined, rounds: o.teamSize, ending: o.ending, gets: o.imposterGets ?? "nothing", drinking: o.drinking, seed: setup.seed, now });
    case "vote":
      return V.init({ players: setup.players, deck: setup.pool, cards: setup.custom?.cards ?? poolsOf(setup).flatMap((id) => deckOf(id)?.cards ?? []), rounds: o.teamSize, avoid: o.avoid, showVotes: o.showVotes, drinking: o.drinking, seed: setup.seed, now });
    case "insync":
      return IS.init({ players: setup.players, deck: setup.pool, pairs: setup.custom?.pairs ?? poolsOf(setup).flatMap((id) => insyncDeckOf(id)?.pairs ?? []), rounds: Math.max(4, setup.players.length), avoid: o.avoid, drinking: o.drinking, seed: setup.seed, now });
    case "partytrivia":
      return PT.init({ players: setup.players, categories: setup.quiz?.categories?.length ? setup.quiz.categories : bundledMix(setup), count: o.teamSize, teams: o.teams, teamMap: o.teamMap, drinking: o.drinking, answer: o.answer, seed: setup.seed, now });
    case "mafia":
      return MF.init({ players: setup.players, drinking: o.drinking, seed: setup.seed, now });
    case "vowelplay":
      return VP.init({ players: setup.players, topic: setup.pool, topics: poolsOf(setup), mode: o.vowelMode, answer: o.vowelAnswer, count: o.teamSize, avoid: o.avoid, drinking: false, seed: setup.seed, now });
    case "vowelparty":
      // Buzz mode plays as Vowel Play's voice game (first correct), still titled, counted and teamed as Vowel Party.
      if (o.answer === "buzz") return VP.init({ players: setup.players, topic: setup.pool, topics: poolsOf(setup), mode: "first", answer: "voice", count: o.teamSize, avoid: o.avoid, drinking: o.drinking, seed: setup.seed, now });
      return VP.init({ players: setup.players, topic: setup.pool, topics: poolsOf(setup), mode: "all", answer: "type", count: o.teamSize, avoid: o.avoid, drinking: o.drinking, seed: setup.seed, now });
    case "pecking":
      return PK.init({ players: setup.players, lists: poolsOf(setup).flatMap((id) => listFor(id) ?? []), mode: o.peckMode ?? "mixed", count: o.teamSize, avoid: o.avoid, drinking: o.drinking, seed: setup.seed, now });
    case "sayless":
      return SL.init({ players: setup.players, decks: poolsOf(setup), words: setup.custom?.words, rounds: o.saylessRounds ?? 2, wordsPerTurn: o.saylessWords ?? 3, slack: o.saylessSlack ?? 5, teams: o.teams, teamMap: o.teamMap, guard: o.saylessGuard ?? false, answer: o.answer === "buzz" ? "buzz" : "phones", avoid: o.avoid, drinking: o.drinking, seed: setup.seed, now });
    case "dodge":
      return DG.init({ players: setup.players, decks: poolsOf(setup), categories: setup.custom?.categories ?? poolsOf(setup).flatMap((id) => dodgeDeckOf(id)?.categories ?? []), laps: o.dodgeLaps ?? 1, seconds: o.dodgeSeconds, avoid: o.avoid, drinking: o.drinking, seed: setup.seed, now });
    case "toprung":
      // One shared climb; the topic reads as its topics' titles. Bots never act: a seat that leaves walks (settle).
      return TR.init({ players: setup.players, topic: setup.custom?.title ?? mixTitle(poolsOf(setup).map((id) => catalogMeta(id)?.title ?? id)), categories: setup.quiz?.categories?.length ? setup.quiz.categories : bundledMix(setup), avoid: o.avoid, lives: o.trLives ?? 3, seed: setup.seed, now });
    case "degrees":
      return DGR.init({ players: setup.players, deals: setup.deals ?? [], seconds: o.degSeconds, now });
    case "turncoat":
      // One question bank. Bots never act: a seat that leaves is not waited for (settle).
      return TC.init({ players: setup.players, bank: TURNCOAT_QUESTIONS, rounds: o.tcRounds ?? TC.DEFAULT_ROUNDS, avoid: o.avoid, seed: setup.seed, now });
    case "tallorder":
      // The engine pairs players itself, from the host's map. The deck is only on the server.
      return TO.init({ players: setup.players, teamMap: o.teamMap ?? {}, deck: tallDeck(), avoid: o.avoid, seed: setup.seed, now });
    case "punchline":
      // One card bank. Bots never act: a seat that leaves is not waited for (settle).
      return PL.init({ players: setup.players, bank: PUNCH_CARDS, rounds: o.plRounds ?? PL.DEFAULT_ROUNDS, avoid: o.avoid, seed: setup.seed, now });
    case "bluff":
      // One fact deck, plus NBA number cards when the host turns them on. Bots never act: a seat that leaves is not waited for (settle).
      return SB.init({ players: setup.players, bank: bluffDecks().written, sports: o.sbSports ? bluffDecks().sports() : [], rounds: o.sbRounds ?? SB.DEFAULT_ROUNDS, avoid: o.avoid, seed: setup.seed, now });
    case "mindlink":
      // No topic: words come from the Say Less easy and medium decks. Bots never act: a seat that leaves answers blank (settle).
      return ML.init({ players: setup.players, mode: o.mlMode ?? "team", count: o.mlWords ?? 2, start: o.mlStart ?? "random", avoid: o.avoid, seed: setup.seed, now });
    case "npat": {
      if (npatIsQuestion(setup)) {
        return NQ.init({ players: setup.players, custom: setup.custom?.questions, rounds: o.npatRounds ?? QUESTION_DEFAULT_ROUNDS, teams: o.teams, teamMap: o.teamMap, avoid: o.avoid, drinking: o.drinking, seed: setup.seed, now });
      }
      if (npatIsDig(setup)) {
        const picked = npatPicked(poolsOf(setup));
        const categories = digCountOk(picked.length) && lettersAvailable(picked, false).length ? picked : NPAT_DIG_IDS;
        return DIG.init({ players: setup.players, categories, teams: o.teams, teamMap: o.teamMap, avoid: o.avoid, drinking: o.drinking, seed: setup.seed, now });
      }
      const categories = npatCategories(poolsOf(setup), !!o.npatHard);
      const seconds = o.npatSeconds === 45 || o.npatSeconds === 90 ? o.npatSeconds : 60;
      const rounds = Math.max(1, Math.min(8, Math.floor(Number.isFinite(o.npatRounds) ? o.npatRounds! : 3)));
      return NP.init({ players: setup.players, categories, rounds, roundSeconds: seconds, hard: o.npatHard ?? false, stopEarly: o.npatStop ?? false, teams: o.teams, teamMap: o.teamMap, avoid: o.avoid, drinking: o.drinking, seed: setup.seed, now });
    }
    default:
      return rolling(setup)
        ? { kind: "spin", spin: spin.init(snakeConfig(setup), pool, o.options, o.rerolls, setup.seed, o.spinOn) }
        : { kind: "snake", draft: initSnake(snakeConfig(setup), pool) };
  }
}

const NPAT_MAX_CATEGORIES = 6;

/** NPAT's categories as picked: set ids and `cat:<id>` picks merged in order, de-duplicated; unknown ids dropped. */
export function npatPicked(pools: string[]): string[] {
  const merged: string[] = [];
  for (const id of pools) {
    const cats = id.startsWith("cat:") ? (categoryOf(id.slice(4)) ? [id.slice(4)] : []) : setOf(id)?.categories ?? [];
    for (const c of cats) if (!merged.includes(c)) merged.push(c);
  }
  return merged;
}

/**
 * Does this NPAT game play on the dig's engine (one category, or in question style one question, at a time) or fill a
 * sheet? The lobby always says. A setup that doesn't (an older client or saved room) plays the sheet, as it did before
 * the dig existed.
 */
export const npatIsDig = (setup: Pick<GameSetup, "format" | "opts">): boolean => setup.format === "npat" && (setup.opts.npatStyle === "dig" || setup.opts.npatStyle === "question");

/** Question style: one open question a round, each with its own letter. Set up by npatQuestion, then played as a dig. */
export const npatIsQuestion = (setup: Pick<GameSetup, "format" | "opts">): boolean => setup.format === "npat" && setup.opts.npatStyle === "question";

/** The categories a Name Place Animal Thing game plays: set ids and `cat:<id>` picks merged in order, de-duplicated, capped
 * at 6. Unknown ids are ignored; nothing valid, or no letter that suits the mix, falls back to the Classic set. */
function npatCategories(pools: string[], hard: boolean): string[] {
  const classic = setOf("classic")?.categories ?? NPAT_SETS[0]!.categories;
  const picked = npatPicked(pools).slice(0, NPAT_MAX_CATEGORIES);
  return picked.length && lettersAvailable(picked, hard).length ? picked : classic;
}

export function isDone(setup: GameSetup, s: GameState): boolean {
  if (vetoOf(s)?.open) return false; // the last pick can still be vetoed
  switch (setup.format) {
    case "snake":
    case "spin": {
      const r = s as SnakeRun;
      return (r.kind === "spin" ? r.spin.draft : r.draft).done;
    }
    default:
      return (s as { done: boolean }).done;
  }
}

/** Who must act next in a strictly turn-based format (null = anyone / simultaneous). */
export function currentTurn(setup: GameSetup, s: GameState): string | null {
  if (isDone(setup, s)) return null;
  if (vetoOf(s)?.open && VETO_WAITS.has(setup.format)) return null; // waiting on vetoes
  switch (setup.format) {
    case "snake":
    case "spin": {
      const r = s as SnakeRun;
      return snakeTurn(r.kind === "spin" ? r.spin.draft : r.draft);
    }
    case "loadout":
      return L.turnPlayer(s as L.LoadoutState);
    case "blind":
      return B.turnPlayer(s as B.BlindState);
    case "keep":
      return K.turnPlayer(s as K.KeepState);
    case "feud":
      return FD.turnPlayer(s as FD.FeudState);
    case "jeopardy":
      return J.turnPlayer(s as J.JeopardyState);
    case "imposter":
      return IM.turnPlayer(s as IM.ImposterState);
    case "insync": {
      const x = s as IS.InSyncState;
      return x.phase === "clue" ? IS.giver(x) : null;
    }
    case "sayless":
      return SL.currentDescriber(s as SL.SLState) || null;
    default:
      return null;
  }
}

const itemsById = (setup: GameSetup) => {
  const m = new Map(poolFor(setup).map((i) => [i.id, i]));
  return (id: string) => m.get(id);
};

/** Apply one action. Returns the same reference if the action was invalid or not allowed. */
export function applyAction(setup: GameSetup, s: GameState, a: Action, now: number): GameState {
  if (!vetoOf(s)) return applyBase(setup, s, a, now);
  if (a.type !== "tick" && "by" in a && !setup.players.includes(a.by)) return s;
  if (a.type === "veto") return veto(setup.format, s, a.by, now) as GameState;
  const open = closeExpired(s, now) as GameState;
  if (vetoOf(open)?.open && VETO_WAITS.has(setup.format) && a.type !== "tick") return open; // no picks while vetoes are open
  let base = applyBase(setup, open, a, now);
  const inner = (x: GameState) => (x as { draft?: unknown; spin?: unknown }).draft ?? (x as { spin?: unknown }).spin;
  if ((setup.format === "snake" || setup.format === "spin") && inner(base) === inner(open)) base = open; // nothing happened
  // Snake and Spin rebuild their wrapper object, so carry the veto state across.
  const next = base !== open && !vetoOf(base) ? ({ ...base, veto: vetoOf(open) } as unknown as GameState) : base;
  const pk = next === open ? null : newPick(setup.format, open, next);
  return pk ? (afterPick(setup.format, next, pk, now) as GameState) : next;
}

function applyBase(setup: GameSetup, s: GameState, a: Action, now: number): GameState {
  if (a.type !== "tick" && "by" in a && !setup.players.includes(a.by)) return s;
  const turn = currentTurn(setup, s);
  const mine = (a: Action) => !("by" in a) || turn == null || turn === a.by;
  const weights = setup.mission.weights;

  switch (setup.format) {
    case "snake":
    case "spin": {
      const r = s as SnakeRun;
      if (!mine(a)) return s;
      if (a.type === "pick") return r.kind === "spin" ? { kind: "spin", spin: spin.pick(r.spin, (a.itemId ?? ""), a.role) } : { kind: "snake", draft: snakePick(r.draft, (a.itemId ?? ""), a.role) };
      if (a.type === "reroll") return r.kind === "spin" ? { kind: "spin", spin: spin.reroll(r.spin, setup.opts.respinKeep && Array.isArray(a.keep) ? (a.keep.filter((k) => typeof k === "string") as SpinKey[]) : []) } : r;
      if (a.type === "auto") return r.kind === "spin" ? { kind: "spin", spin: spin.auto(r.spin, weights) } : { kind: "snake", draft: autoPick(r.draft, weights) };
      return s;
    }
    case "auction": {
      const x = s as A.AuctionState;
      if (a.type === "bid") return A.placeBid(a.seed != null ? { ...x, seed: a.seed } : x, a.by, a.amount, now);
      if (a.type === "pass") return A.pass(x, a.by, now);
      if (a.type === "nominate") return A.nominate(x, a.by, a.itemId, now);
      if (a.type === "tick") return A.settle(x, now);
      return s;
    }
    case "loadout": {
      const x = s as L.LoadoutState;
      if (!mine(a)) return s;
      if (a.type === "buy") return L.pick(a.seed != null && x.roll ? { ...x, roll: { ...x.roll, seed: a.seed, offers: {} } } : x, a.slotId, a.itemId);
      if (a.type === "rollFor") return L.rollFor(x, a.slotId);
      if (a.type === "rerollSlot") return L.rerollSlot(x, a.slotId);
      if (a.type === "auto") return L.autoPick(x);
      return s;
    }
    case "position": {
      const x = s as P.PositionState;
      if (a.type === "assign") return P.assign(x, a.by, a.roleId, a.itemId);
      if (a.type === "unassign") return P.unassign(x, a.by, a.roleId);
      if (a.type === "reroll") return P.reroll(x, a.by);
      if (a.type === "autoAssign") return P.autoAssign(x, a.by, itemsById(setup));
      if (a.type === "rollFor") return P.rollRole(x, a.by, a.slotId);
      if (a.type === "rerollSlot") return P.rerollRole(x, a.by, a.slotId);
      if (a.type === "lock") return P.lock(x, a.by);
      return s;
    }
    case "blind": {
      const x = s as B.BlindState;
      if (!mine(a)) return s;
      if (a.type === "place") return a.seed != null ? { ...B.place(x, a.rank), seed: a.seed } : B.place(x, a.rank);
      return s;
    }
    case "keep": {
      if (!mine(a) || a.type !== "answer") return s;
      const x = s as K.KeepState;
      return K.decide(a.seed != null ? { ...x, seed: a.seed } : x, a.choice === "keep");
    }
    case "feud": {
      if (!mine(a) || a.type !== "answer") return s;
      const x = s as FD.FeudState;
      return FD.choose(a.seed != null ? { ...x, seed: a.seed } : x, a.by, String(a.choice));
    }
    case "jeopardy": {
      if (!mine(a)) return s;
      const x = s as J.JeopardyState;
      if (a.type === "choose") return J.choose(x, a.by, a.cell);
      if (a.type === "answer") return J.answer(a.seed != null ? { ...x, seed: a.seed } : x, a.by, String(a.choice));
      return s;
    }
    case "imposter": {
      const x = s as IM.ImposterState;
      if (a.type === "clue") return IM.clue(x, a.by, a.text, now);
      if (a.type === "accuse") return IM.accuse(x, a.by, String(a.target ?? ""), now);
      if (a.type === "guess") return IM.guess(x, a.by, String(a.name ?? ""), now);
      if (a.type === "answer") return IM.answer(x, a.by, a.text, now);
      if (a.type === "next") return IM.ready(x, a.by, now);
      if (a.type === "skipTalk") return IM.skipTalk(x, now);
      if (a.type === "tick") return IM.tick(x, now);
      return s;
    }
    case "vote": {
      const x = s as V.VoteState;
      if (a.type === "vote") return V.vote(x, a.by, String(a.side), now);
      if (a.type === "guessVote") return V.guessVote(x, a.by, String(a.target ?? ""), String(a.side), now);
      if (a.type === "next") return V.nextCard(x, now);
      if (a.type === "tick") return V.tick(x, now);
      return s;
    }
    case "insync": {
      const x = s as IS.InSyncState;
      if (a.type === "clue") return IS.clue(x, a.by, a.text, now);
      if (a.type === "move") return IS.move(x, a.by, a.pos, now);
      if (a.type === "lock") return IS.lock(x, a.by, now);
      if (a.type === "next") return IS.next(x, now);
      if (a.type === "tick") return IS.tick(x, now);
      return s;
    }
    case "partytrivia": {
      const x = s as PT.PTState;
      if (a.type === "answer") return PT.answer(x, a.by, a.choice as string, now);
      if (a.type === "buzz") return PT.buzz(x, a.by, now);
      if (a.type === "next") return PT.next(x, now);
      if (a.type === "tick") return PT.tick(x, now);
      return s;
    }
    case "vowelplay":
    case "vowelparty": {
      const x = s as VP.VPState;
      if (a.type === "guess") return VP.guess(x, a.by, a.text as string, now);
      if (a.type === "buzz") return VP.buzz(x, a.by, now);
      if (a.type === "spoke") return VP.spoke(x, a.by, now);
      if (a.type === "mark") return VP.mark(x, a.by, a.verdict, now);
      if (a.type === "giveUp") return VP.giveUp(x, a.by, now);
      if (a.type === "tick") return VP.tick(x, now);
      return s;
    }
    case "pecking": {
      const x = s as PK.PeckState;
      if (a.type === "answer") return PK.guessRank(x, a.by, a.rank, now);
      if (a.type === "pick") return PK.pickName(x, a.by, a.name, now);
      if (a.type === "next") return PK.next(x, now);
      if (a.type === "tick") return PK.tick(x, now);
      return s;
    }
    case "npat": {
      if (npatIsDig(setup)) {
        const d = s as DIG.DigState;
        if (a.type === "answer") return DIG.answer(d, a.by, a.text, now);
        if (a.type === "lock") return DIG.lock(d, a.by, now);
        if (a.type === "next") return DIG.next(d, now);
        if (a.type === "tick") return DIG.tick(d, now);
        return s;
      }
      const x = s as NP.NPState;
      if (a.type === "answer") return NP.answer(x, a.by, a.cat as number, a.text, now);
      if (a.type === "finish") return NP.finish(x, a.by, now);
      if (a.type === "vote") return NP.vote(x, a.by, a.ok as boolean, now);
      if (a.type === "next") return NP.next(x, now);
      if (a.type === "tick") return NP.tick(x, now);
      return s;
    }
    case "dodge": {
      const x = s as DG.DodgeState;
      if (a.type === "answer") return DG.answer(x, a.by, a.text, now);
      if (a.type === "lock") return DG.lock(x, a.by, now);
      if (a.type === "next") return DG.next(x, now);
      if (a.type === "tick") return DG.tick(x, now);
      return s;
    }
    case "degrees": {
      const x = s as DGR.DegreesState;
      if (a.type === "finish") return DGR.finish(x, a.by, a.chain, now);
      if (a.type === "lock") return DGR.lock(x, a.by, now);
      if (a.type === "next") return DGR.next(x, now);
      if (a.type === "tick") return DGR.tick(x, now);
      return s;
    }
    case "tallorder": {
      const x = s as TO.TallState;
      if (a.type === "hide") return TO.hide(x, a.by, a.cells);
      if (a.type === "lock") return TO.lock(x, a.by, now);
      if (a.type === "guess") return TO.guess(x, a.by, a.text, now);
      if (a.type === "next") return TO.next(x, now);
      if (a.type === "tick") return TO.tick(x, now);
      return s;
    }
    case "punchline": {
      const x = s as PL.PunchState;
      if (a.type === "answer") return PL.write(x, a.by, a.text);
      if (a.type === "choose") return PL.pickAnswer(x, a.by, a.cell);
      if (a.type === "accuse") return PL.name(x, a.by, String(a.target ?? ""));
      if (a.type === "strike") return PL.strike(x, a.cell);
      if (a.type === "next") return PL.next(x, now);
      if (a.type === "tick") return PL.tick(x, now);
      return s;
    }
    case "bluff": {
      const x = s as SB.BluffState;
      if (a.type === "answer") return SB.write(x, a.by, a.text);
      // One tap, two meanings: during the pick it picks the truth, during the reveal it laughs at a lie.
      if (a.type === "choose") return x.phase === "reveal" ? SB.laugh(x, a.by, a.cell) : SB.pick(x, a.by, a.cell);
      if (a.type === "strike") return SB.strike(x, a.by, a.cell);
      if (a.type === "next") return SB.next(x, now);
      if (a.type === "tick") return SB.tick(x, now);
      return s;
    }
    case "turncoat": {
      const x = s as TC.TurncoatState;
      if (a.type === "vote") return x.phase === "pick" ? TC.pick(x, a.by, a.side) : x;
      if (a.type === "accuse") return TC.vote(x, a.by, String(a.target ?? ""));
      if (a.type === "spoke") return TC.spoke(x, a.by, now);
      if (a.type === "skipTalk") return TC.skipTalk(x, now);
      if (a.type === "next") return TC.next(x, now);
      if (a.type === "tick") return TC.tick(x, now);
      return s;
    }
    case "mindlink": {
      const x = s as ML.MLState;
      if (a.type === "answer") return ML.answer(x, a.by, a.text, now);
      if (a.type === "lock") return ML.lock(x, a.by, now);
      if (a.type === "vote") return ML.vote(x, a.by, a.picks, now);
      if (a.type === "next") return ML.next(x, now);
      if (a.type === "tick") return ML.tick(x, now);
      return s;
    }
    case "toprung": {
      const x = s as TR.TRState;
      if (a.type === "answer") return TR.answer(x, a.by, a.choice, now);
      if (a.type === "walk") return TR.walk(x, a.by, now);
      if (a.type === "lifeline") return TR.lifeline(x, a.by, a.kind, now);
      if (a.type === "next") return TR.next(x, now);
      if (a.type === "tick") return TR.tick(x, now);
      return s;
    }
    case "sayless": {
      const x = s as SL.SLState;
      if (a.type === "clue") return SL.clue(x, a.by, a.text, now);
      if (a.type === "guess") return SL.guess(x, a.by, a.text, now);
      if (a.type === "pass") return SL.pass(x, a.by, now);
      if (a.type === "buzz") return SL.buzz(x, a.by, now);
      if (a.type === "spoke") return SL.spoke(x, a.by, now);
      if (a.type === "mark") return SL.mark(x, a.by, a.verdict, now);
      if (a.type === "next") return SL.next(x, now);
      if (a.type === "tick") return SL.tick(x, now);
      return s;
    }
    case "mafia": {
      const x = s as MF.MafiaState;
      if (a.type === "nightAct") return MF.nightAct(x, a.by, a.target, now);
      if (a.type === "dayVote") return MF.dayVote(x, a.by, a.target, now);
      if (a.type === "skipTalk") return MF.skipTalk(x, a.by, now);
      if (a.type === "tick") return MF.tick(x, now);
      return s;
    }
  }
  return s;
}

/**
 * Spelling help: the answer a typed guess nearly matched, when the engine will refuse it as a near miss (at no cost) and
 * note that this player has had their suggestion. Ask before applyAction. null for everything else.
 */
export function suggestion(setup: GameSetup, s: GameState, a: Action, now: number): string | null {
  if (!("by" in a) || !setup.players.includes(a.by)) return null;
  switch (setup.format) {
    case "feud":
      return a.type === "answer" ? FD.nearMiss(s as FD.FeudState, a.by, String(a.choice)) : null;
    case "vowelplay":
    case "vowelparty":
      return a.type === "guess" ? VP.nearMiss(s as VP.VPState, a.by, a.text as string, now) : null;
    case "pecking":
      return a.type === "pick" ? PK.nearMiss(s as PK.PeckState, a.by, a.name, now) : null;
    case "sayless":
      return a.type === "guess" ? SL.nearMiss(s as SL.SLState, a.by, a.text, now) : null;
    default:
      return null;
  }
}

/** The move an AI (or a bot standing in for a player who left) makes right now. null = nothing to do. */
export function autoAction(setup: GameSetup, s: GameState): Action | null {
  const by = currentTurn(setup, s);
  if (!by) return null;
  switch (setup.format) {
    case "keep": {
      const r = K.aiDecide(s as K.KeepState);
      return { type: "answer", by, choice: r.keep ? "keep" : "delete", seed: r.seed };
    }
    case "feud": {
      const r = FD.aiChoose(s as FD.FeudState);
      return { type: "answer", by, choice: r.choice, seed: r.seed };
    }
    case "jeopardy": {
      const j = s as J.JeopardyState;
      if (j.active == null) return { type: "choose", by, cell: J.aiChoose(j) };
      const r = J.aiAnswer(j);
      return { type: "answer", by, choice: r.choice, seed: r.seed };
    }
    default:
      return null;
  }
}

/** Formats where every turn is a quick decision, so a stalled player is auto-played after a short wait. */
export const QUICK_FORMATS = new Set<string>(["blind", "keep", "feud", "jeopardy"]);

/** What the server should do when a turn timer runs out (null = nothing). */
export function timeoutAction(setup: GameSetup, s: GameState): Action | null {
  const who = currentTurn(setup, s);
  if (who && (setup.format === "snake" || setup.format === "spin" || setup.format === "loadout")) return { type: "auto", by: who };
  return null;
}

/** Judge-ready teams (plus optional extra info to show under the verdict). */
export function buildTeams(setup: GameSetup, s: GameState): { teams: JudgeTeamInput[]; extra: Extra } {
  const base = buildTeamsBase(setup, s);
  if (!setup.opts.battle || base.teams.length < 2 || !["snake", "spin", "auction", "position"].includes(setup.format)) return base;
  return { ...base, teams: battle(base.teams, setup.mission.weights).teams };
}

function buildTeamsBase(setup: GameSetup, s: GameState): { teams: JudgeTeamInput[]; extra: Extra } {
  const get = itemsById(setup);
  const mission = setup.mission;
  switch (setup.format) {
    case "auction": {
      const a = s as A.AuctionState;
      return {
        extra: null,
        teams: setup.players.map((player) => {
          const roster = a.rosters[player]!;
          const items = roster.map((r) => get(r.itemId)!).filter(Boolean);
          return { player, baseline: scoreTeam(items, mission).total, notes: `Spent $${A.spent(a, player)} of $${a.budget}`, items: roster.map((r) => toJudgeItem(get(r.itemId)!, { price: r.price })) };
        }),
      };
    }
    case "loadout": {
      const l = s as L.LoadoutState;
      const m = setup.loadout!;
      return {
        extra: null,
        teams: l.players.map((p) => {
          const filled = m.slots.map((sl) => ({ slot: sl, item: L.itemFor(l, p, sl.id)! })).filter((x) => x.item);
          const sc = L.scoreLoadout(m, filled);
          return { player: p, baseline: sc.total, notes: `Covered ${sc.covered.length}/${m.boss.weaknesses.length} of ${m.boss.name}'s weaknesses (${sc.covered.join(", ") || "none"}). Spent $${l.spent[p]} of $${m.budget}.`, items: filled.map(({ slot, item }) => toJudgeItem(item, { role: slot.label, price: L.priceOf(item, slot.priceStat) })) };
        }),
      };
    }
    case "position": {
      const p = s as P.PositionState;
      return {
        extra: null,
        teams: p.players.map((player) => {
          const assigned = Object.fromEntries(p.roles.map((r) => [r.id, get(p.assign[player]![r.id]!)]));
          const sc = P.scorePosition(p.roles, assigned);
          // Role fit decides most of it; the mission still shapes the result (65/35 blend).
          const picked = p.roles.map((r) => assigned[r.id]).filter(Boolean) as Item[];
          const fit = picked.length ? scoreTeam(picked, mission).total : 0;
          const baseline = Math.round((sc.total * 0.65 + fit * 0.35) * 10) / 10;
          return { player, baseline, notes: `Mission fit ${Math.round(fit)}. Role fit: ` + p.roles.map((r) => `${r.label} ${sc.perRole[r.id]}`).join(", "), items: p.roles.filter((r) => assigned[r.id]).map((r) => toJudgeItem(assigned[r.id]!, { role: r.label })) };
        }),
      };
    }
    case "blind": {
      const b = s as B.BlindState;
      const truth = B.trueOrder(b.queue.map((id) => get(id)!), b.weights);
      return {
        extra: { kind: "order", title: "The true order", names: truth.map((id) => get(id)?.name ?? id) },
        teams: b.players.map((player) => {
          const order = b.ranks[player]!;
          const acc = B.accuracy(order, truth);
          const misses = order
            .map((id, i) => ({ name: get(id!)?.name ?? "?", placed: i + 1, actual: truth.indexOf(id!) + 1 }))
            .filter((m) => m.actual > 0)
            .sort((a, b) => Math.abs(b.placed - b.actual) - Math.abs(a.placed - a.actual))
            .slice(0, 2)
            .filter((m) => m.placed !== m.actual);
          const missText = misses.length ? ` Biggest misses: ${misses.map((m) => `${m.name} (placed #${m.placed}, really #${m.actual})`).join("; ")}.` : " A perfect ranking.";
          return { player, baseline: acc, notes: `Ranking accuracy ${acc}%.${missText}`, items: order.map((id, i) => toJudgeItem(get(id!)!, { role: `Rank ${i + 1}` })) };
        }),
      };
    }
    case "keep": {
      const k = s as K.KeepState;
      return {
        extra: null,
        teams: k.players.map((player) => {
          const items = k.keeps[player]!.map((id) => get(id)!).filter(Boolean);
          return { player, baseline: scoreTeam(items, mission).total, notes: `Kept ${items.length}, deleted ${k.deleted[player]!.length}.`, items: items.map((i) => toJudgeItem(i)) };
        }),
      };
    }
    case "feud": {
      const f = s as FD.FeudState;
      return {
        extra: null,
        teams: f.players.map((player) => {
          const found = f.rounds.flatMap((r) => Object.entries(r.found).filter(([, by]) => by === player).map(([answer]) => ({ answer, role: `#${r.board.indexOf(answer) + 1}: ${r.q}` })));
          const pts = f.points[player]!;
          const strikes = f.rounds.reduce((n, r) => n + r.wrong.length, 0);
          return { player, baseline: Math.round(Math.min(100, 30 + (70 * pts) / (f.rounds.length * 75)) * 10) / 10, notes: `Scored ${pts} points naming ${found.length} survey answers. Table strikes: ${strikes}.`, items: found.map((x) => toJudgeItem(triviaItem(x.answer, "Survey"), { role: x.role })) };
        }),
      };
    }
    case "imposter":
    case "partytrivia":
    case "mafia":
    case "vowelplay":
    case "vowelparty":
    case "pecking":
    case "sayless":
    case "npat":
    case "dodge":
    case "toprung":
    case "mindlink":
    case "degrees":
    case "turncoat":
    case "tallorder":
    case "punchline":
    case "bluff":
    case "vote": {
      const pts = (s as { points: Record<string, number> }).points;
      return { extra: null, teams: setup.players.map((player) => ({ player, baseline: pts[player] ?? 0, items: [] })) };
    }
    case "insync": {
      // Co-operative: the group score is everyone's score.
      const score = (s as IS.InSyncState).score;
      return { extra: null, teams: setup.players.map((player) => ({ player, baseline: score, items: [] })) };
    }
    case "jeopardy": {
      const j = s as J.JeopardyState;
      return {
        extra: null,
        teams: j.players.map((player) => {
          const tried = j.tried[player]!;
          const acc = tried ? j.right[player]!.length / tried : 0;
          const share = Math.max(0, Math.min(1, j.points[player]! / 1200));
          return { player, baseline: Math.round((35 + 65 * (0.5 * acc + 0.5 * share)) * 10) / 10, notes: `Scored $${j.points[player]} (${j.right[player]!.length} of ${tried} clues right).`, items: j.right[player]!.map((r) => toJudgeItem(triviaItem(r.answer, r.cat), { role: r.q })) };
        }),
      };
    }
    default: {
      const r = s as SnakeRun;
      const d = r.kind === "spin" ? r.spin.draft : r.draft;
      return {
        extra: null,
        teams: d.config.players.map((player) => {
          const picks = d.picks.filter((p) => p.player === player);
          const items = picks.map((p) => get(p.itemId)!).filter(Boolean);
          return { player, baseline: scoreTeam(items, mission).total, items: picks.map((p) => toJudgeItem(get(p.itemId)!, { role: p.role })) };
        }),
      };
    }
  }
}

/** For the UI: which character an auto-pick would take right now (so AI choices can be shown before they land). */
export function previewAuto(setup: GameSetup, s: GameState): { itemId: string; role?: string } | null {
  if (setup.format !== "snake" && setup.format !== "spin") return null;
  const next = applyAction(setup, s, { type: "auto", by: currentTurn(setup, s) ?? "" }, 0) as SnakeRun;
  const draft = next.kind === "spin" ? next.spin.draft : next.draft;
  const prev = s as SnakeRun;
  const before = (prev.kind === "spin" ? prev.spin.draft : prev.draft).picks.length;
  const last = draft.picks[before];
  return last ? { itemId: last.itemId, role: last.role } : null;
}
