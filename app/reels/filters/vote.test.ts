import { describe, expect, it } from "vitest";
import type { VoteState } from "../../topicDraft/formats/vote";
import { overFace, type Shape } from "../shapes";
import { voteLayout, type VoteReelView } from "./vote";

const card = { id: "c1", prompt: "Pineapple belongs on pizza", a: "Yes", b: "No" };
const base = (over: Partial<VoteState> = {}): VoteState => ({
  players: ["Ada", "Bo", "Cy"], deck: "hot", cards: [card], total: 5, round: 0, phase: "vote", votes: {}, guesses: {}, targets: {},
  history: [], points: { Ada: 0, Bo: 0, Cy: 0 }, showVotes: true, seed: 1, startedAt: 0, phaseAt: 0, done: false, ...over,
});
const view = (s: VoteState, me = "Ada"): VoteReelView => ({ s, me, title: "Hot Takes", gone: [] });
const texts = (shapes: Shape[]) => shapes.flatMap((x) => (x.kind === "text" ? [x.text] : []));
const ids = (shapes: Shape[]) => shapes.flatMap((x) => (x.id ? [x.id] : []));

describe("voteLayout", () => {
  it("leaves the player's face clear in every phase", () => {
    expect(overFace(voteLayout(view(base())))).toEqual([]);
    expect(overFace(voteLayout(view(base({ votes: { Ada: "a" } }))))).toEqual([]);
    const four = { Ada: ["Bo", "Cy", "Di", "Ed"] };
    expect(overFace(voteLayout(view(base({ phase: "guess", votes: { Ada: "a" }, targets: four }))))).toEqual([]);
    expect(overFace(voteLayout(view(base({ phase: "reveal", history: [{ votes: { Ada: "a", Bo: "b" }, guesses: {}, gained: { Ada: 1 }, nobodyGot: [] }] }))))).toEqual([]);
  });

  it("asks the card with two tappable ballots until this player votes", () => {
    const out = voteLayout(view(base()));
    expect(texts(out).join(" ")).toContain("Pineapple belongs on pizza");
    expect(texts(out)).toContain("Card 1 of 5");
    expect(ids(out)).toEqual(["side:a", "side:b"]);
    const voted = voteLayout(view(base({ votes: { Ada: "b", Bo: "a" } })));
    expect(ids(voted)).toEqual([]);
    expect(texts(voted)).toEqual(expect.arrayContaining(["X", "Waiting for 1 more…"]));
  });

  it("never shows how anyone else voted before the reveal", () => {
    const out = voteLayout(view(base({ votes: { Ada: "a", Bo: "b", Cy: "b" } })));
    expect(texts(out).filter((t) => /^\d+$/.test(t))).toEqual([]);
  });

  it("lets this player stamp a guess for each person they read", () => {
    const s = base({ phase: "guess", votes: { Ada: "a", Bo: "b", Cy: "a" }, targets: { Ada: ["Bo", "Cy"] }, guesses: { Ada: { Bo: "b" } } });
    const out = voteLayout(view(s));
    expect(texts(out)).toEqual(expect.arrayContaining(["How did they vote?", "Bo", "Cy"]));
    expect(ids(out)).toEqual(["guess:1:a", "guess:1:b"]);
  });

  it("opens the booths at the reveal with this player's points", () => {
    const s = base({ phase: "reveal", history: [{ votes: { Ada: "a", Bo: "b", Cy: "b" }, guesses: {}, gained: { Ada: 2 }, nobodyGot: [] }] });
    const out = voteLayout(view(s));
    expect(texts(out)).toEqual(expect.arrayContaining(["1", "2", "+2 for you"]));
    expect(ids(out)).toEqual([]);
    const shut = voteLayout(view({ ...s, showVotes: false }));
    expect(texts(shut)).not.toContain("2");
  });
});

describe("heldOn", () => {
  it("keeps showing the filmed card's reveal after the room moves on", async () => {
    const { heldOn } = await import("../VoteReel");
    const next = { id: "c2", prompt: "Cats over dogs", a: "Cats", b: "Dogs" };
    const s = base({ round: 1, cards: [card, next], phase: "vote", history: [{ votes: { Ada: "a", Bo: "b", Cy: "b" }, guesses: {}, gained: { Ada: 1 }, nobodyGot: [] }] });
    const out = voteLayout(view(heldOn(s, 0)));
    expect(texts(out).join(" ")).toContain("Pineapple belongs on pizza");
    expect(texts(out)).toContain("+1 for you");
    expect(heldOn(s, 1)).toBe(s);
  });
});
