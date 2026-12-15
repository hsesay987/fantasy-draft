import { describe, expect, it } from "vitest";
import * as L from "../../topicDraft/formats/loadout";
import { overFace, type Shape } from "../shapes";
import { loadoutLayout } from "./loadout";

const mission = L.LOADOUT_PRESETS[0]!;
const game = (players = ["You"]) => L.init(mission, players, "snake", { n: 3, rerolls: 1, seed: 7 });
const texts = (s: Shape[]) => s.flatMap((x) => (x.kind === "text" ? [x.text] : []));
const tapIds = (s: Shape[]) => s.flatMap((x) => (x.id ? [x.id] : []));
const first = mission.slots[0]!;
const nameOf = (slot: L.LoadoutSlot, id: string) => L.poolItems(slot.pool).find((i) => i.id === id)!.name;

describe("loadoutLayout", () => {
  it("waits for the roll, then offers it with prices", () => {
    let s = game();
    const out = loadoutLayout({ s, me: "You" });
    expect(texts(out)).toEqual(expect.arrayContaining([`Loadout · $${mission.budget} left`, `vs ${mission.boss.name}`, first.label, "Rolling…"]));
    s = L.rollFor(s, first.id);
    const offer = s.roll!.offers[first.id]!;
    const rolled = loadoutLayout({ s, me: "You" });
    expect(tapIds(rolled)).toEqual(offer.map((id) => `opt:${id}`));
    const it = L.poolItems(first.pool).find((i) => i.id === offer[0])!;
    expect(texts(rolled)).toEqual(expect.arrayContaining([it.name, `$${L.priceOf(it, first.priceStat)}`]));
  });

  it("hides the boss in mystery mode", () => {
    const out = texts(loadoutLayout({ s: game(), me: "You", mystery: true }));
    expect(out).toContain("Mystery opponent");
    expect(out.join(" ")).not.toContain(mission.boss.name);
  });

  it("lists what was bought and moves to the next slot", () => {
    let s = L.rollFor(game(), first.id);
    const id = s.roll!.offers[first.id]![0]!;
    s = L.pick(s, first.id, id);
    const out = loadoutLayout({ s, me: "You" });
    expect(texts(out)).toEqual(expect.arrayContaining([mission.slots[1]!.label, `${first.label}: ${nameOf(first, id)}`]));
  });

  it("waits while an AI rival shops", () => {
    let s = L.rollFor(game(["You", "Rival AI"]), first.id);
    s = L.pick(s, first.id, s.roll!.offers[first.id]![0]!);
    const out = loadoutLayout({ s, me: "You" });
    expect(texts(out)).toContain("Rival AI is shopping…");
    expect(tapIds(out)).toEqual([]);
  });

  it("ends on the loadout with its score", () => {
    let s = game();
    while (!s.done) s = L.autoPick(s);
    const out = loadoutLayout({ s, me: "You" });
    const items = mission.slots.flatMap((slot) => { const item = L.itemFor(s, "You", slot.id); return item ? [{ slot, item }] : []; });
    const sc = L.scoreLoadout(mission, items);
    expect(texts(out)).toEqual(expect.arrayContaining(["Your loadout", `Score ${Math.round(sc.total)} · ${sc.covered.length}/${mission.boss.weaknesses.length} weak spots`]));
  });

  it("leaves the face clear in every phase", () => {
    let s = game(["You", "Rival AI"]);
    expect(overFace(loadoutLayout({ s, me: "You" }))).toEqual([]);
    s = L.rollFor(s, first.id);
    expect(overFace(loadoutLayout({ s, me: "You" }))).toEqual([]);
    s = L.pick(s, first.id, s.roll!.offers[first.id]![0]!);
    expect(overFace(loadoutLayout({ s, me: "You" }))).toEqual([]);
    while (!s.done) s = L.autoPick(s);
    expect(overFace(loadoutLayout({ s, me: "You" }))).toEqual([]);
  });
});
