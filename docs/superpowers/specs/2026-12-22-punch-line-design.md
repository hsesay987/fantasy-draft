# Punch Line

A writing party game for 3 to 12 players in a room. The owner kept it from the viability pack on 2026-12-21 and chose to build it after the Six Degrees customization shipped.

## How it plays

- Each round is a card. Rounds: 3, 5 or 8 (default 5).
- **Answer cards** (two of every three): everyone writes the funniest answer they can, up to 80 characters, in 60 seconds. The answers are shuffled and shown with no names. Everyone votes for one in 30 seconds, never their own. Each vote is 1 point, and the answer or answers with the most votes earn 2 more.
- **Who cards** (every third card): "Who here...?" Everyone names another player in 20 seconds. Naming the room's top choice scores 1 point.
- Results show for 15 seconds, or until the host moves on.
- Fewer than two answers calls the round off. Nobody scores.
- A round ends early once everyone still in the room has written or voted. A player with nothing left to vote for (only their own and struck answers) is not waited for.

## Safety

- Private rooms only for now: a public room, or making a room public, is refused, and Punch Line never shows on Find a room.
- Every answer goes through the same moderation check as clues before the engine stores it.
- The host can strike an answer during the vote. It can't be voted for, votes already on it are dropped, and the results show "Struck out by the host" instead of its text.
- Until the results, each phone sees only the answer texts and which entry is its own. Who wrote what, and anyone else's vote, stay on the server.

## Approaches considered

1. **Its own engine, modelled on Turncoat** (chosen): a small state machine in `app/topicDraft/formats/punchline.ts`, wired into rooms the way Turncoat is.
2. Reuse Miss Me With That's answer flow: it judges answers against a question, which Punch Line doesn't need, and its scoring and reveal don't fit a vote.
3. Reuse the Vote engine: it votes on fixed options, not on what players wrote.

## Calls I made

- Card bank: 105 answer cards and 40 who cards, written for TopPic, kept light (no politics, religion, bodies, money troubles or real people). Ids are stable so a rematch deals new cards.
- Actions reuse existing types: `answer` to write, `choose` to vote for an answer, `accuse` to name someone, plus one new host-only `strike`.
- Bots never act. A seat that leaves isn't waited for.
- The clocks (60, 30, 20, 15 seconds) are first guesses to tune after real games.
