import { describe, expect, it } from "vitest";
import * as P from "../../topicDraft/formats/position";
import { overFace, type Shape } from "../shapes";
import { positionLayout } from "./position";

const ids = Array.from({ length: 12 }, (_, i) => `i${i}`);
const name = (id: string) => `Hero ${id.slice(1)}`;
const fit = (id: string) => Number(id.slice(1)) * 5;
const dealt = (players = ["You"]) => P.init({ players, roles: P.STD_ROLES, poolIds: ids, seed: 3 });
const rolled = () => P.init({ players: ["You"], roles: P.STD_ROLES, poolIds: ids, seed: 3, roll: { n: 3 } });
const texts = (s: Shape[]) => s.flatMap((x) => (x.kind === "text" ? [x.text] : []));
const tapIds = (s: Shape[]) => s.flatMap((x) => (x.id ? [x.id] : []));
const view = (s: P.PositionState) => ({ s, me: "You", name, fit });

describe("positionLayout", () => {
  it("asks for the first open role and offers the hand", () => {
    const s = dealt();
    const out = positionLayout(view(s));
    expect(texts(out)).toEqual(expect.arrayContaining(["Positions · 1/5", "Captain", "Pick your Captain"]));
    expect(tapIds(out)).toEqual(s.hands.You!.map((id) => `opt:${id}`));
  });

  it("lists filled roles and drops used picks from the options", () => {
    let s = dealt();
    const first = s.hands.You![0]!;
    s = P.assign(s, "You", "captain", first);
    const out = positionLayout(view(s));
    expect(texts(out)).toEqual(expect.arrayContaining(["Positions · 2/5", "Strategist", `Captain: ${name(first)}`]));
    expect(tapIds(out)).not.toContain(`opt:${first}`);
  });

  it("offers the roll in random-roll mode, and waits while it rolls", () => {
    let s = rolled();
    expect(texts(positionLayout(view(s)))).toContain("Rolling…");
    s = P.rollRole(s, "You", "captain");
    expect(tapIds(positionLayout(view(s)))).toEqual(s.roll!.offers.You!.captain!.map((id) => `opt:${id}`));
  });

  it("asks to lock in when the lineup is full, then waits for rivals", () => {
    let s = P.autoAssign(dealt(["You", "Rival AI"]), "You", (id) => ({ id, name: name(id), universe: "u", stats: {} }) as never);
    expect(tapIds(positionLayout(view(s)))).toEqual(["lock"]);
    s = P.lock(s, "You");
    const out = positionLayout(view(s));
    expect(texts(out)).toContain("Waiting for Rival AI…");
    expect(tapIds(out)).toEqual([]);
  });

  it("ends on the lineup with each fit and the average", () => {
    let s = P.autoAssign(dealt(), "You", (id) => ({ id, name: name(id), universe: "u", stats: {} }) as never);
    s = P.lock(s, "You");
    const out = positionLayout(view(s));
    const avg = Math.round(P.STD_ROLES.reduce((a, r) => a + fit(s.assign.You![r.id]!), 0) / 5);
    expect(texts(out)).toEqual(expect.arrayContaining(["Your lineup", `Average fit ${avg}`, String(fit(s.assign.You!.captain!))]));
  });

  it("leaves the face clear in every phase", () => {
    let s = dealt(["You", "Rival AI"]);
    expect(overFace(positionLayout(view(s)))).toEqual([]);
    expect(overFace(positionLayout(view(rolled())))).toEqual([]);
    s = P.autoAssign(s, "You", (id) => ({ id, name: name(id), universe: "u", stats: {} }) as never);
    expect(overFace(positionLayout(view(s)))).toEqual([]);
    s = P.lock(s, "You");
    expect(overFace(positionLayout(view(s)))).toEqual([]);
    s = P.lock(P.autoAssign(s, "Rival AI", (id) => ({ id, name: name(id), universe: "u", stats: {} }) as never), "Rival AI");
    expect(s.done).toBe(true);
    expect(overFace(positionLayout(view(s)))).toEqual([]);
  });
});
