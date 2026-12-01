# Question and data sources

Researched 2026-12-01 with Scrapling and Agent Reach. Every source below was fetched live
on that date unless marked otherwise. "Fit" names the game or deck the data would feed.

License key: **safe** = free to use in a commercial app with attribution at most.
**risky** = non-commercial only, no license, or scraped from a site that forbids it.

## Trivia (Jeopardy, Family Feud, Party Trivia)

| Source | What it is | License | Fit |
|---|---|---|---|
| [Open Trivia DB](https://opentdb.com/api_config.php) | Free JSON API. 21,735 multiple-choice questions, 24 categories, easy/medium/hard. No key. | CC BY-SA 4.0 (safe) | Jeopardy quiz rows for anime (cat 31), films (11), music (12), shows (14), video games (15), books (10), geography (22), history (23), sports (21), comics/superheroes (29). Difficulty maps to level 1-3. |
| [OpenTriviaQA](https://github.com/uberspot/OpenTriviaQA) | Bulk text files of multiple-choice questions by category. | CC BY-SA 4.0 (safe) | One-time import into the trivia bank. |
| [The Trivia API](https://the-trivia-api.com) | High-quality questions with tags, hints and explanations. | CC BY-NC 4.0 (risky, paid plan for commercial) | Best quality seen. Use only if TopPic stays non-commercial or pays. |

Notes:
- Open Trivia DB text is HTML-encoded (`&quot;`, `&#039;`). Decode before storing.
- Only 5,299 Open Trivia DB questions are marked verified. Run new rows through
  `backend/src/scripts/auditTrivia.ts` before they reach players.
- No good open source for Family Feud surveys was found. Keep generating them with the AI filler.

## Polling Booth (vote games: Who's Wrong?, Icks, Ultimatums, Did That Happen?)

| Source | What it is | License | Fit |
|---|---|---|---|
| [Wikipedia: Unusual articles](https://en.wikipedia.org/wiki/Wikipedia:Unusual_articles) | 4,565 rows of real but strange things, each with a one-line summary (for example "Goat tower: towers built for goats to climb"). | CC BY-SA 4.0 (safe) | **Did That Happen?** "It happened" cards. Pair each with an invented decoy. Scrapes cleanly with a plain HTTP fetch (`table.wikitable tr`). |
| Wikipedia "Did you know…" archive | Thousands of surprising, cited facts. | CC BY-SA 4.0 (safe) | More Did That Happen? cards. Not fetched yet. |
| [tasksource/wouldyourather](https://huggingface.co/datasets/tasksource/wouldyourather) | 1K-10K would-you-rather pairs **with real vote counts** (for example "Run 26 miles" 915,383 vs "Swim 5 miles" 901,412). | No license tag (risky, likely scraped from either.io) | **Ultimatums**, and a ready answer key for "guess how the room voted". Good for internal testing and tuning; do not ship the text as is. |
| [AITA Reddit dataset](https://huggingface.co/datasets/OsamaBsher/AITA-Reddit-Dataset) | 100K-1M r/AmItheAsshole posts with the community verdict. | No license tag; Reddit content (risky) | **Who's Wrong?** with a real verdict to score against. Use as inspiration and rewrite the situations in short form. |
| Reddit r/AskReddit "What is your biggest ick?" | Many threads with thousands of answers each (found 5+ via search). | Reddit user content (risky) | **Icks** ideas. Reddit blocked anonymous reads of the comments, so only titles came back. Reading comments needs your own Reddit login. |
| [either.io](https://either.io) | Large would-you-rather site with vote totals. | Terms forbid scraping (do not use) | None. Listed so nobody scrapes it later. |
| [rrrather.com](https://www.rrrather.com) | Would-you-rather lists by tag. | No open license (risky) | Inspiration only. |

Recommended approach for the Polling Booth: use the risky sources only as inspiration and
let the AI write original cards in TopPic's voice. Use the vote-count dataset to check that a
card splits the room (near 50/50 makes a better vote card than 90/10).

## Topic data (Pinpoint, Common Thread, Topic Draft catalogs)

All checked live and free with no key unless noted.

| Topic | Source | License |
|---|---|---|
| Pokemon | [PokeAPI](https://pokeapi.co) | Free, fair-use (safe) |
| Superheroes, villains | [akabab superhero-api](https://akabab.github.io/superhero-api/api/all.json), one 900 KB JSON with stats and images | MIT code; character data from fan wikis |
| Flags, geography | [flagcdn](https://flagcdn.com/en/codes.json), [REST Countries](https://restcountries.com) (moved to a new file host) | Free (safe) |
| Food | [TheMealDB](https://www.themealdb.com/api.php) (test key `1`) | Free for dev; paid for production |
| Books | [Open Library](https://openlibrary.org/developers/api) | Open data (safe) |
| Shows | [TVmaze](https://www.tvmaze.com/api) | CC BY-SA (safe) |
| Music | [MusicBrainz](https://musicbrainz.org/doc/MusicBrainz_API) | Core data CC0 (safe); send a User-Agent, 1 request/second |
| Anime | [Jikan](https://jikan.moe) (MyAnimeList) | Timed out on 2026-12-01; retry later |
| NBA | balldontlie | Now needs an API key (401) |
| Anything | [Wikidata SPARQL](https://query.wikidata.org) | CC0 (safe). Best single source for films, history, football, Disney. |

## What did not work

- Reddit: subreddit listings failed, and thread pages returned "You've been blocked by network security" without login.
- GitHub search for would-you-rather or Family Feud datasets found nothing useful.

## Imported

- **Open Trivia DB** feeds the Jeopardy bank for anime, films, shows, music, video games, books,
  geography, history and superheroes (comics). Run `npm run trivia:ingest -- all --opentdb --dry` in
  `backend` to preview, and drop `--dry` to store. Rows are stored with source `opentdb`, so
  `--replace` rebuilds only them. Each column is four questions, easiest first, named "<Topic> Mix N".
- **Wikipedia: Unusual articles** feeds the new "Weird But True?" vote deck (`oddities` in
  `app/topicDraft/party/decks.ts`). 30 real cards are rewritten from the list, each with a note naming
  the article. 16 made-up cards are original.
- Both sources are CC BY-SA 4.0, which asks for credit. The app has no credits page yet.
