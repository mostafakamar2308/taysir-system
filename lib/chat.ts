import db from "@/lib/prisma";
import type { Prisma } from "@/generated/prisma/client";
import { Role } from "@/types/user";
import type {
  ChatParticipant,
  ChatRoomView,
} from "@/types/chat";
import type { FullChatMessage } from "@/wss/types";

export const chatParticipantSelect = {
  id: true,
  name: true,
  imageUrl: true,
  role: true,
} as const;

export const privateRoomInclude = {
  participant1: { select: chatParticipantSelect },
  participant2: { select: chatParticipantSelect },
  messages: {
    take: 1,
    orderBy: { createdAt: "desc" },
    include: { sender: { select: chatParticipantSelect } },
  },
} satisfies Prisma.ChatRoomInclude;

export const groupRoomInclude = {
  group: { select: { id: true, title: true } },
  members: {
    where: { active: true },
    include: { user: { select: chatParticipantSelect } },
  },
  messages: {
    take: 1,
    orderBy: { createdAt: "desc" },
    include: { sender: { select: chatParticipantSelect } },
  },
} satisfies Prisma.GroupChatRoomInclude;

type PrivateRoomPayload = Prisma.ChatRoomGetPayload<{
  include: typeof privateRoomInclude;
}>;

type GroupRoomPayload = Prisma.GroupChatRoomGetPayload<{
  include: typeof groupRoomInclude;
}>;

export function orderedParticipantPair(
  userA: number,
  userB: number,
): [number, number] {
  if (userA === userB) {
    throw new Error("A private room needs two different participants");
  }
  return userA < userB ? [userA, userB] : [userB, userA];
}

export function privateRoomPairFields(userA: number, userB: number) {
  const [participant1Id, participant2Id] = orderedParticipantPair(userA, userB);
  return { participant1Id, participant2Id };
}

export function privateRoomUniqueWhere(userA: number, userB: number) {
  const pair = privateRoomPairFields(userA, userB);
  return {
    participant1Id_participant2Id: pair,
  };
}

export async function upsertPrivateChatRoom(
  tx: Prisma.TransactionClient,
  academyId: number,
  userA: number,
  userB: number,
  update: Prisma.ChatRoomUpdateInput = {},
) {
  const pair = privateRoomPairFields(userA, userB);
  return tx.chatRoom.upsert({
    where: { participant1Id_participant2Id: pair },
    update,
    create: {
      ...pair,
      academyId,
    },
    include: privateRoomInclude,
  });
}

export async function ensurePrivateChatRoom(
  tx: Prisma.TransactionClient,
  academyId: number,
  userA: number,
  userB: number,
) {
  return upsertPrivateChatRoom(tx, academyId, userA, userB);
}

export function normalizePrivateRoom(room: PrivateRoomPayload): ChatRoomView {
  const participants: ChatParticipant[] = [room.participant1, room.participant2];
  return {
    id: room.id,
    kind: "direct",
    title: "",
    participants,
    messages: room.messages as unknown as FullChatMessage[],
    isClosed: room.isClosed,
    updatedAt: room.updatedAt,
  };
}

export function normalizeGroupRoom(
  room: GroupRoomPayload,
  viewerUserId: number | null = null,
): ChatRoomView {
  const participants = room.members.map((member) => member.user);
  const membership =
    viewerUserId == null
      ? null
      : room.members.find((member) => member.user.id === viewerUserId);

  return {
    id: room.id,
    kind: "group",
    title: room.title?.trim() || room.group?.title || "",
    participants,
    groupId: room.groupId ?? undefined,
    lastReadMessageId: membership?.lastReadMessageId ?? null,
    messages: room.messages as unknown as FullChatMessage[],
    isClosed: room.isClosed,
    updatedAt: room.updatedAt,
  };
}

function sortedMemberIds(userIds: number[]): number[] {
  return Array.from(new Set(userIds)).sort((a, b) => a - b);
}

export function sameMemberSet(left: number[], right: number[]): boolean {
  const a = sortedMemberIds(left);
  const b = sortedMemberIds(right);
  return a.length === b.length && a.every((id, index) => id === b[index]);
}

export async function lockGroupMemberSet(
  tx: Prisma.TransactionClient,
  academyId: number,
  userIds: number[],
) {
  const key = `chat-group:${academyId}:${sortedMemberIds(userIds).join(",")}`;
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${key}))::text`;
}

export async function findExactGroupRoom(
  tx: Prisma.TransactionClient,
  academyId: number,
  userIds: number[],
): Promise<{ id: number } | null> {
  const ids = sortedMemberIds(userIds);
  if (ids.length === 0) return null;

  const candidates = await tx.groupChatRoom.findMany({
    where: {
      academyId,
      members: { some: { userId: ids[0], active: true } },
    },
    select: {
      id: true,
      members: {
        where: { active: true },
        select: { userId: true },
      },
    },
    orderBy: { updatedAt: "desc" },
  });

  const match = candidates.find((room) =>
    sameMemberSet(
      room.members.map((member) => member.userId),
      ids,
    ),
  );
  return match ? { id: match.id } : null;
}

export function buildDefaultGroupTitle(
  names: Array<string | null | undefined>,
): string {
  const clean = names
    .map((name) => name?.trim())
    .filter((name): name is string => Boolean(name));
  if (clean.length === 0) return "Chat";
  const title =
    clean.length <= 3
      ? clean.join(", ")
      : `${clean.slice(0, 3).join(", ")} +${clean.length - 3}`;
  return title.slice(0, 120);
}

export async function isAcademyStaff(
  academyId: number,
  userId: number,
): Promise<boolean> {
  const admin = await db.admin.findUnique({ where: { userId } });
  if (admin && admin.academyId === academyId) return true;

  const supervisor = await db.supervisor.findUnique({ where: { userId } });
  return Boolean(supervisor && supervisor.academyId === academyId);
}

export async function getStaffAcademyId(
  userId: number,
  role: number,
): Promise<number | null> {
  if (role === Role.Admin) {
    const admin = await db.admin.findUnique({
      where: { userId },
      select: { academyId: true },
    });
    return admin?.academyId ?? null;
  }
  if (role === Role.Supervisor) {
    const supervisor = await db.supervisor.findUnique({
      where: { userId },
      select: { academyId: true },
    });
    return supervisor?.academyId ?? null;
  }
  return null;
}
