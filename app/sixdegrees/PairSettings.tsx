"use client";

// Six Degrees' pair settings, shared by solo practice and the room's setup panel: how hard, which years, which team, and
// a pair of your own. Plain styles here; the solo page's pixel look restyles the same classes in pixel.css.
import { useId, useMemo, useState } from "react";
import { Chip } from "../components/ui";
import { CHAIN_ERAS, CHAIN_LEVELS, checkPair, eraName, levelOf, searchTeams, teamsOf, type ChainPick } from "../topicDraft/chain/deal";
import { searchPeople, spanOf, type ChainGraph, type ChainPerson } from "../topicDraft/chain/rules";
import type { ChainTopic } from "../topicDraft/chain/topics";

const box = "w-full min-h-11 rounded-xl border border-white/15 bg-black/30 px-3 text-base text-white outline-none focus:border-secondary";

/** A typed search over a list, picked with a tap or the keyboard. */
function Lookup<T>({ label, placeholder, find, show, onPick, none }: { label: string; placeholder: string; find: (typed: string) => T[]; show: (x: T) => [string, string?]; onPick: (x: T) => void; none: string }) {
  const id = useId(), [typed, setTyped] = useState(""), [active, setActive] = useState(0);
  const hits = useMemo(() => find(typed), [find, typed]);
  const pick = (x: T) => { setTyped(""); setActive(0); onPick(x); };
  return (
    <div className="sd-find relative">
      <label htmlFor={id} className="mb-1 block text-sm text-muted-foreground">{label}</label>
      <input id={id} className={box} value={typed} placeholder={placeholder} autoComplete="off" autoCorrect="off" spellCheck={false}
        role="combobox" aria-expanded={hits.length > 0} aria-controls={`${id}-hits`} aria-autocomplete="list" aria-activedescendant={hits.length ? `${id}-${active}` : undefined}
        onChange={(e) => { setTyped(e.target.value); setActive(0); }}
        onKeyDown={(e) => {
          if (e.key === "Escape") return setTyped("");
          if (!hits.length) return;
          if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setActive((active + (e.key === "ArrowDown" ? 1 : hits.length - 1)) % hits.length); }
          if (e.key === "Enter") { e.preventDefault(); pick(hits[active]!); }
        }} />
      {hits.length > 0 && (
        <ul id={`${id}-hits`} role="listbox" aria-label={label} className="mt-1 grid gap-1 rounded-xl border border-white/10 bg-black/60 p-1">
          {hits.map((x, i) => {
            const [main, sub] = show(x);
            return (
              <li key={main + i} id={`${id}-${i}`} role="option" aria-selected={i === active} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(x)}
                className={`flex min-h-11 cursor-pointer flex-wrap items-baseline justify-between gap-x-3 rounded-lg px-3 py-2 ${i === active ? "on bg-white/15" : "hover:bg-white/10"}`}>
                <b>{main}</b>{sub && <span className="text-sm text-muted-foreground">{sub}</span>}
              </li>
            );
          })}
        </ul>
      )}
      {typed.trim().length > 1 && !hits.length && <p className="none mt-1 text-sm text-muted-foreground">{none}</p>}
    </div>
  );
}

/** Difficulty, era and (sports, one topic) a team. `g` is null when the room mixes topics: then there is no team to pick. */
export function PairSettings({ g, pick, onChange }: { g: ChainGraph | null; pick: ChainPick; onChange: (p: ChainPick) => void }) {
  const level = levelOf(pick.level), teams = g ? teamsOf(g).length > 0 : false;
  const findTeam = useMemo(() => (typed: string) => (g ? searchTeams(g, typed) : []), [g]);
  return (
    <div className="sd-settings grid gap-4">
      <div>
        <p className="mb-2 text-sm font-semibold">Difficulty</p>
        <div className="flex flex-wrap gap-2">{CHAIN_LEVELS.map((l) => <Chip key={l.id} selected={level === l.id} onClick={() => onChange({ ...pick, level: l.id })}>{l.title}</Chip>)}</div>
        <p className="mt-1 text-sm text-muted-foreground">{CHAIN_LEVELS.find((l) => l.id === level)!.blurb}</p>
      </div>
      <div>
        <p className="mb-2 text-sm font-semibold">Era</p>
        <div className="flex flex-wrap gap-2">{CHAIN_ERAS.map((e) => <Chip key={e} selected={(pick.era ?? 0) === e} onClick={() => onChange({ ...pick, era: e })}>{eraName(e)}</Chip>)}</div>
        <p className="mt-1 text-sm text-muted-foreground">{pick.era ? `Both people were still playing in ${pick.era} or later.` : "Anyone, from any year in the records."}</p>
      </div>
      {teams && (
        <div>
          <p className="mb-2 text-sm font-semibold">Team</p>
          {pick.team ? (
            <div className="flex flex-wrap items-center gap-2"><Chip selected>{pick.team}</Chip><Chip onClick={() => onChange({ ...pick, team: undefined })}>Any team</Chip></div>
          ) : (
            <Lookup label="Both people played for" placeholder="Any team. Type to pick one" find={findTeam} show={(t: string) => [t]} onPick={(t) => onChange({ ...pick, team: t })} none="No team by that name in our records." />
          )}
        </div>
      )}
    </div>
  );
}

/** Two names typed in, checked to link within `most` links. Calls back with the pair and its shortest chain. */
export function OwnPair({ g, meta, most, action, onPair }: { g: ChainGraph; meta: ChainTopic; most: number; action: string; onPair: (a: string, b: string) => void }) {
  const [a, setA] = useState<ChainPerson | null>(null), [b, setB] = useState<ChainPerson | null>(null), [error, setError] = useState<string | null>(null);
  const find = useMemo(() => (typed: string) => searchPeople(g, typed), [g]);
  const show = (p: ChainPerson): [string, string] => [p[1], spanOf(g, p)];
  const end = (p: ChainPerson | null, set: (p: ChainPerson | null) => void, label: string) =>
    p ? <div className="flex flex-wrap items-center gap-2"><span className="text-sm text-muted-foreground">{label}</span><Chip selected>{p[1]}</Chip><Chip onClick={() => { set(null); setError(null); }}>Change</Chip></div>
      : <Lookup label={label} placeholder={`Type ${/^[aeiou]/.test(meta.person) ? "an" : "a"} ${meta.person}'s name`} find={find} show={show} onPick={(x) => { set(x); setError(null); }} none={`No ${meta.person} by that name. Check the spelling.`} />;
  const go = () => {
    if (!a || !b) return setError("Pick both people from the list");
    const r = checkPair(g, a[0], b[0], most);
    if ("error" in r) return setError(r.error);
    setA(null); setB(null); setError(null);
    onPair(a[0], b[0]);
  };
  return (
    <div className="sd-own grid gap-3">
      {end(a, setA, "From")}
      {end(b, setB, "To")}
      {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
      <div><button type="button" onClick={go} disabled={!a || !b} className="sd-own-go min-h-11 rounded-full border border-secondary bg-primary/30 px-4 text-sm font-semibold disabled:opacity-50">{action}</button></div>
    </div>
  );
}

/** "Easy · 2000 on · Chicago Bears", or null for the defaults. */
export function pickLabel(pick: ChainPick): string | null {
  const bits = [levelOf(pick.level) !== "normal" ? CHAIN_LEVELS.find((l) => l.id === levelOf(pick.level))!.title : "", pick.era ? eraName(pick.era) : "", pick.team ?? ""].filter(Boolean);
  return bits.length ? bits.join(" · ") : null;
}
