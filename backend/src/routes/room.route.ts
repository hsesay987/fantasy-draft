// backend/src/routes/room.route.ts
import { Router } from "express";
import { authRequired, AuthedRequest } from "../middleware/auth";
import prisma from "../lib/prisma";
import crypto from "crypto";
import { getIo } from "../socket";
import { unlocked } from "../shared/topicDraft/plans";

const router = Router();

// helper to generate a 6-char code
function generateRoomCode() {
  return crypto.randomBytes(3).toString("hex").toUpperCase(); // "A1B2C3"
}

function isPremiumUser(user: any) {
  return unlocked(user);
}

// Room payloads go to every player in the room, so only these fields of each User leave the server.
const PUBLIC_USER = { select: { id: true, name: true, username: true } } as const;

// Tells lobby screens to reload the room after someone joins, leaves or is kicked.
function pushRoomUpdate(code: string) {
  getIo()?.to(`room:${code}`).emit("room:update");
}

const MAX_ROOM_PLAYERS = 20;
type RoomSettings = {
  toppicState?: any;
  maxPlayers?: number;
  [key: string]: any;
};

// PUBLIC ROOMS: stat-draft lobbies that a signed-in host listed publicly, newest first.
router.get("/public", async (_req, res) => {
  try {
    const rooms = await prisma.room.findMany({
      where: { isPublic: true, status: "lobby", createdAt: { gt: new Date(Date.now() - 6 * 3600_000) } },
      orderBy: { createdAt: "desc" },
      take: 40,
      select: { code: true, name: true, league: true, gameType: true, createdAt: true, host: { select: { name: true } }, _count: { select: { participants: true } } },
    });
    res.json({ rooms: rooms.map((r) => ({ code: r.code, name: r.name, league: r.league, gameType: r.gameType, host: r.host?.name ?? "Host", players: r._count.participants })) });
  } catch (e) {
    console.error("public rooms", e);
    res.status(500).json({ error: "Could not load public rooms" });
  }
});

// CREATE ROOM
router.post("/", authRequired, async (req: AuthedRequest, res) => {
  try {
    const {
      gameType = "DRAFT",
      isPublic = false,
      name,
      league: rawLeague,
      settings,
    } = req.body;
    const userId = req.userId; // <— host is always the authed user
    if (!userId) return res.status(401).json({ error: "Unauthorized" });

    // guard against stale/invalid tokens pointing to non-existent users
    const host = await prisma.user.findUnique({ where: { id: userId } });
    if (!host) return res.status(401).json({ error: "User not found" });

    const league =
      typeof rawLeague === "string" ? rawLeague.toUpperCase() : "NBA";
    if (!["NBA", "NFL", "CARTOON"].includes(league)) {
      return res.status(400).json({ error: "Invalid league" });
    }

    const premiumRequired = league === "CARTOON";
    if (premiumRequired && !isPremiumUser(host)) {
      return res
        .status(403)
        .json({ error: `${league} online rooms are for premium members.` });
    }

    const code = generateRoomCode();

    const baseSettings: RoomSettings =
      typeof settings === "object" && settings
        ? { ...(settings as RoomSettings) }
        : {};
    if (!baseSettings.maxPlayers) {
      baseSettings.maxPlayers = MAX_ROOM_PLAYERS;
    }

    const room = await prisma.room.create({
      data: {
        code,
        hostId: userId,
        gameType,
        isPublic,
        league,
        settings: baseSettings,
        name: name || `Online ${league} Draft`,
        participants: {
          create: {
            userId,
            isHost: true,
          },
        },
      },
      include: {
        participants: { include: { user: PUBLIC_USER } },
      },
    });

    return res.json(room);
  } catch (e: any) {
    console.error("Error creating room:", e);
    return res.status(500).json({ error: "Failed to create room" });
  }
});

// GET ROOM BY CODE
router.get("/:code", authRequired, async (req: AuthedRequest, res) => {
  try {
    const { code } = req.params;

    const room = await prisma.room.findUnique({
      where: { code },
      include: {
        participants: {
          include: { user: PUBLIC_USER },
          orderBy: { createdAt: "asc" },
        },
      },
    });

    if (!room) {
      return res.status(404).json({ error: "Room not found" });
    }

    return res.json(room);
  } catch (e: any) {
    console.error(e);
    return res.status(500).json({ error: "Failed to fetch room" });
  }
});

// UPDATE ROOM SETTINGS (host only)
router.patch("/:code/settings", authRequired, async (req: AuthedRequest, res) => {
  try {
    const { code } = req.params;
    const userId = req.userId;
    if (!userId) return res.status(401).json({ error: "Unauthorized" });

    const room = await prisma.room.findUnique({
      where: { code },
      include: { participants: true },
    });
    if (!room) return res.status(404).json({ error: "Room not found" });
    if (room.hostId !== userId) {
      return res.status(403).json({ error: "Only the host can edit settings" });
    }

    const updated = await prisma.room.update({
      where: { id: room.id },
      data: {
        settings: req.body?.settings ?? {},
      },
      include: {
        participants: { include: { user: PUBLIC_USER }, orderBy: { createdAt: "asc" } },
      },
    });

    const io = getIo();
    if (io) {
      io.to(`room:${code}`).emit("room:settings", updated.settings || {});
    }

    return res.json(updated);
  } catch (e: any) {
    console.error(e);
    return res.status(500).json({ error: "Failed to update room settings" });
  }
});

// JOIN ROOM
router.post("/:code/join", authRequired, async (req: AuthedRequest, res) => {
  try {
    const { code } = req.params;
    const userId = req.userId;
    if (!userId) return res.status(401).json({ error: "Unauthorized" });

    // avoid FK errors if token references a deleted user
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) return res.status(401).json({ error: "User not found" });

    const room = await prisma.room.findUnique({
      where: { code },
      include: {
        participants: { include: { user: PUBLIC_USER } },
      },
    });

    if (!room) {
      return res.status(404).json({ error: "Room not found" });
    }

    const premiumRequired = room.league === "CARTOON";
    if (premiumRequired && !isPremiumUser(user)) {
      return res
        .status(403)
        .json({ error: `${room.league} online rooms are for premium members.` });
    }

    // already in room? handle in-progress redirect
    const alreadyInRoom = room.participants.some((p) => p.userId === userId);
    if (alreadyInRoom) {
      if (room.status === "in_progress" && room.gameId) {
        return res.json({ ...room, activeDraftId: room.gameId });
      }
      return res.json(room);
    }

    const currentSettings = (room.settings as RoomSettings) || {};
    const maxPlayers =
      currentSettings?.maxPlayers && typeof currentSettings.maxPlayers === "number"
        ? currentSettings.maxPlayers
        : MAX_ROOM_PLAYERS;
    if (room.participants.length >= maxPlayers) {
      return res
        .status(403)
        .json({ error: `Room is full (max ${maxPlayers} players).` });
    }

    // If a draft is already running, block new joins
    if (room.status === "in_progress" && room.gameId) {
      return res
        .status(409)
        .json({ error: "Draft already in progress", activeDraftId: room.gameId });
    }

    await prisma.roomParticipant.create({
      data: {
        roomId: room.id,
        userId,
        isHost: userId === room.hostId,
      },
    });

    pushRoomUpdate(code);
    const updated = await prisma.room.findUnique({
      where: { id: room.id },
      include: { participants: { include: { user: PUBLIC_USER } } },
    });

    return res.json(updated);
  } catch (e: any) {
    console.error(e);
    return res.status(500).json({ error: "Failed to join room" });
  }
});

// LEAVE ROOM (self-serve, host leaving cancels room)
router.post("/:code/leave", authRequired, async (req: AuthedRequest, res) => {
  try {
    const { code } = req.params;
    const userId = req.userId;

    if (!userId) return res.status(401).json({ error: "Unauthorized" });

    const room = await prisma.room.findUnique({
      where: { code },
      include: { participants: true },
    });
    if (!room) return res.status(404).json({ error: "Room not found" });

    const isHost = room.hostId === userId;

    if (isHost) {
      await prisma.roomParticipant.deleteMany({ where: { roomId: room.id } });
      await prisma.room.delete({ where: { id: room.id } });
      const io = getIo();
      if (io) io.to(`room:${code}`).emit("room:cancelled", { code });
      return res.json({ ok: true, cancelled: true });
    }

    await prisma.roomParticipant.deleteMany({
      where: { roomId: room.id, userId },
    });

    const remaining = await prisma.roomParticipant.count({
      where: { roomId: room.id },
    });

    if (remaining <= 1) {
      await prisma.roomParticipant.deleteMany({ where: { roomId: room.id } });
      await prisma.room.delete({ where: { id: room.id } });
      const io = getIo();
      if (io) io.to(`room:${code}`).emit("room:cancelled", { code });
      return res.json({ ok: true, cancelled: true });
    }

    pushRoomUpdate(code);
    return res.json({ ok: true });
  } catch (e: any) {
    console.error(e);
    return res.status(500).json({ error: "Failed to leave room" });
  }
});

// KICK
router.post("/:code/kick", authRequired, async (req: AuthedRequest, res) => {
  try {
    const { code } = req.params;
    const { userIdToKick } = req.body;
    const requesterId = req.userId;

    const room = await prisma.room.findUnique({
      where: { code },
      include: { participants: true },
    });

    if (!room) return res.status(404).json({ error: "Room not found" });
    if (room.hostId !== requesterId) {
      return res.status(403).json({ error: "Only host can kick" });
    }

    await prisma.roomParticipant.deleteMany({
      where: { roomId: room.id, userId: userIdToKick },
    });
    pushRoomUpdate(code);

    const updated = await prisma.room.findUnique({
      where: { id: room.id },
      include: { participants: { include: { user: PUBLIC_USER } } },
    });

    return res.json(updated);
  } catch (e: any) {
    console.error(e);
    return res.status(500).json({ error: "Failed to kick player" });
  }
});

// 🔹 CANCEL ROOM (host only)
router.delete("/:code", authRequired, async (req: AuthedRequest, res) => {
  try {
    const userId = req.userId;
    const code = req.params.code;

    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const room = await prisma.room.findUnique({
      where: { code },
      include: { participants: true },
    });

    if (!room) {
      return res.status(404).json({ error: "Room not found" });
    }

    if (room.hostId !== userId) {
      return res
        .status(403)
        .json({ error: "Only the host can cancel this room" });
    }

    // Adjust this to match your actual participant relation name
    await prisma.roomParticipant.deleteMany({
      where: { roomId: room.id },
    });

    await prisma.room.delete({
      where: { id: room.id },
    });

    // notify anyone connected to this lobby
    const io = getIo();
    if (io) {
      io.to(`room:${code}`).emit("room:cancelled", { code });
    }

    return res.json({ ok: true });
  } catch (e: any) {
    console.error(e);
    return res.status(500).json({ error: "Failed to cancel room" });
  }
});

// 🔹 Update TopPic state (host only, stored under settings.toppicState)
router.patch(
  "/:code/toppic/state",
  authRequired,
  async (req: AuthedRequest, res) => {
    try {
      const { code } = req.params;
      const userId = req.userId;
      if (!userId) return res.status(401).json({ error: "Unauthorized" });

      const room = await prisma.room.findUnique({
        where: { code },
        include: { participants: { include: { user: PUBLIC_USER } } },
      });

      if (!room) return res.status(404).json({ error: "Room not found" });
      if (room.hostId !== userId) {
        return res.status(403).json({ error: "Only host can update state" });
      }

      const toppicState = req.body?.toppicState;
      if (!toppicState) {
        return res.status(400).json({ error: "Missing toppicState payload" });
      }

      const updatedSettings: RoomSettings = {
        ...(room.settings as RoomSettings),
        toppicState,
      };

      const updated = await prisma.room.update({
        where: { id: room.id },
        data: { settings: updatedSettings },
        include: { participants: { include: { user: PUBLIC_USER } } },
      });

      const io = getIo();
      if (io) {
        io.to(`room:${code}`).emit("room:toppicState", toppicState);
      }

      const updatedSettingsJson = (updated.settings as RoomSettings) || {};
      return res.json(updatedSettingsJson.toppicState || toppicState);
    } catch (e: any) {
      console.error(e);
      return res.status(500).json({ error: "Failed to update TopPic state" });
    }
  }
);

// 🔹 Submit a TopPic card (any participant)
router.post(
  "/:code/toppic/submit",
  authRequired,
  async (req: AuthedRequest, res) => {
    try {
      const { code } = req.params;
      const userId = req.userId;
      if (!userId) return res.status(401).json({ error: "Unauthorized" });

      const { cardId, cardText } = req.body || {};
      if (!cardId || typeof cardId !== "string") {
        return res.status(400).json({ error: "cardId is required" });
      }

      const room = await prisma.room.findUnique({
        where: { code },
        include: { participants: true },
      });
      if (!room) return res.status(404).json({ error: "Room not found" });

      const isMember = room.participants.some((p) => p.userId === userId);
      if (!isMember) {
        return res
          .status(403)
          .json({ error: "You are not a participant in this room" });
      }

      const settings = (room.settings as RoomSettings) || {};
      const state = settings.toppicState;
      if (!state || !state.hands) {
        return res.status(400).json({ error: "TopPic game not initialized" });
      }
      if (state.status === "ended") {
        return res.status(409).json({ error: "Game already ended" });
      }

      const currentPrompt =
        state.promptDeck && typeof state.promptIndex === "number"
          ? state.promptDeck[state.promptIndex]
          : null;
      const requiresApproval = state?.moderation?.requireApproval;
      const approved =
        requiresApproval && currentPrompt
          ? (state?.moderation?.approvedPromptIds || []).includes(
              currentPrompt.id
            )
          : true;
      if (requiresApproval && !approved) {
        return res.status(409).json({ error: "Prompt not approved yet" });
      }

      const existingHand = Array.isArray(state.hands[userId])
        ? [...state.hands[userId]]
        : [];
      const cardIdx = existingHand.findIndex((c: any) => c?.id === cardId);

      if (cardIdx === -1) {
        return res.status(404).json({ error: "Card not in your hand" });
      }

      const [played] = existingHand.splice(cardIdx, 1);
      const submissions = {
        ...(state.submissions || {}),
        [userId]: {
          userId,
          cardId: played?.id || cardId,
          cardText: cardText || played?.text || "",
          submittedAt: new Date().toISOString(),
        },
      };

      const nextState = {
        ...state,
        submissions,
        hands: {
          ...(state.hands || {}),
          [userId]: existingHand,
        },
      };

      const updatedSettings: RoomSettings = {
        ...settings,
        toppicState: nextState,
      };

      await prisma.room.update({
        where: { id: room.id },
        data: { settings: updatedSettings },
      });

      const io = getIo();
      if (io) {
        io.to(`room:${code}`).emit("room:toppicState", nextState);
      }

      return res.json(nextState);
    } catch (e: any) {
      console.error(e);
      return res.status(500).json({ error: "Failed to submit card" });
    }
  }
);

export default router;
