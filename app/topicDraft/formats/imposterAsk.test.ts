import { describe, expect, it } from "vitest";
import * as IM from "./imposter";
import { ASK_PAIRS, cleanAnswer, type AskPair } from "../imposter/asks";

const players = ["Ann", "Bob", "Cy", "Di"];
const numberPair: AskPair = { id: "n", crew: "How many hours do you sleep?", odd: "How many hours on your phone?", kind: "number" };
const wordPair: AskPair = { id: "w", crew: "Best pizza topping?", odd: "Best taco filling?", kind: "word" };
const start = (o: { rounds?: number; talk?: boolean; asks?: AskPair[] } = {}) =>
  IM.init({ players, pool: [], topic: "Questions", rounds: o.rounds ?? 1, ending: "guess", mode: "question", asks: o.asks ?? [numberPair, wordPair], talk: o.talk ?? true, seed: 3, now: 0 });
const crew = (s: IM.ImposterState) => players.filter((p) => p !== s.imposter);
const answerAll = (s: IM.ImposterState, text = "7", now = 1) => players.reduce((x, p) => IM.answer(x, p, text, now), s);
const allReady = (s: IM.ImposterState, now = 2) => players.reduce((x, p) => IM.ready(x, p, now), s);

describe("imposter question mode", () => {
  it("deals one question pair a round, no secret, and always ends on the vote", () => {
    const s = start({ rounds: 2 });
    expect(s.mode).toBe("question");
    expect(s.phase).toBe("answer");
    expect(s.asks).toHaveLength(2);
    expect(s.answers).toEqual([{}]);
    expect(s.secret).toBe("");
    expect(s.ending).toBe("vote");
    expect(players).toContain(s.imposter);
    expect(IM.turnPlayer(s)).toBeNull();
  });

  it("takes one answer a player, checks numbers, and reads them out once everyone has answered", () => {
    let s = start({ asks: [numberPair] });
    expect(IM.answer(s, "Ann", "lots", 1)).toBe(s); // not a number
    s = IM.answer(s, "Ann", "1,000", 1);
    expect(s.answers![0]!.Ann).toBe("1000");
    expect(IM.answer(s, "Ann", "8", 1)).toBe(s); // one answer only
    expect(IM.answer(s, "Zed", "8", 1)).toBe(s); // not playing
    s = IM.answer(IM.answer(IM.answer(s, "Bob", "7", 1), "Cy", "6.5", 1), "Di", "8", 5);
    expect(s.phase).toBe("talk");
    expect(s.phaseAt).toBe(5);
  });

  it("keeps word answers short", () => {
    expect(cleanAnswer("word", "  Pepperoni   and  mushrooms ")).toBe("Pepperoni and mushrooms");
    expect(cleanAnswer("word", "x".repeat(80))).toHaveLength(30);
    expect(cleanAnswer("word", "   ")).toBeNull();
    expect(cleanAnswer("number", "-3.456")).toBe("-3.46");
    expect(cleanAnswer("number", "99999999")).toBeNull();
  });

  it("moves to the next question once everyone is done talking, then to the vote after the last", () => {
    let s = answerAll(start({ rounds: 2 }));
    s = IM.ready(s, "Ann", 2);
    expect(s.phase).toBe("talk");
    expect(IM.ready(s, "Ann", 2)).toBe(s);
    s = allReady(s, 3);
    expect(s.phase).toBe("answer");
    expect(s.answers).toHaveLength(2);
    expect(s.ready).toEqual([]);
    s = allReady(answerAll(s, "Pineapple", 4), 6);
    expect(s.phase).toBe("vote");
    expect(s.phaseAt).toBe(6);
  });

  it("lets the host skip the talk", () => {
    const s = IM.skipTalk(answerAll(start()), 9);
    expect(s.phase).toBe("vote");
    expect(IM.skipTalk(start(), 9).phase).toBe("answer"); // nothing to skip yet
  });

  it("runs on clocks: a missing answer is blank, the talk ends after 2 minutes, or 20 seconds with no talking", () => {
    let s = IM.answer(start(), "Ann", "7", 1);
    expect(IM.tick(s, IM.ANSWER_MS).phase).toBe("answer");
    s = IM.tick(s, IM.ANSWER_MS + 1);
    expect(s.phase).toBe("talk");
    expect(s.answers![0]).toEqual({ Ann: "7", Bob: "", Cy: "", Di: "" });
    expect(IM.tick(s, s.phaseAt + IM.TALK_MS).phase).toBe("talk");
    expect(IM.tick(s, s.phaseAt + IM.TALK_MS + 1).phase).toBe("vote");
    const quiet = answerAll(start({ talk: false }));
    expect(IM.talkMs(quiet)).toBe(IM.READ_MS);
    expect(IM.tick(quiet, quiet.phaseAt + IM.READ_MS + 1).phase).toBe("vote");
  });

  it("doesn't wait for players who left", () => {
    const s = IM.answer(IM.answer(start(), "Ann", "7", 1), "Bob", "7", 1);
    const settled = IM.settle(s, ["Cy", "Di"], 2);
    expect(settled.phase).toBe("talk");
    expect(IM.settle(IM.ready(IM.ready(settled, "Ann", 3), "Bob", 3), ["Cy", "Di"], 4).phase).toBe("vote");
  });

  it("votes the usual way: catching the imposter wins it for the crew, with no last guess", () => {
    let s = IM.skipTalk(answerAll(start()), 2);
    for (const p of players) s = IM.accuse(s, p, p === s.imposter ? crew(s)[0]! : s.imposter, 3);
    expect(s.done).toBe(true);
    expect(s.winner).toBe("crew");
    expect(IM.guess(start(), start().imposter, "anything", 1)).toEqual(start());
  });

  describe("what each phone sees", () => {
    const s0 = start({ rounds: 2 });
    const c = crew(s0)[0]!;

    it("the crew sees the real question, never the odd one, and nobody else's answer until they are read out", () => {
      const s = IM.answer(IM.answer(s0, c, "7", 1), s0.imposter, "3", 1);
      const mine = IM.redactFor(s, c);
      expect(mine.asks![0]!.crew).toBe(numberPair.crew);
      expect(mine.asks![0]!.odd).toBe("");
      expect(mine.asks![1]!.crew).toBe(""); // next round's question stays hidden
      expect(mine.answers![0]).toEqual({ [c]: "7", [s0.imposter]: "?" });
      expect(mine.imposter).toBe("");
    });

    it("the imposter sees their own question as the question and isn't told, until the answers are read out", () => {
      const mine = IM.redactFor(s0, s0.imposter);
      expect(mine.asks![0]!.crew).toBe(numberPair.odd);
      expect(mine.asks![0]!.odd).toBe("");
      expect(mine.asks![0]!.id).toBe("");
      expect(mine.imposter).toBe("");
      const told = IM.redactFor(answerAll(s0), s0.imposter);
      expect(told.asks![0]).toMatchObject({ crew: numberPair.crew, odd: numberPair.odd });
      expect(told.imposter).toBe(s0.imposter);
    });

    it("a screen with no seat sees no question while people answer, then the real one", () => {
      expect(IM.redactFor(s0, null).asks![0]!.crew).toBe("");
      const read = IM.redactFor(answerAll(s0), null);
      expect(read.asks![0]!.crew).toBe(numberPair.crew);
      expect(read.asks![0]!.odd).toBe("");
      expect(read.answers![0]).toEqual(Object.fromEntries(players.map((p) => [p, "7"])));
    });

    it("everything shows once the game is over", () => {
      let s = IM.skipTalk(answerAll(IM.skipTalk(answerAll(s0), 2), "Pineapple", 3), 4);
      for (const p of players) s = IM.accuse(s, p, p === s.imposter ? crew(s)[0]! : s.imposter, 5);
      expect(IM.redactFor(s, c).asks![1]).toEqual(wordPair);
    });
  });

  it("the question bank has matching kinds, unique ids, and no repeats", () => {
    expect(new Set(ASK_PAIRS.map((p) => p.id)).size).toBe(ASK_PAIRS.length);
    expect(ASK_PAIRS.length).toBeGreaterThanOrEqual(50);
    for (const p of ASK_PAIRS) expect(p.crew).not.toBe(p.odd);
  });

  it("word mode is untouched", () => {
    const s = IM.init({ players, pool: [{ id: "a", name: "Alpha", universe: "u", archetype: "x", stats: {}, tags: [] }, { id: "b", name: "Beta", universe: "u", archetype: "x", stats: {}, tags: [] }], topic: "T", rounds: 1, ending: "guess", seed: 1, now: 0 });
    expect(s.mode).toBeUndefined();
    expect(s.phase).toBe("clue");
  });
});
