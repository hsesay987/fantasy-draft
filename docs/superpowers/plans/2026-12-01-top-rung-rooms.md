# Top Rung Rooms Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Top Rung as a party room game: everyone climbs the same 12-rung ladder at once on their phones, with a shared ladder on the TV.

**Architecture:** The pure ladder rules move from `app/toprung/engine.ts` into `app/topicDraft/toprung/ladder.ts`, so the server can share them (`npm run sync:shared` copies `app/topicDraft`). A new room engine `app/topicDraft/formats/toprung.ts` follows the Pecking Order / Dodge pattern: pure `init / act / tick / next / settle / redactFor`, run by `backend/src/services/playRooms.ts`. The trivia bank comes from `quizFor` in `backend/src/routes/playRooms.route.ts`, like party trivia, and the bundled questions are the fallback.

**Tech Stack:** Next.js, TypeScript, Vitest, Express + Socket.IO rooms.

**Spec:** `docs/superpowers/specs/2026-11-13-new-games-design.md`, section 4 "Top Rung rooms (everyone climbs)". Wiring model: Dodge, PR #45 (merge e9d14ab).

## Global Constraints

- Ladder: 12 rungs, `LADDER = [100, 200, 300, 500, 800, 1200, 1800, 2500, 3500, 5000, 7500, 10000]`, safe ledges at rungs 4 and 8. Reuse these values; never copy them.
- Each question has a 20 s timer (`ANSWER_MS = 20_000`).
- A right answer moves the player up one rung. A wrong answer drops the player to their last ledge's points, and they are out for the rest of the climb.
- **Walk away** banks the points of the rungs already cleared and ends that player's climb.
- Each player gets 3 lifelines, once each: cut two, crowd poll and swap.
- Crowd poll uses the room's real answers so far for that question when at least 3 players have answered it. With fewer answers, it uses the solo poll.
- One shared question per rung. Players who are out watch.
- The climb ends when every player is out, has walked, or has reached the top.
- Highest points win. Ties share a place.
- The right answer and other players' picks stay hidden until everyone still climbing has answered or the timer ends. A seat is never sent future questions or unused spares.
- Topics are the trivia topics Top Rung already uses (`hasTrivia`). Tournament slots can pick the topic.
- The format id is `"toprung"`, and the display title is "Top Rung".
- Run `npm run sync:shared` after every change under `app/topicDraft` or `app/play/types.ts`, and commit the synced `backend/src/shared` files with it.
- Never edit `backend/src/shared` by hand.

## Rulings (my calls; the spec is silent)

- **Timer runs out without an answer:** this counts as a wrong answer. The player falls to their ledge. That keeps the shared rung rule true.
- **Swap:** each rung gets its own spare, so 12 spares in all. A player's swap shows them that rung's spare. Spares are per rung, not per tier. With per-tier spares, a spare whose answer was revealed on an earlier rung could come back. If the bank has no spare for a rung, Swap is unavailable on that rung.
- **Reveal:** after each question comes a reveal phase of `REVEAL_MS = 6_000`. It shows the answer, who climbed, who fell and who walked. The host can skip it, as in other party games (`HOST_MOVES_ON`).
- **No teams, no drinking mode, no elimination mode.** A wrong answer already eliminates. Leave `"toprung"` out of `ELIMINATION_FORMATS` and out of the `teamed` list.
- **A player who leaves mid-climb** (`settle`): they walk with their current points.
- **Players:** minimum 2, the party seat cap.
- **Bank size:** `quizFor` asks for 8 categories. Each category gives one clue per tier, so that's up to 8 per tier: 3 rungs, 3 spares, and slack for duplicates.

## Review Focus

1. **Answer leaks.** During `ask`, any seat's view must not contain the current answer, other players' picks, later questions or unused spares. That includes the screen seat, the `me = null` view. Task 2 tests this.
2. **Timer edge.** A `tick` after the deadline, with some players unanswered, must make those players fall. A late `answer` after the deadline is ignored. Task 2 tests this.
3. **Everyone leaves but one.** `settle` must not stall the phase. The remaining climbers' answers close the phase. Task 2 tests this.
4. **Real-answer poll counts only the player's own question.** A player who swapped must not see a poll built from the shared question's answers, and the reverse. Task 2 tests this.
5. **Topping out.** A player who clears rung 12 gets 10000 and status `top`, and the game ends with no rung 13. Task 2 tests this.

---

### Task 1: Share the ladder rules

**Files:**
- Create: `app/topicDraft/toprung/ladder.ts`
- Modify: `app/toprung/engine.ts`. Import from the ladder; keep every existing export name, so `TopRungGame.tsx` and `climb.ts` are untouched.
- Test: `app/topicDraft/toprung/ladder.test.ts`. The existing `app/toprung/engine.test.ts` and `climb.test.ts` must still pass unchanged.

**Interfaces:**
- Produces, from `app/topicDraft/toprung/ladder.ts`:
  - `RUNGS`, `LADDER`, `LEDGES`, `PER_TIER` (3)
  - `tierOf(rung: number): number`
  - `pointsAt(cleared: number): number`
  - `ledgePoints(cleared: number): number`
  - `toPercents(weights: [string, number][]): Record<string, number>`
  - `soloPoll(q: TierQuestion, rung: number, hidden: string[], seed: number): Record<string, number>`. This is the body of the solo engine's `crowdPoll` maths, given the draw seed.
  - `cutTwoOf(q: TierQuestion, seed: number): string[]`. Returns the 2 wrong options to hide.
- The solo engine's `drawSeed` salts stay in `engine.ts`, which passes the seed in, so solo climbs give the same results as before.

- [ ] **Step 1: Write `ladder.test.ts`.**
  - `pointsAt(0)` is 0 and `pointsAt(12)` is 10000.
  - `ledgePoints(3)` is 0, `ledgePoints(5)` is 500 and `ledgePoints(11)` is 2500.
  - `tierOf(1)` is 0, `tierOf(4)` is 1 and `tierOf(12)` is 3.
  - `toPercents([["a",1],["b",1],["c",1]])` sums to exactly 100.
  - `soloPoll` returns only options not in `hidden`, and the result sums to 100.
  - `cutTwoOf` returns 2 distinct wrong options.
- [ ] **Step 2:** Run `npx vitest run app/topicDraft/toprung`. Expect FAIL, because the module is missing.
- [ ] **Step 3:** Create `ladder.ts` by moving the code out of `engine.ts`. Then point `engine.ts` at the new module.
- [ ] **Step 4:** Run `npx vitest run app/topicDraft/toprung app/toprung`. Expect all PASS, including the unchanged solo tests.
- [ ] **Step 5:** Run `npm run sync:shared`, then commit with message `refactor(toprung): share the ladder rules`.

### Task 2: Room engine

**Files:**
- Create: `app/topicDraft/formats/toprung.ts`
- Test: `app/topicDraft/formats/toprung.test.ts`

**Interfaces:**
- Consumes: Task 1's ladder module, `tierPools` from `../trivia/tiers`, and `shuffle` / `next` from `../rng`.
- Produces:
  ```ts
  export const ANSWER_MS = 20_000, REVEAL_MS = 6_000, POLL_MIN = 3, BANK_CATEGORIES = 8;
  export type Climber = { status: "climbing" | "fell" | "walked" | "top"; used: Lifeline[]; hidden: string[]; poll: Record<string, number> | null; swapped: boolean /* on this rung */; pick: string | null /* this rung */ };
  export type TRState = {
    players: string[]; topic: string; rung: number; // 1-based, shared
    questions: TierQuestion[]; spares: (TierQuestion | null)[]; // 12 each, index rung-1
    climbers: Record<string, Climber>; points: Record<string, number>;
    phase: "ask" | "reveal"; phaseAt: number; startedAt: number; done: boolean; seed: number;
    history: { rung: number; answer: string; spareAnswer?: string; picks: Record<string, string | null>; fell: string[]; walked: string[] }[];
  };
  export type TRView = Omit<TRState, "questions" | "spares"> & { question: TierQuestion | null /* answer "" while asking */; total: number; answeredCount: number };
  export function init(o: { players: string[]; topic: string; categories: TriviaCategory[]; seed: number; now: number }): TRState;
  export function answer(s: TRState, by: string, choice: unknown, now: number): TRState;
  export function walk(s: TRState, by: string, now: number): TRState;
  export function lifeline(s: TRState, by: string, kind: unknown, now: number): TRState;
  export function tick(s: TRState, now: number): TRState;
  export function next(s: TRState, now: number): TRState;
  export function settle(s: TRState, gone: string[], now: number): TRState;
  export function redactFor(s: TRState, me: string | null): TRView;
  export function ranked(s: TRState): { name: string; points: number; place: number; status: Climber["status"] }[];
  export function seenKeys(s: TRState): string[]; // `tr:${question text}` for rungs actually asked
  ```
- Phase rules:
  - `ask` closes when every climbing player has a `pick`, or when `now >= phaseAt + ANSWER_MS` on `tick`. At the close, no pick counts as wrong.
  - At the close, scoring runs:
    - A right answer earns `points = pointsAt(rung)`. The player is `top` if `rung === questions.length`, otherwise still climbing.
    - A wrong answer earns `ledgePoints(rung - 1)`, and the player falls.
    - Then the phase becomes `reveal`, with `phaseAt = now`.
  - `reveal` moves on through `next`, or through `tick` after `REVEAL_MS`. If anyone is still climbing, the game goes to `rung + 1` and `ask`, with each climber's `pick`, `hidden`, `poll` and `swapped` reset. Otherwise `done = true`.
  - `walk` works only in `ask` and only before a pick. It sets status `walked` and `points = pointsAt(rung - 1)`. If the walk means everyone left climbing has picked, the phase closes.
- Lifeline rules:
  - `lifeline(..., "cut")` hides `cutTwoOf` of that player's own question.
  - `lifeline(..., "swap")` works only if `spares[rung - 1]` exists. It sets `swapped`, and clears `hidden` and `poll`.
  - `lifeline(..., "poll")`: look at the pick-holders on the same question as this player (same `swapped` value), excluding this player. If there are at least `POLL_MIN` of them, the poll is `toPercents` of their picks, leaving out options in `hidden`. Otherwise it is `soloPoll`.
  - Each lifeline works once per player, only while climbing in `ask`, and only before a pick.
- `redactFor` during `ask`:
  - `question` is `me`'s question, the spare if `me` swapped, with `answer: ""`. For a watcher or the screen, it is the shared question with `answer: ""`.
  - Every climber's `pick` is replaced by `null`, except `me`'s own.
  - `history` is unchanged; it is past rungs only.
- `redactFor` during `reveal` or done: the answers are sent.

- [ ] **Step 1: Write `toprung.test.ts`.**
  - Use a helper that makes a bank of 8 categories with 4 clues each, with distinct texts. Use players Ann, Bob, Cy.
  - Test cases:
    - `init` deals 12 questions and 12 spares from distinct texts. With 4 categories, there are 12 questions and no spares.
    - All right on rung 1 gives rung 2, points 100 each, and phase `reveal` until `next`.
    - Bob wrong on rung 5 (after clearing 4) gives `fell` and 500. Bob's later `answer` is ignored.
    - Ann walks on rung 3 and gets 200 (`pointsAt(2)`).
    - **Review Focus 2:** after `tick(now + ANSWER_MS)`, an unanswered Cy has fallen. An `answer` from Cy after the deadline does not change the state.
    - **Review Focus 5:** a climber right on all 12 rungs ends with status `top`, 10000 points, and `done` true after the last reveal.
    - **Review Focus 1:** in `ask`, `JSON.stringify(redactFor(s, "Bob"))` and `JSON.stringify(redactFor(s, null))` contain neither the current answer text, rung 2's question text, nor any spare text. Ann's pick reads `null` for Bob.
    - **Review Focus 4:** in a 5-player room, Ann, Bob and Cy pick on the shared question and Dee swaps. Dee's poll is solo (from her spare's options), and Eve's poll uses the 3 real picks.
    - **Review Focus 3:** `settle(s, ["Bob","Cy"], now)` sets Bob and Cy to `walked`. Ann's answer then closes the phase.
    - Each lifeline works only once. Swap is refused when the spare is null.
    - `ranked` gives tied players the same place.
- [ ] **Step 2:** Run `npx vitest run app/topicDraft/formats/toprung.test.ts`. Expect FAIL.
- [ ] **Step 3:** Implement `toprung.ts`. Draw the questions like the solo `init`: `tierPools`, de-duplicate by text, keep 4 distinct options. For each tier take 3 questions, then the next 3 as that tier's spares. If there aren't 12 questions, there are no spares.
- [ ] **Step 4:** Run the same command again. Expect PASS.
- [ ] **Step 5:** Run `npm run sync:shared`, then commit with message `feat(toprung): room engine`.

### Task 3: Server and shared wiring

**Files:**
- Modify:
  - `app/play/types.ts`: add `"toprung"` to `FormatId` and to `PARTY_FORMATS`.
  - `app/topicDraft/core.ts`:
    - `initGame` case: categories are `setup.quiz?.categories?.length ? setup.quiz.categories : bundledCategories(setup.pool)`.
    - `applyAction` case: `answer` uses `a.choice`, `walk`, `lifeline` uses `a.kind`, plus `next` and `tick`.
    - `isDone`.
    - Scoring list next to `"pecking"`.
    - No `autoAction`: bots walk.
  - `app/topicDraft/party/pools.ts` and `app/topicDraft/party/tournament.ts`: the same as `"partytrivia"` (trivia pools). The topic title comes from the category title.
  - `backend/src/services/playRooms.ts`:
    - Add to `FORMAT_IDS`.
    - Title `Top Rung: ${mixed}`.
    - Add to `HOST_MOVES_ON`, the clock-owned list at line ~1116, the `settle` switch → `TR.settle`, and `redactFor` → `TR.redactFor`.
    - At the finish: `record.winner = triviaWinner(state)`, and append `TR.seenKeys` to `room.seen`.
    - At start: `avoid` takes the `tr:` keys.
  - `backend/src/services/playRooms.ts` `needsQuiz` and `backend/src/routes/playRooms.route.ts` `quizFor`: when `fmt === "toprung"`, return `{ categories: await getJeopardy(pool, avoid, undefined, undefined, undefined, BANK_CATEGORIES) }`.
  - `npm run sync:shared` output.
- Test: `backend/src/services/playRooms.toprung.test.ts`, modelled on `playRooms.pecking.test.ts`. Add one case to `backend/src/routes/playRooms.quiz.test.ts`.

**Interfaces:**
- Consumes: Task 2's exports.
- Produces these room actions: `{ type: "answer", by, choice }`, `{ type: "walk", by }`, `{ type: "lifeline", by, kind }`, and `{ type: "next", by }` (host).
- Also produces the snapshot `state` as a `TRView` for each seat.

- [ ] **Step 1: Write the tests.**
  - `sanitizeSetup({ format: "toprung", pool: <a trivia pool> })` is non-null. With `pool: "nfl"` (no trivia), it is null if `hasTrivia` is false.
  - A 2-seat room starts using the bundled questions. Snapshots for each seat never contain the current answer during `ask` (Review Focus 1, end to end).
  - Both seats answer and the room moves to `reveal`. The host's `next` moves to rung 2.
  - When a seat leaves mid-climb, that seat walks.
  - After the game ends, `played.at(-1)` has `format: "toprung"` and the top scorer as `winner`.
  - `quizFor({ format: "toprung", pool })` asks `getJeopardy` for 8 categories.
- [ ] **Step 2:** Run `cd backend && npx vitest run src/services/playRooms.toprung.test.ts src/routes/playRooms.quiz.test.ts`. Expect FAIL.
- [ ] **Step 3:** Wire the files above, then run `npm run sync:shared`.
- [ ] **Step 4:** Run the same command, then `cd backend && npx tsc --noEmit -p .` and `npx tsc --noEmit -p .` at the root. Expect PASS and clean.
- [ ] **Step 5:** Commit with message `feat(toprung): rooms on the server`.

### Task 4: Phone and TV view

**Files:**
- Create:
  - `app/play/views/toprungBoard.ts`: pure helpers.
  - `app/play/views/toprungBoard.test.ts`
  - `app/play/views/TopRungRoomView.tsx`
- Modify:
  - `app/play/GameScreen.tsx`: `case "toprung"` shows the view, and `done` shows `TopRungRoomResults`.
  - `app/play/screenInfo.ts`: `screenInfo` gives `turn: null` and phase "Rung N of 12" / "Reveal". `screenClock` gives `phaseAt + ANSWER_MS` during `ask`. `screenBoard` gives rows from `points`.

**Interfaces:**
- Consumes: `TRView`, `ranked`, the ladder constants, and the actions from Task 3.
- Produces:
  - `ladderRows(s: TRView): { rung: number; points: number; ledge: boolean; here: string[] }[]`. Rows go from rung 12 down to 1. `here` lists the players whose position is that rung: a climber stands on the current rung, a player who fell stands on their ledge rung or 0, a walker on the last rung cleared, and a player at the top on 12. Rung 0 ("Ground") is the last row.
  - `trPhase(s: TRView): string`.

- [ ] **Step 1: Write `toprungBoard.test.ts`.**
  - `ladderRows` returns 13 rows: rung 12 first and the ground last.
  - Rungs 4 and 8 have `ledge: true`.
  - A player who fell at rung 6 stands on rung 4. A player who walked at rung 3 stands on rung 2. A climber on rung 7 stands on rung 7.
- [ ] **Step 2:** Run `npx vitest run app/play/views/toprungBoard.test.ts`. Expect FAIL.
- [ ] **Step 3:** Implement the helpers and the view.
  - **Phone, still climbing, in `ask`:** the question, 4 option buttons (hidden ones disabled), the 3 lifeline buttons, a "Walk away with N" button and a `PartyClock`. After picking: "Locked in".
  - **Phone, out:** "You fell / walked with N" and the ladder.
  - **TV (screen seat) and watchers:** the ladder, with every player's name chip on their rung, using the `PixelShell` world the solo game uses. During `reveal`, it shows the answer and who climbed or fell.
  - **Results:** headline "{name} wins!" or "It's a tie!", the `ranked` list, and `PartyActions`.
  - Reuse `partyBits` (PartyClock, LeaveGame, canMoveOn) the way `PeckingView` does.
- [ ] **Step 4:** Run `npx vitest run app/play` and `npx tsc --noEmit -p .`. Expect PASS and clean.
- [ ] **Step 5:** Commit with message `feat(toprung): room view and TV ladder`.

### Task 5: Lobby and picker

**Files:**
- Modify:
  - `app/play/formats.ts`: add a meta entry, with copy written for the room version. Id `toprung`, title "Top Rung", `usesPool: true`, and the same icon as the solo Top Rung in `library.ts`.
    - Tagline: "Everyone climbs the same 12-rung ladder. One wrong answer and you fall."
    - `how`: "Everyone answers the same question at once, 20 seconds each.", "Right moves you up a rung. Wrong drops you to your last safe ledge and you're out.", "Walk away to keep your points. Cut two, crowd poll and swap help once each."
  - `app/play/topicOptions.ts`: `singleTopic` is false; add to `usesPartySetup`. The topic options are the trivia pools, like `"partytrivia"`.
  - `app/play/tournamentPlan.ts`: add the format to the tournament lineup list, the same as `"pecking"`.
  - `app/play/categories.ts`: a short line for `toprung`, if the Dodge diff shows one is needed.
  - `app/room/[code]/page.tsx`: the lobby summary line "Top Rung · 12 rungs · 2+ players".
  - `app/play/library.ts`: no change; the solo entry stays.
- Test: extend `app/play/topicOptions.test.ts` and `app/play/tournamentPlan.test.ts`, as the Dodge PR did.

- [ ] **Step 1:** Add the tests.
  - `usesPartySetup("toprung")` is true.
  - The topic options for `"toprung"` equal the party trivia ones.
  - A tournament plan accepts a `"toprung"` slot with a trivia topic.
- [ ] **Step 2:** Run `npx vitest run app/play`. Expect FAIL.
- [ ] **Step 3:** Wire it, then run `npm run sync:shared`.
- [ ] **Step 4:** Run the whole web suite (`npx vitest run`), the backend suite (`cd backend && npx vitest run`), and both `tsc` runs. Expect all green.
- [ ] **Step 5:** Commit with message `feat(toprung): pick Top Rung in a room and in tournaments`.

## After the tasks

- **Whole-branch review**, per `superpowers:subagent-driven-development`.
- **Live check:** two browser tabs on a local room, where one walks and one falls. Then a screenshot of the TV ladder.
