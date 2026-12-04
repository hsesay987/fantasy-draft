# Community Creations and Rankings Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Signed-in players can create seven kinds of custom content (draft pool, Summit, Hot Air, Vote, In Sync, Say Less and Dodge decks) and ranked lists, manage them on a creations page, and vote thumbs up or down on four kinds of ranking.

**Architecture:** The shared contract `app/topicDraft/custom.ts` grows four deck kinds and a `customDeck()` converter. Rooms resolve the pool `custom:<slug>` on the server into `setup.custom`, and `initGame` prefers it. Rankings are a new backend service with a store interface (as in `customGames.service.ts`), three Prisma tables, and a sync of the built-in lists from the bundled catalogs.

**Tech Stack:** Next.js 16, React, Express 5, Prisma 7 on Neon, vitest, Jev moderation (`backend/src/lib/moderation.ts`).

**Spec:** `docs/superpowers/specs/2026-12-05-community-design.md`

## Global Constraints

- Creating, publishing, voting and reporting need an account (`authRequired`). Reading needs none.
- Every player-written string that becomes public passes `moderate()` on publish.
- Shared code is edited in `app/topicDraft/**` and copied to the backend with `npm run sync:shared`; never edit `backend/src/shared` by hand.
- Deck limits: Vote 8–60 cards; In Sync 8–60 pairs; Say Less 20–200 words, par 2, 3 or 4 (default 3); Dodge 12–80 categories. Duplicates (folded case and accents) are errors.
- Player lists: title 3–60, description ≤240, 5–50 entries, typed entry ≤50, max 40 lists per author, hidden from browse at 5 reports.
- Score: Wilson lower bound, z = 1.96. Ties: more votes, then `sortOrder`.
- Say Less custom words never reach a client in a room snapshot.
- Copy is plain words; no em dashes in UI copy (house style).
- Deploy order: API to Fly first (`fly auth whoami` = hello@toppicgames.com), then merge.

## Review Focus

1. A host sets a room game with `custom:<slug>` for a draft that is unpublished or for the wrong format: readable 400, room unchanged. Test in Task 3.
2. A viewer's snapshot during a custom Say Less game contains no custom word. Test in Task 3.
3. Voting the same way twice clears the vote and totals return to before. Test in Task 5.
4. A built-in list sync run twice makes no duplicate entries and keeps votes on removed entries. Test in Task 5.
5. A signed-out visitor taps a thumb: sees "Sign in to vote", no request sent. Checked in Task 7 browser pass.

---

### Task 1: Four deck kinds in the shared contract

**Files:** Modify `app/topicDraft/custom.ts`, `app/topicDraft/custom.test.ts`; sync to backend.

**Interfaces:**
- Produces: `CustomKind = "draft" | "summit" | "hotair" | "vote" | "insync" | "sayless" | "dodge"`.
- `CustomVote = { ask?: string; cards: { prompt: string; a: string; b: string }[] }`, `CustomInSync = { pairs: { left: string; right: string }[] }`, `CustomSayLess = { words: { name: string; par: 2 | 3 | 4 }[] }`, `CustomDodge = { categories: string[] }`.
- `CUSTOM_KINDS` gains entries with `formats: ["vote"]`, `["insync"]`, `["sayless"]`, `["dodge"]` and `room: true` (new optional flag: plays only in rooms).
- `SetupCustom = { slug: string; title: string; cards?: VoteCard[]; pairs?: Pair[]; words?: SayWord[]; categories?: string[] }`.
- `customDeck(g: CustomGameData, slug: string): SetupCustom` (ids `cu-<n>`, cards and pairs in the engines' shapes).

- [ ] Tests: `checkCustom` accepts a minimal valid deck of each kind; rejects 7 vote cards ("Add between 8 and 60 cards"), a duplicate Dodge category, a Say Less par of 5 (clamped to 3), an In Sync pair with left equal to right; `customText` includes every card side, pair end, word and category; `customSummary` reads "12 cards", "10 pairs", "40 words", "15 categories"; `customDeck` of a vote deck returns cards with `a`/`b` and the deck's `ask` unused by engines.
- [ ] Run `npx vitest run app/topicDraft/custom.test.ts`: fail.
- [ ] Implement in `custom.ts`; add LIMITS `cards: [8, 60]`, `pairs: [8, 60]`, `words: [20, 200]`, `categoriesDodge: [12, 80]`, `side: 40`, `prompt: 160`.
- [ ] Run tests: pass. Run `npm run sync:shared`.
- [ ] Commit `feat(custom): Vote, In Sync, Say Less and Dodge deck kinds`.

### Task 2: Engines play a custom deck

**Files:** Modify `app/play/types.ts` (`GameSetup.custom?: SetupCustom`), `app/topicDraft/core.ts` (vote, insync, dodge, sayless branches), `app/topicDraft/formats/sayless.ts` (`init` accepts optional `words?: SayWord[]` used instead of `wordsOf(decks)`); tests in `app/topicDraft/core.test.ts`.

- [ ] Tests: `initGame` for each of the four formats with `setup.custom` deals only custom content (every card id starts `cu-`, every Dodge category in the custom list, every Say Less dealt word from custom words).
- [ ] Run: fail. Implement. Run: pass. `npm run sync:shared`.
- [ ] Commit `feat(engine): play custom decks from setup.custom`.

### Task 3: Rooms load custom decks

**Files:** Modify `backend/src/services/playRooms.ts`, `backend/src/routes/playRooms.route.ts`; Create `backend/src/services/customDeck.ts`; test `backend/src/services/playRooms.custom.test.ts`.

**Interfaces:**
- `loadCustomDeck(store: CustomStore, format: FormatId, pool: string): Promise<{ ok: true; custom: SetupCustom } | { ok: false; error: string }>` in `customDeck.ts`. Errors: "That community deck isn't published" and "That community deck is for a different game".
- `sanitizeParty` accepts a single pool matching `/^custom:[a-z0-9]{8}$/` for vote, insync, sayless, dodge only.
- `setGame(room, token, input, quiz?, custom?: SetupCustom)` puts `custom` on `room.setup`; the route calls `loadCustomDeck` when the pool is custom, then `store.addPlay` on start.
- `snapshot` drops `setup.custom.words` (keeps `slug`, `title`) for every seat; `poolTitleFor` shows `custom.title`.

- [ ] Tests: custom pool accepted for dodge and refused for snake; `loadCustomDeck` errors for draft status and wrong kind; snapshot of a sayless custom room has no `words` and no custom word string anywhere in `JSON.stringify(snapshot)`; a started custom Dodge room deals only custom categories.
- [ ] Run `cd backend && npx vitest run src/services/playRooms.custom.test.ts`: fail. Implement. Pass.
- [ ] Commit `feat(rooms): play published community decks`.

### Task 4: Account-only custom thumbs

**Files:** Modify `backend/src/routes/custom.route.ts` (`/:slug/rate` and `/:slug/report` use `authRequired` and `req.userId`), `customGames.service.test.ts`.

- [ ] Test: route-level or service test that a missing voter is refused (401 from middleware is enough). Implement. Commit `fix(custom): voting and reports need an account`.

### Task 5: Rankings backend

**Files:** Modify `backend/prisma/schema.prisma` + new migration `rankings`; Create `backend/src/services/rankings.service.ts`, `rankings.store.ts`, `rankings.service.test.ts`, `backend/src/routes/rankings.route.ts`, `backend/src/scripts/syncRankings.ts`; mount `/rankings` in `server.ts`; `package.json` script `rankings:sync`; Fly `release_command` runs migrate then `node`-compatible sync (`npx ts-node --transpile-only src/scripts/syncRankings.ts`).

**Interfaces:**
- Models per spec: `RankList`, `RankEntry`, `RankVote`, `RankListReport` (+ `User` relations).
- `wilson(ups: number, downs: number): number`.
- `RankStore` interface (fake in tests, Prisma in `rankings.store.ts`).
- Service: `hub()`, `open(slug, viewerId?)`, `vote(entryId, userId, value)` returns `{ ups, downs, score, mine: 1 | -1 | 0 }`, `saveList(authorId, input, id?)`, `publishList(moderate, authorId, id)`, `unpublishList`, `removeList`, `mineLists(authorId)`, `reportList(slug, userId, reason)`, `searchEntities(topic, q)` (from `getCatalog`, max 20), `builtInLists()` returning the games, topics and category specs, `syncBuiltIns(store)`.
- Built-in slugs: `games`, `topics`, `topic-<id>`.

- [ ] Tests: `wilson(0,0) = 0`, `wilson(3,0) < wilson(300,10)`; vote, same vote again clears, opposite vote flips; `saveList` errors on 4 entries and on 41st list; `publishList` refuses when moderation fails; reported list hidden from hub at 5; `syncBuiltIns` twice gives the same entry count, and an entry removed from the source is hidden with its votes kept.
- [ ] Run: fail. Implement. Pass. Create migration with `npx prisma migrate dev --name rankings --create-only` against a scratch DB or hand-write SQL matching the schema.
- [ ] Commit `feat(rankings): lists, entries, votes and built-in lists`.

### Task 6: Editors, play page and creations page

**Files:** Create `app/create/[kind]/page.tsx` (new), `app/create/[kind]/[id]/page.tsx` (edit), `app/create/editors/*.tsx` (one form per kind), `app/community/[slug]/page.tsx`, `app/creations/page.tsx`, `app/lib/customApi.ts`; modify `app/community/page.tsx` (tiles link to editors, link to Rankings and Creations), the account menu.

- Editors validate live with `checkCustom` and show its errors; Save calls `POST/PUT /custom`; Publish calls `/custom/:id/publish`.
- Play page: draft, summit, hotair play on this device (`saveSetup(customSetup(...))` then `/play/<format>/game`); deck kinds show "Play in a room", which creates a room with pool `custom:<slug>`.
- Signed-out users on editors and creations see a sign-in prompt.

- [ ] Unit test `app/lib/customApi.test.ts` for request shapes; browser check of each editor in the preview.
- [ ] Commit `feat(community): editors, play page and creations page`.

### Task 7: Rankings pages

**Files:** Create `app/rankings/page.tsx`, `app/rankings/[slug]/page.tsx`, `app/rankings/new/page.tsx`, `app/rankings/[slug]/edit/page.tsx`, `app/lib/rankApi.ts`; creations page lists player lists.

- [ ] Browser check: vote toggles and highlight; signed-out tap shows "Sign in to vote"; builder adds topic and typed entries; phone width.
- [ ] Commit `feat(rankings): hub, ranking and list builder pages`.

### Task 8: Ship

- [ ] Web `npm test`, `npx tsc --noEmit`; backend `npx vitest run`, `npx tsc --noEmit`; `npm run e2e`.
- [ ] PR, CI green, deploy API (migration + sync), check `/rankings` live, merge.
- [ ] Colony.md: tick Community milestone, add stat drafts to backlog.
