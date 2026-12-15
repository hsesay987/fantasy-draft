"use client";

// The reel screen. Film mode: the front camera full screen with the game's filter drawn on top; the player plays by tapping
// the filter, and camera, filter and voice are recorded together. Replay mode: the game's moments played back over a TopPic
// background. Both end on the "Play it at toppic.io" card and hand the video to the share sheet or a download.
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { track } from "../lib/analytics";
import { coverRect, END_CARD_MS, FILM_MAX_MS, pickMime, REEL_FPS, REEL_H, REEL_W, REPLAY_MAX_MS, reelFileName } from "./frame";
import { reelFallback } from "./fallback";
import { loadReelImage } from "./images";
import { paint, reelFonts } from "./paint";
import { startRecording, type Recording } from "./recorder";
import { endCard, hit, mark, PX, type Shape } from "./shapes";
import { deliverReel } from "./share";
import { replaySchedule, type Moment } from "./timeline";

/** How long the final state stays on screen before the end card. */
const LAST_LOOK_MS = 2_500;

/** True when this browser can record a reel at all: no button is shown where it can't. */
export const canMakeReels = () =>
  typeof window !== "undefined" && typeof MediaRecorder !== "undefined" && !!pickMime((t) => MediaRecorder.isTypeSupported(t)) && typeof HTMLCanvasElement.prototype.captureStream === "function";

const never = () => () => {};
/** Whether reels can be made here, read on the client only (false while server rendering). */
export const useCanMakeReels = () => useSyncExternalStore(never, canMakeReels, () => false);

type Props<S> = {
  game: string;
  layout: (state: S) => Shape[];
  onClose: () => void;
} & (
  | { mode: "film"; state: S; done: boolean; onTap: (id: string) => void }
  | { mode: "replay"; timeline: Moment<S>[] }
);

type Clip = { blob: Blob; url: string; ext: "mp4" | "webm" };

export function ReelStage<S>(props: Props<S>) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const media = useRef<MediaStream | null>(null);
  const images = useRef(new Map<string, HTMLImageElement | null>());
  const loading = useRef(new Set<string>());
  const latest = useRef(props);
  useEffect(() => { latest.current = props; });
  const [status, setStatus] = useState<"starting" | "live" | "saving" | "ready" | "failed">("starting");
  const [error, setError] = useState<{ message: string; replay: boolean } | null>(null);
  const [muted, setMuted] = useState(false);
  const [clip, setClip] = useState<Clip | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const finishAt = useRef<number | null>(null);

  // Mute: the microphone track is disabled, so the recording carries silence instead of the room.
  useEffect(() => { media.current?.getAudioTracks().forEach((t) => { t.enabled = !muted; }); }, [muted]);

  useEffect(() => {
    let live = true;
    let raf = 0;
    let rec: Recording | null = null;
    const fonts = reelFonts();
    const ctx = canvas.current!.getContext("2d")!;
    const film = latest.current.mode === "film";
    const schedule = latest.current.mode === "replay" ? replaySchedule(latest.current.timeline) : [];
    const replayEnd = schedule.length ? schedule[schedule.length - 1]!.to : 0;

    const want = (shapes: Shape[]) => {
      for (const s of shapes) {
        if (s.kind !== "picture" || !s.src || images.current.has(s.src) || loading.current.has(s.src)) continue;
        loading.current.add(s.src);
        const src = s.src;
        loadReelImage(src).then((img) => { images.current.set(src, img); loading.current.delete(src); });
      }
    };

    const background = () => {
      const v = video.current;
      if (film && v && v.videoWidth) {
        const r = coverRect(v.videoWidth, v.videoHeight, REEL_W, REEL_H);
        ctx.save();
        ctx.translate(REEL_W, 0);
        ctx.scale(-1, 1); // a mirror, like every front camera app
        ctx.drawImage(v, r.sx, r.sy, r.sw, r.sh, 0, 0, REEL_W, REEL_H);
        ctx.restore();
      } else {
        ctx.fillStyle = PX.bg;
        ctx.fillRect(0, 0, REEL_W, REEL_H);
        ctx.fillStyle = "#1b1442";
        for (let y = 0; y < REEL_H; y += 8) ctx.fillRect(0, y, REEL_W, 4);
      }
    };

    const stop = async () => {
      if (!rec) return;
      const r = rec;
      rec = null;
      setStatus("saving");
      const blob = await r.stop();
      cancelAnimationFrame(raf);
      media.current?.getTracks().forEach((t) => t.stop());
      if (!live) return;
      if (!blob.size) {
        setError({ message: "The video came out empty. Try again, or make a replay video.", replay: true });
        setStatus("failed");
        track("reel_failed", { game: latest.current.game, reason: "empty" });
        return;
      }
      setClip({ blob, url: URL.createObjectURL(blob), ext: r.ext });
      setStatus("ready");
      track("reel_saved", { game: latest.current.game, mode: film ? "film" : "replay", bytes: blob.size });
    };

    const t0 = performance.now();
    const frame = () => {
      if (!live) return;
      const now = performance.now();
      const p = latest.current;
      let shapes: Shape[];
      if (finishAt.current !== null && now >= finishAt.current) {
        shapes = endCard();
        if (now >= finishAt.current + END_CARD_MS) { void stop(); return; }
      } else if (p.mode === "film") {
        shapes = [...p.layout(p.state), ...mark()];
        if (p.done && finishAt.current === null) finishAt.current = now + LAST_LOOK_MS;
        if (finishAt.current === null && now - t0 >= FILM_MAX_MS - END_CARD_MS) finishAt.current = now;
      } else {
        const at = now - t0;
        const step = schedule.find((m) => at < m.to) ?? schedule[schedule.length - 1];
        shapes = step ? [...p.layout(step.state), ...mark()] : [];
        if (at >= replayEnd && finishAt.current === null) finishAt.current = now;
      }
      want(shapes);
      background();
      paint(ctx, shapes, images.current, fonts);
      raf = requestAnimationFrame(frame);
    };

    const begin = (audio: MediaStreamTrack | null) => {
      rec = startRecording({ canvas: canvas.current!, audio, maxMs: (film ? FILM_MAX_MS : REPLAY_MAX_MS + END_CARD_MS) + 1_000 });
      if (!rec) {
        setError(reelFallback("NoRecorder"));
        setStatus("failed");
        track("reel_failed", { game: latest.current.game, reason: "NoRecorder" });
        return;
      }
      setStatus("live");
      track("reel_started", { game: latest.current.game, mode: film ? "film" : "replay" });
      frame();
    };

    if (film) {
      navigator.mediaDevices
        .getUserMedia({ video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } }, audio: true })
        .then(async (m) => {
          if (!live) { m.getTracks().forEach((t) => t.stop()); return; }
          media.current = m;
          const v = video.current!;
          v.srcObject = m;
          v.muted = true;
          await v.play();
          begin(m.getAudioTracks()[0] ?? null);
        })
        .catch((e: Error) => {
          if (!live) return;
          setError(reelFallback(e?.name ?? ""));
          setStatus("failed");
          track("reel_failed", { game: latest.current.game, reason: e?.name ?? "unknown" });
        });
    } else {
      begin(null);
    }

    // A phone that goes to the background stops drawing: keep what was filmed rather than a frozen tail.
    const hidden = () => { if (document.hidden) void stop(); };
    document.addEventListener("visibilitychange", hidden);
    return () => {
      live = false;
      document.removeEventListener("visibilitychange", hidden);
      cancelAnimationFrame(raf);
      if (rec) void rec.stop();
      media.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  useEffect(() => () => { if (clip) URL.revokeObjectURL(clip.url); }, [clip]);

  const tap = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const p = latest.current;
    if (p.mode !== "film" || status !== "live" || finishAt.current !== null) return;
    const r = e.currentTarget.getBoundingClientRect();
    const id = hit(p.layout(p.state), ((e.clientX - r.left) * REEL_W) / r.width, ((e.clientY - r.top) * REEL_H) / r.height);
    if (id) p.onTap(id);
  };

  const send = async () => {
    if (!clip) return;
    const how = await deliverReel(clip.blob, reelFileName(props.game, new Date(), clip.ext));
    setSent(how === "shared" ? "Shared." : how === "downloaded" ? "Saved to your downloads." : null);
    if (how !== "cancelled") track("reel_shared", { game: props.game, how });
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-black/95 p-3" role="dialog" aria-modal="true" aria-label={props.mode === "film" ? "Filming your game" : "Replay video"}>
      <video ref={video} playsInline muted className="hidden" />
      <canvas ref={canvas} width={REEL_W} height={REEL_H} onPointerDown={tap} aria-label="Reel preview: tap a slot to place the item"
        className={`max-h-[78vh] w-auto max-w-full touch-none rounded-lg bg-black ${clip || status === "failed" ? "hidden" : ""}`} style={{ aspectRatio: `${REEL_W} / ${REEL_H}` }} />
      {clip && <video src={clip.url} controls playsInline className="max-h-[70vh] w-auto max-w-full rounded-lg bg-black" />}
      {error && <p role="alert" className="max-w-sm text-center text-sm text-white">{error.message}</p>}
      {sent && <p className="text-sm text-white">{sent}</p>}
      <div className="flex flex-wrap justify-center gap-2">
        {status === "live" && props.mode === "film" && (
          <button type="button" onClick={() => setMuted((m) => !m)} className="rounded bg-white/15 px-4 py-2 text-sm text-white" aria-pressed={muted}>{muted ? "Sound off" : "Sound on"}</button>
        )}
        {status === "live" && (
          <button type="button" onClick={() => { finishAt.current = performance.now(); }} className="rounded bg-white/15 px-4 py-2 text-sm text-white">Stop and save</button>
        )}
        {status === "saving" && <p className="text-sm text-white">Making your video…</p>}
        {clip && <button type="button" onClick={send} className="rounded bg-amber-400 px-4 py-2 text-sm font-semibold text-black">Share or save</button>}
        <button type="button" onClick={props.onClose} className="rounded bg-white/15 px-4 py-2 text-sm text-white">{clip ? "Done" : status === "failed" ? "Play without filming" : "Close"}</button>
      </div>
      <p className="max-w-sm text-center text-xs text-white/60">{props.mode === "film" ? "Your video stays on this phone until you share it." : `Up to ${REPLAY_MAX_MS / 1000} seconds · ${REEL_FPS} fps`}</p>
    </div>
  );
}
