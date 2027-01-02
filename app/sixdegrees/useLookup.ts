import { useMemo, useState } from "react";

/** A typed search over a list, picked with a tap or the keyboard: what was found, and the props for its box. */
export function useLookup<T>({ id, option, find, onPick }: { id: string; option: (i: number) => string; find: (typed: string) => T[]; onPick: (x: T) => void }) {
  const [typed, setTyped] = useState("");
  const [active, setActive] = useState(0);
  const hits = useMemo(() => find(typed), [find, typed]);
  const pick = (x: T) => { setTyped(""); setActive(0); onPick(x); };
  const input = {
    value: typed, autoComplete: "off", autoCorrect: "off", spellCheck: false, role: "combobox",
    "aria-expanded": hits.length > 0, "aria-controls": id, "aria-autocomplete": "list" as const, "aria-activedescendant": hits.length ? option(active) : undefined,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => { setTyped(e.target.value); setActive(0); },
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === "Escape") return setTyped("");
      if (!hits.length) return;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setActive((active + (e.key === "ArrowDown" ? 1 : hits.length - 1)) % hits.length); }
      if (e.key === "Enter") { e.preventDefault(); pick(hits[active]!); }
    },
  };
  return { active, hits, pick, input, missed: typed.trim().length > 1 && !hits.length };
}
