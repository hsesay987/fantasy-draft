// Positions as a reel filter: the role being filled and the lineup so far over the player's head; the picks to tap
// under their face. Fit scores show only once a role is filled (on the end card), as in the game.
import * as P from "../../topicDraft/formats/position";
import { REEL_W } from "../frame";
import { PX, type Shape } from "../shapes";

/** `me`: the person filming; `name` and `fit` (0-100 for a role) look up a pick. */
export type PositionReelView = { s: P.PositionState; me: string; name: (id: string) => string; fit: (id: string, role: P.Role) => number };

const LEFT = 24, W = REEL_W - LEFT * 2, LOW = 790;

/** The picks on offer for the role being filled: the unused hand, or this role's roll. Null while it is rolling. */
export function positionOptions(s: P.PositionState, me: string, roleId: string): string[] | null {
  const mine = s.assign[me] ?? {};
  if (!s.roll) return s.hands[me]!.filter((id) => !Object.values(mine).includes(id));
  const offer = s.roll.offers[me]?.[roleId];
  if (!offer) return null;
  const taken = new Set(Object.values(s.assign).flatMap((a) => Object.values(a)));
  return offer.filter((id) => !taken.has(id));
}

export function positionLayout({ s, me, name, fit }: PositionReelView): Shape[] {
  const out: Shape[] = [{ kind: "box", x: LEFT, y: 80, w: W, h: 350, fill: PX.ink + "cc", stroke: PX.gold, line: 6 }];
  const t = (text: string, x: number, y: number, size: number, color: string, align: "left" | "center" | "right" = "center", font?: "body") =>
    out.push({ kind: "text", x, y, text, size, color, align, maxW: W - 48, ...(font ? { font } : {}) });
  const mine = s.assign[me] ?? {};

  if (s.done) {
    const fits = s.roles.map((r) => (mine[r.id] ? fit(mine[r.id]!, r) : 0));
    t("Your lineup", REEL_W / 2, 200, 56, PX.gold);
    t(`Average fit ${Math.round(fits.reduce((a, b) => a + b, 0) / Math.max(1, fits.length))}`, REEL_W / 2, 290, 30, PX.fg);
    const rowH = 64;
    out.push({ kind: "box", x: LEFT, y: LOW, w: W, h: 20 + s.roles.length * rowH, fill: PX.ink + "cc", stroke: PX.lav, line: 3 });
    s.roles.forEach((r, i) => {
      const y = LOW + 10 + rowH / 2 + i * rowH;
      out.push({ kind: "text", x: LEFT + 24, y, text: r.label, size: 20, color: PX.lav, align: "left", maxW: 190 });
      out.push({ kind: "text", x: LEFT + 224, y, text: mine[r.id] ? name(mine[r.id]!) : "—", size: 24, color: PX.fg, align: "left", maxW: W - 340, font: "body" });
      out.push({ kind: "text", x: LEFT + W - 24, y, text: String(Math.round(fits[i]!)), size: 28, color: PX.mint, align: "right" });
    });
    return out;
  }

  const open = s.roles.find((r) => !mine[r.id]);
  const filled = s.roles.filter((r) => mine[r.id]);
  out.push({ kind: "text", x: LEFT + 24, y: 112, text: `Positions · ${Math.min(filled.length + 1, s.roles.length)}/${s.roles.length}`, size: 22, color: PX.lav, maxW: W - 48, align: "left" });
  t(open ? open.label : "Lineup full", REEL_W / 2, 175, 52, PX.gold);
  filled.slice(-5).forEach((r, i) => t(`${r.label}: ${name(mine[r.id]!)}`, REEL_W / 2, 240 + i * 38, 22, PX.fg, "center", "body"));

  const panel = (h: number) => out.push({ kind: "box", x: LEFT, y: LOW, w: W, h, fill: PX.ink + "cc", stroke: PX.lav, line: 3 });
  if (s.locked[me]) {
    panel(120);
    t(`Waiting for ${s.players.filter((p) => !s.locked[p]).join(", ")}…`, REEL_W / 2, LOW + 60, 28, PX.gold);
    return out;
  }
  if (!open) {
    out.push({ kind: "box", x: LEFT, y: LOW, w: W, h: 130, fill: PX.mint, stroke: PX.ink, line: 4, id: "lock" });
    t("Lock in", REEL_W / 2, LOW + 65, 44, PX.ink);
    return out;
  }
  const opts = positionOptions(s, me, open.id);
  if (!opts) {
    panel(120);
    t("Rolling…", REEL_W / 2, LOW + 60, 32, PX.gold);
    return out;
  }
  t(`Pick your ${open.label}`, REEL_W / 2, LOW + 18, 24, PX.fg, "center", "body");
  const cols = 2, gap = 12, bw = (W - gap) / cols, rows = Math.ceil(opts.length / cols), bh = Math.min(84, (1180 - LOW - 44 - gap * rows) / Math.max(1, rows));
  opts.forEach((id, i) => {
    const x = LEFT + (i % cols) * (bw + gap), y = LOW + 44 + Math.floor(i / cols) * (bh + gap);
    out.push({ kind: "box", x, y, w: bw, h: bh, fill: PX.panel, stroke: PX.lav, line: 3, id: `opt:${id}` });
    out.push({ kind: "text", x: x + bw / 2, y: y + bh / 2, text: name(id), size: 24, color: PX.fg, align: "center", maxW: bw - 20, font: "body" });
  });
  return out;
}
