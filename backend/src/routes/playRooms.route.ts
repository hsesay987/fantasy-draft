import { getFeud, getJeopardy, isTriviaPool } from "../services/trivia.service";
import { moderate, userText } from "../lib/moderation";
import { Router } from "express";
import { newSeed, shuffle } from "../shared/topicDraft/rng";
import { poolsOf } from "../shared/play/types";
import { normalizeClue } from "../shared/topicDraft/party/clueText";
import { BANK_CATEGORIES } from "../shared/topicDraft/formats/toprung";
import { sanitizeSetup, act, backToLobby, createRoom, getRoom, listPublic, roomHostInfo, isHost, joinRoom, leaveRoom, needsQuiz, seatFor, seenIn, seenSeat, setGame, setScreen, setStatLink, snapshot, startRoom, startTournament, endTournament } from "../services/playRooms";

import { rateLimit } from "../lib/rateLimit";
import { customSlugOf, isCustomDeckPool, loadCustomDeck } from "../services/customDeck";
import { captureError } from "../lib/monitoring";
import type { SetupCustom } from "../shared/topicDraft/custom";
import type { AuthedRequest } from "../middleware/auth";
import { limitsFor, proOnlySetup, type Tier } from "../shared/topicDraft/plans";
import { capMessage, consume, subjectOf } from "../services/usage.service";
import { prismaUsageStore, tierForUser } from "../services/usage.store";
import type { TriviaCategory } from "../shared/topicDraft/trivia/types";

/** Load the community deck a setup names, if it names one. A deck that can't be played comes back as an error. */
async function customFor(setup: unknown): Promise<{ custom?: SetupCustom } | { error: string }> {
  const s = sanitizeSetup(setup);
  if (!s || !isCustomDeckPool(s.format, s.pool)) return {};
  // The store loads Prisma, so it is only imported when a community deck is asked for.
  const { prismaCustomStore } = await import("../services/customGames.store");
  const r = await loadCustomDeck(prismaCustomStore, s.format, s.pool);
  return "error" in r ? { error: r.error } : { custom: r.custom };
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
export async function quizFor(setup: any, seen: string[] = [], seed: number = newSeed()) {
  const fmt = setup?.format, pool = setup?.pool;
  // A community Summit board: its own categories, loaded again for each game so a rematch has them too.
  if ((fmt === "partytrivia" || fmt === "toprung") && isCustomDeckPool(fmt, pool)) {
    const { prismaCustomStore } = await import("../services/customGames.store");
    const r = await loadCustomDeck(prismaCustomStore, fmt, pool).catch(() => null);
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

// Public rooms waiting for players. Anyone can look; joining one needs an account.
router.get("/public", (_req, res) => res.json({ rooms: listPublic() }));

// Create a room, with a game already picked (`setup`) or empty for the host to pick one in the lobby.
// Anyone can host a private room (shared by code); listing it publicly needs an account, and Pro unlocks every setting.
router.post("/", async (req: AuthedRequest, res) => {
  if (limited(req.ip ?? "anon")) return res.status(429).json({ error: "Slow down — try again in a minute" });
  const tier: "guest" | "free" | "pro" = await tierForUser(req.userId).catch(() => (req.userId ? "free" : "guest"));
  if (req.body?.public && tier === "guest") return res.status(401).json({ error: "Sign in to list a public room" });
  const block = proBlock(req.body?.setup, tier);
  if (block) return res.status(402).json({ error: block, pro: true });
  const mod = await moderate([...(req.body?.setup ? userText(req.body.setup) : []), req.body?.name]);
  if (!mod.ok) return res.status(400).json({ error: mod.reason });
  const quiz = await quizFor(cleanSetup(req.body?.setup));
  const deck = await customFor(req.body?.setup);
  if ("error" in deck) return res.status(400).json({ error: deck.error });
  const r = createRoom(req.body?.setup ?? null, req.body?.name, quiz, deck.custom, { isPublic: !!req.body?.public, subject: subjectOf(req.userId, req.headers["x-guest-id"], req.ip), tier });
  if ("error" in r) return res.status(400).json({ error: r.error });
  res.json({ code: r.room.code, token: r.seat.token, snapshot: snapshot(r.room, r.seat.token) });
});

router.post("/:code/join", joins, (req: AuthedRequest, res) => {
  if (roomHostInfo(req.params.code)?.isPublic && !req.userId) return res.status(401).json({ error: "Sign in to join public rooms" });
  const r = joinRoom(req.params.code, req.body?.name);
  if ("error" in r) return res.status(r.error === "Room not found" ? 404 : 400).json({ error: r.error });
  res.json({ code: r.room.code, token: r.seat.token, snapshot: snapshot(r.room, r.seat.token) });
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
  const quiz = await quizFor(cleanSetup(req.body?.setup), seenIn(room));
  const deck = await customFor(req.body?.setup);
  if ("error" in deck) return res.status(400).json({ error: deck.error });
  const r = setGame(room, req.body?.token, req.body?.setup, quiz, deck.custom);
  if ("error" in r) return res.status(400).json({ error: r.error });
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
  const quiz = needsQuiz(room) && isHost(room, req.body?.token) ? await quizFor(room.setup, seenIn(room)) : undefined;
  const r = startRoom(room, req.body?.token, quiz);
  if ("error" in r) return res.status(400).json({ error: r.error });
  if (room.setup?.custom) countPlay(room.setup.pool);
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
  const r = act(room, req.body?.token, req.body?.action);
  res.status(r.ok ? 200 : 409).json({ ...r, snapshot: snapshot(room, req.body?.token) });
});

router.post("/:code/leave", (req, res) => {
  const room = getRoom(req.params.code);
  if (room) leaveRoom(room, req.body?.token);
  res.json({ ok: true });
});

export default router;
