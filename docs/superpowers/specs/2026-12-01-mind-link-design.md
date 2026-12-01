# Mind Link: design

Status: approach approved by the owner on 2026-12-01. This document is waiting for the owner's review.

## Intent

Mind Link is a party game where the room tries to think alike. A few words go up on every screen. Each player secretly types one word that links them all. For "Ocean" and "Sky", a player might type "Blue". The words people typed become the next round's words, so the chain moves on. Each round the room drifts closer together, until everyone types the same word.

It adds a calm, talk-it-over game to the party lineup. It is the opposite of Dodge (Miss Me With That…): in Dodge you try not to match, and in Mind Link you try to match.

## The game (owner's decisions)

- **Start:** each player gets a word, either a random word or one they type in. Every player sees all the words in play.
- **Each round:**
  - Every player types one word that links all the words in play.
  - Answers stay hidden until everyone has answered or the timer ends. Then they are revealed.
  - The words the players typed become the next round's words.
- **Mode, chosen by the host:**
  - **One team:** the room wins together when everyone types the same word. The result is the number of rounds it took.
  - **Points:** each round, you score 1 point for every other player who typed your word. Most points wins.
- **Words in play, chosen by the host:** 2, 3, 4 or 5.

## My calls (the owner can change these)

- **Name:** "Mind Link". The format id is `mindlink`.
- **Start words, chosen by the host:**
  - **Random:** the game deals N words from the Say Less word lists. It never deals the same word twice in one game.
  - **Players type:** before round 1, every player types a start word within 20 s. A word typed twice counts once, and a blank does not count. If more than N usable words come in, the room votes on which to keep, as below. If fewer than N come in, random words fill the gaps.
- **Picking the next round's words:**
  - Group the answers by "same word", using Dodge's matcher (see below).
  - **If there are more groups than N, the room votes (owner's decision).** The vote happens before the reveal (owner's decision). First, the grouping check below merges similar words, so near-duplicates never compete for a place. Then everyone sees the candidate words with no names and no counts, so nobody knows whose word is whose, and taps up to N to keep. The vote lasts 15 s and closes early once everyone has voted. The N words with the most votes go through. Ties are broken first by how many players typed the word, then at random using the game seed. A player who doesn't vote adds no votes. Voting for your own word is allowed. The host can't skip the vote.
  - With N groups or fewer, all of them go through with no vote.
  - Each group shows the spelling most players used. If that is a tie, it shows the first one typed. The engine records no typing time, so "first typed" means first in seat order: the spelling of the earliest-seated player in the tie wins.
  - Blanks never become words.
  - If fewer than 2 groups remain and the room has not won, deal random words until there are 2. A dealt word is never one already used in the chain.
- **Grouping answers** (my call, from the builder check):
  - First, answers that are spelled the same once case, spacing and plurals are ignored (`matchKey`) form one group.
  - Then a group joins a bigger group when its most-typed spelling counts as `sameThing` as that group's most-typed spelling. Matches are always checked against a group's leading spelling and never chain through other answers: "Diet Coke" and "Coke Zero" don't merge just because both match "Coke".
  - Close calls (`close`) are checked only between the leading spellings of two groups, at most 10 pairs per round, biggest groups first.
  - The judge is the same service and cap as Dodge. Its context line is the words in play, for example "Link for: Ocean, Sky". The cache key is that line.
- **Echo strictness** (my call): an answer is an echo when it is `matchKey` or `sameThing` as any word used in the chain so far: this round's words and every earlier round's words, start words included (owner's decision). Close calls against those words are not judged.
- **Who must match for "everyone linked"** (my call):
  - Every seated, playing player must be in one group.
  - A blank answer or an echo blocks the win.
  - Seats that left don't count.
  - A seat that has gone quiet and turned into a bot doesn't count either.
  - Points mode's early end uses the same test.
- **Word lists** (my call): deal only from the Say Less Easy and Medium decks, never the famous-names topic decks. The host doesn't pick a deck. Start words the room saw in earlier games are skipped through `ml:` keys in `room.seen`, as Say Less does with `sl:`.
- **One word in play:** a round always has at least 2 words. One word on its own would make the game trivial.
- **What counts as a match:**
  - Matches are found with Dodge's `matchKey` / `sameThing` (case, spacing, plurals).
  - Close calls, such as "Blu" and "Blue", go to the short judge phase that Dodge already has, with the same cap per hour and the same fallback to exact matching.
  - A close call nobody checked (no judge, over the cap, a failed or fallback call, or the judge clock running out) counts as different, and the round is marked `unchecked`; the reveal then says some close spellings weren't checked, as Dodge does.
  - **Echo rule:** an answer that matches any word already used in the chain, this round or earlier, does not count as linking. It scores nothing, it never counts toward everyone matching, and it can't become a next word. Without this rule, everyone types "Sky" and the game is pointless. The reveal marks these answers "Already used".
- **End:**
  - **One team:** the game ends when every player who answered typed the same word, with at least 2 players and no blanks. It also ends after 8 rounds. The result screen shows "Linked in R rounds!" or "No link this time", plus the whole chain.
  - **Points:** the game ends after 8 rounds. It ends earlier if everyone links in one round, and that round scores normally. The highest points wins, and ties share a place.
- **Timing:**
  - Answer: 30 s. That is longer than Dodge's 20 s, because linking takes more thought.
  - Then the judge phase, if a close call needs one. This is the check for similar words.
  - Then the vote, 15 s, only when there are more groups than N. Names stay hidden.
  - Then the reveal, which lasts 10 s. It shows who typed what, any match, points, and the next round's words. The host can skip it.
- **Players:** 2 up to the party seat cap. Two players is the classic version of this game.
- **Not included:** teams, drinking mode, elimination mode and bots. Bots can't think of links, so a bot seat leaves its answer blank.
- **A player who leaves:**
  - Their seat stops counting toward "everyone answered" and toward "everyone matched".
  - With fewer than 2 players left, the game ends.
- **Screens:**
  - **Phone:** the words in play as big chips, one text box with suggestions after typing starts (like Dodge), and "Locked in" once sent.
  - **Reveal:** each player's word, grouped by match, and the next round's words.
  - **TV:** the words in play and how many players have answered. In the reveal it shows the groups, and it shows the chain so far as a row of word chips.
- **Rooms and tournaments:** the game is wired like Dodge and Top Rung. It has no topic (`usesPool: false`). A tournament slot scores Points mode by points. One-team mode is not offered in tournaments, because it has no per-player scores.

## Approaches (picked: 1)

1. **A new game built on Dodge's parts (picked).** A new engine `app/topicDraft/formats/mindlink.ts` reuses the matcher, the judge phase and the timer constants from `dodge/rules.ts`. It has its own setup panel and its own tile. It is about the size of Top Rung rooms.
2. **A mode inside Dodge.** This is cheaper at first. But the two games pull in opposite directions (avoid a match against seek one), which would tangle the rules and the screens, and the game would get no tile of its own.
3. **Exact spelling only.** This is simpler, but one typo would cost a team its link. That is unfair in a game whose whole point is matching.

## Goals, non-goals, anti-goals

- **Goal:** a room of 2 to 12 people on their phones can link words, in either mode, with the 2–5 words setting, in rooms and in tournaments.
- **Non-goals:** a solo version, a daily puzzle, and AI-written start words.
- **Anti-goals:**
  - Answers or start words leak before the reveal.
  - Typing a word that is on screen wins.
  - A slow judge stalls the room.

## Constraints

- The engine is pure (`init / act / tick / next / settle / redactFor`), like Dodge. The server runs it.
- The word lists must never ship to phones. Use the Say Less `wordsOf` source, which only the server fills in. The engine gets its random words dealt at `init`. For the "players type" start, the server deals spares to fill the gaps.
- Run `npm run sync:shared` after changing shared engine files.
- **Deploy order:** deploy the API before merging. Otherwise the web picker offers a game an older API does not know.

## Left to the builder

- Exact copy, apart from the name and the decisions above.
- The look of the chain row on the TV.
- Start words typed by players match exactly only (`matchKey`), with no judge (my call).
