# Tall Order Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A party game for teams of two: one partner hides words of a ten-word question, the other answers from what is left, and hidden words become floors on the team's tower.

**Architecture:** A pure engine in `app/topicDraft/formats/tallorder.ts`, synced to the API, which deals the questions and hides what each phone must not see. It is wired in everywhere Punch Line is (`git show da41ec0` is the map). The question deck registers itself through a small source file, so only the server loads it.

**Tech Stack:** Next.js app router, TypeScript, Vitest, Express API on Fly, `npm run sync:shared`.

**Spec:** `docs/superpowers/specs/2027-01-02-tall-order-design.md`

## Global Constraints

- Format id `tallorder`, title "Tall Order", slug `tall-order`, pool id `tallorder`, seen-key prefix `to:`.
- 2 to 12 players. `START_FLOORS = 10`, `TARGET = 30`, `BUILD_MS = 30_000`, `GUESS_MS = 30_000`, `REVEAL_MS = 15_000`, `MAX_ROUNDS = 12`, `DUO_ROUNDS = 8`, `MAX_OVERTIME = 3`, `WORDS = 10`, `MAX_GUESS = 60`.
- Hide at least 1 word and at most 9. Right: `+hidden`. Wrong or no answer: `-hidden`, never below 0.
- Before the reveal, a Guesser's phone, the shared screen and watchers never receive the question, the hidden words, the answer or how long a hidden word is.
- Private rooms only. Typed answers pass the existing `moderate` check.
- Rooms never import the deck: it goes through `tallorder/source.ts`, guarded by `app/lib/bundles.test.ts`.
- Never edit `backend/src/shared` by hand; run `npm run sync:shared`.
- No database change. Deploy the API before merging, on the owner's word.

## Review Focus

1. A player leaves mid-round, as Builder or as Guesser: the round still ends, and their team neither gains nor loses floors that round (Task 1).
2. A near miss that is a different real answer ("Austria" for "Australia", "Iran" for "Iraq") is wrong, while "Austrailia" is right (Task 1).
3. The Builder's clock runs out with nothing, or all ten words, tapped (Task 1).
4. Two Guessers on a team of three answer at once: only the first one counts (Task 1).
5. Seats change between setup and start, so the host's pairs no longer fit: every team still has two players, or three when the number is odd (Task 1).

---

### Task 1: Engine

**Files:**
- Create: `app/topicDraft/formats/tallorder.ts`, `app/topicDraft/tallorder/types.ts`, `app/topicDraft/tallorder/source.ts`
- Test: `app/topicDraft/formats/tallorder.test.ts`

**Interfaces:**
- `types.ts`: `type TallCard = { id: string; q: string; answers: string[]; not?: string[]; src: string }`. `answers[0]` is the one shown; `not` lists real things a near miss could mean.
- `source.ts`: `setTallDeck(cards: TallCard[])`, `tallDeck(): TallCard[]`, which throws when nothing is registered (same pattern as `trivia/source.ts`).
- `tallorder.ts`:
  - `type Phase = "build" | "guess" | "reveal"`
  - `type TeamPlay = { hidden: number[]; locked: boolean; guess: { by: string; text: string } | null }`
  - `type TallRound = { q: string; answer: string; plays: { team: number; builder: string; hidden: number[]; guess: { by: string; text: string } | null; right: boolean; change: number; voided?: true }[] }`
  - `type TallState = { players: string[]; teams: string[][]; out: number[]; cards: TallCard[]; round: number; phase: Phase; phaseAt: number; plays: TeamPlay[]; teamPoints: number[]; points: Record<string, number>; history: TallRound[]; duo: boolean; won: number[]; done: boolean; seed: number }`. `teamPoints` are the towers; `points` gives each player their team's tower, for the room's existing scoreboards. `out` lists teams that dropped out; `won` is set at the end.
  - `pairUp(players: string[], map: Record<string, number>): string[][]`: `max(1, floor(n / 2))` teams. Keeps the host's choices while a team has fewer than 2 members, then fills teams in order; an odd player out goes to the last team.
  - `init({ players, teamMap, deck, avoid, seed, now })`, `builderOf(s, team): string` (`members[round % members.length]`), `guessersOf(s, team): string[]`
  - `hide(s, by, cells: unknown)` saves the Builder's current choice; `lock(s, by, now)`; `guess(s, by, text: unknown, now)`; `settle(s, gone, now)`; `next(s, now)`; `tick(s, now)`; `phaseMs(s)`; `seenKeys(s)`
  - `isRight(card, text: unknown): boolean`: equal after `fold`, or `closestAnswer` finds an answer and the text doesn't equal or sit closer to anything in `not`
  - `redactFor(s, me: string | null): TallView`, where `TallView = Omit<TallState, "cards" | "plays" | "seed"> & { total: number; role: "build" | "guess" | "watch"; team: number | null; q: string[] | null; answer: string | null; shown: (string | null)[] | null; hidden: number[]; stake: number; locked: string[]; seed: 0 }`. `q` and `answer` go to Builders only; `shown` has `null` for each gap and goes to Guessers from the guess phase; `locked` names who is ready.

- [ ] **Step 1: Write the tests**, using a 20-card deck made in the test:
  - `pairUp`: 2, 4 and 12 players give teams of two; 5 gives `[2, 3]`; a map naming three people on team 0 keeps the first two; an empty map works.
  - `init`: `teamPoints` are all 10, the phase is `build`, and `avoid` ids come last.
  - `hide` refuses a Guesser, a repeat, an index outside 0 to 9, and a non-array. `lock` with 0 or 10 hidden changes nothing.
  - When every Builder has locked, the phase is `guess` at once. When every team has guessed, it is `reveal`.
  - At `BUILD_MS` with nothing hidden, one word is hidden. With ten tapped, nine are.
  - Hiding 7 and right: 10 becomes 17. Wrong: 3. Wrong again with 7: 0. No answer counts as wrong.
  - A team of three: the first guess sticks and the second is refused.
  - `isRight`: "saturn", "The Saturn" and "Satrun" are right for Saturn. For Australia with `not: ["Austria"]`, "Austrailia" is right and "Austria" is wrong. For Iraq with `not: ["Iran"]`, "Iran" is wrong. `""`, `null` and `42` are wrong.
  - The Builder changes every round.
  - One team at 30 or more ends the game with it in `won`. Two at 31 play another round. 31 against 33 is won by 33. After 12 rounds the tallest wins. Still level after `MAX_OVERTIME` more rounds, they share it.
  - Two players: `duo` is true, 30 or more wins, and 8 rounds without it ends with `won` empty.
  - `settle` with a Builder gone in `build`, and with the only Guesser gone in `guess`: the round finishes, that play is `voided` and its `change` is 0. At the next round the partner is on the other team with the fewest players (the shortest tower breaks a tie) and the old team is in `out`. With one team left of several, it wins. With one player left, the game ends.
  - `redactFor` for a Guesser, a watcher and `null`, in `build` and `guess`: `JSON.stringify` contains no hidden word, no answer and no full question. A Builder's view has both. `seed` is 0.
- [ ] **Step 2:** Run `npx vitest run app/topicDraft/formats/tallorder.test.ts`. Expected: FAIL (no module).
- [ ] **Step 3:** Implement with `shuffle` from `../rng`, `own`/`has` from `../party/own`, and `fold`/`distance`/`closestAnswer` from `../spelling`. Run again. Expected: PASS.
- [ ] **Step 4:** Commit `feat(party): Tall Order engine`.

### Task 2: Question deck

**Files:**
- Create: `app/topicDraft/tallorder/cards.ts` (`TALL_CARDS: TallCard[]`, and a last line that calls `setTallDeck(TALL_CARDS)`)
- Test: `app/topicDraft/tallorder/cards.test.ts`

- [ ] **Step 1: Write the tests:**
  - at least 200 cards, ids unique and matching `/^to:[a-z0-9-]+$/`
  - `q.split(" ").length === 10`, `q` ends with "?", and it has no double spaces
  - no question appears twice, and no answer is used more than 3 times
  - `answers[0]` has at most 3 words and no digits, and isn't a number word
  - no word of `answers[0]` longer than 3 letters appears in `q`
  - `src` starts with `https://`
  - for any two cards, `isRight(a, b.answers[0])` is true only when they share an answer, which finds missing `not` entries
- [ ] **Step 2:** Run `npx vitest run app/topicDraft/tallorder`. Expected: FAIL.
- [ ] **Step 3:** Take the hand-written ten-word questions in `app/topicDraft/trivia/*.ts` that pass the rules, then write the rest. Spread them over geography, food, animals, science, history, film and TV, music, sport, games and everyday life. Prefer questions where two or three words can carry the meaning. Leave out facts that change, such as current record holders and officials.
- [ ] **Step 4:** Check every card against the page in its `src`: the fact is there, and no other answer fits the wording. Rewrite or drop the ones that fail. Record the number checked and dropped in the commit message.
- [ ] **Step 5:** Run the tests. Expected: PASS. Commit `feat(party): Tall Order questions`.

### Task 3: Rooms on the server

**Files:**
- Modify: `app/play/types.ts` (`FormatId`, `PARTY_FORMATS`), `app/topicDraft/core.ts` (`GameState`, `Action` gains `{ type: "hide"; by: string; cells: number[] }`, init, apply, `isDone`), `app/topicDraft/party/pools.ts`, `app/topicDraft/party/tournament.ts`, `app/topicDraft/rankings.ts`, `app/play/formats.ts`, `app/play/categories.ts`, `app/play/library.ts`, `app/play/topicOptions.ts`, `app/play/SetupScreen.tsx`
- Modify: `backend/src/services/playRooms.ts` (every place that lists `punchline`), `backend/src/routes/playRooms.route.ts`
- Test: `backend/src/services/playRooms.tallorder.test.ts`, `app/play/topicOptions.test.ts`, `app/lib/bundles.test.ts`

**Interfaces:**
- Consumes: everything Task 1 produces.
- Produces: actions `hide`, `lock`, `guess`, `next`, `tick` for format `tallorder`; `TALL_PRIVATE = "Tall Order can only be played in a private room for now."`
- `sanitizeSetup` keeps `teamMap` with team numbers 0 to 5 and sets `teams: 0`, because the engine pairs players itself. `drinking` is false.

- [ ] **Step 1: Write the tests:**
  - a room with 2 players starts; a public room gives `TALL_PRIVATE`; `publicRooms` never lists it
  - a full round for 4 players through `act`: hide, lock, guess, and the towers move
  - `snapshot` for a Guesser, a watcher and the shared screen holds no hidden word, answer or question before the reveal
  - a Guesser's `hide` and a Builder's `guess` are refused
  - when a player leaves for good, the round still ends
  - a rematch deals questions not in `room.seen`
  - `bundles.test.ts`: `app/topicDraft/tallorder/cards.ts` is not reached from `app/room/[code]/page.tsx` or the game page
  - `topicOptions.test.ts`: the fixed-topic list gains `tallorder`
- [ ] **Step 2:** Run `npm run sync:shared`, then `cd backend && npx vitest run src/services/playRooms.tallorder.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement. `playRooms.ts` imports `../shared/topicDraft/tallorder/cards` for its side effect. The guess route copies Punch Line's moderation block, with `MAX_GUESS`.
- [ ] **Step 4:** Run the same test, `npx vitest run app/play app/lib/bundles.test.ts`, and both type checks. Expected: PASS and no errors.
- [ ] **Step 5:** Commit `feat(party): Tall Order rooms`.

### Task 4: Setup with pairs

**Files:**
- Modify: `app/play/PartySetup.tsx`, `app/play/teamMoves.ts` (`TEAM_NAMES` and `TEAM_COLORS` gain "Purple" `#b98cff` and "Orange" `#ff9a3d`), `app/play/TeamPicker.tsx` if it assumes four teams
- Test: `app/play/teamMoves.test.ts`

- [ ] **Step 1:** Add the test `teamName(5) === "Orange"`, and that names and colours have the same length. Run it. Expected: FAIL.
- [ ] **Step 2:** Implement. The `tallorder` setup shows one "Partners" panel: `TeamPicker` with `pairUp(seats, teamMap).length` teams, a Shuffle button, and the rules in one line. With two players it says "You two build one tower. Reach 30 floors in 8 rounds." The map is sent as `opts.teamMap`.
- [ ] **Step 3:** Run `npx vitest run app/play`. Expected: PASS. Commit `feat(party): pick partners for Tall Order`.

### Task 5: Game screens

**Files:**
- Create: `app/play/views/TallOrderView.tsx` (`TallOrderView`, `TallOrderResults`), `app/play/views/TallTowers.tsx` (the towers), `app/play/views/tallBoard.ts`
- Modify: `app/play/GameScreen.tsx` (dynamic imports, as Punch Line), `app/play/screenInfo.ts`, `app/components/pixel/PixelUI.tsx` (world `"site"`), `app/components/pixel/pixel.css`
- Test: `app/play/views/tallBoard.test.ts`

**Interfaces:**
- `tallBoard.ts`: `toPhase(view): string` ("Round 3 · Hide words", "Round 3 · Guess", "Round 3 · The reveal", "Final towers"), `toClock(view)`, `revealRows(round, teams)` sorted by words hidden, `headline(round): string`

- [ ] **Step 1: Write the tests** for the four phase lines, the clock of each phase, the row order, and the headlines: "Everyone got it", "Nobody got it", "<team> hid 8 and got it" for the boldest right answer.
- [ ] **Step 2:** Run `npx vitest run app/play/views/tallBoard.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement the helpers, then the view:
  - **Builder:** ten word buttons (`aria-pressed` when hidden), "N floors at stake", the answer, and "Lock it in", off at 0 and 10 hidden.
  - **Guesser while building:** "<partner> is hiding words", and no words.
  - **Guesser:** the shown words with equal gaps (`aria-label="hidden word"`), one input, and "Lock in".
  - **Builder while guessing:** what their partner sees. No way to send a message.
  - **Everyone:** a "No talking until the reveal" line, and the towers, where floors drop in or fall off at the reveal. Both animations stop under `prefers-reduced-motion`.
  - **Reveal:** the full question with the answer, then a row per team with its words, its guess and the change. The host or the clock moves on.
  - **Shared screen:** towers, clock and who is ready. No words before the reveal.
  - **Results:** final towers, the winners, the boldest right answer of the game, and "Play again".
- [ ] **Step 4:** Run `npx vitest run app/play`. Expected: PASS. Commit `feat(party): Tall Order screens`.

### Task 6: Listing, full checks, browser play, PR

**Files:**
- Modify: `app/games/landing.ts` (slug `tall-order`), `app/games/theme.ts`, and any list the tests name

- [ ] **Step 1:** Add the landing page and theme. Run `npx vitest run app/games app/lib`. Expected: PASS.
- [ ] **Step 2:** Run in parallel: app tests, API tests, both type checks, lint on changed files. Then `npx next build`. Expected: all pass, with no new lint errors.
- [ ] **Step 3:** Play it in a browser against a local API and throwaway Postgres, never Neon:
  - 4 players to a win, including a wrong answer that drops a tower
  - 2 players to the end
  - 5 players, with two Guessers on one team
  - a Guesser reloading mid-round, and a player leaving mid-round
  - the host pause, the shared screen, and phone width
  - the network tab of a Guesser before the reveal: no question, answer or hidden word
- [ ] **Step 4:** Merge `origin/main`, push and open the PR. Call `mcp__ccd_pr__get_status`. Update Colony and memory. The deploy and merge wait for the owner's word.
