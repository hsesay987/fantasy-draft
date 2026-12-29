# Letter Swap Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A solo daily word ladder at `/letterswap`: change one letter per step, every step a real word, score against the best possible.

**Architecture:** An offline script turns the downloaded SCOWL and 12dicts lists into one generated words file. Pure rules in `app/topicDraft/swap/` are synced to the API, which re-scores each daily ladder under the result game `swap`. The page checks every step in the browser, as Six Degrees does.

**Tech Stack:** Next.js app router, TypeScript, Vitest, Express API on Fly, `npm run sync:shared`.

**Spec:** `docs/superpowers/specs/2026-12-22-letter-swap-design.md`

## Global Constraints

- Words are lowercase, exactly 4 letters a to z. Puzzle words are a subset of accepted words.
- Daily pairs: best 4 to 6 steps on puzzle words, no shorter on accepted words, each end has at least 2 puzzle-word neighbours. Day 1 is `cold`→`warm`. At least 365 days.
- `MAX_STEPS = 20`. Score = best / steps; a give-up scores 0.
- Server refusal text: "That ladder doesn't solve today's puzzle".
- Only `/letterswap` and the API import `app/topicDraft/swap/words.ts`. The Daily tab imports `day.ts` and `saved.ts` only.
- Never edit `backend/src/shared` by hand; run `npm run sync:shared`.
- Deploy the API before merging. Set `SWAP_START` to the merge day before merging.
- Downloaded archives stay in the scratchpad; the script takes their folder as an argument.

## Review Focus

1. A reload mid-run, or after finishing, restores today's ladder (saved-run validity test in Task 4).
2. Typing a letter with no tile selected, or the same letter already there, does nothing and costs nothing (board helper test in Task 4).
3. A tampered ladder (a two-letter jump, a repeat, a blocked word, the wrong ends, 21 steps) is refused by the API (Task 3 tests).
4. A ladder finished just before midnight UTC is scored against yesterday's pair: `swapResult` uses the `day` sent, not today (Task 3 test).
5. Practice never deals the pair just played, and always deals a pair that passes the daily tests (Task 2 test).

---

### Task 1: Word lists and daily pairs

**Files:**
- Create: `scripts/buildSwapWords.mjs`, `app/topicDraft/swap/words.ts` (generated), `app/topicDraft/swap/WORDS-LICENSE.md`
- Test: `app/topicDraft/swap/words.test.ts`

**Interfaces:**
- Produces: `ACCEPTED: string` and `PUZZLE: string` (space-separated, sorted), `DAILY: [string, string][]` from `words.ts`.

- [ ] **Step 1:** Port the scratchpad prototypes (`lists.py`, `sets.py`, `pairs.py`, `schedule.py`) to `scripts/buildSwapWords.mjs <unpacked folder>`. Keep STRIKE, BLOCK (plus `clit milf perv shat frig gimp`, minus `gash`), EXTRA, GROUPS, OPP and a REJECT_PAIRS list in the script. Use seed 20261223. Run it.
- [ ] **Step 2:** Read every daily pair; add weak pairings to REJECT_PAIRS and re-run until all read well and at least 365 remain.
- [ ] **Step 3:** Write `words.test.ts`: `PUZZLE ⊆ ACCEPTED`; every word matches `/^[a-z]{4}$/`; no BLOCK word in ACCEPTED (repeat the list in the test); `DAILY[0]` is `["cold","warm"]`; `DAILY.length >= 365`; no repeated pair; no end word used more than 3 times. The fairness test comes in Task 2, once BFS exists.
- [ ] **Step 4:** Copy SCOWL's `Copyright` file into `WORDS-LICENSE.md` with a 12dicts credit line above it. Run `npx vitest run app/topicDraft/swap`. Expected: PASS.
- [ ] **Step 5:** Commit `feat(letterswap): word lists and daily pairs`.

### Task 2: Rules

**Files:**
- Create: `app/topicDraft/swap/day.ts`, `app/topicDraft/swap/rules.ts`
- Test: `app/topicDraft/swap/rules.test.ts`

**Interfaces:**
- `day.ts`: `SWAP_START = Date.UTC(2026, 11, 23)`, `swapDay(now = Date.now()): number` (min 1), `swapDate(day: number): string` (YYYY-MM-DD).
- `rules.ts`:
  - `MAX_STEPS = 20`
  - `type SwapRun = { start: string; target: string; ladder: string[]; over: boolean; won: boolean }`, where `ladder[0] === start`
  - `type StepResult = "added" | "won" | "same" | "notone" | "notword" | "repeat" | "full" | "over"`
  - `isWord(w)`, `isPuzzleWord(w)`, `oneApart(a, b)`, `stepsOf(r)`
  - `startSwap([a, b]): SwapRun`, `tryWord(r, word): { run: SwapRun; result: StepResult }`, `backTo(r, i)`, `takeBack(r)`, `giveUp(r)`
  - `bestLadder(a, b): string[] | null`: BFS on puzzle words, with neighbours in alphabetical order so the result is deterministic
  - `realLadder([a, b], ladder: unknown): ladder is string[]`, `scoreLadder([a, b], ladder: unknown): number | null`
  - `dailySwap(day): [string, string]`: `DAILY[(day - 1) % DAILY.length]`
  - `fairPair(a, b): boolean`
  - `practiceSwap(rand: () => number, not?: string): [string, string]`: ends are puzzle words in the 12dicts 3esl list. Add `ENDS: string` to `words.ts` in this task's script re-run.
  - Graphs are built lazily, once.

- [ ] **Step 1:** Write the tests:
  - `tryWord(startSwap(["cold","warm"]), "cord").result === "added"`
  - `"card"` straight from `cold` gives `"notone"`; `"cxld"` gives `"notword"`; `"cold"` gives `"same"`; going back to an earlier word gives `"repeat"`
  - a blocked word gives `"notword"`
  - cold, cord, card, ward, warm gives `"won"`, `over && won`, and `stepsOf === 4`
  - a 21st step gives `"full"`; any move after the end gives `"over"`
  - `backTo(r, 1).ladder` is `["cold","cord"]`; `takeBack` on the start word changes nothing
  - `bestLadder("cold","warm")!.length === 5`
  - `scoreLadder(["cold","warm"], ["cold","cord","card","ward","warm"]) === 1`; a 5-step ladder scores `0.8`; a jump, a repeat, the wrong ends and 21 steps all score `null`
  - every `DAILY` pair passes `fairPair` and has best length 4 to 6
  - 50 seeded `practiceSwap` calls each give a pair that passes `fairPair` and differs from `not`
  - `swapDay(SWAP_START) === 1`; `swapDate(1) === "2026-12-23"`
- [ ] **Step 2:** Run `npx vitest run app/topicDraft/swap/rules.test.ts`. Expected: FAIL (no module).
- [ ] **Step 3:** Implement. Run the test again. Expected: PASS. Run `npm run sync:shared`.
- [ ] **Step 4:** Commit `feat(letterswap): rules`.

### Task 3: API result game `swap`

**Files:**
- Modify: `backend/src/services/daily.service.ts` (ResultGame, isResultGame, add `swapResult`), `backend/src/routes/daily.route.ts` (re-score before `submitResult`)
- Test: `backend/src/services/daily.service.test.ts`, `backend/src/routes/daily.route.test.ts`

**Interfaces:**
- Consumes: `scoreLadder`, `dailySwap` from `../shared/topicDraft/swap/rules`; `swapDay` from `../shared/topicDraft/swap/day`.
- Produces: `swapResult(day: string, detail: unknown): number | null`: no `detail.ladder` gives 0; otherwise `scoreLadder(dailySwap(swapDay(Date.parse(day + "T00:00:00Z"))), ladder)`.

- [ ] **Step 1:** Write the tests: `isResultGame("swap")` is true. A best ladder for `swapDate(1)` scores 1. A gave-up result (no ladder) scores 0. A tampered ladder gives null. Day 2's ladder sent with day 1's date gives null. The route returns 400 with "That ladder doesn't solve today's puzzle" for a bad ladder.
- [ ] **Step 2:** Run `cd backend && npx vitest run src/services/daily.service.test.ts src/routes/daily.route.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement. Run again. Expected: PASS. Then run `cd backend && npx tsc -p tsconfig.json --noEmit`. Expected: no errors in the changed files.
- [ ] **Step 4:** Commit `feat(letterswap): API re-scores daily ladders`.

### Task 4: Page `/letterswap`

**Files:**
- Create: `app/letterswap/page.tsx` (metadata) plus `app/letterswap/LetterSwapGame.tsx` (client), `app/letterswap/saved.ts`, `app/letterswap/board.ts` (pure helpers), `app/letterswap/SwapBoard.tsx` (tiles and keys)
- Modify: `app/components/pixel/PixelUI.tsx` (add world `"station"`), `app/components/pixel/pixel.css` (`[data-world="station"]` palette, `.ls-*` styles, flip and shake)
- Test: `app/letterswap/saved.test.ts`, `app/letterswap/board.test.ts`

**Interfaces:**
- `saved.ts`: `savedSwap(day): SwapRun | null` (key `toppic:swap:<day>`; rejects any run the rules could not produce), `saveSwap(day, r)`, `swapStreak(day)` (as `chainStreak`), `shareSwap(r, best, title)`.
- `board.ts`: `replaceAt(word, i, letter): string`, `stepNote(result: StepResult): string | null` ("Not in our word list", "Already in your ladder", "Change just one letter", "Your ladder is full. Go back or give up"), `squares(steps, best): string`.

- [ ] **Step 1:** Write the tests:
  - `shareSwap` for a 5-step win with best 4 is exactly `"TopPic Letter Swap #1\n🟩🟩🟩🟩🟨 5 steps · best 4\ntoppic.io/letterswap"`
  - a give-up gives `"⬛ Gave up · best 4"` on line 2
  - `savedSwap` returns null for a ladder that skips a letter, has a wrong start, or has `won` set without reaching the target
  - the streak is 0 after a give-up and counts back through solved days
  - `replaceAt("cold", 2, "r") === "cord"`
  - `stepNote("same") === null`
- [ ] **Step 2:** Run `npx vitest run app/letterswap`. Expected: FAIL.
- [ ] **Step 3:** Implement the helpers. Then build the page, following `app/sixdegrees/[topic]/page.tsx`:
  - The daily is restored from `savedSwap` and saved after every move.
  - Practice comes from `practiceSwap(Math.random, current pair)`.
  - Use `DailyCompare` with game `swap`, `swapDate(day)`, score and `detail: { ladder }` when won.
  - Track `letterswap_finished`.
  - Keys: a window `keydown` handler for letters, ArrowLeft/ArrowRight and Backspace (takes back a step). No text inputs.
  - Tapping an earlier ladder row calls `backTo` only while the run is open.
- [ ] **Step 4:** Run `npx vitest run app/letterswap`. Expected: PASS. Commit `feat(letterswap): page and board`.

### Task 5: List it everywhere

**Files:**
- Modify:
  - `app/play/library.ts`: id `letterswap`, kind `quiz`, icon `Replace`, players "Solo, a new puzzle each day"
  - `app/lib/dailyGames.ts`: kind `"solo"`, id `letterswap`; add it to `DAILY_LIBRARY_IDS`
  - `app/daily/DailyList.tsx`: "Played" badge and "Today: solved in N steps" or "Today: gave up"
  - `app/trivia/page.tsx` and `app/trivia/HubArt.tsx`: art `"swap"`, a mini split-flap board
  - `app/components/nav.ts`: add `/letterswap` under `/trivia`
  - `app/components/FeedbackWidget.tsx`: add `letterswap` to the in-game pattern
  - `app/games/landing.ts`: slug `letter-swap`, ids `["letterswap"]`
  - `app/games/theme.ts`: `"letter-swap"`
  - `app/lib/gameName.ts`: `"swap"` → "Daily Letter Swap"
  - `app/components/SiteFooter.tsx`: "Letter Swap words come from SCOWL and 12dicts."
- Test: the existing `app/lib/dailyGames.test.ts` and landing tests, plus `gameName("swap") === "Daily Letter Swap"` in its test file

- [ ] **Step 1:** Add the gameName test. Run it. Expected: FAIL.
- [ ] **Step 2:** Make the listing changes. Run `npx vitest run app/lib app/games`. Expected: PASS.
- [ ] **Step 3:** Commit `feat(letterswap): list it with the dailies`.

### Task 6: Full checks, browser check, PR

- [ ] **Step 1:** Run `npx vitest run`, `npx tsc --noEmit -p .`, backend tsc filtered to the changed files, lint on the changed files, and `npx next build`. Expected: all pass. A pre-existing GameScreen lint error is allowed.
- [ ] **Step 2:** Run the web app and API locally (throwaway Postgres, never Neon).
  - Play today's daily to a win: steps flip, notes appear, and the result posts and compares.
  - Reload mid-run and after finishing: the ladder is restored.
  - Check give-up, practice, the phone width, the Daily tab badge and the share text.
  - Stop only the servers started here, and restore `launch.json`.
- [ ] **Step 3:** Push and open the PR. Call `mcp__ccd_pr__get_status`. Update Colony and memory. The deploy and merge wait for the owner's word.
