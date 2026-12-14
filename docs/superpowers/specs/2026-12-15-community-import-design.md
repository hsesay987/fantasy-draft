# Community: fill a draft fast, a Community topic, and the community tag

Owner's decisions from 2026-12-14/15. Images for community creations are paused.

## Why
Making a community draft pool is slow: every pick and every stat is typed by hand. Filling the pool from real data or
from the AI cuts that to trimming and naming. Players should also be able to find community drafts from TopPic itself,
and see at a glance what is a community creation and how well liked it is.

## Goals
1. **Fill from Wikipedia** (draft editor). Paste a Wikipedia list link, pick a table, the name column and 2 to 6
   number columns. The picks and stat names fill the form. Raw numbers become 0 to 100 by rank inside the list
   (the top value 100, the bottom 0), because stats are 0 to 100.
2. **Fill with AI** (draft editor). Type a theme and how many picks (8 to 60). With stats already named, the AI scores
   on them; without, it proposes the stat names too. Signed-in only, costs one AI prompt from the player's daily
   allowance, and runs on the shared daily model budget.
3. **Community topic in TopPic.** A "Community" chip in TopPic's topic list opens a search over published community
   draft pools. Each result: title, author, a Community badge and "92% liked · 340 plays". Picking one opens its
   community page, which already has the play setup (format, lens, AI opponents, rooms).
4. **Community tag.** Every community creation carries an internal `source` label, "community" by default. Admins can
   switch it to "official", which drops the badge. Cards and search results carry `source`; the badge shows wherever a
   community creation is listed.

## Non-goals
- Images or picture import (paused).
- An outside API for third parties to post creations.
- Fills never publish: they only fill the editor. Every existing check (word filter, 18+, reports) still applies.

## Approaches considered
- Fill sources: Wikipedia tables (real numbers, most subjects), ready-made APIs (Pokémon, AniList, superheroes;
  fastest but narrow), AI fill (any theme, numbers are opinions), CSV (easy but people find data themselves).
  **Picked: Wikipedia + AI fill.**
- Popularity: stars derived from votes vs "% liked · plays". **Picked "% liked · plays"**: both are stored already.

## How (builder's calls, marked as such)
- Wikipedia is read in the browser through the MediaWiki parse API with `origin=*` (CORS); only `*.wikipedia.org`
  links are accepted. Tables are `table.wikitable`; footnote marks, commas, units and words such as "billion" are
  handled when reading numbers. Rows with no name or any missing chosen number are dropped. At most 120 rows (the
  pool limit). (Call.)
- AI fill is a new API route `POST /api/custom/fill` (auth, `uses("prompt")`, rate limited); the reply is read
  strictly: names trimmed and de-duplicated, values clamped to 0 to 100, 2 to 6 stats. A model outage says so. (Call.)
- `source` is a new `CustomGame` column with a migration, so the API deploys before the web merge. (Call.)
- Percent liked is shown only with at least 3 votes; otherwise "New" (call), so one vote never reads "100% liked".
