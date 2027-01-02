# Letter Swap: a daily word ladder (design)

Approved by the owner in chat on 2026-12-22, together with downloading the two word lists below.

## Intent

The owner kept Letter Swap from the viability pack on 2026-12-21 ("Word Ladder", the pack's "true daily gap"). It is a quick solo word puzzle with one puzzle a day, the same for everyone, that people come back to and share. Change one letter at a time to turn the start word into the target word. Every step must be a real word, and the score is your steps against the best possible. The mockup the owner saw went from COLD to WARM: "4 steps · Best possible: 4", with the path COLD, CORD, CARD, WARD, WARM and a Share button.

The main risk is the word list. A real word refused, or a best ladder that runs through words nobody knows, ruins the puzzle.

## Goals

- One 4-letter puzzle a day, the same for everyone. Day 1 is the day it ships, and day 1 is COLD to WARM.
- Never refuse an everyday word, and never show an obscure or offensive one.
- Fair puzzles: knowing rare words never beats the best shown.
- Every step is checked at once, in the browser.
- Streak, share text that spoils nothing, and how you did against everyone.
- Unlimited practice.

## Non-goals (first version)

Rooms or party play, "Film it" reels, other word lengths, hints, an archive of past days.

## Anti-goals

- "CORD isn't a word?" A refused real word.
- A best ladder through words like ALIT or LAHS.
- Share text that gives the answer away.
- Slurs or swears in a puzzle, or accepted as a step.

## The rules

- A start word and a target word, both 4 letters. Each step changes exactly one letter in place: no adding, removing or moving letters.
- Each new word must be on the accepted list and not already in your ladder.
- Steps are the words after the start: COLD, CORD, CARD, WARD, WARM is 4 steps. The run is won when the target is reached.
- A ladder holds at most 20 steps. After that, go back or give up.
- Going back is free: tap any earlier word to return to it (the words after it go), or press Backspace to take back the last step. Only the final ladder counts.
- Give up ends the run, shows a best ladder and resets the streak.
- The best is the fewest steps using puzzle words only. Puzzles are chosen so that the accepted words can't do better.

## Words

Sources (downloaded 2026-12-22 to the scratchpad, never committed):

- SCOWL 2020.12.07 (Kevin Atkinson). The licence allows any use if the copyright and permission notice appear in all copies and in supporting documentation.
- 12dicts 6.0.2 (Alan Beale). The lists are public domain, and the author asks for credit. 2of12inf follows the AGID terms, which are the SCOWL-style notice.

Two lists, both 4 letters, built by a script in `scripts/` from the unpacked archives:

- **Accepted** (about 2,700 words): SCOWL size 60 or lower (American, British, Canadian and Australian spellings, plus variant level 1), plus the 12dicts word-game lists 3of6game and 2of12inf, plus 25 well-known words from SCOWL 70 (TIKI, ZITI, LUXE, UPDO and others). From that, about 40 slurs and swears are removed and are refused like any non-word. Mild words (HELL, DAMN, BUTT) stay accepted, because only the player sees their own ladder.
- **Puzzle words** (about 1,780 words): words in all three of SCOWL 35, 3of6game and 2of12inf. From that, 78 words struck after reading the list (rude, archaic or British-only, for example THEE, KERB, BUTT) are removed. Starts, targets and every best ladder shown use only these.

The SCOWL notice is kept in the repo next to the word file. The site footer credits both sources.

## Daily puzzles

- A fixed list in the code, walked from day 1 and repeating only after the last. Days turn at midnight UTC, like the other dailies.
- Pairs are related: opposites or partners (COLD to WARM, GIVE to TAKE, HIDE to SEEK), or two words from one everyday group (animals, food, weather, body, home, nature, sport, music, colors, clothes, travel).
- Each pair needs a best of 4 to 6 steps using puzzle words, no shorter ladder using accepted words, and at least 2 puzzle-word neighbours for each end.
- About 40% of days are 4 steps, 40% are 5 and 20% are 6. One opposite pair comes about every fourth day. No word starts or ends more than 3 puzzles, or two within 21 days.
- The prototype gives 511 days. The builder reads the whole list and drops weak pairings, keeping at least 365.

## Practice

A random pair, built in the browser from the puzzle words to the same tests. It is not saved, has no streak and sends no result.

## Screen

A pixel train-station departure board (new world `station`):

```
 DAILY #1                    BEST 4 · STEPS 2
 ┌──────────────────────────────────────────┐
 │  TO   W  A  R  M                         │
 │  ───────────────────────────             │
 │       C  O  L  D      (tap to go back)   │
 │       C  O  R  D                         │
 │     [ C ][ A ][ R ][ D ]   ← now         │
 └──────────────────────────────────────────┘
   Q W E R T Y U I O P
    A S D F G H J K L
      Z X C V B N M
   [Take back]  [Give up]
```

- Tap a tile, or use the Left and Right keys, then tap or type a letter. A real word joins the ladder with a split-flap flip. Otherwise the tile shakes back and a line says why: "Not in our word list" or "Already in your ladder".
- The end screen shows "Solved in 5 · best 4" or "Not this time", your ladder, and a best ladder when yours was longer or you gave up. It also shows the streak, how you did against everyone, Share result and Practice.
- Share text: "TopPic Letter Swap #1", then a green square for each step up to the best and a yellow one for each extra step, then "5 steps · best 4" (or "Gave up · best 4"), then "toppic.io/letterswap". It contains no words.
- A reload mid-run restores today's ladder.

## Where it lives

- `/letterswap`, with daily and practice on one page, as Six Degrees does.
- Listed in the trivia hub, the Daily tab, the game library, the landing page `/games/letter-swap` (and so the sitemap), and the footer credits.
- The API stores results as the daily game `swap`. The server re-scores each result from the ladder sent with it.

## Approaches

1. **Browser-built daily, server re-scores** (chosen). This is the Six Degrees model. The word lists (about 25 KB) ship with the page and to the API through the shared engine copy. Each step is checked instantly with no network. The result still feeds "how you did against everyone".
2. **Server-built daily, like Summit.** The server stores the day's puzzle. Each step would need a server call, or the browser would need the word list anyway, which adds a database row and a round trip and gains nothing.
3. **Browser only, no results sent.** This is simplest, but there is no comparison with everyone, and the owner approved that comparison.

## Constraints

- A new daily result game is an API change. Deploy the API to Fly before merging.
- Rules and words live in `app/topicDraft/swap/` and reach the API only through `npm run sync:shared`.
- The Daily tab and other pages must not pull in the word lists. Only `/letterswap` and the API load them.
- Before merging, set the start day to the merge day, so day 1 is COLD to WARM.

## Settled in the builder check (my calls)

I read the doc as the builder myself, without a subagent, per the owner's standing rule. I settled these points:

- Both lists hold lowercase words of exactly 4 letters a to z. That leaves out names, abbreviations and words with apostrophes.
- The server accepts a ladder only if it starts with the day's start word and ends with its target. Each word must be accepted, one letter away from the word before, and not repeated, with at most 20 steps. The score is best divided by steps. A result with no ladder is a give-up and scores 0. Anything else is refused with "That ladder doesn't solve today's puzzle".
- Practice ends are base words (12dicts 3esl), so practice never starts on a plural. Daily pairs are picked by hand and may use plurals (CATS to DOGS).
- A finished run is read-only: tapping old words does nothing.
- The streak works as in Six Degrees: it counts days solved in a row, and a give-up or a missed day ends it.
- The Daily tab gets a third kind of entry for one browser-built puzzle a day. It shows "Played" and the day's result once today's run is over.
- The game is typed with the page's own keys and the physical keyboard, never a text field, so a phone's keyboard never opens over the board.
- A finished run logs `letterswap_finished` (won, steps, best, practice), as Six Degrees logs its own.

## Left to the builder

- The station palette, the pixel art for the hub tile, and the flip and shake animations.
- Exact message wording beyond the lines above.
- Which weak daily pairings to drop when reading the list.
