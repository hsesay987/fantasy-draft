"use client";

// The chain itself, shared by the daily and the room game: the numbered stops, and the box that finds the next person.
import { useMemo, useState } from "react";
import { CharacterAvatar } from "../components/CharacterAvatar";
import { linkReason, personOf, searchPeople, seasonName, type ChainGraph, type ChainPerson } from "../topicDraft/chain/rules";
import type { ChainTopic } from "../topicDraft/chain/topics";
import { DEGREES } from "./DegreeSky";
import { photoOf } from "./photos";

export const nameIn = (g: ChainGraph, id: string) => personOf(g, id)?.[1] ?? id;
const years = (p: ChainPerson) => `${seasonName(p[2]).slice(0, 4)} to ${p[3]}`;

/** One list item per person, each with what links them to the one before. `end` is the target. */
export function ChainSteps({ g, ids, end }: { g: ChainGraph; ids: string[]; end: string }) {
  return ids.map((id, i) => (
    <li key={id} className={i === 0 || id === end ? "end" : ""}>
      {i > 0 && <span className="why">{linkReason(g, ids[i - 1]!, id)}</span>}
      <span className="who">{i === 0 || id === end ? <CharacterAvatar name={nameIn(g, id)} query={photoOf(nameIn(g, id))} size={44} /> : <i className={`deg ${i > DEGREES ? "far" : ""}`} aria-hidden>{i}°</i>}<b>{nameIn(g, id)}</b></span>
    </li>
  ));
}

/** "Who played with X?": type, then pick from the matches. Never hints at who links. */
export function ChainPicker({ g, meta, last, onPick }: { g: ChainGraph; meta: ChainTopic; last: string; onPick: (p: ChainPerson) => void }) {
  const [typed, setTyped] = useState("");
  const [active, setActive] = useState(0);
  const hits = useMemo(() => searchPeople(g, typed), [g, typed]);
  const pick = (p: ChainPerson) => { setTyped(""); setActive(0); onPick(p); };
  return (
    <li className="next">
      <label htmlFor="dc-name">Who played with {nameIn(g, last)}?</label>
      <input id="dc-name" value={typed} autoComplete="off" autoCorrect="off" spellCheck={false} placeholder={`Type a ${meta.person}'s name`}
        role="combobox" aria-expanded={hits.length > 0} aria-controls="dc-hits" aria-autocomplete="list" aria-activedescendant={hits.length ? `dc-hit-${active}` : undefined}
        onChange={(e) => { setTyped(e.target.value); setActive(0); }}
        onKeyDown={(e) => {
          if (e.key === "Escape") return setTyped("");
          if (!hits.length) return;
          if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setActive((active + (e.key === "ArrowDown" ? 1 : hits.length - 1)) % hits.length); }
          if (e.key === "Enter") { e.preventDefault(); pick(hits[active]!); }
        }} />
      {hits.length > 0 && (
        <ul id="dc-hits" role="listbox" aria-label="Matching names">
          {hits.map((p, i) => (
            <li key={p[0]} id={`dc-hit-${i}`} role="option" aria-selected={i === active} className={i === active ? "on" : ""} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(p)}>
              <b>{p[1]}</b><span>{years(p)}</span>
            </li>
          ))}
        </ul>
      )}
      {typed.trim().length > 1 && !hits.length && <p className="none">No {meta.person} by that name. Check the spelling.</p>}
    </li>
  );
}
export const focusPicker = () => document.getElementById("dc-name")?.focus();

/** The person the chain has to reach, shown under the box. */
export const ChainTarget = ({ g, id }: { g: ChainGraph; id: string }) => (
  <li className="end target"><span className="who"><CharacterAvatar key={id} name={nameIn(g, id)} query={photoOf(nameIn(g, id))} size={44} /><b>{nameIn(g, id)}</b></span></li>
);

/** What to say about a pick, the same words in both games. */
export function pickNote(g: ChainGraph, meta: ChainTopic, last: string, p: ChainPerson, result: "added" | "won" | "miss" | "repeat" | "full", max: number): { text: string; bad: boolean } {
  if (result === "repeat") return { text: `${p[1]} is already in the chain.`, bad: true };
  if (result === "full") return { text: `${max} links is the limit. Undo a few and try another way.`, bad: true };
  if (result === "miss") return { text: `${p[1]} and ${nameIn(g, last)}: ${meta.miss.toLowerCase()}. That's a miss.`, bad: true };
  return { text: `${p[1]} links: ${linkReason(g, last, p[0])}.`, bad: false };
}
