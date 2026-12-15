# Game reels: film a game like a TikTok filter, or get a replay video

Date: 2026-12-15. Status: approved. Update 2026-12-15: the owner deferred replay videos. Build the filters only; decide on replays after every filter is done.

## Intent

Players should be able to turn a TopPic game into a short vertical video they post on TikTok, Instagram Reels or Stories, or send
to a group chat. The point is reach: people outside TopPic see the game, want to play it, and land on toppic.io.

Today every share in the app is text (emoji grids, a score line). Nothing makes an image or a video.

The owner picked recording the live game, modelled on TikTok and Instagram filters: the front camera fills the screen, the game is
drawn over the player's head, and the player reacts out loud while they play. That is the format that already spreads ("blind
ranking" filters), and TopPic's Blind Rank is that game.

## Goals

- A **Film it** mode: front camera full screen, the game's current moment drawn on top like a filter, the player plays by tapping,
  and the phone records camera, overlay and voice into one 9:16 video.
- A **replay video** for players who say no to the camera (or whose browser can't film): the same overlay drawn over a TopPic
  background, played back from the game they just finished.
- Save or share the video from the phone: the share sheet where the browser offers sharing files, otherwise a download.
- Every video carries TopPic's mark and ends on a short "Play it at toppic.io" card.

## Non-goals

- Recording the normal game screen (the DOM). iPhone and Android browsers can't record their own page; screen capture only works
  in desktop Chrome behind a prompt.
- Uploading videos to TopPic, a gallery of reels, or posting to TikTok or Instagram for the player. The video stays on the phone
  until the player shares it.
- Face tracking (items that follow the head). The overlay sits in a fixed band at the top of the frame, where a head usually is.
- Editing, music or captions inside the app.

## Anti-goals (a failure even if it works)

- A camera or microphone prompt the player didn't ask for. The camera opens only after tapping Film it.
- A video that leaks something private: a room code, other players' names without their being on screen anyway, or an answer
  before it is revealed in the game.
- A filter so slow on a mid-range phone that the game lags. The game must stay playable while recording.
- A broken or black video with no warning. If recording fails, say so and offer the replay.

## Constraints

- Runs in the browser, on the player's phone. No server rendering and no new server cost.
- Recording uses `canvas.captureStream()` plus the microphone track into `MediaRecorder`. Pick `video/mp4` where
  `MediaRecorder.isTypeSupported` allows it (Safari, Chrome 126+), else `video/webm`.
- iPhone Safari has a history of bugs here (black canvas capture in older versions; a 2025 report of MP4 recording failing in an
  iOS 18.4 beta). So phase 0 is a throwaway test on real phones before anything else is built.
- Item pictures come from other sites (for example AniList's CDN). A picture drawn from another site without CORS taints the
  canvas, and a tainted canvas can't be recorded. Pictures must reach the canvas through TopPic's own origin.
- Videos are capped at 60 seconds of filming and 30 seconds of replay, so files stay small enough to share.
- Pixel look: the overlay uses the site's pixel theme (the same fonts and frames as the game pages).

## Approaches considered

1. **Filter cam** (chosen, with 2 as its fallback): camera plus a canvas-drawn overlay, recorded live. It's the format people
   already post. Each game needs its own filter drawing, so it rolls out a few games at a time.
2. **Replay video** (chosen as the fallback): the game logs its states; afterwards the same overlay drawings play the game back
   over a background, recorded in real time. No camera or prompt, but no face, so it's weaker on TikTok.
3. **Screen recording**: desktop Chrome only, behind a permission prompt. Rejected: it can't work on the phones people share from.

The owner picked 1 and 2 together.

## Design

### Phase 0: phone test (throwaway)

A hidden page, `/lab/reel`, that opens the front camera, draws it mirrored onto a 720×1280 canvas with a moving pixel card on top,
records 10 seconds with the microphone, and offers Share and Download. The owner opens it on their iPhone and an Android phone
and posts the result to TikTok or Instagram as a draft. **Nothing below is built until this passes on both phones.** If iPhone
fails, the plan becomes: replay first, filter cam on Android and desktop only, and we decide again.

### Recorder (`app/reels/recorder.ts` and `app/reels/useReel.ts`)

- Opens the camera (`facingMode: "user"`) and, if allowed, the microphone. Microphone is on by default with a mute toggle
  (my call: reactions are the point).
- Draws each frame at 30 fps onto a 720×1280 canvas (my call: 1080×1920 costs too much on mid-range phones; 720p is fine for
  Reels and TikTok): the camera frame mirrored and cover-fitted, then the game's filter drawing, then the TopPic mark.
- Records `canvas.captureStream(30)` plus the audio track with `MediaRecorder`; stops at 60 seconds or when the game ends, then
  appends the 2-second end card.
- Hands back a `Blob`. Share uses `navigator.share({ files })` when `navigator.canShare` accepts the file; otherwise a download
  link. File name: `toppic-<game>-<date>.mp4` (or `.webm`).
- Any failure (no camera, permission refused, recording error, empty video) falls back to the replay with a short message.

### Filters (`app/reels/filters/<game>.ts`)

A filter is a pure description of what to draw for a game state: `layout(state, size) -> Shape[]` (text, picture, box, slot),
plus one shared `paint(ctx, shapes, images)` that draws shapes onto the canvas. Layout is plain data, so it is unit tested in the
node test setup; only `paint` touches the canvas.

- **Blind Rank (first):** the item to place, picture and name, sits in the band at the top (over the head). The ranking slots run
  down the left edge, 1 at the top. The player taps a slot on the screen to place the item, exactly as in the game. Placed items
  stay in their slots. At the end, the true order is drawn beside the player's, with the accuracy score.
- **Top Rung (second):** the question at the top, the four answers as big tap targets across the bottom, the ladder up the right
  edge with lives.
- **Vote (third, in rooms):** this or that at the top, the player taps a side; the room's split shows after the reveal. Only this
  phone's player is filmed. Other players' names don't appear in the overlay.

The game's own engine still runs the game. The filter screen sends the same actions the normal screen sends, so scoring and rules
don't change.

### Pictures through TopPic's origin

Add the picture hosts the games use to `images.remotePatterns` in `next.config.ts` and load pictures for the canvas through
Next's image route (`/_next/image?url=…&w=256&q=75`), which is same-origin. A picture that fails to load is drawn as its name on a
pixel card, so a missing picture never breaks a video.

### Replay

While a game is played (with or without filming), the screen keeps a timeline of `{ at, state }` for each change. The replay
re-plays that timeline through the same filter layout over a TopPic background, holding each moment about 1.5 seconds and capping
the whole replay at 30 seconds, recorded with the same recorder (canvas only, no camera, no microphone). It appears as **Make a
replay video** on the game's results screen.

### Entry points

- Solo Blind Rank (`app/play/GameScreen.tsx`) and Top Rung (`app/toprung/TopRungGame.tsx`): a **Film it** button before the
  game starts, and **Make a replay video** on the results screen.
- Rooms (phase 3): a Film it toggle on the player's own phone for Vote.

### Privacy

- The video is made and kept on the phone. Nothing is uploaded.
- No room codes in the overlay. In rooms, only this phone's player is named.
- Answers appear in the overlay only when the game itself reveals them.

### Analytics

`reel_started` (mode: film or replay, game), `reel_saved`, `reel_shared`, `reel_failed` (reason). No video data.

## Phases

0. Phone test page (throwaway, gate).
1. Recorder, shared paint, Blind Rank filter, replay for Blind Rank, picture route.
2. Top Rung filter and replay.
3. Vote filter in rooms.

Each phase is its own PR. None touch the API, so they ship with Vercel on merge and need no API deploy.

## Left to the builder

- Exact pixel sizes, fonts and colours of the overlay within the site's pixel theme.
- The frame loop's timing details (`requestAnimationFrame` versus a timer while the tab is visible).
- How the timeline is stored (actions versus whole states), as long as replay draws the same moments the player saw.

## Calls I made (for the owner to check)

- 720×1280 video, 30 fps, 60-second cap for filming and 30 for replay.
- Microphone on by default, with a mute toggle.
- Pictures through Next's image route, by adding the hosts to `remotePatterns`.
- First games: Blind Rank, then Top Rung, then Vote in rooms.
- A hidden test page gates everything on real-phone results.
