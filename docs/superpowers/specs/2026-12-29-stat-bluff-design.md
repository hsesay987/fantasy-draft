# Stat Bluff

A bluffing party game for 3 to 12 players in a room. The owner picked it on 2026-12-29 from a review of Jackbox mechanics (the "write a fake answer, find the real one" pattern). Names, prompts and art are TopPic's own.

## Why

Party night for a friend group: loud and competitive. The shouting moment is the reveal, when the room learns who wrote each lie and who fell for it.

## How it plays

- Each round is a card: a true fact with a blank. Rounds: 3, 5 or 8 (default 5).
- **Write (45 s):** everyone types a believable lie for the blank, up to 60 characters.
  - Typing the real answer is refused: "That's the truth. Write a lie."
  - On number cards the lie must be a number, and one within 5% of the truth is refused as too close.
- **Pick (25 s):** every lie plus the truth, shuffled, with no names. Pick the one you think is true. You can't pick your own lie.
- **Reveal (15 s, or until the host moves on):** the board shows each answer with who wrote it and who fell for it, the truth last. During the reveal each phone can tap the funniest lie (not their own).
- **Scoring:** +2 for picking the truth, +1 to a lie's writer for each player it fooled, +1 to the lie (or tied lies) with the most laugh taps. The final round counts double.
- Fewer than two lies calls the round off. Nobody scores.

## Cards

- **Written deck (the core, owner's call):** strange but true facts across topics, answers in words. Kept light like Punch Line: no politics, religion, bodies, money troubles or living private people.
- **Sports cards (host toggle):** generated from the NBA catalog's real facts: career start year, All-Star selections, height and best-season points per game. Number cards.
- Every written fact must be checked against a source before launch. A wrong truth ruins the round.

## Safety

Same as Punch Line: private rooms only for now, never on Find a room, every lie goes through moderation, and the host can strike a lie during the pick. Until the reveal, each phone sees only the answer texts and which one is its own.

## Approaches considered

1. **Its own engine, modelled on Punch Line (chosen):** `app/topicDraft/formats/bluff.ts`, wired into rooms the way Punch Line is. Live Punch Line stays untouched.
2. A bluff card type inside Punch Line: least code, but mixes "funniest wins" and "find the truth" in one listing and changes a game that just went live.
3. A shared write-then-vote base: cleanest long term, but touches live Punch Line and the shared engine for little gain until a third writing game exists.

## Calls made by the builder

- Format id `bluff`, page slug `stat-bluff`.
- Laugh taps are worth +1 to the most-tapped lie, doubled in the final round like everything else.
- Price cards from Costimation and NFL cards need the database at deal time; they are left for a follow-up. v1 sports cards come from the bundled NBA catalog.
- Clocks are first guesses to tune after real games.
- Bots never act. A seat that leaves isn't waited for.
