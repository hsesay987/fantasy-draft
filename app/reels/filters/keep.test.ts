import { describe, expect, it } from "vitest";
import * as K from "../../topicDraft/formats/keep";
import { overFace, type Shape } from "../shapes";
import { keepLayout } from "./keep";

const pool = Array.from({ length: 12 }, (_, i) => ({ id: `i${i}`, name: `Hero ${i}`, universe: "u", stats: { power: i } })) as never[];
const game = (players = ["You"]) => K.init({ players, pool, teamSize: 4, weights: { power: 1 }, seed: 5 });
const item = (id: string) => ({ name: `Hero ${id.slice(1)}`, src: null });
const texts = (s: Shape[]) => s.flatMap((x) => (x.kind === "text" ? [x.text] : []));
const ids = (s: Shape[]) => s.flatMap((x) => (x.id ? [x.id] : []));

describe("keepLayout", () => {
  it("shows the reveal with Keep and Delete to tap", () => {
    const s = game();
    const out = keepLayout({ s, me: "You", item });
    expect(texts(out)).toEqual(expect.arrayContaining([`Keep or Delete · 1/${s.queue.length}`, "0/4 kept", item(s.queue[0]!).name, "Keep", "Delete"]));
    expect(ids(out)).toEqual(["keep", "delete"]);
    expect(out.some((x) => x.kind === "picture")).toBe(true);
  });

  it("lists what has been kept and takes away the choice when forced", () => {
    let s = game();
    for (let i = 0; i < 4; i++) s = K.decide(s, true);
    expect(s.done).toBe(true);
    s = game();
    s = K.decide(s, true);
    s = K.decide(s, true);
    const out = keepLayout({ s, me: "You", item });
    expect(texts(out).join(" ")).toContain(`Kept: ${item(s.keeps.You![0]!).name}, ${item(s.keeps.You![1]!).name}`);
    let f = game();
    while (!K.forced(f)) f = K.decide(f, false);
    const forced = keepLayout({ s: f, me: "You", item });
    expect(ids(forced)).toEqual(["keep"]);
    expect(texts(forced)).toContain("Running out: this one stays.");
  });

  it("waits while an AI rival decides", () => {
    let s = game(["You", "Rival AI"]);
    s = K.decide(s, false);
    const out = keepLayout({ s, me: "You", item });
    expect(texts(out)).toContain("Rival AI is deciding…");
    expect(ids(out)).toEqual([]);
  });

  it("ends on the team that was kept", () => {
    let s = game();
    while (!s.done) s = K.decide(s, true);
    const out = keepLayout({ s, me: "You", item });
    expect(texts(out)).toEqual(expect.arrayContaining(["Your team", "4 kept", item(s.keeps.You![3]!).name]));
  });

  it("leaves the face clear while deciding, when forced, against the AI and at the end", () => {
    let s = game();
    expect(overFace(keepLayout({ s, me: "You", item }))).toEqual([]);
    s = K.decide(K.decide(K.decide(s, true), true), true);
    expect(overFace(keepLayout({ s, me: "You", item }))).toEqual([]);
    expect(overFace(keepLayout({ s: K.decide(game(["You", "Rival AI"]), true), me: "You", item }))).toEqual([]);
    while (!s.done) s = K.decide(s, true);
    expect(overFace(keepLayout({ s, me: "You", item }))).toEqual([]);
  });
});
