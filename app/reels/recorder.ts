// Records a canvas (and a microphone track, if given) into one video file.
import { pickMime, REEL_FPS } from "./frame";

export type Recording = { stop(): Promise<Blob>; mime: string; ext: "mp4" | "webm" };

/** Starts recording, or null when this browser can't record video at all. Stops by itself at `maxMs`. */
export function startRecording(o: { canvas: HTMLCanvasElement; audio?: MediaStreamTrack | null; maxMs: number }): Recording | null {
  if (typeof MediaRecorder === "undefined" || typeof o.canvas.captureStream !== "function") return null;
  const picked = pickMime((t) => MediaRecorder.isTypeSupported(t));
  if (!picked) return null;
  const stream = o.canvas.captureStream(REEL_FPS);
  if (o.audio) stream.addTrack(o.audio);
  const rec = new MediaRecorder(stream, { mimeType: picked.mime, videoBitsPerSecond: 3_000_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  const done = new Promise<Blob>((resolve) => { rec.onstop = () => resolve(new Blob(chunks, { type: picked.mime.split(";")[0] })); });
  rec.start(1000);
  const timer = setTimeout(() => { if (rec.state !== "inactive") rec.stop(); }, o.maxMs);
  return {
    mime: picked.mime,
    ext: picked.ext,
    stop: () => {
      clearTimeout(timer);
      if (rec.state !== "inactive") rec.stop();
      stream.getVideoTracks().forEach((t) => t.stop());
      return done;
    },
  };
}
