"use client";

import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { PixelButton } from "../../components/pixel/PixelUI";
import { useSound } from "../../components/SoundProvider";
import type { GameCtl, HostTools } from "../useGame";

/**
 * Online party games: the host's Pause button, and the cover every device shows while the game is paused. The cover
 * hides the game so nobody types or reads ahead; the server refuses moves anyway and every timer stands still. While
 * paused, everyone gets sound controls and a link to settings, and the host can manage players or end the game.
 */
export function PauseLayer({ ctl }: { ctl: GameCtl }) {
  // Rendered into <body>: the screen-mode board is a containing block, which would pin "fixed" to it and under the top bar.
  const body = useSyncExternalStore(noSubscribe, () => document.body, () => null);
  return body ? createPortal(<Layer ctl={ctl} />, body) : null;
}

const noSubscribe = () => () => {};

function Layer({ ctl }: { ctl: GameCtl }): ReactNode {
  const { play } = useSound();
  const host = !!ctl.setPaused;
  useEffect(() => { if (ctl.paused) play("click"); }, [ctl.paused, play]);

  if (ctl.paused) {
    return (
      <div role="dialog" aria-modal="true" aria-labelledby="pause-title" className="pixel px-pause-cover">
        <section className="px-box px-pad px-pause-menu">
          <h2 id="pause-title">Paused</h2>
          <p className="lead">{host ? "Every timer has stopped. Resume when everyone is back." : "The host paused the game. Every timer has stopped."}</p>
          {host && <PixelButton variant="gold" autoFocus onClick={() => ctl.setPaused?.(false)} className="wide">Resume</PixelButton>}
          {ctl.hostTools && <HostMenu tools={ctl.hostTools} me={ctl.seat ?? ctl.me} />}
          <SoundRow />
          <a className="px-pause-link" href="/settings" target="_blank" rel="noopener">All settings</a>
        </section>
      </div>
    );
  }
  if (!host) return null;
  return (
    // On phones it docks in the empty middle of the top bar, where it covers no answer box or Lock in button.
    <div className="pixel px-pause-dock">
      <PixelButton variant="alt" aria-label="Pause the game" title="Pause" onClick={() => ctl.setPaused?.(true)}>❚❚</PixelButton>
    </div>
  );
}

/** Sound for this device: on or off, and how loud. */
function SoundRow() {
  const { muted, volume, setMuted, setVolume } = useSound();
  return (
    <div className="px-pause-sound">
      <PixelButton variant="alt" aria-pressed={!muted} onClick={() => setMuted(!muted)}>{muted ? "Sound off" : "Sound on"}</PixelButton>
      <label>
        <span className="sr-only">Volume</span>
        <input type="range" min={0} max={1} step={0.1} value={volume} disabled={muted} onChange={(e) => setVolume(Number(e.target.value))} aria-label="Volume" />
      </label>
    </div>
  );
}

type Confirm = { kind: "kick"; name: string } | { kind: "end" } | null;

/**
 * The host's tools while paused: hand the host to someone else, remove a player (they can't rejoin), or end the game
 * early with no result. Removing and ending ask first.
 */
function HostMenu({ tools, me }: { tools: HostTools; me: string | null }) {
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const others = tools.seats.filter((s) => s.name !== me && !s.screen);
  const run = async (f: () => Promise<string | null>) => {
    setBusy(true);
    setError(await f());
    setBusy(false);
    setConfirm(null);
  };

  return (
    <div className="px-pause-host">
      {others.length > 0 && (
        <>
          <h3>Players</h3>
          <ul>
            {others.map((s) => (
              <li key={s.name}>
                {confirm?.kind === "kick" && confirm.name === s.name ? (
                  <>
                    <span className="name">Remove {s.name}? They can&apos;t rejoin this room.</span>
                    <span className="acts">
                      <PixelButton variant="gold" disabled={busy} onClick={() => run(() => tools.kick(s.name))}>Remove</PixelButton>
                      <PixelButton variant="alt" onClick={() => setConfirm(null)}>Keep</PixelButton>
                    </span>
                  </>
                ) : (
                  <>
                    <span className="name">{s.name}</span>
                    <span className="acts">
                      <PixelButton variant="alt" disabled={busy} onClick={() => run(() => tools.makeHost(s.name))}>Make host</PixelButton>
                      <PixelButton variant="alt" disabled={busy} onClick={() => setConfirm({ kind: "kick", name: s.name })}>Remove</PixelButton>
                    </span>
                  </>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
      {confirm?.kind === "end" ? (
        <div className="px-pause-end">
          <p>End this game now? No result is saved and everyone goes back to the room.</p>
          <span className="acts">
            <PixelButton variant="gold" disabled={busy} onClick={() => run(tools.endGame)}>End game</PixelButton>
            <PixelButton variant="alt" onClick={() => setConfirm(null)}>Keep playing</PixelButton>
          </span>
        </div>
      ) : (
        <PixelButton variant="alt" className="wide" disabled={busy} onClick={() => setConfirm({ kind: "end" })}>End game</PixelButton>
      )}
      {error && <p role="alert" className="err">{error}</p>}
    </div>
  );
}
