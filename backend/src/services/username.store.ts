// Postgres storage for usernames (see username.service.ts for the rules).
import { Prisma } from "@prisma/client";
import prisma from "../lib/prisma";
import type { UsernameStore } from "./username.service";

export const prismaUsernameStore: UsernameStore = {
  get: (id) => prisma.user.findUnique({ where: { id }, select: { id: true, username: true, usernameChangedAt: true } }),
  ownerOf: async (key) => (await prisma.user.findUnique({ where: { usernameKey: key }, select: { id: true } }))?.id ?? null,
  set: async (id, username, usernameKey, at) => {
    try {
      await prisma.user.update({ where: { id }, data: { username, usernameKey, usernameChangedAt: at } });
      return true;
    } catch (e) {
      // Someone took it between the check and the save.
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return false;
      throw e;
    }
  },
};
