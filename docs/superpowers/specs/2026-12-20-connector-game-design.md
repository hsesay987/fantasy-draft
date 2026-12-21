# Daisy Chain: the connector game (design)

Renamed on 2026-12-20: the owner chose "Six Degrees of…" for the whole game (daily: Six Degrees of Basketball, at `/sixdegrees`). Saved runs and results keep the `chain` prefix. Read "Daisy Chain" below as the old name.

Status: approved by the owner on 2026-12-20 (basketball daily first). "Daisy Chain" is a working name.

## Intent

The owner asked for a game where you connect two people through what they share: actors through films, players through teams. Solo daily and party, fewest steps wins, in as many categories as possible, including basketball and football.

## Goals

- You get two people and link them one person at a time. Fewest links wins.
- A daily pair per topic, the same for everyone, with a streak and a share card.
- A room game: everyone gets the same pair at once.
- Adding a topic means adding a data file, not a new game.

## Non-goals (first version)

- Playing against the AI, pass and play, community-made topics, filming a reel.
- Mixing topics in one chain (an actor to a player).

## Anti-goals

- Puzzles that are solved by one obvious hub, or only by people nobody knows.
- A real teammate link refused because our data lacks it, with no explanation.

## The rules

- **Link (sports):** two players were on the same team in the same season. A mid-season trade counts for both teams, even if the two players never overlapped that year; the data has seasons, not dates.
- **Link (films, TV):** both are in the cast we hold for the same title.
- **Counting:** a chain's length is its number of links. Jordan, Stackhouse, Nowitzki, Dončić, LeBron is 4 links. The shortest chain is shown as "best".
- Each accepted link shows its reason: "Wizards, 2002-03".
- A wrong name is refused with "No shared team-season in our records" and counts as a miss. Misses never lengthen the chain; they show on the result.
- Undo removes the last person, free. Nobody can appear twice in a chain.
- The chain finishes by itself when the last person links to the target.

```
  Michael Jordan
    | Wizards 2002-03
  Jerry Stackhouse
    | Mavericks 2004-05
  Dirk Nowitzki
  [ type a teammate of Dirk...      ]
    ...
  LeBron James              links 2   misses 0
```

## Daily

- Hub with one puzzle per topic, like Common Thread.
- The pair comes from well-known people, with a shortest chain of 3 or 4 links. In basketball both ends come from the 180 players TopPic already drafts from, rather than the top career scorers first proposed: scoring totals favour forgotten names from the 1950s and 60s.
- A pair also needs at least three different shortest chains, so one forgotten player can't be the only way through.
- Give up shows a shortest chain and ends the streak.
- Result score is `best / links`, or 0 for giving up. The server works it out from the chain of ids it receives, checked against the same data; the browser's own score is ignored.
- Share card: topic, day number, "4 links, best 3", misses. No names, so it spoils nothing.

## Party

- 2 to 12 players on their own phones, 5 rounds by default (3, 5 or 8), 90 seconds a round (60, 90 or 120).
- Easier pairs than the daily: shortest chain of 2 or 3.
- During a round you see who has finished and in how many links, never their names.
- A finished player can reopen the chain and try for a shorter one until time is up. The time of the chain that counts breaks ties.
- Points: 3 for the shortest chain (fastest if tied), 2 for any other chain of that same length, 1 for any other finished chain.
- The round ends when time is up or everyone has locked in. The reveal shows the winning chain and a best chain.

Settled while building party mode:

- Six links at most, to keep the name's promise. The daily keeps its limit of 20.
- Only a shorter chain replaces a finished one. Finding a shortest possible chain locks the player in, as nothing beats it.
- Pairs come from the topic's practice list, so a room never gives away a daily pair. The room avoids pairs it has already played until they run out.
- The phone builds the chain from the topic file; the server checks every link before it counts. The open round's shortest chain and later pairs never leave the server, though anyone who reads the topic file could work a chain out.
- Two players with the same length and the same time both score 3.
- A chain sent in the last moment still counts for 1.5 seconds after the clock shows zero. The result stays up for 30 seconds, or until the host moves on.
- Points only: no drinking, teams or elimination. It can be a tournament game.

## Approaches

1. **Links built ahead of time, one file per topic (recommended to the owner, who said "next").** Instant checks in the browser, with the server checking what counts. Costs a download per topic.
2. **Links in the database, checked through the API.** No size limit, but each typed name waits on the network and it needs a migration.
3. **Ask Wikidata on each move.** Dropped: slow, rate-limited, and a daily can't depend on it.

## Data

- A topic file holds people (id, name, years active, fame rank) and groups (label, season or year, member ids). Links are worked out from shared groups; they are not stored one by one.
- **Basketball:** built from `backend/data/nba/Player Totals.csv`, already in the repo. 5,379 players, 1,818 team-seasons, NBA, ABA and BAA since 1947. Combined rows for traded players (`2TM`, `3TM`, `TOT`) are skipped; the per-team rows are kept. Roughly 300 KB before compression.
- 44 names belong to more than one player, so suggestions show years active, and everything is keyed by id.
- Accents and punctuation are ignored when matching ("Doncic" finds Dončić).
- **Later topics:** films and TV from Wikidata cast, NFL and soccer from Wikidata team spells. Their coverage is unmeasured. Each gets a data check first and ships only if well-known people link up reliably.

## Constraints

- A topic file loads only when its topic is played. It must never enter the main bundle or the shared room engine's bundle.
- In rooms the server checks links, finds shortest chains and deals pairs. Chains stay hidden from other players' snapshots until the reveal.
- Changes to the room engine need an API deploy before the merge.

## Release order

1. Basketball data, rules and the solo daily.
2. Party mode, basketball.
3. Films.
4. NFL and soccer.
5. TV.

Each step is its own PR.

## Left to the builder

- File layout, the search index, how the daily pair is picked from the day.
- Visual style, within the existing pixel worlds.
- Exact wording beyond the messages above.

## Films (added 2026-12-21)

Six Degrees of Film ships as the second topic, approved by the owner after the data check. Casts come from Wikidata: films with pages on 30 or more Wikipedias (about 4,300), cast and voice cast. Only people with an acting occupation count, people in one film only are left out, and five people who link almost everyone through cameos or appearances as themselves are dropped (Stan Lee, Alfred Hitchcock, Donald Trump, Larry King, Jay Leno). Both ends of every puzzle come from `scripts/chainFilmsKnown.json`, a hand-checked list of 355 well-known actors with no directors, musicians or hosts. A link shows the best-known film the two shared, with its year: "Heat (1995)". Rooms can pick more than one topic; the topics take turns round by round.

## Football and soccer (added 2026-12-21)

Both shipped after a data check. **Football** (`nfl`) uses nflverse season rosters from 1950, because Wikidata dates only 6% of NFL team spells. The licence is CC BY 4.0, so the footer credits it. Practice squads and cut players do not count. A roster shows where a player ended the season, so a team left in mid-season can be missing (Adrian Peterson's 2017 Saints). Seasons are single years. Puzzle ends are the players in the NFL draft catalog.

**Soccer** (`soccer`) uses Wikidata club spells: clubs only, no national teams, no seasons before a player turned 16. Dates are years and a link needs a full shared season, so players who only passed each other in a summer never link; the cost is that a few half-season overlaps are missed (Pelé and Beckenbauer at the Cosmos in 1977). Puzzle ends come from `scripts/chainSoccerKnown.json`, 208 hand-checked players.

`scripts/chainPairs.mjs` holds the pair drawing both builders share.

## TV (added 2026-12-21)

**TV** (`tv`) links actors who were both in the main cast of one show, in any season, so Shelley Long and Kirstie Alley link through Cheers. Guest roles do not count: with Wikidata's cast lists, which mix guests in, nearly everyone was two links apart. Shows come from Wikidata (on 20 or more Wikipedias, plus a hand-picked list of well-known ones). Main casts come from the "starring" and "voices" lists on their English Wikipedia pages, and from season pages where the show page names three people or fewer; the footer credits Wikipedia (CC BY-SA 4.0). `scripts/chainTvCasts.json` fills in known shows whose pages have no list. Puzzle ends come from `scripts/chainTvKnown.json`.

The file uses the film rules (`kind: "film"`): a link names the best-known show two people shared and the year it began. The same actor may be a puzzle end in both Film and TV. Known gap: some season pages list a few guests as main cast, and an actor credited as "also starring" may be missing.
