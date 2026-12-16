# Community draft pools in rooms (short design)

Approved by the owner on 2026-12-17 ("yes go ahead").

## Intent

A community draft pool (for example a Naruto pool) can today only be played solo against the AI. The owner wants friends to play one together in a room, each on their own phone.

## Goals

- A "Play in a room" button on a draft pool's community page. The host picks the game (Spin, Snake, Auction, Blind or Keep) and what it is judged on; a room opens with the pool chosen.
- "Next game" inside a room can also pick a community draft pool by sending the same setup.
- Plays in rooms count toward the pool's play count, as party decks do.

## Non-goals

- Pass and play on the same page.
- Choosing a community pool from the general setup screen's topic list inside a room.

## Anti-goals

- The phone never sends the pool's contents. A tampered client must not be able to change items or stats.
- A pool the author has not published must never reach a public room.

## Approaches

1. **Server loads the pool (picked).** The client sends `pool: "custom:<slug>"` and `mission.id: "lens-<n>"`. The server loads the row, runs the shared `checkCustom`, builds items and lenses with the shared `customItems` / `customMissions`, and puts them on the room's setup. This is how community party decks already work (`backend/src/services/customDeck.ts`).
2. **Client sends the items.** Rejected: the room sanitizer caps custom items at 10 and cannot trust them.
3. **New room type for community drafts.** Rejected: duplicates the draft engines for no gain.

## Decisions

- `SetupCustom` gains an optional `draft: { items, missions }`, filled only by the server loader. `withCustom` copies the items into `opts.customItems`, picks the lens the host asked for (first lens when the id is unknown), and drops `draft` from what the room stores beyond that.
- Team size is set when the host starts: `floor(items / players)` kept between 2 and 5, the rule solo uses. Blind's `rankSize` is items kept between 3 and 8, and Auction's budget is `teamSize * 5`, both as solo does. When the pool cannot give every player 2 picks, the start is refused with "This pool has N things: up to M players".
- Unpublished pools: the author may play their own in a private room, same rule and messages as party decks.
- The "Custom picks are a Pro setting" block applies only to items a client sends, so server-loaded pools are not blocked for free hosts.

## Left to the builder

- Exact copy on the button and the room format picker, following the party deck version on the same page.
- How the error from a too-small pool is shown, using the existing start-error path.
