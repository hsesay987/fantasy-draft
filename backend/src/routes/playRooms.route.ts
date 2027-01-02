import { loadChain } from "../shared/topicDraft/chain/topics";
import { getFeud, getJeopardy, isTriviaPool } from "../services/trivia.service";
import { moderate, userText } from "../lib/moderation";
import { Router } from "express";
import { newSeed, shuffle } from "../shared/topicDraft/rng";
import { poolsOf } from "../shared/play/types";
import { normalizeClue } from "../shared/topicDraft/party/clueText";
import { cleanAnswer, MAX_ANSWER } from "../shared/topicDraft/formats/punchline";
import { cleanGuess, MAX_GUESS } from "../shared/topicDraft/formats/tallorder";
import { cleanLie, MAX_LIE } from "../shared/topicDraft/formats/bluff";
import { BANK_CATEGORIES } from "../shared/topicDraft/formats/toprung";
import { PRIVATE_FORMATS, sanitizeSetup, act, backToLobby, createRoom, getRoom, isHost, joinRoom, leaveRoom, needsQuiz, seatFor, seenIn, seenSeat, setGame, setScreen, setStatLink, snapshot, startRoom, startTournament, endTournament, hostToken, kickSeat, handHost, endGame, publicRooms, seatInfo, setListing, shouldAutoStart, roomHostInfo, type Joiner } from "../services/playRooms";
import crypto from "crypto";
import * as Match from "../services/matchmaking";
import prisma from "../lib/prisma";
import type { Request } from "express";

import { rateLimit } from "../lib/rateLimit";
import { customSlugOf, isCustomDeckPool, loadCustomDeck } from "../services/customDeck";
import { captureError } from "../lib/monitoring";
import type { SetupCustom } from "../shared/topicDraft/custom";
import type { AuthedRequest } from "../middleware/auth";
import { limitsFor, proOnlySetup, type Tier } from "../shared/topicDraft/plans";
import { capMessage, consume, subjectOf } from "../services/usage.service";
import { prismaUsageStore, tierForUser } from "../services/usage.store";
import type { TriviaCategory } from "../shared/topicDraft/trivia/types";

/**
 * Load the community deck a setup names, if it names one. A deck that can't be played comes back as an error.
 * `owner` is the signed-in host: their own unpublished deck plays too, once its words pass the same check publishing runs.
 */
async function customFor(setup: unknown, owner?: string): Promise<{ custom?: SetupCustom } | { error: string }> {
  const s = sanitizeSetup(setup);
  if (!s || !isCustomDeckPool(s.format, s.pool)) return {};
  // The store loads Prisma, so it is only imported when a community deck is asked for.
  const { prismaCustomStore } = await import("../services/customGames.store");
  const r = await loadCustomDeck(prismaCustomStore, s.format, s.pool, owner);
  if (r.ok === false) return { error: r.error };
  if (r.text) {
    const mod = await moderate(r.text);
    if (!mod.ok) return { error: mod.reason ?? "That deck has words we can't allow." };
  }
  return { custom: r.custom };
}

/** Count a play on a community deck once per game started; a failed count never stops the game. */
function countPlay(pool: string | undefined) {
  const slug = pool ? customSlugOf(pool) : null;
  if (!slug) return;
  import("../services/customGames.store")
    .then(async ({ prismaCustomStore: store }) => { const g = await store.bySlug(slug); if (g) await store.addPlay(g.id); })
    .catch((e) => captureError(e, { where: "custom_room_play" }));
}

const router = Router();

/**
 * Who is taking a seat. Signed-in players with a username sit under it, linked to their account (banned accounts are
 * already signed out by the auth check). Everyone also carries a hashed network address, so a kicked guest stays out.
 */
/** A name lookup that gives up after a moment, so a slow or missing database never holds up a room. */
const LOOKUP_MS = 1500;
const quick = <T,>(p: Promise<T>): Promise<T | null> =>
  Promise.race([p.catch(() => null), new Promise<null>((res) => setTimeout(() => res(null), LOOKUP_MS).unref?.())]);

async function joinerOf(req: Request): Promise<Joiner> {
  const addr = crypto.createHash("sha256").update(`room:${req.ip ?? ""}`).digest("hex").slice(0, 24);
  const userId = (req as AuthedRequest).userId;
  if (!userId) return { addr };
  const u = await quick(prisma.user.findUnique({ where: { id: userId }, select: { username: true } }));
  return u?.username ? { userId, username: u.username, addr } : { addr };
}

/** A guest can't sit under a name someone registered, so nobody in a room with strangers passes as another player. */
async function takenByAccount(name: unknown, who: Joiner) {
  if (who.userId) return false;
  const key = String(name ?? "").trim().toLowerCase();
  if (!key) return false;
  return !!(await quick(prisma.user.findUnique({ where: { usernameKey: key }, select: { id: true } })));
}

/** Start the game the host set up: the Start button, and rooms that start themselves when they fill. */
async function begin(room: NonNullable<ReturnType<typeof getRoom>>, token: unknown) {
  const quiz = needsQuiz(room) && isHost(room, token) ? await quizFor(room.setup, seenIn(room), undefined, room.deckOwner) : undefined;
  if (room.setup?.format === "degrees") await Promise.all((room.setup.pools?.length ? room.setup.pools : [room.setup.pool]).map((t) => loadChain(t).catch(() => {}))); // startRoom says so if one failed
  const r = startRoom(room, token, quiz);
  if (!("error" in r) && room.setup?.custom && !room.setup.custom.unpublished) countPlay(room.setup.pool);
  return r;
}
const autoStart = (room: NonNullable<ReturnType<typeof getRoom>>) => {
  if (shouldAutoStart(room)) begin(room, hostToken(room)).catch((e) => captureError(e, { where: "room_autostart" }));
};
// Joins per IP: a whole party on one Wi-Fi shares an IP, so this is high; it stops name floods, not friends.
const joins = rateLimit({ max: 60 });

// Light per-IP rate limit on room creation.
const created = new Map<string, number[]>();
const limited = (ip: string) => {
  const now = Date.now();
  const recent = (created.get(ip) ?? []).filter((t) => now - t < 60_000);
  if (recent.length >= 10) return true;
  recent.push(now);
  created.set(ip, recent);
  return false;
};

const partyQuestions = (setup: any) => [10, 15, 20].reduce((a, b) => (Math.abs(b - Number(setup?.opts?.teamSize)) < Math.abs(a - Number(setup?.opts?.teamSize)) ? b : a));

/** Splits `total` as evenly as it can over `n` pools, the first ones getting the extra: 5 over 2 is 3 and 2. */
const split = (total: number, n: number) => Array.from({ length: n }, (_, i) => Math.floor(total / n) + (i < total % n ? 1 : 0));

/** Jeopardy, Feud, party trivia and Top Rung rooms get their questions from the server's trivia bank so every seat sees the same board. */
export async function quizFor(setup: any, seen: string[] = [], seed: number = newSeed(), owner?: string) {
  const fmt = setup?.format, pool = setup?.pool;
  // A community Summit board: its own categories, loaded again for each game so a rematch has them too.
  if ((fmt === "partytrivia" || fmt === "toprung") && isCustomDeckPool(fmt, pool)) {
    const { prismaCustomStore } = await import("../services/customGames.store");
    const r = await loadCustomDeck(prismaCustomStore, fmt, pool, owner).catch(() => null);
    const cats: TriviaCategory[] | undefined = r && r.ok ? r.quiz?.categories : undefined;
    return cats ? { categories: shuffle(cats, seed)[0] } : undefined;
  }
  if ((fmt !== "jeopardy" && fmt !== "feud" && fmt !== "partytrivia" && fmt !== "toprung") || !isTriviaPool(pool)) return undefined;
  try {
    const mine = Array.isArray(setup?.opts?.avoid) ? setup.opts.avoid.filter((x: unknown) => typeof x === "string") : [];
    const avoid = [...seen, ...mine].slice(-400);
    // Party trivia takes four questions per category, plus one spare category, for 10, 15 or 20 questions.
    // Top Rung takes a fixed bank its ladder deals twelve rungs and their spares from; several topics share it the same way.
    if (fmt === "partytrivia" || fmt === "toprung") {
      const want = fmt === "toprung" ? BANK_CATEGORIES : Math.ceil(partyQuestions(setup) / 4) + 1;
      const pools = poolsOf(setup).filter((p) => isTriviaPool(p));
      if (pools.length <= 1) return { categories: await getJeopardy(pool, avoid, undefined, undefined, undefined, want) };
      // Several topics: each gives its share, then a topic that failed is made up from the ones that did not.
      const shares = split(want, pools.length);
      const got = await Promise.allSettled(pools.map((p, i) => getJeopardy(p, avoid, undefined, undefined, undefined, shares[i]!)));
      const cats = got.flatMap((g) => (g.status === "fulfilled" ? g.value : [])).filter((c, i, all) => all.findIndex((x) => x.name === c.name) === i);
      const alive = pools.filter((_, i) => got[i]!.status === "fulfilled");
      if (!alive.length) return undefined;
      for (let i = 0; cats.length < want && i < alive.length * 2; i++) {
        const more = await getJeopardy(alive[i % alive.length]!, [...avoid, ...cats.map((c) => `cat:${c.name}`)], undefined, undefined, undefined, want - cats.length).catch(() => []);
        cats.push(...more.filter((c) => !cats.some((x) => x.name === c.name)));
      }
      return { categories: shuffle(cats.slice(0, want), seed)[0] };
    }
    return fmt === "jeopardy" ? { categories: await getJeopardy(pool, avoid) } : { surveys: await getFeud(pool, 5, avoid) };
  } catch {
    return undefined; // falls back to the bundled questions
  }
}

/** The setup the way the server will store it (so `pool` is `pools[0]`), or undefined when it is not valid. */
const cleanSetup = (raw: any) => {
  const clean = raw ? sanitizeSetup(raw) ?? undefined : undefined;
  if (!clean) return undefined;
  // Non-party setups are stored without `opts.avoid`, but the client's seen questions must still steer the question bank.
  const avoid = (Array.isArray(raw.opts?.avoid) ? raw.opts.avoid : []).slice(0, 200).map((x: unknown) => String(x ?? "").replace(/[\u0000-\u001f\u007f<>]/g, " ").trim().slice(0, 40));
  return { ...clean, opts: { ...clean.opts, avoid } };
};

/** A setup only a Pro host may run, as a 402 reason, or null. Rooms made before this was known count as Pro (never locked mid-party). */
const proBlock = (setup: unknown, tier: string | undefined) => (tier && !limitsFor(tier as Tier).partyControls ? proOnlySetup(sanitizeSetup(setup) as any) : null);


// Create a room, with a game already picked (`setup`) or empty for the host to pick one in the lobby.
// Anyone can host a room, private (shared by code) or public (on Find a room); Pro unlocks every setting.
router.post("/", async (req: AuthedRequest, res) => {
  if (limited(req.ip ?? "anon")) return res.status(429).json({ error: "Slow down — try again in a minute" });
  const tier: "guest" | "free" | "pro" = await tierForUser(req.userId).catch(() => (req.userId ? "free" : "guest"));
  const block = proBlock(req.body?.setup, tier);
  if (block) return res.status(402).json({ error: block, pro: true });
  const mod = await moderate([...(req.body?.setup ? userText(req.body.setup) : []), req.body?.name]);
  if (!mod.ok) return res.status(400).json({ error: mod.reason });
  const quiz = await quizFor(cleanSetup(req.body?.setup), [], undefined, req.userId);
  const deck = await customFor(req.body?.setup, req.userId);
  if ("error" in deck) return res.status(400).json({ error: deck.error });
  const who = await joinerOf(req);
  if (await takenByAccount(req.body?.name, who)) return res.status(400).json({ error: "That's another player's username. Sign in, or pick another name." });
  const r = createRoom(req.body?.setup ?? null, req.body?.name, quiz, deck.custom, who, { isPublic: !!req.body?.public, subject: subjectOf(req.userId, req.headers["x-guest-id"], req.ip), tier });
  if ("error" in r) return res.status(400).json({ error: r.error });
  if (deck.custom?.unpublished) r.room.deckOwner = req.userId;
  res.json({ code: r.room.code, token: r.seat.token, snapshot: snapshot(r.room, r.seat.token) });
});

router.post("/:code/join", joins, async (req, res) => {
  const who = await joinerOf(req);
  if (await takenByAccount(req.body?.name, who)) return res.status(400).json({ error: "That's another player's username. Sign in, or pick another name." });
  const r = joinRoom(req.params.code, req.body?.name, who);
  if ("error" in r) return res.status(r.error === "Room not found" ? 404 : 400).json({ error: r.error });
  autoStart(r.room);
  res.json({ code: r.room.code, token: r.seat.token, snapshot: snapshot(r.room, r.seat.token) });
});

// Online matchmaking: wait for strangers who want the same game; the server opens a room with them and starts it.
const matches = rateLimit({ max: 30 });
router.post("/match", matches, async (req, res) => {
  const raw = req.body?.setup;
  const clean = raw ? sanitizeSetup(raw) : null;
  if (!clean) return res.status(400).json({ error: "Pick a game first." });
  const friendsOnly = PRIVATE_FORMATS[clean.format];
  if (friendsOnly) return res.status(400).json({ error: friendsOnly });
  const who = await joinerOf(req);
  const name = (who.username ?? String(req.body?.name ?? "")).trim().slice(0, 20);
  if (!name) return res.status(400).json({ error: "Type a name to play as." });
  const mod = await moderate([...userText(raw), name]);
  if (!mod.ok) return res.status(400).json({ error: mod.reason });
  if (await takenByAccount(name, who)) return res.status(400).json({ error: "That's another player's username. Sign in, or pick another name." });
  const deck = await customFor(raw);
  if ("error" in deck) return res.status(400).json({ error: deck.error });
  const t = Match.enqueue(clean, raw, name, who, Date.now());
  await tryMatch(t.key);
  res.json({ ticket: t.id, ...Match.poll(t.id, Date.now()) });
});
router.get("/match/:id", async (req, res) => {
  const r = Match.poll(req.params.id, Date.now());
  if (r.status === "waiting") {
    const t = Match._queue.get(req.params.id);
    if (t) await tryMatch(t.key);
    return res.json(Match.poll(req.params.id, Date.now()));
  }
  res.json(r);
});
router.post("/match/:id/cancel", (req, res) => {
  Match.cancel(req.params.id);
  res.json({ ok: true });
});

/** When enough players wait for a game, open an unlisted room with them, seat everyone and start it. */
async function tryMatch(key: string) {
  const group = Match.takeGroup(key, Date.now());
  if (!group) return;
  try {
    const first = group[0]!;
    const quiz = await quizFor(cleanSetup(first.raw));
    const deck = await customFor(first.raw);
    const made = createRoom(first.raw, first.name, quiz, "error" in deck ? undefined : deck.custom, first.who);
    if ("error" in made) {
      captureError(new Error(made.error), { where: "match_create" });
      for (const t of group) Match._queue.delete(t.id); // the clients see "gone" and can search again
      return;
    }
    made.room.matched = true;
    const tokens: (string | undefined)[] = [made.seat.token];
    for (const t of group.slice(1)) {
      let seat: string | undefined;
      // Two guests may pick the same name: the later one gets a number.
      for (let n = 1; n <= 5 && !seat; n++) {
        const r = joinRoom(made.room.code, n === 1 ? t.name : `${t.name.slice(0, 17)} ${n}`, t.who);
        if (!("error" in r)) seat = r.seat.token;
      }
      tokens.push(seat);
    }
    await begin(made.room, made.seat.token).catch((e) => captureError(e, { where: "match_start" }));
    Match.settle(group, made.room.code, tokens);
  } catch (e) {
    captureError(e, { where: "match" });
    Match.settle(group, null, []);
  }
}

/** Find a room: public rooms anyone can see. 18+ rooms only with `mature=1`. */
router.get("/public", rateLimit({ max: 120 }), (req, res) => res.json({ rooms: publicRooms({ mature: req.query.mature === "1" }) }));

// The host's room settings: public or unlisted, name, size, lock, auto-start.
router.post("/:code/listing", async (req, res) => {
  const room = getRoom(req.params.code);
  if (!room) return res.status(404).json({ error: "Room not found" });
  const b = req.body ?? {};
  if (b.title !== undefined) {
    const mod = await moderate([b.title]);
    if (!mod.ok) return res.status(400).json({ error: mod.reason });
  }
  const r = setListing(room, b.token, { public: b.public === undefined ? undefined : !!b.public, title: b.title, size: b.size, locked: b.locked === undefined ? undefined : !!b.locked, autoStart: b.autoStart === undefined ? undefined : !!b.autoStart });
  if ("error" in r) return res.status(400).json({ error: r.error });
  autoStart(room);
  res.json(snapshot(room, b.token));
});

router.post("/:code/kick", (req, res) => {
  const room = getRoom(req.params.code);
  if (!room) return res.status(404).json({ error: "Room not found" });
  const r = kickSeat(room, req.body?.token, req.body?.name);
  if ("error" in r) return res.status(400).json({ error: r.error });
  res.json(snapshot(room, req.body?.token));
});

// The host hands the crown to another player.
router.post("/:code/host", (req, res) => {
  const room = getRoom(req.params.code);
  if (!room) return res.status(404).json({ error: "Room not found" });
  const r = handHost(room, req.body?.token, req.body?.name);
  if ("error" in r) return res.status(400).json({ error: r.error });
  res.json(snapshot(room, req.body?.token));
});

// The host stops the game early, with no result, and everyone goes back to the room.
router.post("/:code/end", (req, res) => {
  const room = getRoom(req.params.code);
  if (!room) return res.status(404).json({ error: "Room not found" });
  const r = endGame(room, req.body?.token);
  if ("error" in r) return res.status(400).json({ error: r.error });
  res.json(snapshot(room, req.body?.token));
});

// A player reports another player, or the room's name. Needs a seat in the room, so outsiders can't flood reports.
const reports = rateLimit({ max: 10 });
router.post("/:code/report", reports, async (req, res) => {
  const room = getRoom(req.params.code);
  if (!room) return res.status(404).json({ error: "Room not found" });
  const me = seatFor(room, req.body?.token);
  if (!me) return res.status(403).json({ error: "Not in this room" });
  const reason = String(req.body?.reason ?? "").trim().slice(0, 300);
  if (!reason) return res.status(400).json({ error: "Say what happened." });
  const target = req.body?.target ? seatInfo(room, String(req.body.target)) : null;
  if (req.body?.target && !target) return res.status(400).json({ error: "That player isn't in the room." });
  try {
    await prisma.roomReport.create({ data: {
      roomCode: room.code, roomTitle: room.listing?.title ?? null, targetName: target?.name ?? null, targetUserId: target?.userId ?? null,
      reporterName: me.name, reporterUserId: me.userId ?? null, reason,
    } });
    res.json({ ok: true });
  } catch (e) {
    captureError(e, { where: "room_report" });
    res.status(500).json({ error: "Couldn't send the report. Try again." });
  }
});

router.get("/:code", (req, res) => {
  const room = getRoom(req.params.code);
  if (!room) return res.status(404).json({ error: "Room not found" });
  seenSeat(room, req.query.token);
  res.json(snapshot(room, req.query.token));
});

// The host picks the next game for the room.
router.post("/:code/game", async (req, res) => {
  const room = getRoom(req.params.code);
  if (!room) return res.status(404).json({ error: "Room not found" });
  if (!seatFor(room, req.body?.token)) return res.status(403).json({ error: "Not in this room" });
  const block = proBlock(req.body?.setup, roomHostInfo(room.code)?.tier);
  if (block) return res.status(402).json({ error: block, pro: true });
  const mod = await moderate(userText(req.body?.setup));
  if (!mod.ok) return res.status(400).json({ error: mod.reason });
  // Only the host's own account unlocks their unpublished deck.
  const owner = isHost(room, req.body?.token) ? (req as AuthedRequest).userId : undefined;
  const quiz = await quizFor(cleanSetup(req.body?.setup), seenIn(room), undefined, owner);
  const deck = await customFor(req.body?.setup, owner);
  if ("error" in deck) return res.status(400).json({ error: deck.error });
  const r = setGame(room, req.body?.token, req.body?.setup, quiz, deck.custom);
  if ("error" in r) return res.status(400).json({ error: r.error });
  room.deckOwner = deck.custom?.unpublished ? owner : undefined;
  res.json(snapshot(room, req.body?.token));
});

// After a game, the host brings everyone back to the lobby.
router.post("/:code/lobby", (req, res) => {
  const room = getRoom(req.params.code);
  if (!room) return res.status(404).json({ error: "Room not found" });
  const r = backToLobby(room, req.body?.token);
  if ("error" in r) return res.status(400).json({ error: r.error });
  res.json(snapshot(room, req.body?.token));
});

// The host points the group at an NBA, NFL or Cartoon stat draft room.
router.post("/:code/stat-link", (req, res) => {
  const room = getRoom(req.params.code);
  if (!room) return res.status(404).json({ error: "Room not found" });
  const r = setStatLink(room, req.body?.token, req.body?.link ?? null);
  if ("error" in r) return res.status(400).json({ error: r.error });
  res.json(snapshot(room, req.body?.token));
});

// The host switches between playing and running the night from a screen.
router.post("/:code/screen", (req, res) => {
  const room = getRoom(req.params.code);
  if (!room) return res.status(404).json({ error: "Room not found" });
  const r = setScreen(room, req.body?.token, req.body?.on);
  if ("error" in r) return res.status(400).json({ error: r.error });
  res.json(snapshot(room, req.body?.token));
});

router.post("/:code/tournament", (req, res) => {
  const room = getRoom(req.params.code);
  if (!room) return res.status(404).json({ error: "Room not found" });
  const r = startTournament(room, req.body?.token, req.body?.plan, req.body?.cut);
  if ("error" in r) return res.status(400).json({ error: r.error });
  res.json(snapshot(room, req.body?.token));
});

router.post("/:code/tournament/end", (req, res) => {
  const room = getRoom(req.params.code);
  if (!room) return res.status(404).json({ error: "Room not found" });
  const r = endTournament(room, req.body?.token);
  if ("error" in r) return res.status(400).json({ error: r.error });
  res.json(snapshot(room, req.body?.token));
});

router.post("/:code/start", async (req, res) => {
  const room = getRoom(req.params.code);
  if (!room) return res.status(404).json({ error: "Room not found" });
  // Each game the room starts counts once against the creator's daily cap; a counting failure never stops the party.
  const info = roomHostInfo(room.code);
  if (info?.subject && info.tier && isHost(room, req.body?.token) && room.status !== "playing") {
    const v = await consume(prismaUsageStore, info.subject, info.tier, "game").catch(() => null);
    if (v && !v.ok) return res.status(402).json({ error: capMessage(v), pro: true });
  }
  const r = await begin(room, req.body?.token);
  if ("error" in r) return res.status(400).json({ error: r.error });
  res.json(snapshot(room, req.body?.token));
});

router.post("/:code/action", async (req, res) => {
  const room = getRoom(req.params.code);
  if (!room) return res.status(404).json({ error: "Room not found" });
  if (!seatFor(room, req.body?.token)) return res.status(403).json({ error: "Not in this room" });
  // Clues are free text that everyone sees: check exactly what the engine would store.
  if (req.body?.action?.type === "clue") {
    const text = req.body.action.text;
    if (typeof text !== "string") return res.status(400).json({ ok: false, error: "Invalid clue" });
    const mod = await moderate([normalizeClue(text)]);
    if (!mod.ok) return res.status(400).json({ ok: false, error: mod.reason });
  }
  // Imposter question answers are read out to everyone the same way.
  if (req.body?.action?.type === "answer" && room.setup?.format === "imposter") {
    const text = req.body.action.text;
    if (typeof text !== "string" || text.length > 60) return res.status(400).json({ ok: false, error: "Invalid answer" });
    const mod = await moderate([normalizeClue(text)]);
    if (!mod.ok) return res.status(400).json({ ok: false, error: mod.reason });
  }
  // Tall Order answers are shown to the whole room at the reveal.
  if (req.body?.action?.type === "guess" && room.setup?.format === "tallorder") {
    const text = req.body.action.text;
    if (typeof text !== "string" || text.length > MAX_GUESS * 2) return res.status(400).json({ ok: false, error: "That answer is too long" });
    const mod = await moderate([cleanGuess(text)]);
    if (!mod.ok) return res.status(400).json({ ok: false, error: mod.reason });
  }
  // Punch Line answers are shown to the whole room.
  if (req.body?.action?.type === "answer" && room.setup?.format === "punchline") {
    const text = req.body.action.text;
    if (typeof text !== "string" || text.length > MAX_ANSWER * 2) return res.status(400).json({ ok: false, error: "That answer is too long" });
    const mod = await moderate([cleanAnswer(text)]);
    if (!mod.ok) return res.status(400).json({ ok: false, error: mod.reason });
  }
  // Stat Bluff lies are shown to the whole room too.
  if (req.body?.action?.type === "answer" && room.setup?.format === "bluff") {
    const text = req.body.action.text;
    if (typeof text !== "string" || text.length > MAX_LIE * 2) return res.status(400).json({ ok: false, error: "That lie is too long" });
    const mod = await moderate([cleanLie(text)]);
    if (!mod.ok) return res.status(400).json({ ok: false, error: mod.reason });
  }
  const r = act(room, req.body?.token, req.body?.action);
  res.status(r.ok ? 200 : 409).json({ ...r, snapshot: snapshot(room, req.body?.token) });
});

router.post("/:code/leave", (req, res) => {
  const room = getRoom(req.params.code);
  if (room) leaveRoom(room, req.body?.token);
  res.json({ ok: true });
});

export default router;
