// Loadout as a reel filter (random-roll mode): the budget, the boss and the slot being shopped over the player's head,
// with what has been bought; the rolled options and their prices to tap under their face. The end shows the loadout
// and its score.
import * as L from "../../topicDraft/formats/loadout";
import { REEL_W } from "../frame";
import { PX, type Shape } from "../shapes";

/** `me`: the person filming; `mystery` hides the boss until the end, as the game does. */
export type LoadoutReelView = { s: L.LoadoutState; me: string; mystery?: boolean };

const LEFT = 24, W = REEL_W - LEFT * 2, LOW = 790;

const find = (slot: L.LoadoutSlot, id: string) => L.poolItems(slot.pool).find((i) => i.id === id);

export function loadoutLayout({ s, me, mystery }: LoadoutReelView): Shape[] {
  const out: Shape[] = [{ kind: "box", x: LEFT, y: 80, w: W, h: 350, fill: PX.ink + "cc", stroke: PX.gold, line: 6 }];
  const t = (text: string, x: number, y: number, size: number, color: string, align: "left" | "center" | "right" = "center", font?: "body") =>
    out.push({ kind: "text", x, y, text, size, color, align, maxW: W - 48, ...(font ? { font } : {}) });
  const { mission } = s;
  const bought = mission.slots.flatMap((slot) => { const item = L.itemFor(s, me, slot.id); return item ? [{ slot, item }] : []; });

  if (s.done) {
    const sc = L.scoreLoadout(mission, bought);
    t("Your loadout", REEL_W / 2, 200, 56, PX.gold);
    t(`Score ${Math.round(sc.total)} · ${sc.covered.length}/${mission.boss.weaknesses.length} weak spots`, REEL_W / 2, 290, 28, PX.fg);
    const rowH = 64;
    out.push({ kind: "box", x: LEFT, y: LOW, w: W, h: 20 + mission.slots.length * rowH, fill: PX.ink + "cc", stroke: PX.lav, line: 3 });
    mission.slots.forEach((slot, i) => {
      const y = LOW + 10 + rowH / 2 + i * rowH, it = bought.find((b) => b.slot.id === slot.id)?.item;
      out.push({ kind: "text", x: LEFT + 24, y, text: slot.label, size: 18, color: PX.lav, align: "left", maxW: 200 });
      out.push({ kind: "text", x: LEFT + 234, y, text: it?.name ?? "—", size: 22, color: PX.fg, align: "left", maxW: W - 340, font: "body" });
      out.push({ kind: "text", x: LEFT + W - 24, y, text: it ? `$${L.priceOf(it, slot.priceStat)}` : "", size: 26, color: PX.mint, align: "right" });
    });
    return out;
  }

  out.push({ kind: "text", x: LEFT + 24, y: 112, text: `Loadout · $${mission.budget - s.spent[me]!} left`, size: 22, color: PX.gold, align: "left", maxW: W / 2 });
  out.push({ kind: "text", x: LEFT + W - 24, y: 112, text: mystery ? "Mystery opponent" : `vs ${mission.boss.name}`, size: 22, color: PX.lav, align: "right", maxW: W / 2 - 24 });
  const slot = L.openSlots(s, me)[0];
  t(slot?.label ?? "All bought", REEL_W / 2, 175, 48, PX.gold);
  bought.slice(-5).forEach(({ slot: sl, item }, i) => t(`${sl.label}: ${item.name}`, REEL_W / 2, 240 + i * 38, 22, PX.fg, "center", "body"));

  const panel = (text: string) => {
    out.push({ kind: "box", x: LEFT, y: LOW, w: W, h: 120, fill: PX.ink + "cc", stroke: PX.lav, line: 3 });
    t(text, REEL_W / 2, LOW + 60, 30, PX.gold);
  };
  const turn = L.turnPlayer(s);
  if (turn !== me) { panel(`${turn} is shopping…`); return out; }
  const offer = slot ? s.roll?.offers[slot.id] : undefined;
  if (!slot || !offer) { panel("Rolling…"); return out; }

  t(`Buy a ${slot.label}`, REEL_W / 2, LOW + 18, 24, PX.fg, "center", "body");
  const bh = Math.min(100, (1180 - LOW - 44) / Math.max(1, offer.length) - 12);
  offer.forEach((id, i) => {
    const it = find(slot, id), y = LOW + 44 + i * (bh + 12), ok = L.validate(s, slot.id, id).ok;
    out.push({ kind: "box", x: LEFT, y, w: W, h: bh, fill: ok ? PX.panel : PX.ink, stroke: ok ? PX.lav : PX.dim, line: 3, ...(ok ? { id: `opt:${id}` } : {}) });
    out.push({ kind: "text", x: LEFT + 24, y: y + bh / 2, text: it?.name ?? "?", size: 26, color: ok ? PX.fg : PX.dim, align: "left", maxW: W - 160, font: "body" });
    out.push({ kind: "text", x: LEFT + W - 24, y: y + bh / 2, text: it ? `$${L.priceOf(it, slot.priceStat)}` : "", size: 30, color: ok ? PX.mint : PX.dim, align: "right" });
  });
  return out;
}
