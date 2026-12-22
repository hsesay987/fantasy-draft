import { describe, expect, it } from "vitest";
import { PUNCH_CARDS, type PunchCard } from "../punchline/cards";
import * as PL from "./punchline";

const A = (n: number): PunchCard => ({ id: `pl:a${n}`, kind: "answer", text: `Answer card ${n}` });
const W = (n: number): PunchCard => ({ id: `pl:w${n}`, kind: "who", text: `Who here ${n}?` });
const BANK = [A(1), A(2), A(3), A(4), W(1), W(2)];
const players = ["Ann", "Bo", "Cy", "Di"];
const start = (rounds = 3, bank = BANK) => PL.init({ players, bank, rounds, seed: 5, now: 0 });
const writeAll = (s: PL.PunchState, who = players) => who.reduce((x, p) => PL.write(x, p, `${p}'s line`), s);
const at = (s: PL.PunchState, author: string) => s.order.indexOf(author);

describe("Punch Line", () => {
  it("deals every third card as a who card, new ones first", () => {
    const [cards] = PL.deal(PUNCH_CARDS, 8, [], 1);
    expect(cards.map((c) => c.kind)).toEqual(["answer", "answer", "who", "answer", "answer", "who", "answer", "answer"]);
    const [again] = PL.deal(BANK, 1, ["pl:a1", "pl:a2", "pl:a3"], 2);
    expect(again.map((c) => c.id)).toEqual(["pl:a4"]);
    expect(PL.deal(BANK, 2, ["pl:a1", "pl:a2", "pl:a3"], 2)[0].map((c) => c.id)).toContain("pl:a4");
    expect(PL.deal([A(1)], 3, [], 1)[0]).toHaveLength(1);
  });

  it("takes cleaned answers while writing, then shuffles them for an anonymous vote", () => {
    let s = start();
    expect(s.phase).toBe("write");
    s = PL.write(s, "Ann", "  hello\n   there  ");
    expect(s.answers.Ann).toBe("hello there");
    expect(PL.write(s, "Bo", "   ")).toBe(s);
    expect(PL.write(s, "Zed", "x")).toBe(s);
    expect(PL.write(s, "Bo", "x".repeat(200)).answers.Bo).toHaveLength(PL.MAX_ANSWER);
    s = PL.settle(writeAll(s), [], 10);
    expect(s.phase).toBe("vote");
    expect([...s.order].sort()).toEqual([...players].sort());
    const v = PL.redactFor(s, "Ann");
    expect(v.entries.map((e) => e.text).sort()).toEqual(players.map((p) => `${p}'s line`).sort());
    expect(v.mineAt).toBe(at(s, "Ann"));
    expect(JSON.stringify(PL.redactFor(s, "Bo"))).not.toContain('"order"');
    expect((v as unknown as Record<string, unknown>).answers).toBeUndefined();
  });

  it("scores a point a vote and 2 more for the most, never your own, ties all get the bonus", () => {
    let s = PL.settle(writeAll(start()), [], 10);
    expect(PL.pickAnswer(s, "Ann", at(s, "Ann"))).toBe(s);
    s = PL.pickAnswer(s, "Ann", at(s, "Bo"));
    s = PL.pickAnswer(s, "Cy", at(s, "Bo"));
    s = PL.pickAnswer(s, "Bo", at(s, "Cy"));
    s = PL.settle(s, [], 20);
    expect(s.phase).toBe("vote");
    s = PL.settle(PL.pickAnswer(s, "Di", at(s, "Cy")), [], 30);
    expect(s.phase).toBe("reveal");
    expect(s.history[0]).toMatchObject({ top: expect.arrayContaining(["Bo", "Cy"]), gained: { Bo: 4, Cy: 4 } });
    expect(s.points).toEqual({ Ann: 0, Bo: 4, Cy: 4, Di: 0 });
  });

  it("lets the host strike an answer: no votes for it, earlier ones dropped", () => {
    let s = PL.settle(writeAll(start()), [], 10);
    s = PL.pickAnswer(s, "Ann", at(s, "Di"));
    s = PL.strike(s, at(s, "Di"));
    expect(s.picks.Ann).toBeUndefined();
    expect(PL.pickAnswer(s, "Bo", at(s, "Di"))).toBe(s);
    expect(PL.redactFor(s, "Ann").entries[at(s, "Di")]).toMatchObject({ struck: true });
    s = PL.tick(s, 10 + PL.VOTE_MS);
    expect(s.history[0]!.struck).toEqual(["Di"]);
    expect(s.points.Di).toBe(0);
  });

  it("calls a round off with fewer than two answers", () => {
    const s = PL.tick(PL.write(start(), "Ann", "only me"), PL.WRITE_MS);
    expect(s.phase).toBe("reveal");
    expect(s.history[0]).toMatchObject({ calledOff: true, gained: {} });
  });

  it("who cards: name someone else; picking the room's top choice scores", () => {
    let s = start(3);
    for (let r = 0; r < 2; r++) s = PL.next(PL.tick(PL.settle(writeAll(s), [], 1), 1 + PL.VOTE_MS), 2 + PL.VOTE_MS);
    expect(s.cards[s.round]!.kind).toBe("who");
    expect(s.phase).toBe("vote");
    expect(PL.name(s, "Ann", "Ann")).toBe(s);
    s = ["Ann", "Bo", "Cy"].reduce((x, p) => PL.name(x, p, "Di"), s);
    s = PL.settle(PL.name(s, "Di", "Ann"), [], 100);
    expect(s.history[2]).toMatchObject({ top: ["Di"], gained: { Ann: 1, Bo: 1, Cy: 1 } });
    s = PL.next(s, 200);
    expect(s.done).toBe(true);
  });

  it("doesn't wait for players who left, or for someone with nothing left to vote for", () => {
    let s = PL.settle(writeAll(start(), ["Ann", "Bo", "Cy"]), ["Di"], 5);
    expect(s.phase).toBe("vote");
    s = PL.strike(PL.strike(s, at(s, "Bo")), at(s, "Cy"));
    s = PL.pickAnswer(PL.pickAnswer(s, "Bo", at(s, "Ann")), "Cy", at(s, "Ann"));
    // Ann's only choices are her own and struck ones.
    expect(PL.settle(s, ["Di"], 6).phase).toBe("reveal");
  });

  it("runs on the clock: write, vote, reveal, next card", () => {
    let s = writeAll(start());
    s = PL.tick(s, PL.WRITE_MS - 1);
    expect(s.phase).toBe("write");
    s = PL.tick(s, PL.WRITE_MS);
    expect(s.phase).toBe("vote");
    expect(PL.phaseMs(s)).toBe(PL.VOTE_MS);
    s = PL.tick(s, PL.WRITE_MS + PL.VOTE_MS);
    s = PL.tick(s, PL.WRITE_MS + PL.VOTE_MS + PL.REVEAL_MS);
    expect([s.round, s.phase]).toEqual([1, "write"]);
    expect(PL.seenKeys(s)).toHaveLength(2);
  });
});
