"use server";
import db from "@/lib/prisma";
import { Role } from "@/types/user";
import { withResult, fail } from "@/lib/action-result";
import {
  buildDefaultGroupTitle,
  ensurePrivateChatRoom,
  findExactGroupRoom,
  getStaffAcademyId,
  groupRoomInclude,
  isAcademyStaff,
  lockGroupMemberSet,
  normalizeGroupRoom,
  normalizePrivateRoom,
  privateRoomInclude,
  privateRoomPairFields,
  upsertPrivateChatRoom,
} from "@/lib/chat";
import type { ChatAccount, ChatRoomView } from "@/types/chat";
import { z } from "zod";
import {
  assertActorFeature,
  requireAuthenticated,
  requireWritableAuthenticated,
} from "@/lib/authorization";

export const getChatMessages = withResult(async (roomId: number) => {
  const actor = await requireAuthenticated();
  await assertActorFeature(actor, "internalDirectChat");

  const room = await db.chatRoom.findUnique({
    where: { id: roomId },
  });
  if (!room) return fail("غرفة المحادثة غير موجودة");
  if (!actor.academyId || room.academyId !== actor.academyId) {
    return fail("غير مصرح");
  }

  const isParticipant =
    room.participant1Id === actor.id ||
    room.participant2Id === actor.id ||
    (await isAcademyStaff(room.academyId, actor.id));
  if (!isParticipant) return fail("غير مصرح");

  return await db.chatMessage.findMany({
    where: { roomId, isDeleted: false },
    orderBy: { createdAt: "asc" },
    include: {
      sender: {
        select: { id: true, name: true, role: true, imageUrl: true },
      },
    },
  });
});

export const getGroupChatMessages = withResult(async (roomId: number) => {
  const actor = await requireAuthenticated();
  await assertActorFeature(actor, "groupChat");

  const room = await db.groupChatRoom.findUnique({
    where: { id: roomId },
  });
  if (!room) return fail("غرفة المحادثة غير موجودة");
  if (!actor.academyId || room.academyId !== actor.academyId) {
    return fail("غير مصرح");
  }

  const membership = await db.groupChatMember.findFirst({
    where: { roomId, userId: actor.id, active: true },
  });
  const staff = await isAcademyStaff(room.academyId, actor.id);
  if (!membership && !staff) return fail("غير مصرح");

  return await db.groupChatMessage.findMany({
    where: { roomId, isDeleted: false },
    orderBy: { createdAt: "asc" },
    include: {
      sender: {
        select: { id: true, name: true, role: true, imageUrl: true },
      },
    },
  });
});

export const getChatsForUser = withResult(
  async (_userId?: number, _role?: number) => {
    void _userId;
    void _role;
    const actor = await requireAuthenticated();
    await assertActorFeature(actor, "internalDirectChat");
    const userId = actor.id;
    const role = actor.role;

    if (role === Role.Student) {
      const student = await db.student.findUnique({
        where: { userId },
        include: {
          groupMemberships: {
            where: { active: true },
            include: {
              group: {
                include: {
                  currentTutor: {
                    include: {
                      user: { select: { id: true, name: true, imageUrl: true } },
                    },
                  },
                },
              },
            },
          },
        },
      });

      if (!student) return [];

      const uniqueTutorUserIds = new Set<number>();
      for (const membership of student.groupMemberships) {
        uniqueTutorUserIds.add(membership.group.currentTutor.userId);
      }
      for (const tutorUserId of uniqueTutorUserIds) {
        await ensurePrivateChatRoom(
          db,
          student.academyId,
          tutorUserId,
          userId,
        );
      }

      const directChats = await db.chatRoom.findMany({
        where: {
          academyId: student.academyId,
          OR: [{ participant1Id: userId }, { participant2Id: userId }],
        },
        include: privateRoomInclude,
      });

      const groupChats = await getGroupChatRoomsForStudent(userId);

      return sortByUpdatedAt([
        ...directChats.map(normalizePrivateRoom),
        ...groupChats,
      ]);
    }

    if (role === Role.Tutor) {
      const tutor = await db.tutor.findUnique({
        where: { userId },
        select: { academyId: true },
      });
      if (!tutor) return [];

      const directChats = await db.chatRoom.findMany({
        where: {
          academyId: tutor.academyId,
          OR: [{ participant1Id: userId }, { participant2Id: userId }],
        },
        include: privateRoomInclude,
      });

      const groupChats = await getGroupChatRoomsForUser(userId);

      return sortByUpdatedAt([
        ...directChats.map(normalizePrivateRoom),
        ...groupChats,
      ]);
    }

    if (role === Role.Admin || role === Role.Supervisor) {
      const academyId = actor.academyId;
      if (!academyId) return [];

      const directChats = await db.chatRoom.findMany({
        where: { academyId },
        include: privateRoomInclude,
      });

      const groupChats = await getGroupChatRoomsForAcademy(academyId, userId);

      return sortByUpdatedAt([
        ...directChats.map(normalizePrivateRoom),
        ...groupChats,
      ]);
    }

    return [];
  },
);

const searchQuerySchema = z.string().trim().max(100).optional().default("");

export const searchChatAccounts = withResult(async (query: string) => {
  const currentUser = await requireAuthenticated();
  await assertActorFeature(currentUser, "internalDirectChat");
  const academyId = await getStaffAcademyId(
    currentUser.id,
    currentUser.role,
  );
  if (!academyId || academyId !== currentUser.academyId) {
    return fail("غير مصرح");
  }

  const parsedQuery = searchQuerySchema.safeParse(query);
  const q = parsedQuery.success ? parsedQuery.data : "";
  const academyRoleFilter = [
    { admin: { academyId } },
    { supervisor: { academyId } },
    { tutor: { academyId } },
    { student: { academyId } },
  ];

  const users = await db.user.findMany({
    where: {
      id: { not: currentUser.id },
      role: {
        in: [Role.Admin, Role.Supervisor, Role.Tutor, Role.Student],
      },
      AND: [
        { OR: academyRoleFilter },
        ...(q
          ? [
              {
                OR: [
                  { name: { contains: q, mode: "insensitive" as const } },
                  {
                    username: {
                      contains: q,
                      mode: "insensitive" as const,
                    },
                  },
                ],
              },
            ]
          : []),
      ],
    },
    select: {
      id: true,
      name: true,
      username: true,
      role: true,
      phone: true,
      student: {
        select: {
          groupMemberships: {
            where: { active: true, group: { active: true } },
            select: { group: { select: { title: true } } },
          },
        },
      },
    },
    orderBy: [{ role: "asc" }, { name: "asc" }],
    take: 30,
  });

  const accounts: ChatAccount[] = users.map((account) => ({
    id: account.id,
    name: account.name,
    username: account.username,
    role: account.role,
    phone: account.role === Role.Tutor ? account.phone : null,
    groups:
      account.role === Role.Student
        ? (account.student?.groupMemberships.map(
            (membership) => membership.group.title,
          ) ?? [])
        : [],
  }));

  return accounts;
});

const createChatRoomSchema = z.object({
  userIds: z.array(z.number().int().positive()).min(1),
  title: z.string().trim().max(120).optional().nullable(),
});

export const createChatRoom = withResult(
  async (input: { userIds: number[]; title?: string | null }) => {
    const currentUser = await requireWritableAuthenticated();
    const academyId = await getStaffAcademyId(
      currentUser.id,
      currentUser.role,
    );
    if (!academyId || academyId !== currentUser.academyId) {
      return fail("غير مصرح");
    }

    const parsed = createChatRoomSchema.safeParse(input);
    if (!parsed.success) {
      return fail(parsed.error.issues[0]?.message ?? "بيانات غير صحيحة");
    }

    const selectedIds = Array.from(
      new Set(parsed.data.userIds.filter((id) => id !== currentUser.id)),
    );
    if (selectedIds.length === 0) {
      return fail("اختر حساباً واحداً على الأقل");
    }
    await assertActorFeature(
      currentUser,
      selectedIds.length === 1 ? "internalDirectChat" : "groupChat",
    );

    const accounts = await db.user.findMany({
      where: {
        id: { in: selectedIds },
        role: {
          in: [Role.Admin, Role.Supervisor, Role.Tutor, Role.Student],
        },
        OR: [
          { admin: { academyId } },
          { supervisor: { academyId } },
          { tutor: { academyId } },
          { student: { academyId } },
        ],
      },
      select: { id: true, name: true },
    });
    if (accounts.length !== selectedIds.length) {
      return fail("أحد الحسابات غير موجود في الأكاديمية");
    }

    if (selectedIds.length === 1) {
      const result = await db.$transaction(async (tx) => {
        const pair = privateRoomPairFields(
          currentUser.id,
          selectedIds[0],
        );
        const existing = await tx.chatRoom.findUnique({
          where: { participant1Id_participant2Id: pair },
          select: { id: true },
        });
        const room = await upsertPrivateChatRoom(
          tx,
          academyId,
          currentUser.id,
          selectedIds[0],
        );
        return { id: room.id, existed: Boolean(existing) };
      });

      const room = await db.chatRoom.findUniqueOrThrow({
        where: { id: result.id },
        include: privateRoomInclude,
      });

      return {
        room: normalizePrivateRoom(room),
        existed: result.existed,
      };
    }

    const allMemberIds = [currentUser.id, ...selectedIds];
    const created = await db.$transaction(async (tx) => {
      await lockGroupMemberSet(tx, academyId, allMemberIds);
      const existing = await findExactGroupRoom(
        tx,
        academyId,
        allMemberIds,
      );
      if (existing) return { id: existing.id, existed: true };

      const title =
        parsed.data.title ||
        buildDefaultGroupTitle([
          currentUser.name,
          ...accounts.map((account) => account.name),
        ]);
      const room = await tx.groupChatRoom.create({
        data: {
          academyId,
          title,
          members: {
            create: allMemberIds.map((userId) => ({ userId })),
          },
        },
        select: { id: true },
      });
      return { id: room.id, existed: false };
    });

    const room = await db.groupChatRoom.findUniqueOrThrow({
      where: { id: created.id },
      include: groupRoomInclude,
    });

    return {
      room: normalizeGroupRoom(room, currentUser.id),
      existed: created.existed,
    };
  },
);

// ---------- Group room queries ----------

async function getGroupChatRoomsForStudent(userId: number) {
  const student = await db.student.findUnique({
    where: { userId },
    select: { academyId: true },
  });
  if (!student) return [];

  const rooms = await db.groupChatRoom.findMany({
    where: {
      academyId: student.academyId,
      members: { some: { userId, active: true } },
    },
    include: groupRoomInclude,
    orderBy: { updatedAt: "desc" },
  });

  return rooms.map((room) => normalizeGroupRoom(room, userId));
}

async function getGroupChatRoomsForUser(userId: number) {
  const rooms = await db.groupChatRoom.findMany({
    where: { members: { some: { userId, active: true } } },
    include: groupRoomInclude,
    orderBy: { updatedAt: "desc" },
  });

  return rooms.map((room) => normalizeGroupRoom(room, userId));
}

async function getGroupChatRoomsForAcademy(
  academyId: number,
  viewerUserId: number,
) {
  const rooms = await db.groupChatRoom.findMany({
    where: { academyId },
    include: groupRoomInclude,
    orderBy: { updatedAt: "desc" },
  });

  return rooms.map((room) => normalizeGroupRoom(room, viewerUserId));
}

function sortByUpdatedAt(items: ChatRoomView[]) {
  return items.sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
  );
}
