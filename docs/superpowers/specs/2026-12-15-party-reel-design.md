# Party Reel: design

Date: 2026-12-15. Status: draft for the owner's approval. Builds on game reels
(`2026-12-15-game-reels-design.md`; Blind Rank, Top Rung and Vote filters are live).

## Why
Solo reels give one player a video of their own game. A party game is better on film because of the room:
everyone's face at the moment the answer lands. The owner wants every player in a party game to come away
with the same video of the whole table, without anyone waiting for it to be made.

## What it is
In a private room, signed-in players opt in once at the start of a game ("Join the party reel"). Their
phone films them automatically around each reveal. After the game, a server builds one video: for each
card, the question, then a grid of every opted-in face at the reveal, then the TopPic end card. The
finished reel lands on each opted-in player's new Reels page.

## Goals
- Everyone who opted in gets the same reel in their account, with no waiting on any screen.
- A player can keep playing, start the next game, or leave; nothing they filmed is lost.
- The reveal grid is the heart of it: the moment people would share.

## Non-goals (version 1)
- No host editing. The automatic cut goes out as made. Trimming can come in version 2 if players ask.
- No public, unlisted or matchmade rooms. Only private rooms film anything (`snapshot.filmable`, API v86).
- No guests. A reel needs an account to land in.
- No replay videos (deferred by the owner until every filter is done).

## Anti-goals
- A stranger's face in someone's account.
- Filming anyone who didn't opt in, or after they leave.
- A player stuck on a "rendering…" screen.

## Decisions
| Decision | Choice | Who |
|---|---|---|
| Who gets the video | Everyone who opted in, same file | Owner |
| How filming works | Opt in once per game; the camera films each reveal on its own, with a REC dot | Owner |
| Waiting | Nobody waits; players can keep playing or leave | Owner |
| Accounts | Required to join the party reel | Owner |
| Rooms | Private rooms only | Owner |
| Host editing | Not in version 1 | Owner agreed to my suggestion |
| Where the video is made | Server-side video worker (ffmpeg), not on a phone | My call, owner agreed |
| Clip storage | Cloudflare R2, uploads straight from phones via short-lived signed links | My call, owner agreed |
| Retention | Raw clips deleted once the reel is made (24 h at most); reels kept 30 days | My call, owner agreed |
| Name | "Party Reel" | My call |

## Approaches considered
- **A. Host's phone renders, R2 shares.** Small server, but the host must keep the page open while it
  renders, and nobody gets a video if the host leaves. Rejected once "nobody waits" was decided.
- **B. Every phone renders its own copy.** Heavy downloads, slow on old phones. Rejected.
- **C. Server renders (chosen, with A's storage).** A video worker on Fly runs ffmpeg when a job comes in
  and sleeps otherwise. Phones only upload small clips.

## How it works
1. **Opt in.** At the start of a party game in a filmable room, each signed-in seat sees "Join the party
   reel". Tapping it asks for the camera and records the opt-in on the server for this game.
2. **Filming.** While opted in, the phone records from the start of each card's guess phase to 6 s after
   its reveal (Vote; other party formats pick their own window later). A REC dot shows while it records.
   Video only: 480p, about 1.5 Mbps, no filter drawn on it (the worker draws the game). Sound: on, as
   with solo reels; a mute toggle sits next to the REC dot.
3. **Upload.** When a card's window ends, the phone asks the API for a signed R2 upload link for
   (room, game, card, player) and uploads the clip, about 2–3 MB. A failed upload retries while the
   page is open; a clip that never arrives is simply left out of the grid.
4. **Job.** When the game ends, the API creates a reel job listing the cards, the server-side reveal
   times (from the game state and the server clock) and the uploaded clips. The worker waits up to
   2 minutes for late uploads, then builds the reel.
5. **Render.** Per card: a 2 s title frame with the question, then the grid of faces (2×2 up to 4 players,
   3×3 up to 9; more than 9 shows the first 9 by seat order), cut to the same server moment, with the
   answer and points drawn over it. Then the end card, "Play it at toppic.io". 720×1280, MP4 (H.264/AAC).
6. **Deliver.** The finished MP4 goes to R2. Each opted-in player's Reels page lists it, with a badge on
   the account menu. Play, then Share or save. A short-lived signed link serves the file, only to those
   players.
7. **Clean up.** Raw clips are deleted when the reel is made, and by a sweep after 24 h at the latest.
   Reels are deleted after 30 days.

## Privacy and safety
- Only private rooms; the server's `filmable` flag decides, never the client.
- Only opted-in, signed-in players are filmed, and only their own phone films them.
- Leaving the game stops filming at once; clips already uploaded stay in that game's reel.
- A player can delete a reel from their own Reels page; it then disappears only for them.
- Clips and reels are never public; every link is signed, short-lived and checked against the account.

## New pieces
- API: opt-in per game, signed upload links, reel jobs table, Reels list and download links.
- Prisma: `PartyReel` (game, status, file key, created, expires) and `PartyReelSeat` (reel, user).
- Worker: a separate Fly app with ffmpeg, woken per job (Fly Machines), scales to zero.
- R2 bucket with lifecycle rules (clips 1 day, reels 30 days) as a second guard behind the sweep.
- Web: the opt-in button and REC dot in party views, the Reels page, the account badge.

## Left to the builder
- The exact clip window for formats other than Vote.
- Grid styling, within the pixel theme the solo filters use.
- Retry and backoff details for uploads and jobs.

## Open questions for the owner
- None blocking. Version 2 candidates: host trimming, public rooms with a report button.
