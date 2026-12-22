# Six Degrees: custom pairs and easier names

Owner's request (2026-12-22): let players customize the topic, and make the players and actors easier to know. They chose all four options (difficulty, era, team, own pair), for rooms and solo practice, with the daily kept as one shared puzzle but made easier.

## Approaches
1. **Deal live from the records with filters (chosen).** One file per topic, any mix of settings, no new data. Dealing is a few graph searches, well under a second.
2. Pre-build a pair list per setting. Fast to deal, but the lists multiply with every era, team and level, and files grow.

## Design
- **Difficulty.** Easy: the best-known third of each topic's well-known list (at least 30 people), exactly 2 links, careers overlap. Normal (default): the well-known list, 2 or 3 links, careers at most 10 years apart. Hard: the 2,000 best-known people in the records, 3 or 4 links, any era.
- **Era.** All time, 1980 on, 2000 on, 2010 on: both people's last season or film is in that year or later.
- **Team.** Basketball, football and soccer only, and only when a room plays one topic. Both people played for the team at some point; the roster is ranked best known first and each level reaches 25, 60 or all of it, so a team reaches past the well-known list.
- **Your own pair.** Two names typed in, checked to link within 6 links (rooms) or 20 (solo), and not directly. In rooms the host adds up to one per round; they are played first and the round says it is the host's pair. Dealt pairs fill the rest.
- **Rooms** show these under Rounds and Time. **Solo** gets "Or practice your way" under the rules, and "Customize" after a game; settings are kept per topic on the device.
- **Daily** stays one puzzle a day. From day 7 (2026-12-26) the list is rebuilt to the Normal rules by `scripts/easeChainDaily.mjs`; earlier days never change. Each file now stores its `known` list so later rebuilds start from the same people.
- Dealt pairs never use one of the daily's pairs, so practice can't spoil it.

## Left out
- Franchises for film and TV: the records hold casts but no series. Wikidata has series links, for a later change.
