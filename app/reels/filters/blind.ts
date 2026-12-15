// Blind Rank as a reel filter: the item to place over the player's head, their ranking down the left. Solo games only.
import { accuracy, currentItemId, type BlindState } from "../../topicDraft/formats/blind";
import { REEL_W } from "../frame";
import { PX, type Shape } from "../shapes";

export type ReelItem = { name: string; src: string | null };

const TOP = 80, BAND = 420, SLOTS_TOP = 480, SLOTS_BOTTOM = 1180, GAP = 10, LEFT = 24;

function slots(n: number) {
  const h = Math.min(110, (SLOTS_BOTTOM - SLOTS_TOP - GAP * (n - 1)) / n);
  return Array.from({ length: n }, (_, i) => ({ y: SLOTS_TOP + i * (h + GAP), h }));
}

/** One column of ranked names (the player's, or the real order at the end). Open slots carry `slot:<rank>` when tappable. */
function column(order: (string | null)[], byId: (id: string) => ReelItem | null, x: number, w: number, tappable: boolean, tint: string): Shape[] {
  return slots(order.length).flatMap(({ y, h }, i) => {
    const id = order[i];
    const name = id ? byId(id)?.name ?? "?" : null;
    const out: Shape[] = [
      { kind: "box", x, y, w, h, fill: name ? tint : PX.ink + "99", stroke: name ? PX.gold : PX.lav, line: name ? 4 : 3, ...(tappable && !name ? { id: `slot:${i}` } : {}) },
      { kind: "text", x: x + 36, y: y + h / 2, text: String(i + 1), size: Math.min(34, h * 0.45), color: PX.gold, align: "center" },
    ];
    if (name) out.push({ kind: "text", x: x + 72, y: y + h / 2, text: name, size: Math.min(30, h * 0.38), color: PX.fg, maxW: w - 88, font: "body" });
    return out;
  });
}

/**
 * The filter for a solo Blind Rank state. `truth` (best first) is only passed once the game is done: the real order and the
 * accuracy show then and never before.
 */
export function blindLayout(s: BlindState, byId: (id: string) => ReelItem | null, truth?: string[]): Shape[] {
  const me = s.players[0]!;
  const order = s.ranks[me]!;
  if (s.done) {
    const half = (REEL_W - LEFT * 3) / 2;
    const real = truth ?? [];
    return [
      { kind: "box", x: LEFT, y: TOP, w: REEL_W - LEFT * 2, h: BAND - TOP - 20, fill: PX.ink + "cc", stroke: PX.gold, line: 6 },
      { kind: "text", x: REEL_W / 2, y: 190, text: `${Math.round(accuracy(order, real))}% right`, size: 64, color: PX.gold, align: "center" },
      { kind: "text", x: REEL_W / 2, y: 300, text: "Blind Rank", size: 32, color: PX.fg, align: "center" },
      { kind: "text", x: LEFT + half / 2, y: SLOTS_TOP - 28, text: "Your order", size: 24, color: PX.lav, align: "center" },
      { kind: "text", x: LEFT * 2 + half * 1.5, y: SLOTS_TOP - 28, text: "Real order", size: 24, color: PX.lav, align: "center" },
      ...column(order, byId, LEFT, half, false, PX.panel),
      ...column(real, byId, LEFT * 2 + half, half, false, PX.panel2),
    ];
  }
  const id = currentItemId(s);
  const item = id ? byId(id) : null;
  const pic = 250;
  return [
    { kind: "text", x: REEL_W / 2, y: TOP + 10, text: "Where does it go?", size: 26, color: PX.fg, align: "center" },
    { kind: "picture", x: (REEL_W - pic) / 2, y: TOP + 40, w: pic, h: pic, src: item?.src ?? null, label: item?.name ?? "?" },
    { kind: "box", x: LEFT, y: TOP + pic + 52, w: REEL_W - LEFT * 2, h: 50, fill: PX.ink + "cc" },
    { kind: "text", x: REEL_W / 2, y: TOP + pic + 77, text: item?.name ?? "", size: 30, color: PX.gold, align: "center", maxW: REEL_W - LEFT * 4, font: "body" },
    ...column(order, byId, LEFT, Math.round(REEL_W * 0.6), true, PX.panel),
  ];
}
