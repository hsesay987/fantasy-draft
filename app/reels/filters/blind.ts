// Blind Rank as a reel filter: the item to place over the player's head, their ranking in a grid under their face. Solo games only.
import { accuracy, currentItemId, type BlindState } from "../../topicDraft/formats/blind";
import { REEL_W } from "../frame";
import { PX, type Shape } from "../shapes";

export type ReelItem = { name: string; src: string | null };

const TOP = 80, BAND = 420, GRID_TOP = 800, GRID_BOTTOM = 1180, GAP = 10, LEFT = 24, COL_W = (REEL_W - LEFT * 3) / 2;

/** The ranks as a two-column grid under the face: 1 to half down the left, the rest down the right. */
function cells(n: number) {
  const rows = Math.ceil(n / 2);
  const h = Math.min(90, (GRID_BOTTOM - GRID_TOP - GAP * (rows - 1)) / rows);
  return Array.from({ length: n }, (_, i) => ({ x: i < rows ? LEFT : LEFT * 2 + COL_W, y: GRID_TOP + (i % rows) * (h + GAP), h }));
}

/**
 * The ranking. Open slots carry `slot:<rank>` when tappable. With `truth` (the end), each name is green where it matches the
 * real order, and otherwise says where it really goes.
 */
function grid(order: (string | null)[], byId: (id: string) => ReelItem | null, tappable: boolean, truth?: string[]): Shape[] {
  return cells(order.length).flatMap(({ x, y, h }, i) => {
    const id = order[i];
    const name = id ? byId(id)?.name ?? "?" : null;
    const real = truth && id ? truth.indexOf(id) : -1;
    const right = !!truth && real === i;
    const out: Shape[] = [
      { kind: "box", x, y, w: COL_W, h, fill: right ? PX.mint : name ? PX.panel : PX.ink + "99", stroke: truth && !right ? PX.rose : name ? PX.gold : PX.lav, line: name ? 4 : 3, ...(tappable && !name ? { id: `slot:${i}` } : {}) },
      { kind: "text", x: x + 30, y: y + h / 2, text: String(i + 1), size: Math.min(30, h * 0.45), color: right ? PX.ink : PX.gold, align: "center" },
    ];
    if (name) out.push({ kind: "text", x: x + 60, y: y + h / 2, text: name, size: Math.min(26, h * 0.36), color: right ? PX.ink : PX.fg, maxW: COL_W - (truth && !right ? 130 : 72), font: "body" });
    if (truth && !right && real >= 0) out.push({ kind: "text", x: x + COL_W - 12, y: y + h / 2, text: `real #${real + 1}`, size: Math.min(18, h * 0.3), color: PX.rose, align: "right" });
    return out;
  });
}

/**
 * The filter for a solo Blind Rank state. `truth` (best first) is only passed once the game is done: the real order and the
 * accuracy show then and never before. The middle of the frame stays clear for the player's face.
 */
export function blindLayout(s: BlindState, byId: (id: string) => ReelItem | null, truth?: string[]): Shape[] {
  const me = s.players[0]!;
  const order = s.ranks[me]!;
  if (s.done) {
    const real = truth ?? [];
    return [
      { kind: "box", x: LEFT, y: TOP, w: REEL_W - LEFT * 2, h: BAND - TOP - 20, fill: PX.ink + "cc", stroke: PX.gold, line: 6 },
      { kind: "text", x: REEL_W / 2, y: 190, text: `${Math.round(accuracy(order, real))}% right`, size: 64, color: PX.gold, align: "center" },
      { kind: "text", x: REEL_W / 2, y: 280, text: "Blind Rank", size: 32, color: PX.fg, align: "center" },
      { kind: "text", x: REEL_W / 2, y: 345, text: "Your order vs the real one", size: 22, color: PX.lav, align: "center" },
      ...grid(order, byId, false, real),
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
    ...grid(order, byId, true),
  ];
}
