"use client";

// Throwaway phone test for game reels: can this phone film the front camera with a drawn card on top, with sound, and share it?
// Not linked anywhere. Removed once the reel feature is built.
import { useEffect, useRef, useState } from "react";
import { coverRect, reelFileName, REEL_H, REEL_W } from "../../reels/frame";
import { startRecording, type Recording } from "../../reels/recorder";
import { deliverReel } from "../../reels/share";

const TEST_MS = 10_000;

export default function ReelTest() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const [phase, setPhase] = useState<"idle" | "filming" | "done">("idle");
  const [log, setLog] = useState<string[]>([]);
  const [clip, setClip] = useState<{ blob: Blob; url: string; ext: "mp4" | "webm" } | null>(null);
  const note = (s: string) => setLog((l) => [...l, s]);

  useEffect(() => () => stream.current?.getTracks().forEach((t) => t.stop()), []);

  const start = async () => {
    setLog([]);
    setClip(null);
    try {
      const media = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } }, audio: true });
      stream.current = media;
      const v = video.current!;
      v.srcObject = media;
      v.muted = true;
      await v.play();
      note(`camera ${v.videoWidth}×${v.videoHeight}`);
      const c = canvas.current!;
      const ctx = c.getContext("2d")!;
      const t0 = performance.now();
      let raf = 0;
      const draw = () => {
        const t = performance.now() - t0;
        const r = coverRect(v.videoWidth || REEL_W, v.videoHeight || REEL_H, REEL_W, REEL_H);
        ctx.save();
        ctx.translate(REEL_W, 0);
        ctx.scale(-1, 1); // a mirror, like every front camera app
        ctx.drawImage(v, r.sx, r.sy, r.sw, r.sh, 0, 0, REEL_W, REEL_H);
        ctx.restore();
        // A pixel card sliding over the head, and a countdown.
        const x = ((t / 20) % (REEL_W + 300)) - 300;
        ctx.fillStyle = "#1b1446";
        ctx.fillRect(x, 120, 300, 200);
        ctx.strokeStyle = "#f7c948";
        ctx.lineWidth = 8;
        ctx.strokeRect(x, 120, 300, 200);
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 40px monospace";
        ctx.textAlign = "center";
        ctx.fillText("TopPic", x + 150, 220);
        ctx.fillText(`${Math.max(0, Math.ceil((TEST_MS - t) / 1000))}`, x + 150, 280);
        ctx.font = "bold 28px monospace";
        ctx.textAlign = "right";
        ctx.fillText("toppic.io", REEL_W - 24, REEL_H - 32);
        raf = requestAnimationFrame(draw);
      };
      draw();
      const rec: Recording | null = startRecording({ canvas: c, audio: media.getAudioTracks()[0] ?? null, maxMs: TEST_MS });
      if (!rec) {
        note("this browser can't record video");
        cancelAnimationFrame(raf);
        return;
      }
      note(`recording as ${rec.mime}`);
      setPhase("filming");
      setTimeout(async () => {
        const blob = await rec.stop();
        cancelAnimationFrame(raf);
        media.getTracks().forEach((tr) => tr.stop());
        note(`done: ${(blob.size / 1024).toFixed(0)} KB, ${blob.type}`);
        setClip({ blob, url: URL.createObjectURL(blob), ext: rec.ext });
        setPhase("done");
      }, TEST_MS);
    } catch (e) {
      note(`error: ${(e as Error).name}: ${(e as Error).message}`);
      setPhase("idle");
    }
  };

  const send = async () => {
    if (!clip) return;
    try {
      note(`share: ${await deliverReel(clip.blob, reelFileName("test", new Date(), clip.ext))}`);
    } catch (e) {
      note(`share error: ${(e as Error).name}: ${(e as Error).message}`);
    }
  };

  return (
    <main className="mx-auto max-w-md space-y-4 p-4">
      <h1 className="text-xl font-bold">Reel test</h1>
      <p className="text-sm opacity-80">Films 10 seconds from the front camera with a card on top, then lets you share it. Nothing is uploaded.</p>
      <video ref={video} playsInline muted className="hidden" />
      <canvas ref={canvas} width={REEL_W} height={REEL_H} className={`w-full rounded-lg bg-black ${phase === "done" ? "hidden" : ""}`} />
      {clip && <video src={clip.url} controls playsInline className="w-full rounded-lg bg-black" />}
      <div className="flex gap-2">
        <button type="button" onClick={start} disabled={phase === "filming"} className="rounded bg-violet-600 px-4 py-2 font-semibold disabled:opacity-50">{phase === "done" ? "Film again" : phase === "filming" ? "Filming…" : "Start"}</button>
        {clip && <button type="button" onClick={send} className="rounded bg-amber-500 px-4 py-2 font-semibold text-black">Share or save</button>}
      </div>
      <pre className="whitespace-pre-wrap rounded bg-black/40 p-2 text-xs">{log.join("\n") || "Ready."}</pre>
    </main>
  );
}
