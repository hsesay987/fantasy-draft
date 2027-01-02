# Tall Order: hide words, build a tower (design)

Approved by the owner in chat on 2027-01-02, with all teams playing at once and wrong answers knocking floors off.

## Intent

The owner saved this idea twice (viability pack TOPPIC-010 and TOPPIC-110) and asked what happened to it. One partner sees a whole ten-word question and decides how few words to show. The other has to answer from what is left. The fun is the gamble: how well do you think your partner can read your mind? TopPic uses its own name, art and questions.

## The rules

- 2 to 12 players in teams of two. With an odd number, one team has three: one Builder and two Guessers, and the first answer either of them locks in counts for the team.
- Every round, every team gets the same question, so nobody waits for a turn and the reveals can be compared.
- **Build (30 s).** The Builder sees all ten words and the answer, and taps words to hide. At least one word is hidden and at least one is shown. Each hidden word is one floor at stake.
- **Guess (30 s).** The Guesser sees the shown words in their places. Every gap looks the same, so its size gives nothing away. They type one answer. Small spelling slips count as right.
- **Reveal.** The full question and answer, what each team showed and guessed, then the towers move.
- **Right:** the tower grows by the number of hidden words. **Wrong or no answer:** it loses the same number, never going below 0.
- Every tower starts at 10 floors. Starting at 0 would make the first gamble free.
- Partners swap jobs every round.
- **The end:** the first team to 30 floors wins. If several get there in one round, the tallest wins, and a tie plays another round, at most 3, before it is shared. After 12 rounds the tallest tower wins.
- **Two players:** one team against the clock. Reach 30 floors within 8 rounds.
- If the Builder runs out of time, the words tapped so far are hidden, or one random word if none were.
- If a player leaves mid-round, their team neither gains nor loses that round. From the next round their partner joins the team with the fewest players (the shortest tower breaks a tie), and the tower they left drops out.

Talking is against the rules while a round is on. The screens say so, and nothing enforces it.

## Questions

- Exactly ten words, one clear short answer, and no years or numbers as answers, because those can't be guessed from a few words.
- At least 200 questions in one mixed deck. About 45 hand-written ones in our bank already have ten words; the ones that pass these rules are reused and the rest are new. Each new one is checked against a source before launch.
- Each question lists other accepted answers ("USA", "America").
- A test checks the word count, the answer rules and duplicates.

## Screen

A pixel building site at dusk (world `site`). Each team's tower stands along the bottom and floors drop in or fall off at the reveal.

```
 BUILDER                     8 floors at stake
 [Which] planet [in] [our] [solar]
 [system] [has] [the] [most] moons        0:21
 Answer: Saturn                    [Lock it in]

 GUESSER                     8 floors at stake
 ▢ planet ▢ ▢ ▢ ▢ ▢ ▢ ▢ moons
 [ Type your answer            ]      [Lock in]
```

A shared screen shows the towers and who is still deciding, never the question or the shown words before the reveal.

## Approaches

1. **All teams at once on the same question** (recommended). Nobody waits, 12 players works, and comparing gambles is the payoff.
2. **One team at a time while the rest watch.** Closer to the video and fun to watch, but with six teams each pair plays one round in six.
3. **A deck for an existing game**, as the pack suggested. Say Less is the closest, but its describer types new clue words. Hiding words and losing floors don't fit its rules.

## Fit with the app

- New party format `tallorder`, built the way Punch Line is: pure engine, server deals the questions and hides what each phone must not see. A Guesser's phone gets only the shown words; the question and answer never reach it before the reveal.
- The question bank loads on the server only, so the room page doesn't grow.
- Uses the existing team picker, extended to pairs.
- Private rooms only at first, because typed answers are shown to everyone. Works with the host pause, shared screen and tournaments.
- Needs an API deploy before the merge. No database change.

## Not in the first version

Topic decks, community questions, a solo or daily version, reels, drinking rules.

## My calls, approved with the design

The name "Tall Order", 10 starting floors, 30 to win, 30-second clocks, 12 rounds at most, the two-player version, and teams of three for odd numbers.
