# Community: player creations and rankings

Date: 2026-12-05. Status: draft for the owner's approval.

## Intent

Give players with an account two new things to do on TopPic:

1. **Create:** make their own versions, questions and criteria for TopPic games, publish them, and keep them on a page of their own creations.
2. **Rank:** vote thumbs up or down on games, topics, the things inside a topic, and lists other players make, in the style of ranker.com.

Why: the community makes content and opinions TopPic cannot write alone. How the votes are used (for example to tune stats or order topics) is decided later, so every vote is stored per player and kept.

## Decisions the owner made

- Ranking is thumbs up or down per entry. The order comes from the votes.
- Creating and voting both need an account. Signed-out visitors can read everything.
- Four kinds of ranking: **games** (the game formats), **topics**, **categories** (the things inside one topic, for example every hero in Superheroes), and **player lists**.
- Players can make their own lists.
- Build order: this round has the editor for the three kinds the server already supports (draft pool, Summit board, Hot Air surveys), **batch 1: party decks for Vote, In Sync, Say Less and Dodge** (added 2026-12-05), player lists, the creations page and rankings. Later batches: questions (Party Trivia, Top Rung, NPAT); criteria for drafts on built-in topics.
- **Batch 2 (2026-12-05):** Party Trivia and Top Rung rooms play a published **Summit board** (its categories are four clues easy to hard, the shape both games already deal from), picked from the board's page. A new **NPAT questions** kind (8 to 80 open questions) plays NPAT in question style. The board travels as the room's quiz, so snapshots redact it like the built-in trivia; it is loaded again for each rematch.
- **Batch 3 (2026-12-05):** a **Draft missions** kind: a built-in topic (any draftable one) and 1 to 8 missions, each with a title, an optional blurb and a 0 to 3 weight per stat of that topic. Its page opens the normal draft setup (`/play/<format>?pool=<topic>&missions=<slug>&mission=cm-<n>`) with the missions listed first, so it plays alone, against AI or online; rooms already keep a mission's weights for the topic's stats.
- **Form editor (2026-12-05, owner asked for friendlier entry):** every kind is edited as labelled boxes, one card per row, with Add and Remove buttons, 0-3 pickers for weights and 2/3/4 for par; a Summit board is category cards of four clues. "Paste as text" keeps the old line editor; both read and write the same lines.

## What exists today

- `backend/src/routes/custom.route.ts` and `customGames.service.ts`: save, publish (with Jev text moderation), unpublish, delete, browse, `/custom/mine`, play count, thumbs, report, admin removal. Max 40 games per author, hidden at 5 reports.
- `app/topicDraft/custom.ts`: the shared contract. `checkCustom` validates, `customSetup` turns a custom game into a normal `GameSetup`. Not yet called by any page.
- `app/community/page.tsx`: lists published games; the three "make your own" tiles say "Soon". There is no editor, no play page and no creations page.
- `/custom/:slug/rate` accepts anonymous voters today.
- The bundled catalogs (`getCatalog`, shared with the backend under `backend/src/shared/topicDraft`) list every topic's things with names, groups and picture lookups. Neon's `Topic` and `Entity` tables are only partly seeded (`seedContent.ts` misses newer topics such as Mythology and Animals), so they are not the source here.

## Approaches considered

1. **Separate ranking tables (chosen).** New `RankList`, `RankEntry` and `RankVote` tables. One voting and scoring path serves all four ranking kinds. Custom games stay in `CustomGame`.
2. **Lists as a fourth `CustomGame` kind.** Reuses publish and report, but a list is not playable and its votes are per entry, not per game. It would bend the custom-game contract. Rejected.
3. **Votes on `EntityStatVote`.** That table is for "this stat is too high or low", not for liking a thing, and it only covers categories. Rejected.

## Design

### Data (Prisma, Neon)

- `RankList`: `id`, `slug` (share code), `kind` (`games` | `topics` | `category` | `player`), `topicId?` (for `category`), `authorId?` (for `player`), `title`, `description`, `status` (`draft` | `published` | `removed`), `reports`, timestamps, `publishedAt?`.
- `RankEntry`: `id`, `listId`, `key` (a format id, topic id, entity slug, or a slug of typed text), `name`, `topicId?` and `entitySlug?` when it comes from a topic (for its picture), `ups`, `downs`, `score`, `sortOrder` (the author's order, for display before votes arrive). Unique on `[listId, key]`.
- `RankVote`: `entryId`, `userId`, `value` (+1 or −1). Primary key `[entryId, userId]`. Voting again replaces it; voting the same way again clears it.
- `RankListReport`: like `CustomGameReport`, one per user per list.

`ups`, `downs` and `score` on the entry are kept up to date in the same transaction as the vote, so reading a ranking is one query.

### Score

Sort by the Wilson score lower bound at 95% confidence on ups out of ups + downs. Ties are broken by more votes, then by `sortOrder`. An entry with no votes scores 0 and sits in the author's order.

### Built-in lists

A sync step (a script run on deploy, and idempotent) makes sure these lists exist and have the right entries:

- "Best TopPic games": one entry per format in `PARTY_FORMATS` plus the drafts, using the names players see.
- "Best topics": one entry per topic players see on the home page (`TOPICS`, which includes NFL and Cartoons).
- One `category` list per topic with a catalog of its own, for example "Best Superheroes", from `getCatalog(topicId)`. Mixed pools (Fictional, Heroes & Villains) and stat-draft-only topics (NFL, Cartoons) get none.

New formats, topics or entities are added. Removed ones are kept, hidden from the list, with their votes.

### Player lists

- Title (3–60 characters), optional description (240), 5–50 entries.
- Each entry is either picked from a topic (search by name, picture shown) or typed (up to 50 characters).
- Only the author adds, removes or reorders entries; everyone else votes. Removing an entry deletes its votes.
- Saved as a draft. Publishing runs the same moderation as custom games on the title, description and typed entries.
- Max 40 lists per author. Hidden from browse at 5 reports; the existing admin reported view also lists reported lists.

### Custom games (the three existing kinds)

- **Editor** at `/create/[kind]` (new) and `/create/[kind]/[id]` (edit), one form per kind, built on `checkCustom` so the page shows the same errors the server would.
- **Play page** at `/community/[slug]`: shows the game and plays it solo or on one device through `customSetup` and the existing engines. A thumbs up or down and a report button sit under it.
- Community browse sorts "Top" by the same Wilson score.
- `/custom/:slug/rate` now requires an account; anonymous votes already stored stay in the totals.

### Batch 1: party decks

Four new custom kinds in `custom.ts`, each checked by `checkCustom` and moderated on publish like the others:

- `vote` (Vote): 8–60 cards. Each card is a prompt and two sides, `a` and `b` (for example "Pineapple on pizza" / "Fine" / "Crime"). Optional deck question (`ask`, "Who's in the wrong?").
- `insync` (In Sync): 8–60 pairs of opposite ends (`left`, `right`).
- `sayless` (Say Less): 20–200 words, each with a par of 2, 3 or 4 (default 3).
- `dodge` (Dodge): 12–80 categories ("Pizza toppings").

Duplicates (folded case and accents) are errors, as for the existing kinds.

**Playing them.** These games run only in online rooms, so rooms learn custom decks:

- A room game may use the pool `custom:<slug>` for these four formats. When the host sets the game, the server loads the published custom game by slug, checks its kind matches the format, and puts its content on the setup as `setup.custom` (`cards`, `pairs`, `words` or `categories`). An unpublished, removed or wrong-kind slug is refused with a readable error.
- `initGame` in `core.ts` uses `setup.custom` when present, the same way it already prefers `setup.quiz`.
- Say Less words stay secret: the room snapshot strips `setup.custom.words` for every seat, as the engine's own state view already hides undealt words.
- A custom deck is played alone, not mixed with built-in decks. Tournament slots keep to built-in decks this round.
- The play page `/community/[slug]` for these kinds shows the deck and a "Play in a room" button that opens a new room with that deck chosen. The room's setup screen shows the deck's title as the topic.
- A play is counted once per room game started.

### Pages

- `/rankings`: hub with "Best TopPic games", "Best topics", a topic picker for categories, and player lists (Top and New).
- `/rankings/[slug]`: one ranking. Each row shows place, picture where there is one, name, up and down counts, and the viewer's own vote highlighted. Signed-out viewers see a "Sign in to vote" prompt on tap.
- `/rankings/new` and `/rankings/[slug]/edit`: the list builder.
- `/creations`: the signed-in player's own custom games and lists, each with status, plays or votes, and Edit, Publish/Unpublish and Delete. Linked from the account menu and from the Community page.
- The Community page's "Soon" tiles become links to the editors, and it gains a link to Rankings.

### API

- `GET /rankings` (hub data), `GET /rankings/:slug` (list and entries, plus the viewer's votes when signed in).
- `POST /rankings/entries/:id/vote` `{ value: 1 | -1 }`, account required, rate limited.
- `POST /rankings`, `PUT /rankings/:id`, `POST /rankings/:id/publish`, `POST /rankings/:id/unpublish`, `DELETE /rankings/:id`, `POST /rankings/:slug/report`, account required.
- `GET /rankings/mine`. The creations page calls it and `/custom/mine`.
- Topic entity search for the list builder: `GET /rankings/entities?topic=&q=`.

## Goals

- A signed-in player can make, publish and manage a draft pool, a Summit board, Hot Air surveys and a ranked list, all from their creations page.
- Anyone can read every ranking; signed-in players can vote on all four kinds.
- Every vote is stored per player so it can be used later.

## Non-goals (this round)

- Other game kinds (the later batches above).
- Playing custom draft pools, Summit boards and Hot Air surveys in online rooms (they play solo or on one device this round). Rooms cap custom draft items at 10, so that is its own change.
- Anyone-can-add entries on player lists, comments, follows, or creator profiles for other players.
- Using rankings inside games.

## Anti-goals

- Anonymous voting, or one person voting twice.
- Unmoderated text reaching public pages.
- A ranking where three early votes beat three hundred later ones.

## Builder's calls

- Exact page layout, inside the site's current components (`PageShell`, `Section`, `GameTile`) and the pixel look on game pages.
- The editor's input style for stats and weights (sliders or number fields).
- Whether the sync step runs from the deploy release command or on server start.
- Slug format (reuse the custom-game share code generator).

## Calls I made (owner to check)

- Only the list's author edits its entries.
- Custom-game thumbs become account-only too, to match rankings.
- Online room play of custom draft pools, Summit and Hot Air is left for a follow-up; batch 1 decks do play in rooms.
- Deck size limits for batch 1 (above).
- Built-in lists keep removed entries hidden, with their votes, instead of deleting them.
