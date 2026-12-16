# Community Draft Rooms Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a community draft pool be played in an online room, loaded by the server from its slug.

**Architecture:** Same path as community party decks. The client sends `pool: "custom:<slug>"` and `mission.id: "lens-<n>"`; the route loads the published pool (`loadCustomDeck`), the shared rules build items and lenses, and `withCustom` puts them on the room's setup. Team size is set in `startRoom` from the player count.

**Tech Stack:** TypeScript, Express backend, Next.js app, vitest. Shared rules live in `app/topicDraft` and `app/play/types.ts` and are copied to `backend/src/shared` by `npm run sync:shared` (never edit the copies).

**Spec:** `docs/superpowers/specs/2026-12-17-community-draft-rooms-design.md`

## Global Constraints

- The client never sends a draft pool's contents; only `custom:<slug>` and a lens id.
- Unpublished pools: author only, private rooms only, existing messages `NOT_PUBLISHED`, `PRIVATE_ONLY`.
- Team size `floor(items / players)` clamped 2..5; `rankSize` items clamped 3..8; Auction `budget = teamSize * 5`.
- Too many players: `This pool has ${n} things: up to ${floor(n / 2)} players`.
- Draft formats for a pool: `spin`, `snake`, `auction`, `blind`, `keep` (the draft kind's `formats`).
- API deploys to Fly before merge.

## Review Focus

1. A lens id that does not exist (`lens-9`, `custom`) falls back to the first lens, never an empty-weights mission.
2. "Play again" in a room with a different player count re-sizes teams from the stored items, not the old team size.
3. A free-tier host is not blocked by "Custom picks are a Pro setting" for a server-loaded pool.
4. A client that sends `opts.customItems` with a custom draft pool gets them replaced by the server's items.
5. A draft pool slug sent with a party format (`dodge`) is refused as `WRONG_GAME`.

---

### Task 1: Shared types and setup builder

**Files:**
- Modify: `app/topicDraft/custom.ts` (`SetupCustom`, new `customDraftDeck`, new `draftRoomSize`)
- Test: `app/topicDraft/custom.test.ts`
- Run `npm run sync:shared` after.

**Interfaces:**
- Produces: `SetupCustom.draft?: { items: Item[]; missions: Scenario[] }`
- Produces: `customDraftDeck(g: CustomGameData, slug: string): SetupCustom` — `{ slug, title, draft: { items: customItems(d), missions: customMissions(d) } }`; `customDeck` calls it for `kind === "draft"`.
- Produces: `draftRoomSize(items: number, players: number): { teamSize: number; rankSize: number; budget: number } | { error: string }`

- [ ] Test `customDraftDeck` returns every item and lens of a draft (ids `cu-0-…`, `lens-0`).
- [ ] Test `draftRoomSize(8, 4)` → `{ teamSize: 2, rankSize: 8, budget: 10 }`; `draftRoomSize(30, 2)` → teamSize 5; `draftRoomSize(8, 5)` → `{ error: "This pool has 8 things: up to 4 players" }`.
- [ ] Run, see fail; implement; run, see pass; sync shared; commit.

### Task 2: Server loads draft pools and sizes them at start

**Files:**
- Modify: `backend/src/services/customDeck.ts` (`DECK_KIND`, `isCustomDeckPool`)
- Modify: `backend/src/services/playRooms.ts` (`sanitizeSetup`, `withCustom`, `startRoom`)
- Test: `backend/src/services/playRooms.custom.test.ts`

**Interfaces:**
- Consumes: Task 1's `customDraftDeck`, `draftRoomSize`.
- `isCustomDeckPool(format, pool)` true for the five draft formats too (kind `draft`).
- `sanitizeSetup` accepts a custom draft pool: no catalog check, client `customItems` dropped, empty mission weights allowed, pool-size check skipped.
- `withCustom` for a draft pool: `opts.customItems = custom.draft.items`, mission = lens with the asked id or lens 0, stores `custom` without `draft.missions` kept only as needed by "next game"; refuses with `NOT_PUBLISHED` when `custom.draft` is missing.
- `startRoom` for a custom draft pool applies `draftRoomSize(customItems.length, here.length)`; an error is returned before the room changes.

- [ ] Tests: `sanitizeSetup({format:"snake", pool:POOL})` keeps the pool; a room created with a draft deck has the server items and the asked lens; unknown lens → lens 0; client `customItems` replaced; `loadCustomDeck` with a draft row for `dodge` → `WRONG_GAME`; 3 players on an 8-item pool start with teamSize 2; 5 players get the refusal; play again with 2 players re-sizes.
- [ ] Run, see fail; implement; run whole backend suite; commit.

### Task 3: "Play in a room" on a draft pool's page

**Files:**
- Modify: `app/community/[slug]/page.tsx`

- [ ] For `game.kind === "draft"`, show a "Play in a room" button next to Play. It calls `createRoom({ format, pool: "custom:<slug>", pools: [pool], mission: { id: "lens-<lens>" }, opts: {} }, me)` and opens `/room/<code>`.
- [ ] Browser check: two tabs, host opens a room from a pool, second tab joins, game starts, both see the pool's items. Commit.
