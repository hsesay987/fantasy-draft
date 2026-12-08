import { describe, it, expect } from "vitest";
import { pointsAt, soloPoll, toPercents } from "../toprung/ladder";
import type { TriviaCategory } from "../trivia/types";
import {
  ANSWER_MS, POLL_MIN, REVEAL_MS, answer, init, lifeline, next, ranked, redactFor, seenKeys, settle, tick, walk,
  type TRState,
} from "./toprung";

/** `n` categories of 4 clues each; every question and option text is distinct. */
const bank = (n: number): TriviaCategory[] =>
  Array.from({ length: n }, (_, c) => ({
    name: `Cat ${c}`,
    clues: Array.from({ length: 4 }, (_, t) => ({
      q: `Question c${c} t${t}?`,
      right: `Right c${c} t${t}`,
      wrong: [1, 2, 3].map((w) => `Wrong${w} c${c} t${t}`),
    })),
  }));

const T0 = 1_000_000;
const PLAYERS = ["Ann", "Bob", "Cy"];
const make = (players = PLAYERS, n = 8): TRState => init({ players, topic: "general", categories: bank(n), seed: 42, now: T0 });

/** The question `p` is answering now (the spare if they swapped). */
const qOf = (s: TRState, p: string) => (s.climbers[p]!.swapped ? s.spares[s.rung - 1]! : s.questions[s.rung - 1]!);
const right = (s: TRState, p: string) => qOf(s, p).answer;
const wrong = (s: TRState, p: string) => qOf(s, p).options.find((o) => o !== qOf(s, p).answer)!;

/** Everyone still climbing answers right, then the reveal is moved on. */
function clearRung(s: TRState, now = T0): TRState {
  for (const p of s.players) if (s.climbers[p]!.status === "climbing") s = answer(s, p, right(s, p), now);
  expect(s.phase).toBe("reveal");
  return next(s, now);
}

describe("toprung room engine", () => {
  it("init deals 12 questions and 12 spares from distinct texts", () => {
    const s = make();
    expect(s.questions).toHaveLength(12);
    expect(s.spares).toHaveLength(12);
    expect(s.spares.every(Boolean)).toBe(true);
    const texts = [...s.questions, ...(s.spares as { q: string }[])].map((q) => q.q);
    expect(new Set(texts).size).toBe(24);
    for (const q of s.questions) expect(new Set(q.options).size).toBe(4);
    // Rung 1 is drawn from tier 0 (t0 clues); its spare too.
    expect(s.questions[0]!.q).toMatch(/t0\?$/);
    expect(s.spares[0]!.q).toMatch(/t0\?$/);
    expect(s.questions[11]!.q).toMatch(/t3\?$/);
    expect(s.rung).toBe(1);
    expect(s.phase).toBe("ask");
    expect(s.done).toBe(false);
    expect(s.points).toEqual({ Ann: 0, Bob: 0, Cy: 0 });
  });

  it("init with 4 categories deals 12 questions and no spares", () => {
    const s = make(PLAYERS, 4);
    expect(s.questions).toHaveLength(12);
    expect(s.spares).toHaveLength(12);
    expect(s.spares.every((q) => q === null)).toBe(true);
  });

  it("init skips avoided questions while the bank has enough others", () => {
    const first = make(PLAYERS, 12);
    const avoid = first.questions.map((q) => `tr:${q.q}`);
    const s = init({ players: PLAYERS, topic: "general", categories: bank(12), seed: 42, now: T0, avoid });
    expect(s.questions).toHaveLength(12);
    for (const q of s.questions) expect(avoid).not.toContain(`tr:${q.q}`);
  });

  it("init ignores avoid for a tier it would empty, so a game always starts", () => {
    const avoid = bank(8).flatMap((c) => c.clues.map((cl) => `tr:${cl.q}`));
    const s = init({ players: PLAYERS, topic: "general", categories: bank(8), seed: 42, now: T0, avoid });
    expect(s.questions).toHaveLength(12);
    expect(s.done).toBe(false);
  });

  it("all right on rung 1 gives rung 2, 100 points each, and stays in reveal until next", () => {
    let s = make();
    for (const p of PLAYERS) s = answer(s, p, right(s, p), T0 + 1);
    expect(s.phase).toBe("reveal");
    expect(s.points).toEqual({ Ann: 100, Bob: 100, Cy: 100 });
    expect(s.rung).toBe(1);
    expect(s.history).toHaveLength(1);
    expect(s.history[0]!.fell).toEqual([]);
    expect(tick(s, T0 + 1 + REVEAL_MS - 1)).toBe(s);
    s = next(s, T0 + 2);
    expect(s.rung).toBe(2);
    expect(s.phase).toBe("ask");
    expect(s.phaseAt).toBe(T0 + 2);
    for (const p of PLAYERS) expect(s.climbers[p]!.pick).toBeNull();
  });

  it("next does nothing while asking", () => {
    const s = make();
    expect(next(s, T0 + 5)).toBe(s);
  });

  it("Bob wrong on rung 5 after clearing 4 falls with 500; his later answer is ignored", () => {
    let s = make();
    for (let r = 1; r <= 4; r++) s = clearRung(s);
    expect(s.rung).toBe(5);
    s = answer(s, "Bob", wrong(s, "Bob"), T0);
    s = answer(s, "Ann", right(s, "Ann"), T0);
    s = answer(s, "Cy", right(s, "Cy"), T0);
    expect(s.phase).toBe("reveal");
    expect(s.climbers.Bob!.status).toBe("fell");
    expect(s.points.Bob).toBe(500);
    expect(s.history[4]!.fell).toEqual(["Bob"]);
    s = next(s, T0);
    expect(s.rung).toBe(6);
    expect(answer(s, "Bob", right(s, "Ann"), T0)).toBe(s);
    // Bob no longer counts toward "everyone has picked".
    s = answer(s, "Ann", right(s, "Ann"), T0);
    s = answer(s, "Cy", right(s, "Cy"), T0);
    expect(s.phase).toBe("reveal");
  });

  it("Ann walks on rung 3 and banks 200", () => {
    let s = make();
    s = clearRung(clearRung(s));
    expect(s.rung).toBe(3);
    s = walk(s, "Ann", T0);
    expect(s.climbers.Ann!.status).toBe("walked");
    expect(s.points.Ann).toBe(pointsAt(2));
    expect(s.points.Ann).toBe(200);
    // Walking again, or after a pick, is refused.
    expect(walk(s, "Ann", T0)).toBe(s);
    s = answer(s, "Bob", right(s, "Bob"), T0);
    expect(walk(s, "Bob", T0)).toBe(s);
    // Cy walking leaves only Bob, who has picked: the phase closes.
    s = walk(s, "Cy", T0);
    expect(s.phase).toBe("reveal");
    expect(s.history[2]!.walked.sort()).toEqual(["Ann", "Cy"]);
    expect(s.points.Bob).toBe(300);
  });

  it("the timer closes the question: an unanswered Cy falls, and a late answer changes nothing", () => {
    let s = make();
    s = answer(s, "Ann", right(s, "Ann"), T0 + 10);
    s = answer(s, "Bob", right(s, "Bob"), T0 + 10);
    expect(tick(s, T0 + ANSWER_MS - 1)).toBe(s);
    s = tick(s, T0 + ANSWER_MS);
    expect(s.phase).toBe("reveal");
    expect(s.climbers.Cy!.status).toBe("fell");
    expect(s.points.Cy).toBe(0);
    expect(s.history[0]!.picks).toEqual({ Ann: right(s, "Ann"), Bob: right(s, "Bob"), Cy: null });
    expect(answer(s, "Cy", s.questions[0]!.answer, T0 + ANSWER_MS + 1)).toBe(s);
    // The reveal moves on by the clock too.
    const moved = tick(s, T0 + ANSWER_MS + REVEAL_MS);
    expect(moved.rung).toBe(2);
    expect(moved.phase).toBe("ask");
  });

  it("an answer at or after the deadline is refused even before tick", () => {
    const s = make();
    expect(answer(s, "Cy", right(s, "Cy"), T0 + ANSWER_MS)).toBe(s);
  });

  it("a climber right on all 12 rungs ends top with 10000, done after the last reveal", () => {
    let s = make();
    s = walk(s, "Bob", T0);
    s = walk(s, "Cy", T0);
    for (let r = 1; r <= 11; r++) s = clearRung(s);
    expect(s.rung).toBe(12);
    s = answer(s, "Ann", right(s, "Ann"), T0);
    expect(s.phase).toBe("reveal");
    expect(s.climbers.Ann!.status).toBe("top");
    expect(s.points.Ann).toBe(10000);
    expect(s.done).toBe(false);
    s = next(s, T0);
    expect(s.done).toBe(true);
    expect(s.rung).toBe(12);
    expect(next(s, T0)).toBe(s);
    expect(tick(s, T0 + 10 * REVEAL_MS)).toBe(s);
  });

  it("everyone falling ends the climb after the reveal", () => {
    let s = make();
    for (const p of PLAYERS) s = answer(s, p, wrong(s, p), T0);
    s = next(s, T0);
    expect(s.done).toBe(true);
  });

  it("redactFor while asking sends no answer, no later question, no spare and no one else's pick", () => {
    let s = make();
    s = answer(s, "Ann", right(s, "Ann"), T0);
    const q = s.questions[0]!;
    for (const me of ["Bob", null]) {
      const v = redactFor(s, me);
      const json = JSON.stringify(v);
      expect(v.question).toEqual({ ...q, answer: "" });
      expect(json).not.toContain(`"answer":"${q.answer}"`);
      expect(json).not.toContain(s.questions[1]!.q);
      for (const sp of s.spares) {
        expect(json).not.toContain(sp!.q);
        expect(json).not.toContain(sp!.answer);
      }
      expect(json).not.toContain('"questions"');
      expect(json).not.toContain('"spares"');
      expect(v.climbers.Ann!.pick).toBeNull();
      expect(v.total).toBe(12);
      expect(v.answeredCount).toBe(1);
    }
    expect(redactFor(s, "Ann").climbers.Ann!.pick).toBe(q.answer);
  });

  it("redactFor says whether this rung has a spare, never what it is", () => {
    expect(redactFor(make(), "Ann").swapReady).toBe(true);
    expect(redactFor(make(PLAYERS, 4), "Ann").swapReady).toBe(false);
    expect(redactFor(make(), null).swapReady).toBe(true);
  });

  it("redactFor never sends the seed, which with the bank would rebuild every later question", () => {
    const s = make();
    expect(s.seed).not.toBe(0);
    expect(redactFor(s, "Ann").seed).toBe(0);
  });

  it("redactFor while asking gives a swapper their spare, hides their lifeline marks from others", () => {
    let s = make();
    s = lifeline(s, "Bob", "swap", T0);
    s = lifeline(s, "Bob", "cut", T0);
    const spare = s.spares[0]!;
    const bob = redactFor(s, "Bob");
    expect(bob.question).toEqual({ ...spare, answer: "" });
    expect(bob.climbers.Bob!.hidden).toHaveLength(2);
    const ann = JSON.stringify(redactFor(s, "Ann"));
    for (const o of spare.options) expect(ann).not.toContain(o);
    expect(ann).not.toContain(spare.q);
  });

  it("redactFor in reveal sends the answers", () => {
    let s = make();
    s = lifeline(s, "Bob", "swap", T0);
    for (const p of PLAYERS) s = answer(s, p, right(s, p), T0);
    const v = redactFor(s, "Cy");
    expect(v.question).toEqual(s.questions[0]);
    expect(v.climbers.Ann!.pick).toBe(s.questions[0]!.answer);
    expect(redactFor(s, "Bob").question).toEqual(s.spares[0]);
    expect(s.history[0]!.spareAnswer).toBe(s.spares[0]!.answer);
    expect(s.history[0]!.answer).toBe(s.questions[0]!.answer);
  });

  it("crowd poll: a swapper gets a solo poll, others the room's real picks", () => {
    const five = ["Ann", "Bob", "Cy", "Dee", "Eve"];
    let s = make(five);
    s = lifeline(s, "Dee", "swap", T0);
    const shared = s.questions[0]!;
    const w = shared.options.find((o) => o !== shared.answer)!;
    s = answer(s, "Ann", shared.answer, T0);
    s = answer(s, "Bob", shared.answer, T0);
    s = answer(s, "Cy", w, T0);
    s = lifeline(s, "Dee", "poll", T0);
    const dee = s.climbers.Dee!.poll!;
    expect(Object.keys(dee).sort()).toEqual([...s.spares[0]!.options].sort());
    expect(Object.values(dee).reduce((a, b) => a + b, 0)).toBe(100);
    s = lifeline(s, "Eve", "poll", T0);
    const counts = shared.options.map((o) => [o, o === shared.answer ? 2 : o === w ? 1 : 0] as [string, number]);
    expect(s.climbers.Eve!.poll).toEqual(toPercents(counts));
    expect(POLL_MIN).toBe(3);
  });

  it("crowd poll with fewer than POLL_MIN picks is the solo poll, and is deterministic", () => {
    let s = make();
    s = answer(s, "Ann", right(s, "Ann"), T0);
    const a = lifeline(s, "Bob", "poll", T0);
    const b = lifeline(s, "Bob", "poll", T0);
    expect(a.climbers.Bob!.poll).toEqual(b.climbers.Bob!.poll);
    expect(Object.keys(a.climbers.Bob!.poll!).sort()).toEqual([...s.questions[0]!.options].sort());
    // It is the ladder's solo poll for this question, rung and no hidden options.
    const q = s.questions[0]!;
    const sums = Object.values(a.climbers.Bob!.poll!).reduce((x, y) => x + y, 0);
    expect(sums).toBe(100);
    expect(typeof soloPoll(q, 1, [], 0)[q.answer]).toBe("number");
  });

  it("crowd poll leaves out options its player has cut", () => {
    let s = make(["Ann", "Bob", "Cy", "Dee"]);
    s = lifeline(s, "Dee", "cut", T0);
    const hidden = s.climbers.Dee!.hidden;
    expect(hidden).toHaveLength(2);
    for (const p of ["Ann", "Bob", "Cy"]) s = answer(s, p, right(s, p), T0);
    s = lifeline(s, "Dee", "poll", T0);
    const poll = s.climbers.Dee!.poll!;
    for (const h of hidden) expect(poll).not.toHaveProperty(h);
    expect(poll[s.questions[0]!.answer]).toBe(100);
  });

  it("settle walks the players who left, and the last answer then closes the phase", () => {
    let s = make();
    s = clearRung(s);
    s = settle(s, ["Bob", "Cy"], T0);
    expect(s.climbers.Bob!.status).toBe("walked");
    expect(s.climbers.Cy!.status).toBe("walked");
    expect(s.points.Bob).toBe(100);
    expect(s.phase).toBe("ask");
    s = answer(s, "Ann", right(s, "Ann"), T0);
    expect(s.phase).toBe("reveal");
    expect(settle(s, ["Ann"], T0)).toBe(s);
  });

  it("settle after the deadline closes the rung first: an unanswered leaver falls to the ledge, not walks", () => {
    let s = make();
    for (let i = 0; i < 5; i++) s = clearRung(s);
    expect(s.rung).toBe(6);
    s = answer(s, "Ann", right(s, "Ann"), T0);
    s = answer(s, "Bob", right(s, "Bob"), T0);
    expect(s.phase).toBe("ask");
    s = settle(s, ["Cy"], T0 + ANSWER_MS);
    expect(s.climbers.Cy!.status).toBe("fell");
    expect(s.points.Cy).toBe(500); // the ledge at rung 4, not the 800 a walk would bank
    expect(s.phase).toBe("reveal");
  });

  it("each lifeline works once; swap is refused without a spare; a cut hides two wrong options", () => {
    let s = make();
    s = lifeline(s, "Ann", "cut", T0);
    const hidden = s.climbers.Ann!.hidden;
    expect(hidden).toHaveLength(2);
    expect(hidden).not.toContain(s.questions[0]!.answer);
    expect(lifeline(s, "Ann", "cut", T0)).toBe(s);
    s = lifeline(s, "Ann", "poll", T0);
    expect(lifeline(s, "Ann", "poll", T0)).toBe(s);
    s = lifeline(s, "Ann", "swap", T0);
    expect(s.climbers.Ann!.swapped).toBe(true);
    expect(s.climbers.Ann!.hidden).toEqual([]);
    expect(s.climbers.Ann!.poll).toBeNull();
    expect(lifeline(s, "Ann", "swap", T0)).toBe(s);
    expect(s.climbers.Ann!.used).toEqual(["cut", "poll", "swap"]);
    // A hidden option cannot be picked.
    s = lifeline(s, "Bob", "cut", T0);
    expect(answer(s, "Bob", s.climbers.Bob!.hidden[0], T0)).toBe(s);
    // After a pick, no lifeline.
    s = answer(s, "Cy", right(s, "Cy"), T0);
    expect(lifeline(s, "Cy", "cut", T0)).toBe(s);
    // Unknown kinds and players are refused.
    expect(lifeline(s, "Bob", "skip", T0)).toBe(s);
    expect(lifeline(s, "Zed", "cut", T0)).toBe(s);

    const bare = make(PLAYERS, 4);
    expect(lifeline(bare, "Ann", "swap", T0)).toBe(bare);
  });

  it("a swapper is scored on their spare", () => {
    let s = make();
    s = lifeline(s, "Ann", "swap", T0);
    s = answer(s, "Ann", s.questions[0]!.answer, T0); // not an option of the spare
    expect(s.climbers.Ann!.pick).toBeNull();
    s = answer(s, "Ann", s.spares[0]!.answer, T0);
    s = answer(s, "Bob", right(s, "Bob"), T0);
    s = answer(s, "Cy", right(s, "Cy"), T0);
    expect(s.points.Ann).toBe(100);
    expect(s.climbers.Ann!.status).toBe("climbing");
  });

  it("ranked gives tied players the same place", () => {
    let s = make();
    s = answer(s, "Ann", right(s, "Ann"), T0);
    s = answer(s, "Bob", right(s, "Bob"), T0);
    s = answer(s, "Cy", wrong(s, "Cy"), T0);
    expect(ranked(s)).toEqual([
      { name: "Ann", points: 100, place: 1, status: "climbing" },
      { name: "Bob", points: 100, place: 1, status: "climbing" },
      { name: "Cy", points: 0, place: 3, status: "fell" },
    ]);
  });

  it("seenKeys lists the rungs asked, and swapped-in spares", () => {
    let s = make();
    expect(seenKeys(s)).toEqual([`tr:${s.questions[0]!.q}`]);
    s = lifeline(s, "Ann", "swap", T0);
    s = clearRung(s);
    expect(seenKeys(s).sort()).toEqual([`tr:${s.questions[0]!.q}`, `tr:${s.spares[0]!.q}`, `tr:${s.questions[1]!.q}`].sort());
  });

  it("invalid actions return the same state", () => {
    const s = make();
    expect(answer(s, "Zed", right(s, "Ann"), T0)).toBe(s);
    expect(answer(s, "Ann", 3, T0)).toBe(s);
    expect(answer(s, "Ann", "not an option", T0)).toBe(s);
    expect(walk(s, "Zed", T0)).toBe(s);
    expect(tick(s, T0 + 1)).toBe(s);
    const a = answer(s, "Ann", right(s, "Ann"), T0);
    expect(answer(a, "Ann", right(s, "Ann"), T0)).toBe(a);
  });
});

describe("toprung lives", () => {
  const withLives = (lives: number) => init({ players: PLAYERS, topic: "general", categories: bank(8), seed: 42, now: T0, lives });

  it("a miss with lives left costs a life, keeps the points and the climb", () => {
    let s = withLives(3);
    s = clearRung(s);
    s = answer(s, "Ann", right(s, "Ann"), T0);
    s = answer(s, "Bob", wrong(s, "Bob"), T0);
    s = answer(s, "Cy", right(s, "Cy"), T0);
    expect(s.phase).toBe("reveal");
    expect(s.climbers.Bob!.status).toBe("climbing");
    expect(s.climbers.Bob!.lives).toBe(2);
    expect(s.points.Bob).toBe(pointsAt(1));
    expect(s.points.Ann).toBe(pointsAt(2));
    expect(s.history.at(-1)!.missed).toEqual(["Bob"]);
    expect(s.history.at(-1)!.fell).toEqual([]);
    s = next(s, T0);
    expect(s.rung).toBe(3);
    expect(answer(s, "Bob", right(s, "Bob"), T0).climbers.Bob!.pick).toBe(right(s, "Bob"));
  });

  it("the last life's miss falls to the ledge as before", () => {
    let s = withLives(2);
    for (let r = 0; r < 2; r++) {
      for (const p of PLAYERS) s = answer(s, p, p === "Bob" ? wrong(s, p) : right(s, p), T0);
      s = next(s, T0);
    }
    expect(s.climbers.Bob!.status).toBe("fell");
    expect(s.climbers.Bob!.lives).toBe(0);
    expect(s.history.at(-1)!.fell).toEqual(["Bob"]);
  });

  it("running out of time counts as a miss and costs a life", () => {
    let s = withLives(3);
    s = answer(s, "Ann", right(s, "Ann"), T0);
    s = answer(s, "Bob", right(s, "Bob"), T0);
    s = tick(s, T0 + ANSWER_MS);
    expect(s.climbers.Cy!.status).toBe("climbing");
    expect(s.climbers.Cy!.lives).toBe(2);
  });

  it("lives are clamped to 1 to 5, and a game made without lives has one", () => {
    expect(withLives(9).climbers.Ann!.lives).toBe(5);
    expect(withLives(0).climbers.Ann!.lives).toBe(1);
    expect(make().climbers.Ann!.lives).toBe(1);
  });
});
