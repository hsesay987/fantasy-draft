# Daisy Chain Basketball Daily Implementation Plan

**Goal:** A solo daily where you link two NBA players through teammates in as few links as you can.

**Architecture:** An offline script turns the season tables into one topic file. Pure rules in `app/topicDraft/chain/` are synced to the API, which re-scores every submitted chain. The page loads the topic file only when played.

**Spec:** `docs/superpowers/specs/2026-12-20-connector-game-design.md`

## Constraints

- The topic file never enters the main bundle: it is only reached through `import()`.
- The browser's score is ignored; the server scores the chain of ids it receives.
- API deploys before the merge.

## Review focus

1. Two players with the same name: suggestions show years, links use ids.
2. Accents and punctuation in typed names ("doncic", "oneal").
3. A reload mid-chain, or after finishing, restores the run.
4. A tampered chain (a jump, a repeat, the wrong ends) is refused by the server.
5. A finished chain played just before midnight UTC is scored against yesterday's pair.

## Tasks

1. `scripts/buildChainNba.mjs` writes `app/topicDraft/chain/data/nba.json`. A test holds the file to the spec: ends 3 or 4 links apart, at least 3 shortest chains, no repeated pair.
2. `app/topicDraft/chain/rules.ts`: graph, shared groups, shortest chain, search, run moves, score. Tests first.
3. API: `chain:<topic>` results scored from `detail.chain`. Tests first.
4. `/daisychain` and `/daisychain/[topic]`, saved runs, streak, share card, practice.
5. List it with the other dailies: trivia hub, Daily tab, library, landing page, leaderboards.
6. Browser check, PR.
