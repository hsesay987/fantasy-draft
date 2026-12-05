// What a community game's public page shows of its content. Quiz answers stay hidden: players would see them before playing.
import { fromContent } from "../create/lines";
import type { CustomHotAir, CustomKind, CustomSummit } from "../topicDraft/custom";

/** Preview lines: "# " starts a heading. A Summit board shows its clues without answers; Hot Air shows how many answers. */
export function previewLines(kind: CustomKind | string, content: unknown, title = "", description = ""): string[] {
  if (kind === "summit") return ((content as CustomSummit)?.categories ?? []).flatMap((c) => [`# ${c.name}`, ...c.clues.map((cl) => cl.q)]);
  if (kind === "hotair") return ((content as CustomHotAir)?.surveys ?? []).map((s) => `${s.q} · ${s.answers.length} answers`);
  return fromContent({ kind: kind as CustomKind, title, description, content: content as never }).body.split("\n").filter(Boolean);
}
