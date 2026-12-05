"use client";

import { Chip } from "../components/ui";
import { MIX_ALL, togglePool } from "./poolToggle";
import { choosePool } from "./communityPicks";

export { togglePool };

type Option = { id: string; title: string; blurb?: string };

const card = (on: boolean) => `min-h-11 rounded-xl border p-3 text-left ${on ? "border-secondary bg-primary/25" : "border-white/10 bg-white/5 hover:bg-white/10"}`;

/**
 * Pick one or more topics or decks. At least one stays selected; "Mix all" picks every one. Options with a blurb show as cards.
 * `picks` are Community picks: community decks an admin added to the game. One plays alone, so it never mixes.
 */
export function PoolPicker({ options, value, onChange, picks = [] }: { options: Option[]; value: string[]; onChange: (ids: string[]) => void; picks?: Option[] }) {
  const ids = options.map((o) => o.id);
  const toggle = (id: string) => onChange(picks.length ? choosePool(value, id, ids) : togglePool(value, id, ids));
  const mixed = value.length === ids.length && ids.length > 1;
  const cards = options.some((o) => o.blurb);
  return (
    <div className="space-y-3">
      <div className={cards ? "grid gap-2 sm:grid-cols-2" : "flex flex-wrap gap-2"}>
        {cards ? (
          <>
            {options.map((o) => {
              const on = value.includes(o.id);
              return (
                <button key={o.id} type="button" onClick={() => toggle(o.id)} aria-pressed={on} className={card(on)}>
                  <b className="block">{o.title}</b><span className="break-words text-sm text-muted-foreground">{o.blurb}</span>
                </button>
              );
            })}
            {ids.length > 1 && <button type="button" onClick={() => toggle(MIX_ALL)} aria-pressed={mixed} className={`${card(mixed)} font-semibold`}>Mix all</button>}
          </>
        ) : (
          <>
            {ids.length > 1 && <Chip selected={mixed} onClick={() => toggle(MIX_ALL)}>Mix all</Chip>}
            {options.map((o) => <Chip key={o.id} selected={value.includes(o.id)} onClick={() => toggle(o.id)}>{o.title}</Chip>)}
          </>
        )}
      </div>
      {picks.length > 0 && (
        <div role="group" aria-label="Community picks" className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Community picks · play on their own</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {picks.map((o) => {
              const on = value.includes(o.id);
              return (
                <button key={o.id} type="button" onClick={() => toggle(o.id)} aria-pressed={on} className={card(on)}>
                  <b className="block break-words">{o.title}</b><span className="break-words text-sm text-muted-foreground">{o.blurb}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
