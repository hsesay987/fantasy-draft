import { beforeEach, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ draft: null as any, room: null as any, deleted: [] as string[] }));
vi.mock("../lib/prisma", () => {
  const many = { deleteMany: async () => ({}) };
  return {
    default: {
      draft: { findUnique: async () => db.draft, delete: async () => { db.deleted.push("draft"); } },
      room: { findUnique: async () => db.room, deleteMany: async () => { db.deleted.push("room"); } },
      nBADraftPick: many, nFLDraftPick: many, cartoonDraftPick: many, vote: many, roomParticipant: many,
    },
  };
});
vi.mock("../socket", () => ({ getIo: () => null }));

import { canDeleteDraft } from "./draft.controller";
import { cancelDraft, withoutFixedRules } from "../services/draft.service";

beforeEach(() => { db.deleted.length = 0; });

it("lets only the owner or the room's host delete an owned draft", async () => {
  db.draft = { ownerId: "owner", rules: { online: true, roomCode: "ABC", seatAssignments: ["owner", "seated"] } };
  db.room = { hostId: "host" };
  expect((await canDeleteDraft("d", "owner")).ok).toBe(true);
  expect((await canDeleteDraft("d", "host")).ok).toBe(true);
  expect(await canDeleteDraft("d", "seated")).toMatchObject({ ok: false, status: 403 });
  expect(await canDeleteDraft("d", null)).toMatchObject({ ok: false, status: 401 });
});

it("does not close a room its deleter does not host", async () => {
  db.draft = { ownerId: null, rules: { online: true, roomCode: "VICTIM" } };
  db.room = { hostId: "host" };
  await cancelDraft("d", null);
  expect(db.deleted).toEqual(["draft"]);
  await cancelDraft("d", "host");
  expect(db.deleted).toEqual(["draft", "draft", "room"]);
});

it("keeps a save from changing who hosts, who plays and which room", () => {
  expect(withoutFixedRules({ roomCode: "VICTIM", online: true, hostUserId: "me", seatAssignments: ["me"], eraFrom: 1990 })).toEqual({ eraFrom: 1990 });
  expect(withoutFixedRules(null)).toEqual({});
});
