# Game Reels Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Players film a game TikTok-filter style (front camera plus a drawn game overlay, recorded with their voice) or get a replay video, and share it from the phone.

**Architecture:** Everything runs in the browser. A 720×1280 canvas is drawn at 30 fps (camera frame, then a filter's shapes, then the TopPic mark) and recorded with `canvas.captureStream` and `MediaRecorder`. Filters are pure `layout()` functions that return plain shapes (unit tested), and one `paint()` draws them. Replay feeds a recorded timeline of game states through the same layouts.

**Tech Stack:** Next.js (app router, client components), TypeScript, vitest (node environment, no DOM), Next image route for same-origin pictures.

**Spec:** `docs/superpowers/specs/2026-12-15-game-reels-design.md`

## Global Constraints

- Video 720×1280, 30 fps. Filming capped at 60 seconds, replay at 30 seconds. End card 2 seconds: "Play it at toppic.io".
- Mime: `video/mp4` when `MediaRecorder.isTypeSupported` allows it, else `video/webm`. File name `toppic-<game>-<YYYY-MM-DD>.<mp4|webm>`.
- Camera opens only after the player taps Film it (`facingMode: "user"`). Microphone on by default with a mute toggle.
- Nothing is uploaded. No room codes in any overlay. Answers only when the game reveals them.
- Pictures reach the canvas through `/_next/image` only, for the hosts: thumb.wikimedia.org, upload.wikimedia.org, cdn.jsdelivr.net, flagcdn.com, s4.anilist.co, raw.githubusercontent.com, static.wikia.nocookie.net. A picture that fails is drawn as its name.
- Analytics events: `reel_started` {mode: "film" | "replay", game}, `reel_saved`, `reel_shared`, `reel_failed` {reason}.
- Phase 0 (Tasks 1–2) gates Phase 1: Tasks 3–8 start only after the owner reports the test page works on an iPhone and an Android phone.
- No API changes: ships with Vercel on merge, no API deploy.

## Review Focus

1. Camera or microphone refused: the player gets a message and the replay path, never a blank screen. (Task 7 test: `reelFallback("NotAllowedError")`.)
2. The phone can't record MP4: WebM is used, and a browser with neither shows "This browser can't make videos" and no Film it button. (Task 1 test on `pickMime`.)
3. The tab goes to the background mid-film: recording stops and keeps what was filmed instead of producing a frozen video. (Task 7 manual check.)
4. A picture host is down or not on the list: the item is drawn as a name card and recording continues. (Task 3 test on `canvasImageUrl`.)
5. Share sheet not available (desktop, older Android): a download link appears instead. (Task 2 test on `shareMode`.)

---

## Phase 0: phone test (gate)

### Task 1: Pure frame helpers

**Files:**
- Create: `app/reels/frame.ts`
- Test: `app/reels/frame.test.ts`

**Interfaces:**
- Produces: `REEL_W = 720`, `REEL_H = 1280`, `REEL_FPS = 30`, `FILM_MAX_MS = 60_000`, `REPLAY_MAX_MS = 30_000`, `END_CARD_MS = 2_000`;
  `pickMime(supported: (type: string) => boolean): { mime: string; ext: "mp4" | "webm" } | null`;
  `coverRect(srcW: number, srcH: number, dstW: number, dstH: number): { sx: number; sy: number; sw: number; sh: number }`;
  `reelFileName(game: string, at: Date, ext: "mp4" | "webm"): string`.

- [ ] **Step 1: Write the failing tests**

```ts
it("prefers mp4, falls back to webm, else null", () => {
  expect(pickMime((t) => t.startsWith("video/mp4"))).toMatchObject({ ext: "mp4" });
  expect(pickMime((t) => t.startsWith("video/webm"))).toMatchObject({ ext: "webm" });
  expect(pickMime(() => false)).toBeNull();
});
it("crops a landscape camera frame to the middle of a 9:16 frame", () => {
  expect(coverRect(1280, 720, 720, 1280)).toEqual({ sx: 437.5, sy: 0, sw: 405, sh: 720 });
  expect(coverRect(720, 1280, 720, 1280)).toEqual({ sx: 0, sy: 0, sw: 720, sh: 1280 });
});
it("names the file by game and date", () => {
  expect(reelFileName("blind", new Date("2026-12-15T10:00:00Z"), "mp4")).toBe("toppic-blind-2026-12-15.mp4");
});
```

- [ ] **Step 2:** Run `npx vitest run app/reels/frame.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3:** Implement in `app/reels/frame.ts`. `pickMime` tries, in order: `video/mp4;codecs=avc1,mp4a`, `video/mp4`, `video/webm;codecs=vp9,opus`, `video/webm;codecs=vp8,opus`, `video/webm`.
- [ ] **Step 4:** Run the test. Expected: PASS.
- [ ] **Step 5:** Commit `feat(reels): frame helpers`.

### Task 2: Recorder and the test page

**Files:**
- Create: `app/reels/recorder.ts`, `app/reels/share.ts`, `app/lab/reel/page.tsx`
- Test: `app/reels/share.test.ts`

**Interfaces:**
- Consumes: Task 1.
- Produces: `startRecording(o: { canvas: HTMLCanvasElement; audio?: MediaStreamTrack | null; maxMs: number }): { stop(): Promise<Blob>; mime: string; ext: "mp4" | "webm" } | null` (null when `pickMime` is null);
  `shareMode(nav: { canShare?: (d: { files: File[] }) => boolean }, file: File): "share" | "download"`;
  `deliverReel(blob: Blob, name: string): Promise<"shared" | "downloaded" | "cancelled">`.

- [ ] **Step 1: Write the failing test**

```ts
it("shares when the browser takes files, else downloads", () => {
  const f = new File(["x"], "a.mp4", { type: "video/mp4" });
  expect(shareMode({ canShare: () => true }, f)).toBe("share");
  expect(shareMode({ canShare: () => false }, f)).toBe("download");
  expect(shareMode({}, f)).toBe("download");
});
```

- [ ] **Step 2:** Run `npx vitest run app/reels/share.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement `shareMode` and `deliverReel` (`navigator.share({ files: [file] })`; an `AbortError` is "cancelled"; download uses an object URL on an `<a download>`, revoked after the click). Implement `startRecording`: `canvas.captureStream(REEL_FPS)`, add the audio track if given, `MediaRecorder` with the picked mime and `timeslice` 1000, auto-stop at `maxMs`.
- [ ] **Step 4:** Run the test. Expected: PASS.
- [ ] **Step 5:** Build `app/lab/reel/page.tsx` (client, `robots: noindex`, not linked anywhere): a Start button opens the front camera and mic, draws the mirrored camera with `coverRect` onto a 720×1280 canvas plus a pixel card that slides across the top, records 10 seconds, then shows the video, its mime and size, and Share / Download buttons. Errors print on the page.
- [ ] **Step 6:** Check in the in-app browser at `/lab/reel`: page loads, no console errors; without a camera the error is shown on the page.
- [ ] **Step 7:** Commit `feat(reels): recorder and phone test page`, push, open a PR. The owner opens the Vercel preview's `/lab/reel` on an iPhone and an Android phone and posts the video as a TikTok or Instagram draft. **Stop here until the owner reports the result.**

---

## Phase 1: Blind Rank (after the gate)

### Task 3: Same-origin pictures

**Files:**
- Modify: `next.config.ts` (`images.remotePatterns`)
- Create: `app/reels/images.ts`
- Test: `app/reels/images.test.ts`

**Interfaces:**
- Produces: `REEL_IMAGE_HOSTS: string[]` (the 7 hosts in Global Constraints); `canvasImageUrl(src: string | null | undefined, w?: number): string | null`; `loadReelImage(url: string): Promise<HTMLImageElement | null>`.

- [ ] **Step 1: Failing tests**

```ts
it("routes listed hosts through the image route", () => {
  expect(canvasImageUrl("https://s4.anilist.co/x.png", 256)).toBe("/_next/image?url=https%3A%2F%2Fs4.anilist.co%2Fx.png&w=256&q=75");
});
it("refuses other hosts, http and nothing", () => {
  expect(canvasImageUrl("https://evil.example/x.png")).toBeNull();
  expect(canvasImageUrl("http://s4.anilist.co/x.png")).toBeNull();
  expect(canvasImageUrl(null)).toBeNull();
});
```

- [ ] **Step 2:** Run; expect FAIL. **Step 3:** Implement; add the 7 hosts as `https` patterns in `next.config.ts` (a test also checks `next.config.ts` lists every host in `REEL_IMAGE_HOSTS`). `w` defaults to 256 and must be one of Next's default sizes. `loadReelImage` resolves null on error. **Step 4:** Run; expect PASS. **Step 5:** Commit `feat(reels): same-origin pictures for the canvas`.

### Task 4: Shapes and paint

**Files:**
- Create: `app/reels/shapes.ts`, `app/reels/paint.ts`
- Test: `app/reels/shapes.test.ts`

**Interfaces:**
- Produces: `type Shape = { kind: "box"; x; y; w; h; fill; stroke? } | { kind: "text"; x; y; text; size; color; align?: "left" | "center" | "right"; maxW? } | { kind: "picture"; x; y; w; h; src: string | null; label: string }` (numbers are canvas pixels);
  `hit(shapes: (Shape & { id?: string })[], x: number, y: number): string | null` (topmost shape with an `id` containing the point);
  `paint(ctx: CanvasRenderingContext2D, shapes: Shape[], images: Map<string, HTMLImageElement | null>): void` (a picture whose image is missing or null is drawn as a box with its label);
  `mark(): Shape[]` (the TopPic mark, bottom right) and `endCard(): Shape[]` ("Play it at toppic.io").

- [ ] **Step 1:** Failing tests for `hit` (point inside, outside, overlapping shapes pick the later one, shapes without `id` ignored) and that `endCard()` contains the text "Play it at toppic.io". **Step 2:** Run; FAIL. **Step 3:** Implement; `paint` uses the pixel font already loaded by the pixel theme, with a monospace fallback. **Step 4:** PASS. **Step 5:** Commit `feat(reels): shapes and paint`.

### Task 5: Blind Rank filter layout

**Files:**
- Create: `app/reels/filters/blind.ts`
- Test: `app/reels/filters/blind.test.ts`

**Interfaces:**
- Consumes: `Shape` (Task 4), `BlindState`, `currentItemId`, `trueOrder`, `accuracy` from `app/topicDraft/formats/blind.ts`.
- Produces: `blindLayout(s: BlindState, me: string, byId: (id: string) => { name: string; image?: string | null } | null, truth?: string[]): (Shape & { id?: string })[]`. Slot boxes carry `id: "slot:<rank>"`.

- [ ] **Step 1: Failing tests**

```ts
it("puts the item to place in the top band and one slot per rank down the left", () => {
  const shapes = blindLayout(s, "YOU", byId);
  const item = shapes.find((x) => x.kind === "picture")!;
  expect(item.y + item.h).toBeLessThanOrEqual(420);
  expect(shapes.filter((x) => x.id?.startsWith("slot:"))).toHaveLength(s.size);
});
it("shows placed names in their slots and gives filled slots no id", () => { /* place rank 0, expect its name text, no "slot:0" */ });
it("at the end shows the true order beside the player's and the accuracy", () => { /* done state: no picture in the top band, a text with the accuracy percent */ });
it("never shows an item before it is revealed", () => { /* no text equals a queue name past revealIndex */ });
```

- [ ] **Step 2:** FAIL. **Step 3:** Implement. Top band is y 80–420; slots run from y 480 down to 1180 on the left 60% of the width. **Step 4:** PASS. **Step 5:** Commit `feat(reels): Blind Rank filter layout`.

### Task 6: Timeline and replay schedule

**Files:**
- Create: `app/reels/timeline.ts`
- Test: `app/reels/timeline.test.ts`

**Interfaces:**
- Produces: `type Moment<S> = { at: number; state: S }`; `addMoment<S>(t: Moment<S>[], state: S, at: number): Moment<S>[]` (skips a state identical by reference to the last one);
  `replaySchedule<S>(t: Moment<S>[], holdMs = 1500, capMs = REPLAY_MAX_MS): { state: S; from: number; to: number }[]`.

- [ ] **Step 1:** Failing tests: each moment held 1500 ms; total never past 30 000 ms (when there are too many moments, keep the first and the last and drop evenly from the middle); empty timeline gives `[]`. **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS. **Step 5:** Commit `feat(reels): replay timeline`.

### Task 7: Reel stage and Blind Rank entry points

**Files:**
- Create: `app/reels/ReelStage.tsx`, `app/reels/fallback.ts`
- Modify: `app/play/views/BlindView.tsx`, Blind Rank's results screen (where its solo verdict shows)
- Test: `app/reels/fallback.test.ts`

**Interfaces:**
- Consumes: Tasks 1–6, `GameCtl` (`dispatch`, `byId`, `state`), `track` from `app/lib/analytics.ts`.
- Produces: `<ReelStage mode="film" | "replay" layout={(state) => Shape[]} ctl? timeline? game="blind" onClose />`; `reelFallback(errorName: string): { message: string; replay: boolean }`.

- [ ] **Step 1:** Failing tests: `reelFallback("NotAllowedError")` → replay true and a message saying the camera was blocked; `"NotFoundError"` → no camera; `"NotReadableError"` → camera busy; unknown → generic, replay true.
- [ ] **Step 2:** FAIL. **Step 3:** Implement `reelFallback`, then `ReelStage`: a full-screen overlay with the canvas scaled to fit; film mode opens camera and mic on mount (mounted only from the Film it tap), draws camera, `layout(ctl.state)`, `mark()` each frame, maps taps through `hit()` to `ctl.dispatch({ type: "place", by: me, rank })`, records with `startRecording({ maxMs: FILM_MAX_MS })`, stops when the game is done or on `visibilitychange` to hidden, adds `endCard()` for `END_CARD_MS`, then shows Share / Save / Close and calls `deliverReel`. Replay mode paints `replaySchedule` frames over the pixel background. Mute toggle drops the audio track. Camera and mic tracks stop on close. Analytics per Global Constraints.
- [ ] **Step 4:** PASS. **Step 5:** In `BlindView`, show a **Film it** button for solo games only (not `ctl.online`) when `pickMime` is non-null; it opens `ReelStage` in film mode. Keep a timeline with `addMoment` on every state change. On the results screen add **Make a replay video**.
- [ ] **Step 6:** Check in the in-app browser: Film it without a camera shows the blocked message and the replay; replay plays and offers Save; the normal game still works with the overlay closed; no console errors. Manual: background the tab mid-film (phone) and confirm the video keeps what was filmed.
- [ ] **Step 7:** Commit `feat(reels): film Blind Rank and replay videos`.

### Task 8: Release

- [ ] Run the web suite (`npx vitest run`) and `npx tsc --noEmit -p .`; expect all pass. Lint the new files.
- [ ] Open the PR (Phase 1), call get_status, update Colony and memory. No API deploy needed.

Phases 2 (Top Rung) and 3 (Vote in rooms) get their own plans after Phase 1 ships, reusing Tasks 1–7.
