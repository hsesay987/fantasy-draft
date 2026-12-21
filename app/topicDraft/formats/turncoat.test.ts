import { describe, expect, it } from "vitest";
import * as T from "./turncoat";
import { TURNCOAT_QUESTIONS } from "../turncoat/questions";

const P = ["Ann", "Bo", "Cy", "Di", "Ed"];
const start = (seed = 7, rounds = 3, players = P) => T.init({ players, bank: TURNCOAT_QUESTIONS, rounds, seed, now: 0 });
/** Everyone picks (Ann and Cy on b), and the round settles into the role cards. */
const picked = (s: T.TurncoatState, who = s.players) => T.settle(who.reduce((x, p) => T.pick(x, p, p === "Ann" || p === "Cy" ? "b" : "a"), s), s.players.filter((p) => !who.includes(p)), 1000);
/** Straight to the vote. */
const voting = (s: T.TurncoatState): T.TurncoatState => {
  let x = T.tick(s, s.phaseAt + T.ROLE_MS);
  while (x.phase === "case" || x.phase === "open") x = T.skipTalk(x, 2000);
  return x;
};
const others = (s: T.TurncoatState) => s.players.filter((p) => p !== s.turncoat);

describe("a round", () => {
  it("goes pick, role, cases, open argument, vote, reveal", () => {
    let s = start();
    expect(s.phase).toBe("pick");
    s = picked(s);
    expect(s.phase).toBe("role");
    expect(P).toContain(s.turncoat);
    expect([...s.order].sort()).toEqual([...P].sort());
    s = T.tick(s, 1000 + T.ROLE_MS);
    for (let i = 0; i < P.length; i++) {
      expect(T.speakerNow(s)).toBe(s.order[i]);
      s = T.tick(s, s.phaseAt + T.CASE_MS);
    }
    expect(s.phase).toBe("open");
    s = T.tick(s, s.phaseAt + T.OPEN_MS);
    expect(s.phase).toBe("vote");
    s = T.tick(s, s.phaseAt + T.VOTE_MS);
    expect(s.phase).toBe("reveal");
    s = T.tick(s, s.phaseAt + T.REVEAL_MS);
    expect(s).toMatchObject({ phase: "pick", round: 1, picks: {}, votes: {}, turncoat: null, order: [] });
  });
  it("only the speaker ends their turn, and the host's skip moves on", () => {
    let s = T.tick(picked(start()), 1000 + T.ROLE_MS);
    expect(T.spoke(s, s.order[1]!, 1)).toBe(s);
    s = T.spoke(s, s.order[0]!, 1);
    expect(T.speakerNow(s)).toBe(s.order[1]);
    expect(T.speakerNow(T.skipTalk(s, 2))).toBe(s.order[2]);
  });
  it("lets a pick or a vote change until everyone is in", () => {
    let s = T.pick(T.pick(start(), "Bo", "a"), "Bo", "b");
    expect(s.picks).toEqual({ Bo: "b" });
    expect(T.pick(s, "Bo", "c")).toBe(s);
    expect(T.pick(s, "Zed", "a")).toBe(s);
    s = voting(picked(start()));
    expect(T.vote(s, "Ann", "Ann")).toBe(s);
    expect(T.vote(s, "Ann", "Zed")).toBe(s);
    expect(T.vote(T.vote(s, "Ann", "Bo"), "Ann", "Cy").votes).toEqual({ Ann: "Cy" });
  });
  it("ends after its rounds", () => {
    let s = start(3, 2);
    for (let i = 0; i < 2; i++) { s = voting(picked(s)); s = T.next(T.tick(s, s.phaseAt + T.VOTE_MS), 9); }
    expect(s.done).toBe(true);
    expect(s.history).toHaveLength(2);
  });
});

describe("the turncoat", () => {
  it("is never the same player twice in a row, and everyone gets drawn", () => {
    const seen = new Set<string>();
    for (let seed = 0; seed < 60; seed++) {
      let s = start(seed, 5), last: string | null = null;
      for (let i = 0; i < 5; i++) {
        s = picked(s);
        expect(s.turncoat).not.toBe(last);
        last = s.turncoat; seen.add(last!);
        s = voting(s);
        s = T.next(T.tick(s, s.phaseAt + T.VOTE_MS), 9);
      }
    }
    expect(seen.size).toBe(P.length);
  });
  it("does not follow the speaking order: any place can be the turncoat's", () => {
    const at = new Set(Array.from({ length: 80 }, (_, seed) => { const s = picked(start(seed)); return s.order.indexOf(s.turncoat!); }));
    expect(at.size).toBe(P.length);
  });
  it("is never someone who missed the pick, who gets no turn but still votes", () => {
    for (let seed = 0; seed < 30; seed++) {
      let s = ["Ann", "Bo", "Cy"].reduce((x, p) => T.pick(x, p, "a"), start(seed));
      s = T.tick(s, T.PICK_MS);
      expect([...s.order].sort()).toEqual(["Ann", "Bo", "Cy"]);
      expect(s.order).toContain(s.turncoat);
      s = voting(s);
      expect(T.vote(s, "Ed", "Ann").votes).toEqual({ Ed: "Ann" });
      expect(T.vote(s, "Ann", "Ed")).toBe(s);
    }
  });
});

describe("scoring", () => {
  it("caught: 2 for each right vote, nothing for the turncoat", () => {
    let s = voting(picked(start()));
    const t = s.turncoat!, [x, ...rest] = others(s);
    s = T.vote(s, t, x!);
    for (const p of [x!, ...rest]) s = T.vote(s, p, t);
    s = T.settle(s, [], 5);
    expect(s.history[0]).toMatchObject({ caught: true, turncoat: t });
    expect(s.points).toEqual(Object.fromEntries(P.map((p) => [p, p === t ? 0 : 2])));
  });
  it("a tie is an escape: 3 for the turncoat, and right votes still score", () => {
    let s = voting(picked(start()));
    const t = s.turncoat!, [w, x, y, z] = others(s) as [string, string, string, string];
    for (const [by, to] of [[w, t], [x, t], [y, w], [z, w], [t, x]] as const) s = T.vote(s, by, to);
    s = T.settle(s, [], 5);
    expect(s.history[0]!.caught).toBe(false);
    expect(s.points).toEqual({ [w]: 2, [x]: 2, [y]: 0, [z]: 0, [t]: 3 });
  });
  it("nobody votes: the turncoat gets away", () => {
    const s = voting(picked(start()));
    const end = T.tick(s, s.phaseAt + T.VOTE_MS);
    expect(end.history[0]!.caught).toBe(false);
    expect(end.points[s.turncoat!]).toBe(3);
  });
});

describe("people leaving", () => {
  it("doesn't wait for a pick or a vote from someone who left", () => {
    let s = picked(start(), ["Ann", "Bo", "Cy", "Di"]);
    expect(s.phase).toBe("role");
    s = voting(s);
    for (const p of ["Ann", "Bo", "Cy", "Di"]) s = T.vote(s, p, s.order.find((o) => o !== p)!);
    expect(T.settle(s, ["Ed"], 5).phase).toBe("reveal");
  });
  it("drops the pick of someone who left, so they are never drawn", () => {
    const four = ["Ann", "Bo", "Cy", "Di"].reduce((x, p) => T.pick(x, p, "a"), start());
    const s = T.tick(T.settle(four, ["Di"], 5), T.PICK_MS);
    expect([...s.order].sort()).toEqual(["Ann", "Bo", "Cy"]);
  });
  it("skips a speaker who left", () => {
    const s = T.tick(picked(start()), 1000 + T.ROLE_MS);
    const away = s.order.filter((p) => p !== s.turncoat).slice(0, 1);
    const x = T.settle({ ...s, speaker: s.order.indexOf(away[0]!) }, away, 5);
    expect(T.speakerNow(x)).not.toBe(away[0]);
  });
  it("calls the round off when the turncoat leaves, or too few pick", () => {
    const s = voting(picked(start()));
    const off = T.settle(s, [s.turncoat!], 5);
    expect(off.phase).toBe("reveal");
    expect(off.history[0]).toMatchObject({ calledOff: "left", gained: {} });
    const few = T.tick(T.pick(start(), "Ann", "a"), T.PICK_MS);
    expect(few.history[0]).toMatchObject({ calledOff: "picks", turncoat: null });
    expect(T.next(few, 9)).toMatchObject({ phase: "pick", round: 1 });
  });
});

describe("what a phone is sent", () => {
  it("never shows anyone else who the turncoat is, or a real pick or vote, before the reveal", () => {
    let s = picked(start());
    const t = s.turncoat!;
    s = T.tick(s, 1000 + T.ROLE_MS);
    for (let x: T.TurncoatState = s, i = 0; i < 9 && x.phase !== "reveal"; i++, x = x.phase === "vote" ? T.tick(T.vote(x, t, others(x)[0]!), x.phaseAt + T.VOTE_MS) : T.skipTalk(x, 3)) {
      for (const me of [...others(x), null]) {
        const v = T.redactFor(x, me);
        expect(v.turncoat).toBeNull();
        expect(Object.keys(v.picks)).toEqual(me ? [me] : []);
        expect(Object.keys(v.votes).filter((p) => p !== me)).toEqual([]);
        expect(v).toMatchObject({ seed: 0, total: 3 });
        expect(v.questions).toHaveLength(1);
      }
    }
    expect(T.redactFor(s, t).turncoat).toBe(t);
  });
  it("shows the side each player argues, with the turncoat's flipped, once the talking starts", () => {
    const s = picked(start());
    expect(T.redactFor(s, "Ann").sides).toEqual({});
    const v = T.redactFor(T.tick(s, 1000 + T.ROLE_MS), "Ann");
    for (const p of P) expect(v.sides[p]).toBe(p === s.turncoat ? T.flip(s.picks[p]!) : s.picks[p]);
  });
  it("opens up at the reveal", () => {
    const s = voting(picked(start()));
    const v = T.redactFor(T.tick(s, s.phaseAt + T.VOTE_MS), null);
    expect(v.turncoat).toBe(s.turncoat);
    expect(Object.keys(v.picks)).toHaveLength(P.length);
  });
  it("copes with a player called constructor", () => {
    const names = ["constructor", "Bo", "Cy", "Di"];
    const s = start(1, 2, names);
    expect(T.redactFor(s, "constructor")).toMatchObject({ picked: [], picks: {} });
    const x = names.reduce((y, p) => T.pick(y, p, "a"), s);
    expect(T.settle(x, [], 1).phase).toBe("role");
  });
});

describe("the deal", () => {
  it("puts questions this room has had last", () => {
    const avoid = TURNCOAT_QUESTIONS.slice(3).map((q) => q.id);
    const [qs] = T.deal(TURNCOAT_QUESTIONS, 3, avoid, 5);
    expect(qs.map((q) => q.id).sort()).toEqual(TURNCOAT_QUESTIONS.slice(0, 3).map((q) => q.id).sort());
    expect(T.deal(TURNCOAT_QUESTIONS, 5, avoid, 5)[0]).toHaveLength(5);
  });
});
