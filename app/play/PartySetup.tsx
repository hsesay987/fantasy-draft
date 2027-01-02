"use client";

import { isPick, lineupOptions, pickOptions } from "./communityPicks";
import { FindDeck } from "./FindDeck";
import type { TopicOption } from "./topicOptions";
import { useCommunityPicks, useLineupDecks } from "./useCommunityPicks";
import { ELIMINATION_FORMATS } from "../topicDraft/party/elimination";
import { useEffect, useState } from "react";
import { Button, Chip, PageHeader, PageShell, Panel } from "../components/ui";
import { NPAT_CATEGORIES, NPAT_SETS } from "../topicDraft/npat/categories";
import { DECKS } from "../topicDraft/party/decks";
import { INSYNC_DECKS } from "../topicDraft/party/insyncDecks";
import { TEAM_MIN_PLAYERS } from "../topicDraft/formats/partytrivia";
import { MIN_PLAYERS as MAFIA_MIN, NIGHT_MS, QUIET_FIRST_NIGHT_AT, TALK_MS, VOTE_MS, rolesFor } from "../topicDraft/formats/mafia";
import { newSeed } from "../topicDraft/rng";
import { formatMeta } from "./formats";
import { setRoomGame } from "./onlineApi";
import { NPAT_CAT, NPAT_CLASSIC_IDS, NPAT_MAX_CATS, NPAT_MIN_CATS, npatCustomCheck, npatDigCheck, npatQuestionRounds, npatSheetPools, npatStyleFor, type NpatCustomCheck, type NpatStyle } from "./npatSetup";
import { PoolPicker } from "./PoolPicker";
import { startLaps } from "./dodgeSetup";
import { BUZZ_FORMATS, carryOver, defaultLength, lengthChoices, TEAM_FORMATS } from "./partyCarry";
import { ANSWER_MS, LIVES } from "../topicDraft/formats/toprung";
import { LEDGES, RUNGS } from "../topicDraft/toprung/ladder";
import { MAX_ROUNDS as ML_MAX_ROUNDS, WORD_COUNTS as ML_WORD_COUNTS } from "../topicDraft/mindlink/rules";
import { CHAIN_ROUNDS, CHAIN_SECONDS, PARTY_LINKS } from "../topicDraft/chain/party";
import { eraOf, levelOf, teamsOf, type ChainPick } from "../topicDraft/chain/deal";
import { CHAIN_TOPICS, loadChain } from "../topicDraft/chain/topics";
import type { ChainGraph } from "../topicDraft/chain/rules";
import { nameIn } from "../sixdegrees/ChainBoard";
import { OwnPair, PairSettings } from "../sixdegrees/PairSettings";
import { Stepper } from "./setupParts";
import { PartnerPicker } from "./PartnerPicker";
import { pairName } from "./views/tallBoard";
import { TeamPicker } from "./TeamPicker";
import { startPools, topicOptions } from "./topicOptions";
import { compactTeams, splitTeams, type TeamMap } from "./teamMoves";
import { DEFAULT_OPTS, NPAT_DIG_IDS, type GameSetup } from "./types";
import { DIG_CATEGORIES, DIG_MAX_CATEGORIES, digCountOk, QUESTION_MAX_ROUNDS, QUESTION_MIN_ROUNDS } from "../topicDraft/npat/rules";
import { NPAT_QUESTIONS, QUESTIONS_POOL } from "../topicDraft/npat/questions";
import { DrinkingToggle, ShowVotesToggle } from "./views/partyBits";
import { DEFAULT_ROUNDS as TC_ROUNDS, ROUND_CHOICES as TC_ROUND_CHOICES } from "../topicDraft/formats/turncoat";
import { DUO_ROUNDS as TO_DUO, TARGET as TO_TARGET } from "../topicDraft/formats/tallorder";
import { DEFAULT_ROUNDS as PL_ROUNDS, ROUND_CHOICES as PL_ROUND_CHOICES } from "../topicDraft/formats/punchline";
import { DEFAULT_ROUNDS as SB_ROUNDS, ROUND_CHOICES as SB_ROUND_CHOICES } from "../topicDraft/formats/bluff";
import { ASK_POOL } from "../topicDraft/imposter/asks";

/** The host's setup for a party game: a topic or deck, how long, and how it ends or who plays with whom. Saves to the room. `seats` is the room's current players. */
export function PartySetup({ format, room, seats = [], onSetup }: { format: "imposter" | "vote" | "insync" | "partytrivia" | "mafia" | "vowelplay" | "vowelparty" | "pecking" | "sayless" | "npat" | "dodge" | "toprung" | "mindlink" | "degrees" | "turncoat" | "punchline" | "tallorder" | "bluff"; room: { code: string; token: string; pool?: string; pools?: string[]; slotPools?: string[] | null; inTournament?: boolean; /** The room's last NPAT setup, if the last game picked was NPAT. */ npat?: Pick<GameSetup, "opts" | "pool" | "pools"> | null; /** The room's last game picked, so Dodge reopens on its laps. */ last?: Pick<GameSetup, "format" | "opts"> | null; onDone: () => void; onCancel: () => void }; seats?: string[]; /** Online matchmaking: hand the setup over instead of saving it to a room. */ onSetup?: (setup: GameSetup) => void }) {
  const meta = formatMeta(format)!;
  const decks = format === "insync" ? INSYNC_DECKS : DECKS;
  const options = topicOptions(format);
  const featured = useCommunityPicks();
  const approved = useLineupDecks();
  /** Community decks the host found in the lobby: they join the deck list next to the game's own picks. */
  const [found, setFound] = useState<TopicOption[]>([]);
  // The game's Community picks, the pre-approved deck this tournament game was planned on (if any), then decks found here.
  const planned = lineupOptions(approved, format).filter((o) => room.slotPools?.includes(o.id));
  const picks = [...pickOptions(featured, format), ...planned, ...found].filter((o, i, all) => all.findIndex((x) => x.id === o.id) === i);
  const addFound = (o: TopicOption) => setFound((xs) => (xs.some((x) => x.id === o.id) ? xs : [...xs, o]));
  /** NPAT question style: a community NPAT deck asks its own questions instead of TopPic's. */
  const [npatDeck, setNpatDeck] = useState<string | null>(() => (format === "npat" ? room.slotPools?.find(isPick) ?? null : null));
  // A planned tournament game opens on its slot's topics, else its own default; otherwise the room's last mix when it fits.
  const [pools, setPools] = useState<string[]>(() => {
    const start = startPools(format, room.slotPools, room.pools?.length ? room.pools : room.pool ? [room.pool] : [], !!room.inTournament);
    return format === "npat" ? npatSheetPools(start) : start; // question style keeps its own pool; the sheet shows a set
  });
  // The room's last game's settings, so drinking, teams and buzzers survive from one game of the night to the next.
  const [carry] = useState(() => carryOver(format, room.last, seats));
  const [length, setLength] = useState(carry.length ?? defaultLength(format));
  const [saylessRounds, setSaylessRounds] = useState(carry.saylessRounds ?? 2);
  const [saylessWords, setSaylessWords] = useState(carry.saylessWords ?? 3);
  const [saylessSlack, setSaylessSlack] = useState(carry.saylessSlack ?? 5);
  const [saylessGuard, setSaylessGuard] = useState(carry.saylessGuard ?? false);
  const [dodgeLaps, setDodgeLaps] = useState(() => startLaps(room.last));
  const [dodgeSeconds, setDodgeSeconds] = useState(() => (room.last?.format === "dodge" && room.last.opts.dodgeSeconds === 120 ? 120 : 20));
  const [trLives, setTrLives] = useState(() => (room.last?.format === "toprung" ? room.last.opts.trLives ?? 3 : 3));
  // Imposter reopens on the room's last mode and talk setting.
  const lastImposter = room.last?.format === "imposter" ? room.last.opts : null;
  const [imposterMode, setImposterMode] = useState<"word" | "question">(() => (lastImposter?.imposterMode === "question" ? "question" : "word"));
  const [imposterTalk, setImposterTalk] = useState(() => lastImposter?.imposterTalk !== false);
  const askMode = format === "imposter" && imposterMode === "question";
  /** Mind Link: one team or points (a tournament slot always plays points), how many words go up, and where the first words come from. Reopens on the room's last Mind Link setup. */
  const mlLast = room.last?.format === "mindlink" ? room.last.opts : null;
  const [mlMode, setMlMode] = useState<"team" | "points">(mlLast?.mlMode ?? "team");
  const [mlWords, setMlWords] = useState(mlLast?.mlWords ?? 2);
  const [mlStart, setMlStart] = useState<"random" | "typed">(mlLast?.mlStart ?? "random");
  const mlPlays = room.inTournament ? "points" : mlMode;
  /** Six Degrees reopens on the room's last rounds and clock. */
  const degLast = room.last?.format === "degrees" ? room.last.opts : null;
  const [degRounds, setDegRounds] = useState(degLast?.degRounds ?? 5);
  const [degSeconds, setDegSeconds] = useState(degLast?.degSeconds ?? 90);
  const [degPick, setDegPick] = useState<ChainPick>({ level: levelOf(degLast?.degLevel), era: eraOf(degLast?.degEra), team: degLast?.degTeam });
  const [degPairs, setDegPairs] = useState<[string, string][]>(degLast?.degPairs ?? []);
  /** One topic's records, for its teams and for typing pairs in. A mix of topics has neither. */
  const degTopic = format === "degrees" && pools.length === 1 ? pools[0]! : null;
  const degGraph = useDegreesGraph(degTopic);
  const degMeta = CHAIN_TOPICS.find((t) => t.id === degTopic);
  // Only what still fits the topic goes to the server: a team it has, people in its records.
  const degTeam = degGraph && degPick.team && teamsOf(degGraph).includes(degPick.team) ? degPick.team : undefined;
  const degOwn = degGraph ? degPairs.filter((p) => p.every((id) => degGraph.at.has(id))).slice(0, degRounds) : [];
  const [tcRounds, setTcRounds] = useState((room.last?.format === "turncoat" ? room.last.opts.tcRounds : undefined) ?? TC_ROUNDS);
  /** Tall Order: who plays with whom, kept from the last game. */
  const [partnerMap, setPartnerMap] = useState<TeamMap>((room.last?.format === "tallorder" ? room.last.opts.teamMap : undefined) ?? {});
  const [plRounds, setPlRounds] = useState((room.last?.format === "punchline" ? room.last.opts.plRounds : undefined) ?? PL_ROUNDS);
  const [sbRounds, setSbRounds] = useState((room.last?.format === "bluff" ? room.last.opts.sbRounds : undefined) ?? SB_ROUNDS);
  const [sbSports, setSbSports] = useState((room.last?.format === "bluff" ? room.last.opts.sbSports : undefined) ?? false);
  const [npatRounds, setNpatRounds] = useState(carry.npatRounds ?? 3);
  const [npatSeconds, setNpatSeconds] = useState(carry.npatSeconds ?? 60);
  const [npatHard, setNpatHard] = useState(carry.npatHard ?? false);
  const [npatStop, setNpatStop] = useState(carry.npatStop ?? false);
  /** NPAT's Custom option: the host's own 4 to 6 categories instead of a set. */
  const [npatCustom, setNpatCustom] = useState(false);
  const [npatCats, setNpatCats] = useState<string[]>(NPAT_CLASSIC_IDS);
  /** NPAT: dig (one category at a time, 5 to 10) or the sheet. A planned slot's topics, else the room's last NPAT game, say which to open on. */
  const [npatStyle, setNpatStyle] = useState<NpatStyle>(() => npatStyleFor(room.slotPools?.length ? { pools: room.slotPools } : room.npat ?? null));
  const [digCats, setDigCats] = useState<string[]>(() => {
    const from = room.slotPools?.length ? room.slotPools : room.npat?.pools ?? [];
    const ids = [...new Set(from.flatMap((p) => (p.startsWith(NPAT_CAT) ? [p.slice(NPAT_CAT.length)] : NPAT_SETS.find((x) => x.id === p)?.categories ?? [])))];
    return digCountOk(ids.length) && ids.every((id) => NPAT_CATEGORIES.some((c) => c.id === id)) ? ids : NPAT_DIG_IDS;
  });
  const digging = format === "npat" && npatStyle === "dig";
  /** NPAT question style: one open question a round, each with its own letter. */
  const asking = format === "npat" && npatStyle === "question";
  const [questionRounds, setQuestionRounds] = useState(() => npatQuestionRounds(room.npat));
  const digCheck = digging ? npatDigCheck(digCats) : null;
  const custom = format === "npat" && !digging && !asking && npatCustom ? npatCustomCheck(npatCats, npatHard, npatRounds) : null;
  const [vowelMode, setVowelMode] = useState<"first" | "duel">(carry.vowelMode ?? "first");
  const [vowelAnswer, setVowelAnswer] = useState<"voice" | "type">(carry.vowelAnswer ?? "voice");
  const vowel = format === "vowelplay" || format === "vowelparty";
  /** Party Trivia and Vowel Party: everyone answers on their phone, or buzz in at the table. */
  const [answer, setAnswer] = useState<"phones" | "buzz">(carry.answer);
  const buzzable = BUZZ_FORMATS.has(format);
  const [peckMode, setPeckMode] = useState<"rank" | "name" | "mixed">(carry.peckMode ?? "mixed");
  const [teams, setTeams] = useState(carry.teams);
  const [teamMap, setTeamMap] = useState<TeamMap>(carry.teamMap);
  const [ending, setEnding] = useState<"guess" | "vote">(carry.ending ?? "guess");
  const [imposterGets, setImposterGets] = useState<"hint" | "decoy">(carry.imposterGets ?? "hint");
  const [drinking, setDrinking] = useState(carry.drinking);
  const [elimination, setElimination] = useState(carry.elimination);
  const [showVotes, setShowVotes] = useState(carry.showVotes);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const teamFormat = TEAM_FORMATS.has(format);
  const teamsOpen = teamFormat && seats.length >= TEAM_MIN_PLAYERS;
  const pickTeams = (n: number) => {
    setTeams(n);
    setTeamMap(n ? splitTeams(seats, n, newSeed()) : {});
  };

  const save = async () => {
    if (custom && !custom.ok) return setError(custom.reason ?? "Pick the categories first");
    if (digCheck && !digCheck.ok) return setError(digCheck.reason ?? "Pick the categories first");
    setBusy(true);
    setError(null);
    const chosen = askMode ? [ASK_POOL] : asking ? [npatDeck ?? QUESTIONS_POOL] : digging ? digCats.map((id) => `${NPAT_CAT}${id}`) : custom ? npatCats.map((id) => `${NPAT_CAT}${id}`) : format === "npat" ? npatSheetPools(pools) : pools;
    const teamOpts = teamsOpen && teams ? compactTeams(seats, teams, teamMap) : { teams: 0, teamMap: format === "tallorder" ? partnerMap : {} };
    const setup: GameSetup = {
      id: "", format, pool: chosen[0]!, pools: chosen, players: [], aiPlayers: [], mission: { id: "party", title: meta.title, blurb: "", weights: { fun: 1 } },
      mystery: false, loadout: null, roles: [], opts: { ...DEFAULT_OPTS, ...(format === "sayless" ? {} : { teamSize: length }), ending: askMode ? "vote" : ending, ...(format === "imposter" ? { imposterGets, ...(askMode ? { imposterMode: "question" as const, imposterTalk } : {}) } : {}), drinking, ...(ELIMINATION_FORMATS.has(format) && elimination ? { elimination: true } : {}), showVotes, vowelMode, vowelAnswer, answer: buzzable ? answer : "phones", ...(format === "pecking" ? { peckMode } : {}), ...(format === "sayless" ? { saylessRounds, saylessWords, saylessSlack, saylessGuard } : {}), ...(format === "npat" ? { npatRounds: asking ? questionRounds : npatRounds, npatSeconds, npatHard, npatStop, npatStyle } : {}), ...(format === "dodge" ? { dodgeLaps, dodgeSeconds } : {}), ...(format === "toprung" ? { trLives } : {}), ...(format === "mindlink" ? { mlMode: mlPlays, mlWords, mlStart } : {}), ...(format === "turncoat" ? { tcRounds } : {}), ...(format === "punchline" ? { plRounds } : {}), ...(format === "bluff" ? { sbRounds, sbSports } : {}), ...(format === "degrees" ? { degRounds, degSeconds, degLevel: levelOf(degPick.level), degEra: eraOf(degPick.era), ...(degTeam ? { degTeam } : {}), ...(degOwn.length ? { degPairs: degOwn } : {}) } : {}), ...teamOpts }, seed: 0,
    };
    if (onSetup) {
      setBusy(false);
      return onSetup(setup);
    }
    const r = await setRoomGame(room.code, room.token, setup);
    setBusy(false);
    if (!r.ok) return setError(r.data.error ?? "Couldn't save the game");
    room.onDone();
  };

  return (
    <PageShell width="sm">
      <PageHeader title={meta.title} subtitle={meta.tagline} icon={meta.icon} gradient={meta.gradient} />
      <Panel title="How it works">
        <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">{meta.how.map((h) => <li key={h}>{h}</li>)}</ol>
      </Panel>

      {format === "imposter" && (
        <Panel title="Mode">
          <div className="grid gap-2 sm:grid-cols-2">
            {([["word", "Secret word", "Everyone but the imposter sees a secret pick from a topic. Take turns giving clues."], ["question", "Questions", "Everyone answers the same question with a number or a word. The imposter gets a different question and isn't told."]] as const).map(([id, title, blurb]) => (
              <button key={id} type="button" onClick={() => setImposterMode(id)} aria-pressed={imposterMode === id}
                className={`rounded-xl border p-3 text-left ${imposterMode === id ? "border-secondary bg-primary/25" : "border-white/10 bg-white/5 hover:bg-white/10"}`}>
                <b className="block">{title}</b><span className="text-sm text-muted-foreground">{blurb}</span>
              </button>
            ))}
          </div>
        </Panel>
      )}

      {askMode ? null : format === "imposter" ? (
        <Panel title="Topic" hint="The secret is picked from the topics you select. Pick several to mix them.">
          <PoolPicker options={options} value={pools} onChange={setPools} picks={picks} />
          <FindDeck format={format} onFound={(o) => { addFound(o); setPools([o.id]); }} />
        </Panel>
      ) : format === "partytrivia" || format === "toprung" ? (
        <Panel title="Topic" hint="Questions come from the topics you select. Pick several to mix them.">
          <PoolPicker options={options} value={pools} onChange={setPools} picks={picks} />
          <FindDeck format={format} onFound={(o) => { addFound(o); setPools([o.id]); }} />
        </Panel>
      ) : format === "pecking" ? (
        <Panel title="Lists" hint="Questions come from the lists you select. Pick several to mix them.">
          <PoolPicker options={options} value={pools} onChange={setPools} picks={picks} />
          <FindDeck format={format} onFound={(o) => { addFound(o); setPools([o.id]); }} />
        </Panel>
      ) : format === "sayless" ? (
        <Panel title="Lists and topics" hint="Words come from what you select. Pick several to mix them. Each deck has a par, the clue count a good describer hits.">
          <PoolPicker options={options} value={pools} onChange={setPools} picks={picks} />
          <FindDeck format={format} onFound={(o) => { addFound(o); setPools([o.id]); }} />
        </Panel>
      ) : format === "dodge" ? (
        <Panel title="Decks" hint="Categories come from the decks you select. Pick several to mix them.">
          <PoolPicker options={options} value={pools} onChange={setPools} picks={picks} />
          <FindDeck format={format} onFound={(o) => { addFound(o); setPools([o.id]); }} />
        </Panel>
      ) : format === "npat" ? (
        <>
        <Panel title="Style" hint={digging ? `One letter, ${DIG_CATEGORIES} to ${DIG_MAX_CATEGORIES} categories asked one at a time, revealed as each comes up, 20 seconds each. Every answer is judged on the spot.` : asking ? "Each round draws a new letter and asks one question, like \"Something you'd bring to a beach\". Answer with the letter in 20 seconds. 10 points for an answer nobody else gave, 5 if someone did." : "Each round, fill in every category at once before the clock runs out."}>
          <div className="flex flex-wrap gap-2">
            <Chip selected={digging} onClick={() => setNpatStyle("dig")}>Dig (one at a time)</Chip>
            <Chip selected={asking} onClick={() => setNpatStyle("question")}>Questions (one a round)</Chip>
            <Chip selected={!digging && !asking} onClick={() => setNpatStyle("sheet")}>Sheet (all at once)</Chip>
          </div>
        </Panel>
        {asking ? (
          <>
          <Panel title="Rounds" hint={npatDeck ? "One question and one letter each round, from the community deck." : `One question and one letter each round, from ${NPAT_QUESTIONS.length} questions.`}>
            <Stepper value={questionRounds} min={QUESTION_MIN_ROUNDS} max={QUESTION_MAX_ROUNDS} onChange={setQuestionRounds} label="Rounds" />
          </Panel>
          <Panel title="Questions" hint="TopPic's own questions, or a community deck.">
            <div className="space-y-3">
              <PoolPicker options={[{ id: QUESTIONS_POOL, title: "TopPic questions" }]} value={[npatDeck ?? QUESTIONS_POOL]} onChange={(ids) => setNpatDeck(ids[0] && ids[0] !== QUESTIONS_POOL ? ids[0] : null)} picks={picks} />
              <FindDeck format="npat" onFound={(o) => { addFound(o); setNpatDeck(o.id); }} />
            </div>
          </Panel>
          </>
        ) : digging && digCheck ? (
          <Panel title="Your categories" hint={`Tick ${DIG_CATEGORIES} to ${DIG_MAX_CATEGORIES}. ${digCats.length} picked.`}>
            <CategoryTicks picked={digCats} max={DIG_MAX_CATEGORIES} onChange={setDigCats} check={digCheck} />
          </Panel>
        ) : (
        <Panel title="Categories" hint="Every round fills in this set. Pick one, or choose Custom to build your own.">
          <div className="grid gap-2 sm:grid-cols-2">
            {[...topicOptions("npat").filter((o) => o.id !== QUESTIONS_POOL).map((o) => ({ ...o, on: !npatCustom && pools[0] === o.id, pick: () => { setNpatCustom(false); setPools([o.id]); } })), { id: "custom", title: "Custom", blurb: "Pick 4 to 6 categories yourself", on: npatCustom, pick: () => setNpatCustom(true) }].map((o) => (
              <button key={o.id} type="button" onClick={o.pick} aria-pressed={o.on}
                className={`min-h-11 rounded-xl border p-3 text-left ${o.on ? "border-secondary bg-primary/25" : "border-white/10 bg-white/5 hover:bg-white/10"}`}>
                <b className="block">{o.title}</b><span className="break-words text-sm text-muted-foreground">{o.blurb}</span>
              </button>
            ))}
          </div>
        </Panel>
        )}
        </>
      ) : vowel ? (
        <Panel title="Topic" hint="Names come from the topics you select. Each word shows its own topic as the only hint.">
          <PoolPicker options={options} value={pools} onChange={setPools} picks={picks} />
          <FindDeck format={format} onFound={(o) => { addFound(o); setPools([o.id]); }} />
        </Panel>
      ) : format === "mafia" ? (
        <MafiaTown seats={seats.length} />
      ) : format === "degrees" ? (
        <>
          <Panel title="Rounds" hint={`A new pair of players each round. Everyone links the same pair, in ${PARTY_LINKS} links at most.`}>
            <div className="flex flex-wrap gap-2">{CHAIN_ROUNDS.map((n) => <Chip key={n} selected={degRounds === n} onClick={() => setDegRounds(n)}>{n}</Chip>)}</div>
          </Panel>
          <Panel title="Time" hint="How long each round lasts. It ends early once everyone is done.">
            <div className="flex flex-wrap gap-2">{CHAIN_SECONDS.map((n) => <Chip key={n} selected={degSeconds === n} onClick={() => setDegSeconds(n)}>{n} seconds</Chip>)}</div>
          </Panel>
          <Panel title="Pairs" hint={degTopic ? "Who gets dealt. Easy keeps to the most famous names." : "Who gets dealt. Pick one topic to choose a team too."}>
            <PairSettings g={degGraph} pick={{ ...degPick, team: degTeam }} onChange={setDegPick} />
          </Panel>
          <Panel title="Your own pairs" hint={`Played first, one a round, and dealt pairs fill the rest. You know both ends, so those rounds are marked as yours. ${degOwn.length} of ${degRounds}.`}>
            {!degTopic ? <p className="text-sm text-muted-foreground">Pick one topic to type pairs in.</p> : !degGraph || !degMeta ? <p className="text-sm text-muted-foreground" role="status">Loading the {degMeta?.person ?? "player"}s…</p> : (
              <div className="grid gap-3">
                {degOwn.length > 0 && (
                  <ul className="grid gap-2">
                    {degOwn.map(([a, b], i) => (
                      <li key={`${a}.${b}`} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2">
                        <span>Round {i + 1}: <b>{nameIn(degGraph, a)}</b> to <b>{nameIn(degGraph, b)}</b></span>
                        <Chip onClick={() => setDegPairs(degOwn.filter((_, j) => j !== i))}>Remove</Chip>
                      </li>
                    ))}
                  </ul>
                )}
                {degOwn.length < degRounds && <OwnPair g={degGraph} meta={degMeta} most={PARTY_LINKS} action="Add this pair" onPair={(a, b) => setDegPairs([...degOwn, [a, b]])} />}
              </div>
            )}
          </Panel>
        </>
      ) : format === "tallorder" ? (
        <Panel title="Partners" hint={seats.length < 4 ? `You all build one tower together: one hides words, the others answer, and you swap every round. Reach ${TO_TARGET} floors within ${TO_DUO} rounds.` : `One partner hides words, the other answers, and you swap every round. First tower to ${TO_TARGET} floors wins. 2 to 12 can play.`}>
          {seats.length < 2 ? <p className="text-sm text-muted-foreground">Partners show up here once someone joins.</p> : seats.length < 4 ? <p className="text-sm">{pairName(seats)} play as one team.</p> : <PartnerPicker players={seats} map={partnerMap} onChange={setPartnerMap} />}
        </Panel>
      ) : format === "punchline" ? (
        <Panel title="Rounds" hint={`A new card each round, and every third one is about the people in the room. About ${Math.max(1, Math.round((plRounds * 100) / 60))} minutes. 3 to 12 can play. Answers have no names on them until the round ends, and the host can strike one out.`}>
          <div className="flex flex-wrap gap-2">{PL_ROUND_CHOICES.map((n) => <Chip key={n} selected={plRounds === n} onClick={() => setPlRounds(n)}>{n}</Chip>)}</div>
        </Panel>
      ) : format === "bluff" ? (
        <>
          <Panel title="Rounds" hint={`A new fact each round, and the last one counts double. About ${Math.max(1, Math.round((sbRounds * 90) / 60))} minutes. 3 to 12 can play. Lies have no names on them until the reveal, and the host can strike one out.`}>
            <div className="flex flex-wrap gap-2">{SB_ROUND_CHOICES.map((n) => <Chip key={n} selected={sbRounds === n} onClick={() => setSbRounds(n)}>{n}</Chip>)}</div>
          </Panel>
          <Panel title="Sports cards" hint={sbSports ? "Every second fact is an NBA number: a player's height, rookie season, All-Star picks or points a game in a standout season." : "Strange but true facts only. Turn on for NBA number cards too."}>
            <div className="flex flex-wrap gap-2"><Chip selected={!sbSports} onClick={() => setSbSports(false)}>Off</Chip><Chip selected={sbSports} onClick={() => setSbSports(true)}>NBA numbers</Chip></div>
          </Panel>
        </>
      ) : format === "turncoat" ? (
        <Panel title="Rounds" hint={`A new question and a new turncoat each round. About ${Math.max(1, Math.round((tcRounds * (120 + 20 * Math.max(4, seats.length))) / 60))} minutes with ${Math.max(4, seats.length)} players. 4 to 10 can play.`}>
          <div className="flex flex-wrap gap-2">{TC_ROUND_CHOICES.map((n) => <Chip key={n} selected={tcRounds === n} onClick={() => setTcRounds(n)}>{n}</Chip>)}</div>
        </Panel>
      ) : format === "mindlink" ? (
        <>
          <Panel title="Mode" hint={room.inTournament ? "Tournament games play Points, so everyone gets a score." : mlMode === "team" ? `Everyone plays together. The room wins when every player types the same word, within ${ML_MAX_ROUNDS} rounds.` : `Score a point for every other player who typed your word. Most points after ${ML_MAX_ROUNDS} rounds wins.`}>
            <div className="flex flex-wrap gap-2">
              {room.inTournament ? <Chip selected>Points</Chip> : ([["team", "One team"], ["points", "Points"]] as const).map(([id, label]) => <Chip key={id} selected={mlMode === id} onClick={() => setMlMode(id)}>{label}</Chip>)}
            </div>
          </Panel>
          <Panel title="Words" hint="How many words go up each round.">
            <div className="flex flex-wrap gap-2">
              {ML_WORD_COUNTS.map((n) => <Chip key={n} selected={mlWords === n} onClick={() => setMlWords(n)}>{n}</Chip>)}
            </div>
          </Panel>
          <Panel title="Start words" hint={mlStart === "random" ? "The game deals the first words." : "Everyone types a word to start. If there are too many, the room votes which stay."}>
            <div className="flex flex-wrap gap-2">
              {([["random", "Random"], ["typed", "Players type"]] as const).map(([id, label]) => <Chip key={id} selected={mlStart === id} onClick={() => setMlStart(id)}>{label}</Chip>)}
            </div>
          </Panel>
        </>
      ) : (
        <Panel title={decks.length > 1 ? "Decks" : "Deck"} hint="Pick one deck, or several to mix them.">
          <PoolPicker options={options} value={pools} onChange={setPools} picks={picks} />
          <FindDeck format={format} onFound={(o) => { addFound(o); setPools([o.id]); }} />
        </Panel>
      )}

      {format === "vowelplay" && (
        <>
          <Panel title="Mode" hint={vowelMode === "duel" ? "Exactly 2 players. Each word pulls the marker one step. 5 steps ahead wins." : "The first right answer takes each word's point. Most points wins."}>
            <div className="flex flex-wrap gap-2">
              <Chip selected={vowelMode === "first"} onClick={() => setVowelMode("first")}>First correct</Chip>
              <Chip selected={vowelMode === "duel"} onClick={() => setVowelMode("duel")}>Head to head</Chip>
            </div>
          </Panel>
          <Panel title="Answer" hint={vowelAnswer === "voice" ? "Best in the same room or on a call." : "Everyone types on their own phone."}>
            <div className="flex flex-wrap gap-2">
              <Chip selected={vowelAnswer === "voice"} onClick={() => setVowelAnswer("voice")}>Voice</Chip>
              <Chip selected={vowelAnswer === "type"} onClick={() => setVowelAnswer("type")}>Type</Chip>
            </div>
          </Panel>
          {vowelMode === "first" && (
            <Panel title="Words">
              <div className="flex flex-wrap gap-2">
                {lengthChoices(format).map((n) => <Chip key={n} selected={length === n} onClick={() => setLength(n)}>{n}</Chip>)}
              </div>
            </Panel>
          )}
        </>
      )}

      {buzzable && format !== "sayless" && (
        <Panel title="Answer" hint={answer === "buzz" ? "Buzz is for playing in one room: first to buzz answers." : "Everyone answers on their own phone."}>
          <div className="flex flex-wrap gap-2">
            <Chip selected={answer === "phones"} onClick={() => setAnswer("phones")}>On phones</Chip>
            <Chip selected={answer === "buzz"} onClick={() => setAnswer("buzz")}>Buzz</Chip>
          </div>
        </Panel>
      )}

      {format === "sayless" && (
        <>
          <Panel title="Rounds" hint="How many times the turn goes round the table.">
            <Stepper value={saylessRounds} min={1} max={10} onChange={setSaylessRounds} label="Rounds" />
          </Panel>
          <Panel title="Words per turn" hint="How many words you get to describe with.">
            <Stepper value={saylessWords} min={2} max={8} onChange={setSaylessWords} label="Words per turn" />
          </Panel>
          <Panel title="Extra budget" hint="Clue words allowed on top of each word's par. Lower is harder.">
            <Stepper value={saylessSlack} min={0} max={15} onChange={setSaylessSlack} label="Extra budget" />
          </Panel>
          <Panel title="Answer" hint={answer === "buzz" ? "Guessers buzz and say it out loud. The describer judges what they hear." : "Guessers type their answer on their own phone."}>
            <div className="flex flex-wrap gap-2">
              <Chip selected={answer === "phones"} onClick={() => setAnswer("phones")}>Type</Chip>
              <Chip selected={answer === "buzz"} onClick={() => setAnswer("buzz")}>Buzz (say it out loud)</Chip>
            </div>
          </Panel>
          <Panel title="Par guard" hint="Guessers lose a point for each clue over par when someone else guesses it.">
            <div className="flex flex-wrap gap-2">
              <Chip selected={!saylessGuard} onClick={() => setSaylessGuard(false)}>Off</Chip>
              <Chip selected={saylessGuard} onClick={() => setSaylessGuard(true)}>On</Chip>
            </div>
          </Panel>
        </>
      )}

      {format === "npat" && custom && (
        <Panel title="Your categories" hint={`Tick ${NPAT_MIN_CATS} to ${NPAT_MAX_CATS}. ${npatCats.length} picked.`}>
          <CategoryTicks picked={npatCats} max={NPAT_MAX_CATS} onChange={setNpatCats} check={custom} />
        </Panel>
      )}

      {format === "npat" && !digging && !asking && (
        <>
          <Panel title="Rounds" hint="One letter each round.">
            <Stepper value={npatRounds} min={1} max={8} onChange={setNpatRounds} label="Rounds" />
          </Panel>
          <Panel title="Timer" hint="Seconds to fill in every category.">
            <div className="flex flex-wrap gap-2">
              {[45, 60, 90].map((n) => <Chip key={n} selected={npatSeconds === n} onClick={() => setNpatSeconds(n)}>{n} s</Chip>)}
            </div>
          </Panel>
          <Panel title="Hard letters" hint="Adds Q, X, Y and Z to the letters that can come up. Off by default.">
            <div className="flex flex-wrap gap-2">
              <Chip selected={!npatHard} onClick={() => setNpatHard(false)}>Off</Chip>
              <Chip selected={npatHard} onClick={() => setNpatHard(true)}>On</Chip>
            </div>
          </Panel>
          <Panel title="First to finish stops the clock" hint="When one player has filled every category, the round ends for everyone. Off by default.">
            <div className="flex flex-wrap gap-2">
              <Chip selected={!npatStop} onClick={() => setNpatStop(false)}>Off</Chip>
              <Chip selected={npatStop} onClick={() => setNpatStop(true)}>On</Chip>
            </div>
          </Panel>
        </>
      )}

      {format === "pecking" && (
        <Panel title="Question type" hint={peckMode === "rank" ? "Each question names an item. Guess its rank." : peckMode === "name" ? "Each question gives a rank. Name who is there." : "A mix of both kinds."}>
          <div className="flex flex-wrap gap-2">
            {([["rank", "Where does it rank?"], ["name", "Who's at #N?"], ["mixed", "Mixed"]] as const).map(([id, label]) => <Chip key={id} selected={peckMode === id} onClick={() => setPeckMode(id)}>{label}</Chip>)}
          </div>
        </Panel>
      )}

      {format === "vowelplay" || format === "mafia" || format === "mindlink" || format === "degrees" || format === "turncoat" || format === "punchline" || format === "tallorder" || format === "bluff" ? null : format === "vowelparty" ? (
        <Panel title="Words">
          <p className="text-sm text-muted-foreground">{answer === "buzz" ? "10 words, 20 seconds each. First to buzz says it out loud, and the rest judge." : "10 words, 20 seconds each. Everyone types on their own phone."}</p>
        </Panel>
      ) : format === "sayless" || format === "npat" ? null : format === "dodge" ? (
        <Panel title="Length" hint={`Each player is chosen ${dodgeLaps === 1 ? "once" : dodgeLaps === 2 ? "twice" : "three times"}: ${seats.length ? `${seats.length * dodgeLaps} rounds with ${seats.length} players` : "one round per player per lap"}.`}>
          <div className="flex flex-wrap gap-2">
            {[1, 2, 3].map((n) => <Chip key={n} selected={dodgeLaps === n} onClick={() => setDodgeLaps(n)}>{n === 1 ? "1 lap" : `${n} laps`}</Chip>)}
          </div>
          <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Time to answer">
            <Chip selected={dodgeSeconds === 20} onClick={() => setDodgeSeconds(20)}>20 seconds</Chip>
            <Chip selected={dodgeSeconds === 120} onClick={() => setDodgeSeconds(120)}>2 minutes</Chip>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">{dodgeSeconds === 120 ? "Two minutes a round: time to talk it over or bluff before you answer." : "20 seconds a round: go with your gut."}</p>
        </Panel>
      ) : format === "toprung" ? (
        <Panel title="Ladder">
          <p className="text-sm text-muted-foreground">{RUNGS} rungs, {ANSWER_MS / 1000} seconds each. Safe ledges at rungs {LEDGES.join(" and ")}.</p>
          <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Lives">
            {LIVES.map((n) => <Chip key={n} selected={trLives === n} onClick={() => setTrLives(n)}>{n === 1 ? "1 life" : `${n} lives`}</Chip>)}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">{trLives === 1 ? "One wrong answer and you fall to your last ledge." : `A wrong answer costs a life and you keep climbing. Lose all ${trLives} and you fall to your last ledge.`}</p>
        </Panel>
      ) : format === "insync" ? (
        <Panel title="Rounds">
          <p className="text-sm text-muted-foreground">One round per player, so everyone gets the mic. Never fewer than 4.</p>
        </Panel>
      ) : (
        <Panel title={askMode ? "Questions" : format === "imposter" ? "Clue rounds" : format === "partytrivia" || format === "pecking" ? "Questions" : "Cards"}>
          <div className="flex flex-wrap gap-2">
            {lengthChoices(format).map((n) => <Chip key={n} selected={length === n} onClick={() => setLength(n)}>{n}</Chip>)}
          </div>
        </Panel>
      )}

      {askMode && (
        <Panel title="After the answers">
          <div className="grid gap-2 sm:grid-cols-2">
            {([[true, "Talk it out", "On a call or in the same room: 2 minutes to question each other and defend your answer, then move on."], [false, "No talking", "Just read the answers for 20 seconds and work out who doesn't fit. Good for playing over text."]] as const).map(([on, title, blurb]) => (
              <button key={title} type="button" onClick={() => setImposterTalk(on)} aria-pressed={imposterTalk === on}
                className={`rounded-xl border p-3 text-left ${imposterTalk === on ? "border-secondary bg-primary/25" : "border-white/10 bg-white/5 hover:bg-white/10"}`}>
                <b className="block">{title}</b><span className="text-sm text-muted-foreground">{blurb}</span>
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">Everyone votes after the last question. The host can end the talk early.</p>
        </Panel>
      )}

      {format === "imposter" && !askMode && (
        <Panel title="The imposter gets">
          <div className="grid gap-2 sm:grid-cols-2">
            {([["hint", "A hint", "The imposter knows they're the imposter and gets a hint, like \"injury\" for Derrick Rose."], ["decoy", "A decoy word", "The imposter gets a different pick from the same topic, like John Wall for Derrick Rose, and isn't told. Everyone hears this rule before the game."]] as const).map(([id, title, blurb]) => (
              <button key={id} type="button" onClick={() => setImposterGets(id)} aria-pressed={imposterGets === id}
                className={`rounded-xl border p-3 text-left ${imposterGets === id ? "border-secondary bg-primary/25" : "border-white/10 bg-white/5 hover:bg-white/10"}`}>
                <b className="block">{title}</b><span className="text-sm text-muted-foreground">{blurb}</span>
              </button>
            ))}
          </div>
        </Panel>
      )}

      {format === "imposter" && !askMode && (
        <Panel title="How it ends">
          <div className="grid gap-2 sm:grid-cols-2">
            {([["guess", "Imposter can guess", "The imposter can name the secret any time. Right wins, wrong loses. Caught imposters get one last guess."], ["vote", "Vote only", "After the clues, everyone votes. Catch the imposter to win."]] as const).map(([id, title, blurb]) => (
              <button key={id} type="button" onClick={() => setEnding(id)} aria-pressed={ending === id}
                className={`rounded-xl border p-3 text-left ${ending === id ? "border-secondary bg-primary/25" : "border-white/10 bg-white/5 hover:bg-white/10"}`}>
                <b className="block">{title}</b><span className="text-sm text-muted-foreground">{blurb}</span>
              </button>
            ))}
          </div>
        </Panel>
      )}

      {teamFormat && (
        teamsOpen ? (
          <Panel title="Teams" hint={format === "partytrivia" ? "Each member votes. The team's answer is its most-voted option." : format === "sayless" ? "Needs 2+ players on each team. Otherwise everyone plays for themselves." : "Everyone still plays for themselves. A team's score is its players' points added up."}>
            <div className="flex flex-wrap gap-2">
              {[0, 2, 3, 4].map((n) => <Chip key={n} selected={teams === n} onClick={() => pickTeams(n)}>{n === 0 ? "No teams" : `${n} teams`}</Chip>)}
            </div>
            {teams > 0 && <TeamPicker players={seats} teams={teams} map={teamMap} onChange={setTeamMap} />}
          </Panel>
        ) : <p className="text-sm text-muted-foreground">Teams open up with {TEAM_MIN_PLAYERS} or more players.</p>
      )}

      {format === "vote" && (
        <Panel title="Show votes" hint="On by default.">
          <ShowVotesToggle value={showVotes} onChange={setShowVotes} />
        </Panel>
      )}

      {ELIMINATION_FORMATS.has(format) && (
        <Panel title="Elimination" hint={teams > 0 ? "Not with teams: turn teams off to use it." : "Lowest total goes out each round, down to a final 2. Needs 4+ players. Off by default."}>
          <div className="flex flex-wrap gap-2">
            <Chip selected={!elimination} onClick={() => setElimination(false)}>Off</Chip>
            <Chip selected={elimination} onClick={() => setElimination(true)}>On</Chip>
          </div>
        </Panel>
      )}

      {format !== "vowelplay" && format !== "toprung" && format !== "mindlink" && format !== "degrees" && format !== "turncoat" && format !== "punchline" && format !== "tallorder" && format !== "bluff" && (
        <Panel title="Drinking mode" hint={format === "sayless" ? "A sip for giving the word away, or a wrong buzz. Off by default." : format === "dodge" ? "A sip for everyone who said the same as the chosen player. Off by default." : "Optional. Off by default."}>
          <DrinkingToggle value={drinking} onChange={setDrinking} />
        </Panel>
      )}

      {error && <p role="alert" className="text-sm text-accent">{error}</p>}
      <div className="flex gap-3">
        <Button variant="accent" className="flex-1" disabled={busy || (!!custom && !custom.ok)} onClick={save}>{busy ? "Saving…" : onSetup ? "Find a player" : "Use this game"}</Button>
        <Button variant="ghost" onClick={room.onCancel}>Back</Button>
      </div>
    </PageShell>
  );
}

const castLine = (n: number) => {
  const c = rolesFor(n);
  return `${c.mafia} mafia, a doctor${c.detective ? ", a detective" : ""}, and the rest villagers`;
};

/** What the host needs before starting Mafia: there's nothing to pick, so this says who's in the town and how long it runs. */
function MafiaTown({ seats }: { seats: number }) {
  return (
    <Panel title="The town" hint={seats < MAFIA_MIN ? `Mafia needs at least ${MAFIA_MIN} players. ${seats} here so far, and friends can still join.` : `${seats} players: ${castLine(seats)}.`}>
      <ul className="space-y-1 text-sm text-muted-foreground">
        <li>5 to 6 players: {castLine(5)}.</li>
        <li>7 to 8 players: {castLine(7)}.</li>
        <li>9 to 12 players: {castLine(9)}.</li>
        <li>With exactly {QUIET_FIRST_NIGHT_AT} players, nobody leaves on the first night.</li>
        <li>Night {NIGHT_MS / 1000} seconds, talk {TALK_MS / 60000} minutes, vote {VOTE_MS / 1000} seconds. About 10 minutes at 5 players, up to about 18 at 12.</li>
      </ul>
    </Panel>
  );
}

/** NPAT's category checkboxes, up to `max`, with what the check says about the pick. */
function CategoryTicks({ picked, max, onChange, check }: { picked: string[]; max: number; onChange: (f: (cur: string[]) => string[]) => void; check: NpatCustomCheck }) {
  return (
    <>
      <div className="grid gap-2 sm:grid-cols-2">
        {NPAT_CATEGORIES.map((c) => {
          const on = picked.includes(c.id);
          const full = !on && picked.length >= max;
          return (
            <label key={c.id} className={`flex min-h-11 items-center gap-3 rounded-xl border p-3 ${on ? "border-secondary bg-primary/25" : "border-white/10 bg-white/5"} ${full ? "opacity-50" : "cursor-pointer hover:bg-white/10"}`}>
              <input type="checkbox" className="h-4 w-4 shrink-0" checked={on} disabled={full}
                onChange={() => onChange((cur) => (on ? cur.filter((x) => x !== c.id) : [...cur, c.id]))} />
              <span className="min-w-0"><b className="block">{c.title}</b><span className="break-words text-sm text-muted-foreground">{c.blurb}</span></span>
            </label>
          );
        })}
      </div>
      <p className={`mt-3 text-sm ${check.ok && !check.warn ? "text-muted-foreground" : "text-accent"}`} role={check.ok ? undefined : "alert"}>
        {check.reason ?? check.warn ?? `${check.letters.length} letter${check.letters.length === 1 ? "" : "s"} fit${check.letters.length === 1 ? "s" : ""} these categories.`}
      </p>
    </>
  );
}

/** A Six Degrees topic's records, loaded on demand; null while loading, for a mix of topics, or if the download failed. */
function useDegreesGraph(topic: string | null): ChainGraph | null {
  const [got, setGot] = useState<{ topic: string; g: ChainGraph } | null>(null);
  useEffect(() => {
    if (!topic) return;
    let live = true;
    loadChain(topic).then((g) => { if (live) setGot({ topic, g }); }, () => {});
    return () => { live = false; };
  }, [topic]);
  return got && got.topic === topic ? got.g : null;
}
