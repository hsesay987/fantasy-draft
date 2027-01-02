import { beforeEach, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ draft: null as any, room: null as any, deleted: [] as string[], gameWhere: null as any }));
vi.mock("../lib/prisma", () => {
  const many = { deleteMany: async () => ({}) };
  return {
    default: {
      draft: { findUnique: async () => db.draft, delete: async () => { db.deleted.push("draft"); } },
      game: { deleteMany: async ({ where }: any) => { db.gameWhere = where; } },
      room: { findUnique: async () => db.room, deleteMany: async () => { db.deleted.push("room"); } },
      nBADraftPick: many, nFLDraftPick: many, cartoonDraftPick: many, vote: many, roomParticipant: many,
    },
  };
});
vi.mock("../socket", () => ({ getIo: () => null }));

import { canDeleteDraft, canStartInRoom } from "./draft.controller";
import { cancelDraft, withoutFixedRules } from "../services/draft.service";
import { guestKey } from "../lib/guestKey";

beforeEach(() => { db.deleted.length = 0; });

it("lets only the owner or the room's host delete an owned draft", async () => {
  db.draft = { ownerId: "owner", rules: { online: true, roomCode: "ABC", seatAssignments: ["owner", "seated"] } };
  db.room = { hostId: "host" };
  expect((await canDeleteDraft("d", "owner")).ok).toBe(true);
  expect((await canDeleteDraft("d", "host")).ok).toBe(true);
  expect(await canDeleteDraft("d", "seated")).toMatchObject({ ok: false, status: 403 });
  expect(await canDeleteDraft("d", null)).toMatchObject({ ok: false, status: 401 });
});

it("lets only the browser that made a guest's draft delete it", async () => {
  const mine = guestKey("3f0c8a52-guest-id-of-mine");
  db.draft = { ownerId: null, rules: { guestKey: mine } };
  expect((await canDeleteDraft("d", null, mine)).ok).toBe(true);
  expect(await canDeleteDraft("d", "someone", guestKey("another-guest-id-here"))).toMatchObject({ ok: false, status: 403 });
  expect(await canDeleteDraft("d", null)).toMatchObject({ ok: false, status: 403 });
  db.draft = { ownerId: null, rules: {} };
  expect((await canDeleteDraft("d", null, null)).ok).toBe(false);
});

it("lets only the host start a draft in a room", async () => {
  db.room = { hostId: "host" };
  const rules = { online: true, roomCode: "ABC" };
  expect(await canStartInRoom(rules, "host")).toBe(true);
  expect(await canStartInRoom(rules, "player")).toBe(false);
  expect(await canStartInRoom(rules, null)).toBe(false);
  expect(await canStartInRoom({}, null)).toBe(true);
});

it("does not close a room its deleter does not host", async () => {
  db.draft = { ownerId: null, rules: { online: true, roomCode: "VICTIM" } };
  db.room = { hostId: "host" };
  await cancelDraft("d", null);
  expect(db.deleted).toEqual(["draft"]);
  await cancelDraft("d", "host");
  expect(db.deleted).toEqual(["draft", "draft", "room"]);
});

it("removes the deleted draft's game, unless another draft or a result uses it", async () => {
  db.draft = { ownerId: "owner", gameId: "g1", rules: {} };
  await cancelDraft("d", "owner");
  expect(db.gameWhere).toEqual({ id: "g1", drafts: { none: {} }, gameResults: { none: {} } });
});

it("keeps a save from changing who hosts, who plays and which room", () => {
  expect(withoutFixedRules({ roomCode: "VICTIM", online: true, hostUserId: "me", seatAssignments: ["me"], eraFrom: 1990 })).toEqual({ eraFrom: 1990 });
  expect(withoutFixedRules(null)).toEqual({});
});
