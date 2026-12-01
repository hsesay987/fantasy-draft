import { describe, expect, it } from "vitest";
import "../sayless/words";
import { matchKey } from "../dodge/rules";
import { ANSWER_MS, JUDGE_MS, MAX_ROUNDS, START_MS, VOTE_MS } from "../mindlink/rules";
import { answer, init, judged, lock, next, pendingPairs, ranked, redactFor, seenKeys, settle, tick, vote, type MLMode, type MLState } from "./mindlink";

const P = ["Ann", "Bob", "Cy"];

/** A random-start game with known words in play. */
function game(o: { mode?: MLMode; count?: number; players?: string[]; words?: string[]; seed?: number } = {}): MLState {
  const s = init({ players: o.players ?? P, mode: o.mode ?? "team", count: o.count ?? 2, start: "random", seed: o.seed ?? 7, now: 0 });
  const words = o.words ?? ["Ocean", "Sky"];
  return { ...s, words, used: words, deck: s.deck.filter((w) => !words.some((x) => matchKey(x) === matchKey(w))) };
}

/** Everyone listed types their answer, then locks. */
function play(s: MLState, answers: Record<string, string>, now = 1): MLState {
  for (const [p, a] of Object.entries(answers)) s = answer(s, p, a, now);
  for (const p of Object.keys(answers)) s = lock(s, p, now);
  return s;
}

describe("init", () => {
  it("random start deals count words, none the room has seen, and starts answering", () => {
    const fresh = init({ players: P, mode: "team", count: 3, start: "random", seed: 1, now: 0 });
    const avoid = fresh.words.map((w) => `ml:${matchKey(w)}`);
    const s = init({ players: P, mode: "team", count: 3, start: "random", avoid, seed: 1, now: 0 });
    expect(s.phase).toBe("answer");
    expect(s.words).toHaveLength(3);
    expect(s.used).toEqual(s.words);
    for (const w of s.words) expect(avoid).not.toContain(`ml:${matchKey(w)}`);
    for (const w of s.deck) expect(avoid).not.toContain(`ml:${matchKey(w)}`);
    expect(s.deck.some((w) => s.words.includes(w))).toBe(false);
  });
  it("typed start waits for start words", () => {
    const s = init({ players: P, mode: "points", count: 2, start: "typed", seed: 1, now: 0 });
    expect(s.phase).toBe("start");
    expect(s.words).toEqual([]);
  });
  it("clamps count and mode", () => {
    const s = init({ players: P, mode: "x" as MLMode, count: 9, start: "random", seed: 1, now: 0 });
    expect(s.mode).toBe("team");
    expect(s.count).toBe(2);
    expect(s.words).toHaveLength(2);
  });
});

describe("a round", () => {
  it("everyone typing the same word links the team; the game ends after the reveal", () => {
    let s = play(game(), { Ann: "Blue", Bob: "blue", Cy: "Blue" });
    expect(s.phase).toBe("reveal");
    expect(s.won).toBe(true);
    expect(s.done).toBe(false);
    expect(s.history[0]!.linked).toBe(true);
    expect(s.history[0]!.next).toEqual([]);
    s = next(s, 2);
    expect(s.done).toBe(true);
  });
  it("in points mode, each player scores one per other player in their group", () => {
    const s = play(game({ mode: "points" }), { Ann: "Blue", Bob: "Blue", Cy: "Blue" });
    expect(s.points).toEqual({ Ann: 2, Bob: 2, Cy: 2 });
    expect(s.won).toBe(false);
    expect(next(s, 2).done).toBe(true);
  });
  it("more groups than count go to a vote; the picks become next round's words", () => {
    let s = play(game(), { Ann: "Fish", Bob: "Cloud", Cy: "Wave" });
    expect(s.phase).toBe("vote");
    expect([...s.candidates].sort()).toEqual(["Cloud", "Fish", "Wave"]);
    s = vote(s, "Ann", ["Fish", "Cloud"], 2);
    s = vote(s, "Bob", ["Fish", "Cloud"], 2);
    expect(s.phase).toBe("vote");
    s = tick(s, 1 + VOTE_MS);
    expect(s.phase).toBe("reveal");
    expect(s.history[0]!.next).toEqual(["Fish", "Cloud"]);
    expect(s.history[0]!.voted).toBe(true);
    s = next(s, 20_000);
    expect(s.round).toBe(1);
    expect(s.phase).toBe("answer");
    expect(s.words).toEqual(["Fish", "Cloud"]);
    expect(s.used).toEqual(["Ocean", "Sky", "Fish", "Cloud"]);
  });
  it("the vote closes early once everyone seated has voted", () => {
    let s = play(game(), { Ann: "Fish", Bob: "Cloud", Cy: "Wave" });
    s = vote(s, "Ann", ["Wave"], 2);
    s = vote(s, "Bob", [], 2);
    s = vote(s, "Cy", ["Wave", "Cloud"], 2);
    expect(s.phase).toBe("reveal");
    expect(s.history[0]!.next).toEqual(["Wave", "Cloud"]);
  });
  it("with count groups or fewer there is no vote, and a lone word gets a dealt partner", () => {
    let s = play(game(), { Ann: "Fish", Bob: "Fish", Cy: "" });
    expect(s.phase).toBe("reveal");
    const nxt = s.history[0]!.next;
    expect(nxt).toHaveLength(2);
    expect(nxt[0]).toBe("Fish");
    expect(s.history[0]!.voted).toBe(false);
    expect(s.history[0]!.blank).toEqual(["Cy"]);
    s = next(s, 2);
    expect(s.words).toEqual(nxt);
    expect(s.deck).not.toContain(nxt[1]);
  });
  it("the answer phase closes on the clock", () => {
    let s = game();
    s = answer(s, "Ann", "Blue", 1);
    expect(tick(s, ANSWER_MS - 1)).toBe(s);
    s = tick(s, ANSWER_MS + 1000);
    expect(s.phase).toBe("reveal");
    expect(s.history[0]!.blank).toEqual(["Bob", "Cy"]);
  });
  it("refuses bad answers and late or repeat locks with the same state", () => {
    const s = game();
    expect(answer(s, "Zed", "Blue", 1)).toBe(s);
    expect(answer(s, "Ann", 5, 1)).toBe(s);
    expect(answer(s, "Ann", "x".repeat(41), 1)).toBe(s);
    const l = lock(s, "Ann", 1);
    expect(lock(l, "Ann", 1)).toBe(l);
    expect(answer(l, "Ann", "Red", 1)).toBe(l);
    expect(vote(s, "Ann", ["Ocean"], 1)).toBe(s);
    expect(next(s, 1)).toBe(s);
  });
});

describe("judge", () => {
  const close3 = { Ann: "Purple", Bob: "Purple", Cy: "Purpl" };
  it("a close call goes to the judge with the words in play as context", () => {
    const s = play(game(), close3);
    expect(s.phase).toBe("judge");
    const pairs = pendingPairs(s);
    expect(pairs).toHaveLength(1);
    expect(pairs[0]).toMatchObject({ context: "Link for: Ocean, Sky", a: "Purple", b: "Purpl", pair: [0, 1] });
  });
  it("a same verdict merges the groups and scores them", () => {
    const s0 = play(game({ mode: "points" }), close3);
    const s = judged(s0, [{ key: pendingPairs(s0)[0]!.key, same: true }], 2);
    expect(s.phase).toBe("reveal");
    expect(s.points).toEqual({ Ann: 2, Bob: 2, Cy: 2 });
    expect(s.history[0]!.judged).toEqual(["Cy"]);
    expect(s.history[0]!.groups).toHaveLength(1);
    expect(s.history[0]!.linked).toBe(true);
  });
  it("with no verdict, the clock keeps them apart", () => {
    let s = play(game({ mode: "points" }), close3, 1);
    expect(tick(s, 1 + JUDGE_MS - 1)).toBe(s);
    s = tick(s, 1 + JUDGE_MS);
    expect(s.phase).toBe("reveal");
    expect(s.points).toEqual({ Ann: 1, Bob: 1, Cy: 0 });
    expect(s.history[0]!.groups).toHaveLength(2);
    expect(s.history[0]!.judged).toEqual([]);
  });
  it("a null verdict (unchecked) counts as different, ends the phase at once and marks the round unchecked", () => {
    const s0 = play(game({ mode: "points" }), close3);
    const s = judged(s0, [{ key: pendingPairs(s0)[0]!.key, same: null }], 2);
    expect(s.phase).toBe("reveal");
    expect(s.history[0]!.groups).toHaveLength(2);
    expect(s.history[0]!.unchecked).toBe(true);
    expect(s.points).toEqual({ Ann: 1, Bob: 1, Cy: 0 });
  });
  it("a round whose close calls were all checked is not unchecked", () => {
    const s0 = play(game(), close3);
    const s = judged(s0, [{ key: pendingPairs(s0)[0]!.key, same: false }], 2);
    expect(s.history[0]!.unchecked).toBeUndefined();
  });
  it("the clock cutting the judge off marks the round unchecked", () => {
    const s = tick(play(game(), close3, 1), 1 + JUDGE_MS);
    expect(s.history[0]!.unchecked).toBe(true);
  });
  it("a round with no close calls is not unchecked", () => {
    const s = play(game(), { Ann: "Blue", Bob: "Blue", Cy: "Green" });
    expect(s.history[0]!.unchecked).toBeUndefined();
  });
  it("a verdict after the phase moved on changes nothing", () => {
    const s0 = play(game(), close3, 1);
    const key = pendingPairs(s0)[0]!.key;
    const s = tick(s0, 1 + JUDGE_MS);
    expect(judged(s, [{ key, same: true }], JUDGE_MS + 2)).toBe(s);
    expect(pendingPairs(s)).toEqual([]);
  });
  it("ignores verdicts for pairs that are not pending", () => {
    const s = play(game(), close3);
    expect(judged(s, [{ key: "Link for: Ocean, Sky|Red|Blue", same: true }], 2)).toBe(s);
    expect(judged(s, [{ pair: [0, 1], same: true } as never], 2)).toBe(s);
    expect(judged(s, "nope" as never, 2)).toBe(s);
  });
});

describe("judge verdicts by key", () => {
  it("a verdict carrying an earlier round's key does nothing in a later judge phase", () => {
    let s = play(game(), { Ann: "Purple", Bob: "Purple", Cy: "Purpl" }, 1);
    const old = pendingPairs(s)[0]!.key;
    s = tick(s, 1 + JUDGE_MS);
    s = next(s, 2 + JUDGE_MS);
    expect(s.round).toBe(1);
    s = play(s, { Ann: "Lavender", Bob: "Lavender", Cy: "Lavendr" }, 3 + JUDGE_MS);
    expect(s.phase).toBe("judge");
    expect(pendingPairs(s)[0]!.pair).toEqual([0, 1]);
    expect(judged(s, [{ key: old, same: true }], 4 + JUDGE_MS)).toBe(s);
  });
  it("a second batch after a partial merge still lands on the right leads", () => {
    const six = ["Ann", "Bob", "Cy", "Dee", "Eve", "Fay"];
    let s = play(game({ players: six, count: 3 }), { Ann: "Purple", Bob: "Purple", Cy: "Purple", Dee: "Purpl", Eve: "Purpl", Fay: "Purplle" });
    const pairs = pendingPairs(s);
    expect(pairs.map((p) => [p.a, p.b])).toEqual([["Purple", "Purpl"], ["Purple", "Purplle"]]);
    s = judged(s, [{ key: pairs[0]!.key, same: true }], 2);
    expect(s.phase).toBe("judge");
    // "Purplle" was group 2 and is group 1 now; its key is unchanged.
    expect(pendingPairs(s).map((p) => [p.key, p.pair])).toEqual([[pairs[1]!.key, [0, 1]]]);
    s = judged(s, [{ key: pairs[1]!.key, same: true }], 3);
    expect(s.phase).toBe("reveal");
    expect(s.won).toBe(true);
    expect(s.history[0]!.judged).toEqual(["Dee", "Eve", "Fay"]);
  });
});

describe("vote candidates (no seat order)", () => {
  const five = ["Ann", "Bob", "Cy", "Dee", "Eve"];
  const answers = { Ann: "Fish", Bob: "Cloud", Cy: "Wave", Dee: "Rain", Eve: "Snow" };
  const seated = ["Fish", "Cloud", "Wave", "Rain", "Snow"];
  it("are shuffled with the seed, the same way for the same seed", () => {
    const order = (seed: number) => play(game({ players: five, seed }), answers).candidates;
    expect(order(3)).toEqual(order(3));
    expect([...order(3)].sort()).toEqual([...seated].sort());
    expect(Array.from({ length: 10 }, (_, i) => order(i)).some((c) => c.join() !== seated.join())).toBe(true);
  });
  it("the start vote is shuffled too", () => {
    const order = (seed: number) => play(init({ players: five, mode: "team", count: 2, start: "typed", seed, now: 0 }), answers).candidates;
    expect(order(4)).toEqual(order(4));
    expect(Array.from({ length: 10 }, (_, i) => order(i)).some((c) => c.join() !== seated.join())).toBe(true);
  });
});

describe("an exhausted deck", () => {
  it("ends the game instead of starting a round with one word", () => {
    let s: MLState = { ...game(), deck: [] };
    s = play(s, { Ann: "Fish", Bob: "Fish", Cy: "" });
    expect(s.history[0]!.next).toEqual(["Fish"]);
    s = next(s, 2);
    expect(s.done).toBe(true);
    expect(s.round).toBe(0);
  });
  it("ends a typed start with too few words and no deck", () => {
    const s0 = init({ players: P, mode: "team", count: 2, start: "typed", seed: 1, now: 0 });
    const s = play({ ...s0, deck: [] }, { Ann: "Moon", Bob: "", Cy: "" });
    expect(s.done).toBe(true);
  });
});

describe("answered", () => {
  it("counts only seated players", () => {
    let s = answer(answer(game(), "Ann", "Blue", 1), "Cy", "Red", 1);
    s = settle(s, ["Cy"], 2);
    expect(redactFor(s, null).answered).toBe(1);
  });
});

describe("echo (Review Focus 2)", () => {
  it("a word from an earlier round is an echo: it scores nothing and blocks the win", () => {
    for (const mode of ["team", "points"] as const) {
      let s = game({ mode, count: 3 });
      s = next(play(s, { Ann: "Water", Bob: "Water", Cy: "Rain" }), 2);
      s = next(play(s, { Ann: "Wet", Bob: "Wet", Cy: "Drop" }), 3);
      expect(s.round).toBe(2);
      const before = { ...s.points };
      s = play(s, { Ann: "Oceans", Bob: "Oceans", Cy: "Oceans" }, 4);
      const r = s.history[2]!;
      expect(r.echo).toEqual(["Ann", "Bob", "Cy"]);
      expect(r.groups).toEqual([]);
      expect(r.linked).toBe(false);
      expect(s.won).toBe(false);
      expect(s.points).toEqual(before);
      expect(r.next).not.toContain("Oceans");
    }
  });
});

describe("redactFor (Review Focus 1)", () => {
  it("while answering, nobody sees another's typing or the deck", () => {
    let s = init({ players: P, mode: "team", count: 2, start: "random", seed: 3, now: 0 });
    s = answer(s, "Ann", "Zebracorn", 1);
    s = answer(s, "Cy", "Lighthouse", 1);
    for (const me of ["Bob", null]) {
      const v = redactFor(s, me);
      const json = JSON.stringify(v);
      expect(json).not.toContain("Zebracorn");
      expect(json).not.toContain("Lighthouse");
      for (const w of s.deck) expect(json).not.toContain(`"${w}"`);
      expect(v).not.toHaveProperty("deck");
      expect(v).not.toHaveProperty("seed");
      expect(v).not.toHaveProperty("typed");
      expect(v.answered).toBe(2);
    }
    expect(redactFor(s, "Ann").mine).toBe("Zebracorn");
    expect(redactFor(s, "Bob").mine).toBe("");
  });
  it("during the vote, candidates show with no names and no counts", () => {
    let s = play(game({ mode: "points", players: ["Ann", "Bob", "Cy", "Dee"] }), { Ann: "Fish", Bob: "Fish", Cy: "Cloud", Dee: "Wave" });
    expect(s.phase).toBe("vote");
    s = vote(s, "Ann", ["Wave"], 2);
    const v = redactFor(s, "Bob");
    expect([...v.candidates].sort()).toEqual(["Cloud", "Fish", "Wave"]);
    expect(v.history).toEqual([]);
    expect(v.points).toEqual({ Ann: 0, Bob: 0, Cy: 0, Dee: 0 });
    expect(v).not.toHaveProperty("votes");
    expect(v).not.toHaveProperty("closing");
    expect(v.voted).toBe(1);
    expect(v.myVote).toEqual([]);
    expect(redactFor(s, "Ann").myVote).toEqual(["Wave"]);
    const rest = JSON.stringify({ ...v, candidates: [] });
    for (const w of ["Fish", "Cloud", "Wave"]) expect(rest).not.toContain(w);
  });
  it("counts only seated players' votes, so a leaver's vote never reads as more voted than seated", () => {
    let s = play(game({ mode: "points", players: ["Ann", "Bob", "Cy", "Dee"] }), { Ann: "Fish", Bob: "Fish", Cy: "Cloud", Dee: "Wave" });
    s = vote(s, "Dee", ["Wave"], 2);
    s = vote(s, "Ann", ["Fish"], 2);
    s = settle(s, ["Dee"], 3);
    expect(s.phase).toBe("vote");
    expect(redactFor(s, null).voted).toBe(1);
  });
  it("shows the closed round at the reveal", () => {
    const s = play(game(), { Ann: "Blue", Bob: "Blue", Cy: "Blue" });
    const v = redactFor(s, null);
    expect(v.history).toHaveLength(1);
    expect(v.history[0]!.answers).toEqual({ Ann: "Blue", Bob: "Blue", Cy: "Blue" });
  });
});

describe("vote (Review Focus 3)", () => {
  const five = ["Ann", "Bob", "Cy", "Dee", "Eve"];
  const answers = { Ann: "Fish", Bob: "Fish", Cy: "Cloud", Dee: "Wave", Eve: "Rain" };
  it("with nobody voting, typer counts lead and the seed settles the rest the same way every time", () => {
    const run = (seed: number) => tick(play(game({ players: five, seed }), answers), 1 + VOTE_MS).history[0]!.next;
    const a = run(11);
    expect(a).toHaveLength(2);
    expect(a[0]).toBe("Fish");
    expect(run(11)).toEqual(a);
  });
  it("ignores picks beyond count and non-candidates", () => {
    let s = play(game({ players: five }), answers);
    s = vote(s, "Ann", ["Wave", "Rain", "Cloud"], 2);
    s = vote(s, "Bob", ["Banana", "Wave", "Wave"], 2);
    expect(s.votes).toEqual({ Ann: ["Wave", "Rain"], Bob: ["Wave"] });
    expect(vote(s, "Ann", ["Fish"], 2)).toBe(s);
    expect(vote(s, "Cy", "Fish", 2)).toBe(s);
    s = tick(s, 1 + VOTE_MS);
    expect(s.history[0]!.next).toEqual(["Wave", "Rain"]);
  });
});

describe("leavers (Review Focus 4)", () => {
  it("a leaver is not waited for and does not block the team win", () => {
    let s = settle(game(), ["Cy"], 1);
    expect(s.gone).toEqual(["Cy"]);
    s = answer(s, "Ann", "Blue", 1);
    s = lock(s, "Ann", 1);
    expect(s.phase).toBe("answer");
    s = answer(s, "Bob", "Blue", 1);
    s = lock(s, "Bob", 1);
    expect(s.phase).toBe("reveal");
    expect(s.won).toBe(true);
  });
  it("settle closes a round only waiting on the leaver", () => {
    let s = play(game(), { Ann: "Blue", Bob: "Blue" });
    expect(s.phase).toBe("answer");
    s = settle(s, ["Cy"], 2);
    expect(s.phase).toBe("reveal");
    expect(s.won).toBe(true);
  });
  it("settle closes a vote only waiting on the leaver", () => {
    let s = play(game(), { Ann: "Fish", Bob: "Cloud", Cy: "Wave" });
    s = vote(vote(s, "Ann", ["Fish"], 2), "Bob", ["Fish"], 2);
    s = settle(s, ["Cy"], 3);
    expect(s.phase).toBe("reveal");
  });
  it("ends the game with one player left", () => {
    const s = settle(game(), ["Bob", "Cy"], 1);
    expect(s.done).toBe(true);
  });
});

describe("the end", () => {
  it("round 8 ends the game", () => {
    let s = game({ count: 3 });
    for (let r = 0; r < MAX_ROUNDS; r++) {
      expect(s.done).toBe(false);
      expect(s.round).toBe(r);
      s = play(s, { Ann: `Alpha${r}`, Bob: `Bravo${r}`, Cy: `Charlie${r}` }, r * 100 + 1);
      expect(s.phase).toBe("reveal");
      s = next(s, r * 100 + 2);
    }
    expect(s.done).toBe(true);
    expect(s.history).toHaveLength(MAX_ROUNDS);
    expect(s.history[MAX_ROUNDS - 1]!.next).toEqual([]);
    expect(seenKeys(s)).toContain(`ml:${matchKey("Ocean")}`);
    expect(seenKeys(s)).toContain(`ml:${matchKey("Alpha0")}`);
  });
  it("ranked gives tied players a shared place", () => {
    const s = { ...game({ mode: "points" }), points: { Ann: 2, Bob: 5, Cy: 2 } };
    expect(ranked(s)).toEqual([{ name: "Bob", points: 5, place: 1 }, { name: "Ann", points: 2, place: 2 }, { name: "Cy", points: 2, place: 2 }]);
  });
});

describe("typed start", () => {
  const four = ["Ann", "Bob", "Cy", "Dee"];
  const typed = (count = 2) => init({ players: four, mode: "team", count, start: "typed", seed: 5, now: 0 });
  it("more typed words than count go to an anonymous start vote", () => {
    let s = play(typed(), { Ann: "Moon", Bob: "Star", Cy: "Sun", Dee: "Tree" });
    expect(s.phase).toBe("vote");
    expect([...s.candidates].sort()).toEqual(["Moon", "Star", "Sun", "Tree"]);
    const v = redactFor(s, null);
    expect(JSON.stringify({ ...v, candidates: [] })).not.toContain("Moon");
    for (const p of four) s = vote(s, p, ["Sun", "Tree"], 2);
    expect(s.phase).toBe("answer");
    expect(s.round).toBe(0);
    expect([...s.words].sort()).toEqual(["Sun", "Tree"]);
    expect(s.used).toEqual(s.words);
    expect(s.history).toEqual([]);
  });
  it("de-duplicates by matchKey, drops blanks and fills from the deck", () => {
    let s = typed(3);
    s = play(s, { Ann: "Moon", Bob: "moons", Cy: "", Dee: "Star" });
    expect(s.phase).toBe("answer");
    expect(s.words).toHaveLength(3);
    expect(s.words.slice(0, 2)).toEqual(["Moon", "Star"]);
    expect(s.used).toEqual(s.words);
  });
  it("the start closes on its clock, and typing is hidden from others", () => {
    let s = answer(typed(), "Ann", "Moon", 1);
    expect(JSON.stringify(redactFor(s, "Bob"))).not.toContain("Moon");
    s = tick(s, START_MS + 1000);
    expect(s.phase).toBe("answer");
    expect(s.words[0]).toBe("Moon");
    expect(s.words).toHaveLength(2);
  });
});
