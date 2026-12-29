"use client";

// The chain itself, shared by the daily and the room game: the numbered stops, and the box that finds the next person.
import { useCallback } from "react";
import { CharacterAvatar } from "../components/CharacterAvatar";
import { linkReason, personOf, searchPeople, spanOf, type ChainGraph, type ChainPerson } from "../topicDraft/chain/rules";
import type { ChainTopic } from "../topicDraft/chain/topics";
import { DEGREES } from "./DegreeSky";
import { photoOf } from "./photos";
import { useLookup } from "./useLookup";

export const nameIn = (g: ChainGraph, id: string) => personOf(g, id)?.[1] ?? id;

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
  const find = useCallback((typed: string) => searchPeople(g, typed), [g]);
  const { active, hits, pick, input, missed } = useLookup({ id: "dc-hits", option: (i) => `dc-hit-${i}`, find, onPick });
  return (
    <li className="next">
      <label htmlFor="dc-name">Who {meta.ask} {nameIn(g, last)}?</label>
      <input id="dc-name" {...input} placeholder={`Type ${/^[aeiou]/.test(meta.person) ? "an" : "a"} ${meta.person}'s name`} />
      {hits.length > 0 && (
        <ul id="dc-hits" role="listbox" aria-label="Matching names">
          {hits.map((p, i) => (
            <li key={p[0]} id={`dc-hit-${i}`} role="option" aria-selected={i === active} className={i === active ? "on" : ""} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(p)}>
              <b>{p[1]}</b><span>{spanOf(g, p)}</span>
            </li>
          ))}
        </ul>
      )}
      {missed && <p className="none">No {meta.person} by that name. Check the spelling.</p>}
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
