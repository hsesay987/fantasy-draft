// Keep or Delete as a reel filter: the reveal (picture and name) over the player's head; Keep and Delete to tap, and
// what has been kept so far, under their face. Against AI rivals their turns play out on the filter too.
import * as K from "../../topicDraft/formats/keep";
import { REEL_W } from "../frame";
import { PX, wrapText, type Shape } from "../shapes";
import type { ReelItem } from "./blind";

/** `me`: the person filming; `item` looks up the name and drawable picture of a reveal. */
export type KeepReelView = { s: K.KeepState; me: string; item: (id: string) => ReelItem | null };

const LEFT = 24, W = REEL_W - LEFT * 2, LOW = 790, PIC = 236;

export function keepLayout({ s, me, item }: KeepReelView): Shape[] {
  const out: Shape[] = [{ kind: "box", x: LEFT, y: 80, w: W, h: 350, fill: PX.ink + "cc", stroke: PX.gold, line: 6 }];
  const t = (text: string, x: number, y: number, size: number, color: string, align: "left" | "center" | "right" = "center", font?: "body") =>
    out.push({ kind: "text", x, y, text, size, color, align, maxW: W - 48, ...(font ? { font } : {}) });
  const kept = (s.keeps[me] ?? []).map((id) => item(id)?.name ?? "?");

  if (s.done) {
    t("Your team", REEL_W / 2, 200, 56, PX.gold);
    t(`${kept.length} kept`, REEL_W / 2, 290, 30, PX.fg);
    const rows = Math.ceil(kept.length / 2), rowH = Math.min(64, (1180 - LOW - 20) / Math.max(1, rows));
    out.push({ kind: "box", x: LEFT, y: LOW, w: W, h: 20 + rows * rowH, fill: PX.ink + "cc", stroke: PX.lav, line: 3 });
    kept.forEach((name, i) => out.push({ kind: "text", x: LEFT + (i % 2 === 0 ? W / 4 : (W * 3) / 4), y: LOW + 10 + rowH / 2 + Math.floor(i / 2) * rowH, text: name, size: 24, color: PX.mint, align: "center", maxW: W / 2 - 24, font: "body" }));
    return out;
  }

  const id = K.currentItemId(s)!;
  const it = item(id);
  out.push({ kind: "text", x: LEFT + 24, y: 112, text: `Keep or Delete · ${K.revealIndex(s) + 1}/${s.queue.length}`, size: 22, color: PX.lav, maxW: W - 200 });
  out.push({ kind: "text", x: LEFT + W - 24, y: 112, text: `${kept.length}/${s.size} kept`, size: 22, color: PX.gold, align: "right" });
  out.push({ kind: "picture", x: (REEL_W - PIC) / 2, y: 136, w: PIC, h: PIC, src: it?.src ?? null, label: it?.name ?? "?" });
  t(it?.name ?? "?", REEL_W / 2, 402, 30, PX.fg, "center", "body");

  const turn = K.turnPlayer(s);
  if (turn !== me) {
    out.push({ kind: "box", x: LEFT, y: LOW, w: W, h: 120, fill: PX.ink + "cc", stroke: PX.lav, line: 3 });
    t(`${turn} is deciding…`, REEL_W / 2, LOW + 60, 30, PX.gold);
  } else {
    const forced = K.forced(s), bw = (W - 16) / 2;
    const button = (x: number, label: string, fill: string, tap: string, on: boolean) => {
      out.push({ kind: "box", x, y: LOW, w: bw, h: 130, fill: on ? fill : PX.panel, stroke: PX.ink, line: 4, ...(on ? { id: tap } : {}) });
      t(label, x + bw / 2, LOW + 65, 40, on ? PX.ink : PX.lav);
    };
    button(LEFT, "Keep", PX.mint, "keep", forced !== "delete");
    button(LEFT + bw + 16, "Delete", PX.rose, "delete", forced !== "keep");
    if (forced) t(forced === "keep" ? "Running out: this one stays." : "Roster full: this one goes.", REEL_W / 2, LOW + 165, 22, PX.gold, "center", "body");
  }
  if (kept.length) {
    const lines = wrapText(`Kept: ${kept.join(", ")}`, 38).slice(0, 3);
    out.push({ kind: "box", x: LEFT, y: LOW + 195, w: W, h: 20 + lines.length * 40, fill: PX.ink + "cc" });
    lines.forEach((l, i) => t(l, REEL_W / 2, LOW + 225 + i * 40, 22, PX.fg, "center", "body"));
  }
  return out;
}
