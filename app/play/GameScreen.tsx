"use client";

import dynamic from "next/dynamic";
import type { LoadoutState } from "../topicDraft/formats/loadout";
import type { PositionState } from "../topicDraft/formats/position";
import type { KeepState } from "../topicDraft/formats/keep";
import type { FeudState } from "../topicDraft/formats/feud";
import type { JeopardyState } from "../topicDraft/formats/jeopardy";
import type { VoteState } from "../topicDraft/formats/vote";
import { cardLabels } from "../topicDraft/party/decks";
import type { BlindState } from "../topicDraft/formats/blind";
import { VetoBar } from "./VetoBar";
import { fetchStory, type Story } from "./judging";
import { EliminationBar } from "./EliminationBar";
import { vetoOf } from "../topicDraft/veto";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useParams, useRouter } from "next/navigation";
import { KeepPlaying } from "../community/KeepPlaying";
import { slugOfPool } from "../community/play";
import { useAuth } from "../hooks/useAuth";
import { PageShell } from "../components/ui";
import { VerdictView } from "../topicDraft/components/VerdictView";
import { loadSetup, saveSetup, clearRun } from "./storage";
import { fetchShowdown, localVerdict, type Verdict } from "./judging";
import { newSeed } from "../topicDraft/rng";
import { buildTeams, isDone, npatIsDig, npatIsQuestion } from "../topicDraft/core";
import { useSound } from "../components/SoundProvider";
import { track } from "../lib/analytics";
import { saveSeen } from "../lib/seenTrivia";
import type { GameSetup } from "./types";
import { loadTriviaBank, needsTriviaBank } from "./triviaBank";
import { useLocalGame, type GameCtl } from "./useGame";
import { PauseLayer } from "./views/PauseLayer";
import { ScreenFrame } from "./views/ScreenFrame";
import { PARTY_FORMATS } from "./types";
import { identityHeaders, showLimit } from "../lib/plan";


// Each game's screens load only when that game is played, so one room does not
// download every game.
const BlindFilmHost = dynamic(() => import("../reels/BlindReel").then((m) => m.BlindFilmHost));
const SummitFilmHost = dynamic(() => import("../reels/SummitReel").then((m) => m.SummitFilmHost));
const FilmDraftCard = dynamic(() => import("../reels/DraftCardReel").then((m) => m.FilmDraftCard));
const LoadoutFilmHost = dynamic(() => import("../reels/LoadoutReel").then((m) => m.LoadoutFilmHost));
const PositionFilmHost = dynamic(() => import("../reels/PositionReel").then((m) => m.PositionFilmHost));
const KeepFilmHost = dynamic(() => import("../reels/KeepReel").then((m) => m.KeepFilmHost));
const HotAirFilmHost = dynamic(() => import("../reels/HotAirReel").then((m) => m.HotAirFilmHost));
const VoteFilmHost = dynamic(() => import("../reels/VoteReel").then((m) => m.VoteFilmHost));
const SnakeView = dynamic(() => import("./views/SnakeView").then((m) => m.SnakeView));
const AuctionView = dynamic(() => import("./views/AuctionView").then((m) => m.AuctionView));
const LoadoutView = dynamic(() => import("./views/LoadoutView").then((m) => m.LoadoutView));
const PositionView = dynamic(() => import("./views/PositionView").then((m) => m.PositionView));
const BlindView = dynamic(() => import("./views/BlindView").then((m) => m.BlindView));
const KeepView = dynamic(() => import("./views/KeepView").then((m) => m.KeepView));
const FeudView = dynamic(() => import("./views/FeudView").then((m) => m.FeudView));
const JeopardyView = dynamic(() => import("./views/JeopardyView").then((m) => m.JeopardyView));
const TriviaResults = dynamic(() => import("./TriviaResults").then((m) => m.TriviaResults));
const ImposterResults = dynamic(() => import("./views/ImposterView").then((m) => m.ImposterResults));
const ImposterView = dynamic(() => import("./views/ImposterView").then((m) => m.ImposterView));
const VoteResults = dynamic(() => import("./views/VoteView").then((m) => m.VoteResults));
const VoteView = dynamic(() => import("./views/VoteView").then((m) => m.VoteView));
const InSyncResults = dynamic(() => import("./views/InSyncView").then((m) => m.InSyncResults));
const InSyncView = dynamic(() => import("./views/InSyncView").then((m) => m.InSyncView));
const PartyTriviaResults = dynamic(() => import("./views/PartyTriviaView").then((m) => m.PartyTriviaResults));
const PartyTriviaView = dynamic(() => import("./views/PartyTriviaView").then((m) => m.PartyTriviaView));
const MafiaResults = dynamic(() => import("./views/MafiaView").then((m) => m.MafiaResults));
const MafiaView = dynamic(() => import("./views/MafiaView").then((m) => m.MafiaView));
const VowelPlayResults = dynamic(() => import("./views/VowelPlayView").then((m) => m.VowelPlayResults));
const VowelPlayView = dynamic(() => import("./views/VowelPlayView").then((m) => m.VowelPlayView));
const PeckingResults = dynamic(() => import("./views/PeckingView").then((m) => m.PeckingResults));
const PeckingView = dynamic(() => import("./views/PeckingView").then((m) => m.PeckingView));
const SayLessResults = dynamic(() => import("./views/SayLessView").then((m) => m.SayLessResults));
const SayLessView = dynamic(() => import("./views/SayLessView").then((m) => m.SayLessView));
const NpatResults = dynamic(() => import("./views/NpatView").then((m) => m.NpatResults));
const NpatView = dynamic(() => import("./views/NpatView").then((m) => m.NpatView));
const NpatDigResults = dynamic(() => import("./views/NpatDigView").then((m) => m.NpatDigResults));
const NpatDigView = dynamic(() => import("./views/NpatDigView").then((m) => m.NpatDigView));
const DodgeResults = dynamic(() => import("./views/DodgeView").then((m) => m.DodgeResults));
const DodgeView = dynamic(() => import("./views/DodgeView").then((m) => m.DodgeView));
const TopRungRoomResults = dynamic(() => import("./views/TopRungRoomView").then((m) => m.TopRungRoomResults));
const TopRungRoomView = dynamic(() => import("./views/TopRungRoomView").then((m) => m.TopRungRoomView));
const TurncoatResults = dynamic(() => import("./views/TurncoatView").then((m) => m.TurncoatResults));
const TurncoatView = dynamic(() => import("./views/TurncoatView").then((m) => m.TurncoatView));
const PunchLineResults = dynamic(() => import("./views/PunchLineView").then((m) => m.PunchLineResults));
const TallOrderResults = dynamic(() => import("./views/TallOrderView").then((m) => m.TallOrderResults));
const TallOrderView = dynamic(() => import("./views/TallOrderView").then((m) => m.TallOrderView));
const PunchLineView = dynamic(() => import("./views/PunchLineView").then((m) => m.PunchLineView));
const StatBluffResults = dynamic(() => import("./views/StatBluffView").then((m) => m.StatBluffResults));
const StatBluffView = dynamic(() => import("./views/StatBluffView").then((m) => m.StatBluffView));
const DegreesResults = dynamic(() => import("./views/DegreesView").then((m) => m.DegreesResults));
const DegreesView = dynamic(() => import("./views/DegreesView").then((m) => m.DegreesView));
const MindLinkResults = dynamic(() => import("./views/MindLinkView").then((m) => m.MindLinkResults));
const MindLinkView = dynamic(() => import("./views/MindLinkView").then((m) => m.MindLinkView));
const NpatQuestionResults = dynamic(() => import("./views/NpatQuestionView").then((m) => m.NpatQuestionResults));
const NpatQuestionView = dynamic(() => import("./views/NpatQuestionView").then((m) => m.NpatQuestionView));

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

/** Drafts whose results can be filmed as a team card. */
const DRAFT_CARD_FORMATS = new Set<string>(["snake", "spin", "auction"]);

/** Shows the right view for the format, then the verdict. Used by local and online games. */
/** Set on the screen host's device: the game shows in the TV frame, in watch mode. */
/** `tournament` is the night's leaderboard, shown beside the game once it is finished. */
export type ScreenProps = { title: string; topic?: string | null; code: string; tournament?: ReactNode };

const noop = () => {};

export function GameBody({ screen, ...props }: { setup: GameSetup; ctl: GameCtl; serverVerdict?: Verdict | null; serverStory?: Story | null; onNew?: () => void; onRematch?: () => void; screen?: ScreenProps }) {
  const pausable = props.ctl.online && PARTY_FORMATS.has(props.setup.format) && !isDone(props.setup, props.ctl.state);
  const view = <>{<GameView {...props} />}{pausable && <PauseLayer ctl={props.ctl} />}{vetoOf(props.ctl.state) && <VetoBar setup={props.setup} ctl={props.ctl} />}{!!props.ctl.out?.length && <EliminationBar ctl={props.ctl} done={isDone(props.setup, props.ctl.state)} />}</>;
  if (screen) return <ScreenFrame setup={props.setup} ctl={props.ctl} {...screen}>{view}</ScreenFrame>;
  return <>{view}{props.setup.format === "vote" && props.ctl.filmable && <VoteFilm setup={props.setup} ctl={props.ctl} />}</>;
}

/** The Vote reel's filming screen, above the game view so it outlives the card and the end of the game. */
function VoteFilm({ setup, ctl }: { setup: GameSetup; ctl: GameCtl }) {
  const s = ctl.state as VoteState;
  const me = ctl.me ?? "";
  const card = s.cards[s.round];
  const title = setup.custom?.title || (card ? cardLabels(card, s.deck).title : "Vote");
  return <VoteFilmHost s={s} me={me} title={title ?? "Vote"} gone={ctl.gone ?? []}
    onVote={(side) => ctl.dispatch({ type: "vote", by: me, side })} onGuess={(target, side) => ctl.dispatch({ type: "guessVote", by: me, target, side })} />;
}

/** `onNew` is missing for a guest: only the host takes the room back to the lobby. */
function GameView({ setup, ctl, serverVerdict, serverStory, onNew, onRematch }: { setup: GameSetup; ctl: GameCtl; serverVerdict?: Verdict | null; serverStory?: Story | null; onNew?: () => void; onRematch?: () => void }) {
  const { token } = useAuth();
  const { play } = useSound();
  const done = isDone(setup, ctl.state);
  // Local games ask for the play-by-play once the verdict is in; rooms get it from the server.
  const [story, setStory] = useState<Story | null>(null);
  const [storyAsked, setStoryAsked] = useState<"no" | "waiting" | "done">("no");
  const finished = done ? buildTeams(setup, ctl.state) : null;
  // Trivia games show the answers instead of asking the AI judge for a report.
  const trivia = setup.format === "jeopardy" || setup.format === "feud" || PARTY_FORMATS.has(setup.format);

  useEffect(() => {
    if (!done) return;
    ctl.finish();
    // Remember the quiz questions from this game so the next one is different.
    if (setup.format === "jeopardy") saveSeen([...new Set((ctl.state as { cats: string[] }).cats.map((c) => `cat:${c}`))]);
    if (setup.format === "feud") saveSeen((ctl.state as { rounds: { q: string }[] }).rounds.map((r) => r.q));
    track("game_finished", { format: setup.format, pool: setup.pool, players: setup.players.length, online: ctl.online, mystery: setup.mystery });
    play("reveal");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done]);

  // The decision model scores the draft right here; the AI only writes the showdown when a player asks for it.
  const verdict = useMemo<Verdict | null>(() => {
    if (!done || trivia || serverVerdict !== undefined) return null;
    return localVerdict(buildTeams(setup, ctl.state).teams, { title: setup.mission.title, weights: setup.mission.weights });
    // Scored once when the game ends.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done]);

  // "Write the showdown": local games and rooms make the same call with the finished teams.
  const writeShowdown = useCallback(() => {
    const { teams } = buildTeams(setup, ctl.state);
    return fetchShowdown(API_URL, token ?? null, setup.format, { title: setup.mission.title, blurb: setup.mission.blurb, weights: setup.mission.weights, custom: setup.mission.id === "custom" || setup.loadout?.id === "custom" }, teams, identityHeaders(), (reason) => showLimit({ reason, kind: "prompt" }));
  }, [setup, ctl.state, token]);

  useEffect(() => {
    if (!verdict || serverVerdict !== undefined || storyAsked !== "no") return;
    let live = true;
    setStoryAsked("waiting");
    const { teams } = buildTeams(setup, ctl.state);
    fetchStory(API_URL, token ?? null, { title: setup.mission.title, blurb: setup.mission.blurb }, teams, verdict, setup.pool).then((s) => {
      if (!live) return;
      setStory(s);
      setStoryAsked("done");
    });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [verdict]);

  // Rooms: show "Writing the play-by-play…" for a while after the verdict, then stop waiting.
  const [storyWait, setStoryWait] = useState(true);
  useEffect(() => {
    if (serverVerdict === undefined || !serverVerdict) return;
    setStoryWait(true);
    const id = setTimeout(() => setStoryWait(false), 30_000);
    return () => clearTimeout(id);
  }, [serverVerdict]);

  const verdictWinner = (serverVerdict ?? verdict)?.winner;
  useEffect(() => {
    if (!verdictWinner) return;
    play(ctl.controls(verdictWinner) ? "win" : "lose");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [verdictWinner]);

  if (done && setup.format === "imposter") return <ImposterResults setup={setup} ctl={ctl} onAgain={onNew} onRematch={onRematch} />;
  if (done && setup.format === "vote") return <VoteResults setup={setup} ctl={ctl} onAgain={onNew} onRematch={onRematch} />;
  if (done && setup.format === "insync") return <InSyncResults ctl={ctl} onAgain={onNew} onRematch={onRematch} />;
  if (done && setup.format === "partytrivia") return <PartyTriviaResults setup={setup} ctl={ctl} onAgain={onNew} onRematch={onRematch} />;
  if (done && setup.format === "mafia") return <MafiaResults ctl={ctl} onAgain={onNew} onRematch={onRematch} />;
  if (done && (setup.format === "vowelplay" || setup.format === "vowelparty")) return <VowelPlayResults setup={setup} ctl={ctl} onAgain={onNew} onRematch={onRematch} />;
  if (done && setup.format === "pecking") return <PeckingResults setup={setup} ctl={ctl} onAgain={onNew} onRematch={onRematch} />;
  if (done && setup.format === "sayless") return <SayLessResults setup={setup} ctl={ctl} onAgain={onNew} onRematch={onRematch} />;
  if (done && setup.format === "dodge") return <DodgeResults setup={setup} ctl={ctl} onAgain={onNew} onRematch={onRematch} />;
  if (done && setup.format === "toprung") return <TopRungRoomResults setup={setup} ctl={ctl} onAgain={onNew} onRematch={onRematch} />;
  if (done && setup.format === "degrees") return <DegreesResults ctl={ctl} onAgain={onNew} onRematch={onRematch} />;
  if (done && setup.format === "turncoat") return <TurncoatResults ctl={ctl} onAgain={onNew} onRematch={onRematch} />;
  if (done && setup.format === "tallorder") return <TallOrderResults ctl={ctl} onAgain={onNew} onRematch={onRematch} />;
  if (done && setup.format === "punchline") return <PunchLineResults ctl={ctl} onAgain={onNew} onRematch={onRematch} />;
  if (done && setup.format === "bluff") return <StatBluffResults ctl={ctl} onAgain={onNew} onRematch={onRematch} />;
  if (done && setup.format === "mindlink") return <MindLinkResults setup={setup} ctl={ctl} onAgain={onNew} onRematch={onRematch} />;
  if (done && npatIsQuestion(setup)) return <NpatQuestionResults setup={setup} ctl={ctl} onAgain={onNew} onRematch={onRematch} />;
  if (done && npatIsDig(setup)) return <NpatDigResults setup={setup} ctl={ctl} onAgain={onNew} onRematch={onRematch} />;
  if (done && setup.format === "npat") return <NpatResults setup={setup} ctl={ctl} onAgain={onNew} onRematch={onRematch} />;
  if (done && finished && trivia) return <TriviaResults setup={setup} ctl={ctl} onAgain={onNew ?? noop} onRematch={onRematch} />;

  if (done && finished) {
    const v = serverVerdict ?? verdict;
    const shownStory = serverVerdict !== undefined ? serverStory ?? null : story;
    // Each team's picks for the line-up above the story, with pictures where the pool has them.
    const rosters = buildTeams(setup, ctl.state).teams.map((t) => ({ player: t.player, picks: t.items.map((i) => ({ name: i.name, q: ctl.pool.find((p) => p.name === i.name)?.q })) }));
    // In a room the story may still be on its way: wait up to about 30 s after the verdict before giving up on it.
    const storyLoading = serverVerdict !== undefined ? !!serverVerdict && !shownStory && storyWait : storyAsked === "waiting";
    // Drafts run past a reel's length, so one person on their own phone films the team card on the results instead.
    const filmer = setup.players.filter((p) => ctl.controls(p));
    const mine = v && !ctl.online && filmer.length === 1 && DRAFT_CARD_FORMATS.has(setup.format) ? v.teams.find((t) => t.player === filmer[0]) : undefined;
    const ranked = v ? [...v.teams].sort((a, b) => b.score - a.score) : [];
    const card = mine && v ? {
      me: mine.player,
      picks: rosters.find((r) => r.player === mine.player)?.picks ?? [],
      result: { score: mine.score, place: ranked.findIndex((t) => t.player === mine.player) + 1, of: ranked.length, winner: v.winner, line: mine.roast },
    } : null;
    const lines = v ? [`TopPic · ${setup.mission.title}`, ...[...v.teams].sort((a, b) => b.score - a.score).map((t, i) => `${i + 1}. ${t.player} — ${Math.round(t.score)}`), ...(shownStory ? [`🎬 ${shownStory.title}`, shownStory.why] : []), "Play at toppic.io"].join("\n") : undefined;
    const extra = finished.extra && (
      <div className="rounded-2xl border border-white/10 bg-card/70 p-5">
        <h3 className="mb-3 text-xl">{finished.extra.title}</h3>
        <ol className="grid gap-2 sm:grid-cols-2">{finished.extra.names.map((n, i) => <li key={i} className="rounded-lg bg-white/5 px-3 py-2 text-sm"><span className="mr-2 text-secondary">#{i + 1}</span>{n}</li>)}</ol>
      </div>
    );
    return (
      <PageShell width="md">
        <h1 className="text-3xl md:text-4xl">{setup.mission.title}</h1>
        {card && <div className="mt-3 flex justify-center"><FilmDraftCard title={setup.mission.title} me={card.me} picks={card.picks} result={card.result} /></div>}
        <VerdictView format={setup.format} verdict={v ?? null} loading={!v} extra={extra} shareText={lines} onAgain={onNew ?? noop} onRematch={onRematch} story={shownStory} storyLoading={storyLoading} rosters={rosters} onShowdown={writeShowdown} />
      </PageShell>
    );
  }

  switch (setup.format) {
    case "auction":
      return <AuctionView setup={setup} ctl={ctl} />;
    case "loadout":
      return <LoadoutView setup={setup} ctl={ctl} />;
    case "position":
      return <PositionView setup={setup} ctl={ctl} />;
    case "blind":
      return <BlindView setup={setup} ctl={ctl} />;
    case "keep":
      return <KeepView setup={setup} ctl={ctl} />;
    case "feud":
      return <FeudView setup={setup} ctl={ctl} />;
    case "jeopardy":
      return <JeopardyView setup={setup} ctl={ctl} />;
    case "imposter":
      return <ImposterView setup={setup} ctl={ctl} />;
    case "vote":
      return <VoteView setup={setup} ctl={ctl} />;
    case "insync":
      return <InSyncView setup={setup} ctl={ctl} />;
    case "partytrivia":
      return <PartyTriviaView setup={setup} ctl={ctl} />;
    case "mafia":
      return <MafiaView ctl={ctl} />;
    case "vowelplay":
    case "vowelparty":
      return <VowelPlayView setup={setup} ctl={ctl} />;
    case "pecking":
      return <PeckingView setup={setup} ctl={ctl} />;
    case "sayless":
      return <SayLessView setup={setup} ctl={ctl} />;
    case "dodge":
      return <DodgeView setup={setup} ctl={ctl} />;
    case "toprung":
      return <TopRungRoomView setup={setup} ctl={ctl} />;
    case "degrees":
      return <DegreesView ctl={ctl} />;
    case "turncoat":
      return <TurncoatView ctl={ctl} />;
    case "tallorder":
      return <TallOrderView ctl={ctl} />;
    case "punchline":
      return <PunchLineView ctl={ctl} />;
    case "bluff":
      return <StatBluffView ctl={ctl} />;
    case "mindlink":
      return <MindLinkView setup={setup} ctl={ctl} />;
    case "npat":
      return npatIsQuestion(setup) ? <NpatQuestionView setup={setup} ctl={ctl} /> : npatIsDig(setup) ? <NpatDigView setup={setup} ctl={ctl} /> : <NpatView setup={setup} ctl={ctl} />;
    default:
      return <SnakeView setup={setup} ctl={ctl} />;
  }
}

function LocalGame({ setup }: { setup: GameSetup }) {
  const router = useRouter();
  const ctl = useLocalGame(setup);
  const community = slugOfPool(setup.pool);
  const rematch = useCallback(() => {
    clearRun(setup.id);
    saveSetup({ ...setup, id: `g${Date.now()}`, seed: newSeed() });
    window.location.assign(`/play/${setup.format}/game`);
  }, [setup]);
  return (
    <>
      <GameBody setup={setup} ctl={ctl} onNew={() => router.push(community ? `/community/${community}` : setup.pool === "loadout" ? "/" : `/category/${setup.pool}`)} onRematch={rematch} />
      {community && isDone(setup, ctl.state) && <KeepPlaying setup={setup} />}
      {setup.format === "jeopardy" && <SummitFilmHost s={ctl.state as JeopardyState} ais={setup.aiPlayers} onChoose={(cell, by) => ctl.dispatch({ type: "choose", by, cell })} onAnswer={(choice, by) => ctl.dispatch({ type: "answer", by, choice })} />}
      {setup.format === "feud" && <HotAirFilmHost s={ctl.state as FeudState} pool={setup.pool} ais={setup.aiPlayers} onAnswer={(choice, by) => ctl.dispatch({ type: "answer", by, choice })} />}
      {setup.format === "position" && <PositionFilmHost s={ctl.state as PositionState} ais={setup.aiPlayers} byId={ctl.byId}
        onAssign={(roleId, itemId, by) => ctl.dispatch({ type: "assign", by, roleId, itemId })} onLock={(by) => ctl.dispatch({ type: "lock", by })} onRoll={(slotId, by) => ctl.dispatch({ type: "rollFor", by, slotId })} />}
      {setup.format === "keep" && <KeepFilmHost s={ctl.state as KeepState} ais={setup.aiPlayers} byId={ctl.byId} onDecide={(keep, by) => ctl.dispatch({ type: "answer", by, choice: keep ? "keep" : "delete" })} />}
      {setup.format === "loadout" && <LoadoutFilmHost s={ctl.state as LoadoutState} ais={setup.aiPlayers} mystery={setup.mystery}
        onBuy={(slotId, itemId, by) => ctl.dispatch({ type: "buy", by, slotId, itemId })} onRoll={(slotId, by) => ctl.dispatch({ type: "rollFor", by, slotId })} />}
      {setup.format === "blind" && <BlindFilmHost s={ctl.state as BlindState} byId={ctl.byId} onPlace={(rank) => ctl.dispatch({ type: "place", by: (ctl.state as BlindState).players[0]!, rank })} />}
    </>
  );
}

export default function GameScreen() {
  const router = useRouter();
  const { format } = useParams<{ format: string }>();
  const [setup, setSetup] = useState<GameSetup | null | undefined>(undefined);

  useEffect(() => {
    const s = loadSetup();
    if (!s || s.format !== format) return setSetup(null);
    if (!needsTriviaBank(s)) return setSetup(s);
    let live = true;
    loadTriviaBank().then(() => { if (live) setSetup(s); }, () => { if (live) setSetup(null); });
    return () => { live = false; };
  }, [format]);
  useEffect(() => {
    if (setup === null) router.replace(`/play/${format}`);
  }, [setup, router, format]);

  if (!setup) return null;
  return <LocalGame setup={setup} />;
}
