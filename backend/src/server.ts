// backend/src/server.ts
import "dotenv/config";
import { Sentry, captureError, shutdownMonitoring, monitoringEnabled } from "./lib/monitoring";
import express from "express";
import cors from "cors";
import http from "http";

import { initSocket } from "./socket";
import draftRoutes from "./routes/draft.route";
import playerRoutes from "./routes/player.route";
import authRoutes from "./routes/auth.route";
import roomRoutes from "./routes/room.route";
import feedbackRoutes from "./routes/feedback.route";
import adminRoutes from "./routes/admin.route";
import billingRoutes from "./routes/billing.route";
import adRoutes from "./routes/ad.route";
import triviaRoutes from "./routes/trivia.route";
import costimationRoutes from "./routes/costimation.route";
import dailyRoutes, { setDailyNpatHistory } from "./routes/daily.route";
import npatRoutes, { setNpatRouteHistory } from "./routes/npat.route";
import usageRoutes from "./routes/usage.route";
import statsRoutes from "./routes/stats.route";
import profileRoutes from "./routes/profile.route";
import cartoonRoutes from "./routes/cartoon.route";
import toppicRoutes from "./routes/toppic.route";
import judgeRoutes from "./routes/judge.route";
import playRoomRoutes from "./routes/playRooms.route";
import customRoutes from "./routes/custom.route";
import friendRoutes from "./routes/friends.route";
import groupRoutes from "./routes/groups.route";
import rankingsRoutes from "./routes/rankings.route";
import { refresh as refreshStats } from "./services/statTuning.service";
import { prismaStatStore } from "./services/statTuning.store";
import { setBanned } from "./lib/bans";
import { endSessionsBefore, TOKEN_DAYS } from "./lib/sessions";
import { refresher } from "./lib/freshness";
import prisma from "./lib/prisma";
import { setRoomJudge, setNpatHistory, setNpatJudge, setResultSink, startTicker } from "./services/playRooms";
import { recordStat } from "./services/gameStats.service";
import { dodgeJudge } from "./services/dodgeJudge.service";
import { judge as npatJudge } from "./services/npatJudge.instance";
import { createNpatHistory, prismaNpatAnswerDb } from "./services/npatHistory.service";
import { setHistorySource } from "./shared/topicDraft/npat/source";
import { authOptional } from "./middleware/auth";
import { rateLimit } from "./lib/rateLimit";

const app = express();

// Behind the Fly proxy: trust one hop so req.ip is the real client, not the proxy (per-IP limits depend on it).
app.set("trust proxy", 1);

app.disable("x-powered-by");
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Strict-Transport-Security", "max-age=31536000");
  next();
});

const PORT = Number(process.env.PORT) || 4000;
const corsOrigin = process.env.CORS_ORIGIN || "https://toppic.io";

/* ✅ SINGLE CORS CONFIG */
app.use(
  cors({
    origin: corsOrigin.split(","),
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Guest-Id"],
  })
);

// The TopPic party state carries the whole prompt and card deck (about 120 KB), which is over Express's 100 KB default.
app.use(
  express.json({
    limit: "3mb",
    verify: (req: any, _res, buf) => {
      if (req.originalUrl === "/billing/webhook") {
        req.rawBody = buf;
      }
    },
  })
);

// Backstop for every route: 1200 requests a minute per IP. A party of 12 phones on one Wi-Fi polls about 360 a minute,
// so friends never meet it; a script hammering the API does. Routes add tighter limits of their own.
const backstop = rateLimit({ max: 1200 });
app.use((req, res, next) => (req.path === "/health" || req.path === "/billing/webhook" ? next() : backstop(req, res, next)));

app.get("/health", (_req, res) => {
  res.json({ ok: true, uptime: process.uptime() });
});

// Admin-approved stat changes (so every machine plays the same numbers) and banned accounts (checked from memory on
// every signed-in request). Loaded at start, then reloaded by real requests at most every two minutes and every
// minute, never on a timer: an idle server sends the database no queries, so Neon can sleep (see lib/freshness.ts).
const freshStats = refresher(() => refreshStats(prismaStatStore), 2 * 60_000);
const freshBans = refresher(async () => setBanned((await prisma.user.findMany({ where: { bannedAt: { not: null } }, select: { id: true } })).map((u) => u.id)), 60_000);
// Password changes of the last week; older ones don't matter, because tokens from before them have run out.
const freshSessions = refresher(async () => {
  const since = new Date(Date.now() - TOKEN_DAYS * 86_400_000);
  for (const u of await prisma.user.findMany({ where: { sessionsFrom: { gt: since } }, select: { id: true, sessionsFrom: true } })) endSessionsBefore(u.id, u.sessionsFrom!);
}, 60_000);
void freshStats();
void freshBans();
void freshSessions();
app.use((_req, _res, next) => { void freshStats(); void freshBans(); void freshSessions(); next(); });

app.use(authOptional);

app.use("/auth", authRoutes);
app.use("/drafts", draftRoutes);
app.use("/players", playerRoutes);
app.use("/rooms", roomRoutes);
app.use("/feedback", feedbackRoutes);
app.use("/billing", billingRoutes);
app.use("/ads", adRoutes);
app.use("/admin", adminRoutes);
app.use("/cartoons", cartoonRoutes);
app.use("/toppic", toppicRoutes);
app.use("/judge", judgeRoutes);
app.use("/play-rooms", playRoomRoutes);
app.use("/trivia", triviaRoutes);
app.use("/costimation", costimationRoutes);
app.use("/daily", dailyRoutes);
app.use("/custom", customRoutes);
app.use("/rankings", rankingsRoutes);
app.use("/npat", npatRoutes);
app.use("/usage", usageRoutes);
app.use("/stats", statsRoutes);
app.use("/profiles", profileRoutes);
app.use("/groups", groupRoutes);
app.use("/friends", friendRoutes);

// Sentry must see errors before our own handler responds (no-op without SENTRY_DSN).
Sentry.setupExpressErrorHandler(app);

app.use(
  (err: any, _req: express.Request, res: express.Response, _next: any) => {
    // Client mistakes (oversized or malformed bodies) are not server errors.
    if (err?.status && err.status >= 400 && err.status < 500) return res.status(err.status).json({ error: err.type === "entity.too.large" ? "Request too large" : "Bad request" });
    console.error("Unhandled error:", err);
    captureError(err, { path: _req.path, method: _req.method });
    res.status(500).json({ error: "Internal server error" });
  }
);

/* 🔹 HTTP SERVER (behind Nginx HTTPS) */
const server = http.createServer(app);

/* 🔹 Socket.IO must match CORS */
initSocket(server, corsOrigin);
startTicker();

// NPAT answer counts: finished rooms add to them and scoring reads them. A failed load just scores by the lists for now.
const npatHistory = createNpatHistory(prismaNpatAnswerDb);
setNpatHistory(npatHistory);
setNpatJudge(npatJudge); // dig rooms ask it about answers not on the lists
setRoomJudge(dodgeJudge()); // Dodge and Mind Link rooms ask it about close calls, Dodge also whether answers fit
setResultSink((userId, r) => void recordStat(userId, r)); // finished room games count in signed-in players' stats and squad boards
setDailyNpatHistory(npatHistory);
setNpatRouteHistory(npatHistory);
setHistorySource((category, answer) => npatHistory.lookup(category, answer));
npatHistory.load().catch((e) => console.error("NPAT history load failed", e));

// Bind to localhost behind nginx by default; containers set HOST=0.0.0.0.
const HOST = process.env.HOST || "127.0.0.1";
server.listen(PORT, HOST, () => {
  console.log(`API server running on ${HOST}:${PORT}`);
});

for (const sig of ["SIGTERM", "SIGINT"] as const) {
  process.on(sig, () => {
    shutdownMonitoring().finally(() => process.exit(0));
  });
}
process.on("unhandledRejection", (reason) => {
  console.error("unhandledRejection", reason);
  captureError(reason, { kind: "unhandledRejection" });
});
if (monitoringEnabled.sentry || monitoringEnabled.posthog) console.log(`monitoring: sentry=${monitoringEnabled.sentry} posthog=${monitoringEnabled.posthog}`);
