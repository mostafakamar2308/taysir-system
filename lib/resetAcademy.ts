import db from "@/lib/prisma";

// ============================================================================
// Academy reset
// ----------------------------------------------------------------------------
// Deletes every piece of data owned by a single academy (students, tutors,
// groups, sessions, chats, notes, financials, history, ...) while keeping the
// Academy row itself, its Admin (and the Admin's User), and a single "basic"
// supervisor. Used to wipe an academy back to a fresh, blank state.
//
// Deletion order is FK-safe: leaf rows are removed before the rows that own
// them, and User accounts of deleted tutors/students/supervisors are removed
// last (after every reference from academy-scoped tables is gone).
// ============================================================================

export interface KeptProfile {
  id: number;
  userId: number;
}

export interface AcademyResetReport {
  academyId: number;
  academyName: string;
  admin: KeptProfile;
  keptSupervisor: KeptProfile | null;
  deleted: Record<string, number>;
}

export interface AcademyCountSummary {
  academyId: number;
  academyName: string;
  adminExists: boolean;
  keptSupervisor: KeptProfile | null;
  supervisors: number;
  tutors: number;
  students: number;
  profiledUsers: number;
  usersToDelete: number;
  tables: Record<string, number>;
}

type IdPair = { id: number; userId: number };

async function loadAcademy(academyId: number) {
  const academy = await db.academy.findUnique({ where: { id: academyId } });
  if (!academy) throw new Error(`Academy ${academyId} not found.`);
  return academy;
}

async function loadAdmin(academyId: number): Promise<IdPair> {
  const admin = await db.admin.findUnique({ where: { academyId } });
  if (!admin) throw new Error(`Academy ${academyId} has no Admin record.`);
  return { id: admin.id, userId: admin.userId };
}

/** Lowest-id active supervisor; falls back to lowest id if none active. */
async function pickKeptSupervisor(
  academyId: number,
  explicitId?: number,
): Promise<IdPair | null> {
  if (explicitId !== undefined) {
    const sup = await db.supervisor.findUnique({ where: { id: explicitId } });
    if (!sup || sup.academyId !== academyId)
      throw new Error(`Supervisor ${explicitId} does not belong to academy ${academyId}.`);
    return { id: sup.id, userId: sup.userId };
  }
  let sup = await db.supervisor.findFirst({
    where: { academyId, active: true },
    orderBy: { id: "asc" },
  });
  if (!sup)
    sup = await db.supervisor.findFirst({
      where: { academyId },
      orderBy: { id: "asc" },
    });
  return sup ? { id: sup.id, userId: sup.userId } : null;
}

async function loadMembers(academyId: number) {
  const [tutors, students, supervisors] = await Promise.all([
    db.tutor.findMany({ where: { academyId }, select: { id: true, userId: true } }),
    db.student.findMany({ where: { academyId }, select: { id: true, userId: true } }),
    db.supervisor.findMany({ where: { academyId }, select: { id: true, userId: true } }),
  ]);
  return { tutors, students, supervisors };
}

/** The exact filter used to delete/count notes that belong to this academy. */
function noteScope(
  academyId: number,
  academyUserIds: number[],
  tutorIds: number[],
  studentIds: number[],
) {
  return {
    OR: [
      { authorId: { in: academyUserIds } },
      { tutorId: { in: tutorIds } },
      { studentId: { in: studentIds } },
    ],
  };
}

// ---------------------------------------------------------------------------
// Counts (dry-run)
// ---------------------------------------------------------------------------

export async function academyCounts(academyId: number): Promise<AcademyCountSummary> {
  const academy = await loadAcademy(academyId);
  const admin = await loadAdmin(academyId);
  const keptSupervisor = await pickKeptSupervisor(academyId);
  const { tutors, students, supervisors } = await loadMembers(academyId);

  const keptSupervisorId = keptSupervisor?.id ?? 0;
  const usersToDelete = [
    ...tutors.map((t) => t.userId),
    ...students.map((s) => s.userId),
    ...supervisors.filter((s) => s.id !== keptSupervisorId).map((s) => s.userId),
  ];
  const academyUserIds = Array.from(
    new Set([
      admin.userId,
      keptSupervisor?.userId ?? 0,
      ...tutors.map((t) => t.userId),
      ...students.map((s) => s.userId),
      ...supervisors.map((s) => s.userId),
    ]).values(),
  ).filter((id) => id > 0);

  const tables: AcademyCountSummary["tables"] = {
    groupChatMessage: await db.groupChatMessage.count({
      where: { room: { academyId } },
    }),
    groupChatMember: await db.groupChatMember.count({
      where: { room: { academyId } },
    }),
    groupChatRoom: await db.groupChatRoom.count({ where: { academyId } }),
    chatMessage: await db.chatMessage.count({ where: { room: { academyId } } }),
    chatRoom: await db.chatRoom.count({ where: { academyId } }),
    homeworkSolution: await db.homeworkSolution.count({
      where: { participant: { session: { academyId } } },
    }),
    sessionReport: await db.sessionReport.count({
      where: { participant: { session: { academyId } } },
    }),
    assignment: await db.assignment.count({ where: { session: { academyId } } }),
    timeExtensionRequest: await db.timeExtensionRequest.count({
      where: { session: { academyId } },
    }),
    tutorAttendance: await db.tutorAttendance.count({
      where: { session: { academyId } },
    }),
    sessionParticipant: await db.sessionParticipant.count({
      where: { session: { academyId } },
    }),
    session: await db.session.count({ where: { academyId } }),
    recurringSchedule: await db.recurringSchedule.count({ where: { academyId } }),
    subscription: await db.subscription.count({
      where: { groupStudent: { group: { academyId } } },
    }),
    groupStudent: await db.groupStudent.count({ where: { group: { academyId } } }),
    group: await db.group.count({ where: { academyId } }),
    plan: await db.plan.count({ where: { academyId } }),
    revenue: await db.revenue.count({ where: { academyId } }),
    expense: await db.expense.count({ where: { academyId } }),
    studentReport: await db.studentReport.count({ where: { academyId } }),
    note: await db.note.count({
      where: noteScope(academyId, academyUserIds, tutors.map((t) => t.id), students.map((s) => s.id)),
    }),
    history: await db.history.count({ where: { academyId } }),
    tutorAvailability: await db.tutorAvailability.count({
      where: { tutor: { academyId } },
    }),
    studentAvailability: await db.studentAvailability.count({
      where: { student: { academyId } },
    }),
    featureUsage: await db.featureUsage.count({ where: { academyId } }),
    whatsAppMessage: await db.whatsAppMessage.count({ where: { academyId } }),
    academyCurrencyRate: await db.academyCurrencyRate.count({ where: { academyId } }),
    student: await db.student.count({ where: { academyId } }),
    tutor: await db.tutor.count({ where: { academyId } }),
    supervisor: await db.supervisor.count({
      where: { academyId, NOT: { id: keptSupervisorId } },
    }),
    pushSubscription: await db.pushSubscription.count({
      where: { userId: { in: usersToDelete } },
    }),
    user: await db.user.count({ where: { id: { in: usersToDelete } } }),
  };

  return {
    academyId: academy.id,
    academyName: academy.name,
    adminExists: true,
    keptSupervisor,
    supervisors: supervisors.length,
    tutors: tutors.length,
    students: students.length,
    profiledUsers: academyUserIds.length,
    usersToDelete: usersToDelete.length,
    tables,
  };
}

// ---------------------------------------------------------------------------
// Reset
// ---------------------------------------------------------------------------

export async function resetAcademy(
  academyId: number,
  opts: { keepSupervisorId?: number } = {},
): Promise<AcademyResetReport> {
  const academy = await loadAcademy(academyId);
  const admin = await loadAdmin(academyId);
  const keptSupervisor = await pickKeptSupervisor(academyId, opts.keepSupervisorId);
  const { tutors, students, supervisors } = await loadMembers(academyId);

  const keptSupervisorId = keptSupervisor?.id ?? 0;
  const usersToDelete = Array.from(
    new Set([
      ...tutors.map((t) => t.userId),
      ...students.map((s) => s.userId),
      ...supervisors.filter((s) => s.id !== keptSupervisorId).map((s) => s.userId),
    ]).values(),
  );
  const tutorIds = tutors.map((t) => t.id);
  const studentIds = students.map((s) => s.id);

  const academyUserIds = Array.from(
    new Set([
      admin.userId,
      keptSupervisor?.userId ?? 0,
      ...tutors.map((t) => t.userId),
      ...students.map((s) => s.userId),
      ...supervisors.map((s) => s.userId),
    ]).values(),
  ).filter((id) => id > 0);

  const deleted: Record<string, number> = {};

  // 1. Group chats
  deleted.groupChatMessage = (
    await db.groupChatMessage.deleteMany({ where: { room: { academyId } } })
  ).count;
  deleted.groupChatMember = (
    await db.groupChatMember.deleteMany({ where: { room: { academyId } } })
  ).count;
  deleted.groupChatRoom = (
    await db.groupChatRoom.deleteMany({ where: { academyId } })
  ).count;

  // 2. 1:1 tutor<->student chats
  deleted.chatMessage = (
    await db.chatMessage.deleteMany({ where: { room: { academyId } } })
  ).count;
  deleted.chatRoom = (await db.chatRoom.deleteMany({ where: { academyId } })).count;

  // 3. Sessions and everything attached to them
  deleted.homeworkSolution = (
    await db.homeworkSolution.deleteMany({
      where: { participant: { session: { academyId } } },
    })
  ).count;
  deleted.sessionReport = (
    await db.sessionReport.deleteMany({
      where: { participant: { session: { academyId } } },
    })
  ).count;
  deleted.assignment = (
    await db.assignment.deleteMany({ where: { session: { academyId } } })
  ).count;
  deleted.timeExtensionRequest = (
    await db.timeExtensionRequest.deleteMany({ where: { session: { academyId } } })
  ).count;
  deleted.tutorAttendance = (
    await db.tutorAttendance.deleteMany({ where: { session: { academyId } } })
  ).count;
  deleted.sessionParticipant = (
    await db.sessionParticipant.deleteMany({ where: { session: { academyId } } })
  ).count;
  deleted.session = (await db.session.deleteMany({ where: { academyId } })).count;
  deleted.recurringSchedule = (
    await db.recurringSchedule.deleteMany({ where: { academyId } })
  ).count;

  // 4. Groups and memberships
  deleted.subscription = (
    await db.subscription.deleteMany({
      where: { groupStudent: { group: { academyId } } },
    })
  ).count;
  deleted.groupStudent = (
    await db.groupStudent.deleteMany({ where: { group: { academyId } } })
  ).count;
  deleted.group = (await db.group.deleteMany({ where: { academyId } })).count;

  // 5. Financials
  deleted.plan = (await db.plan.deleteMany({ where: { academyId } })).count;
  deleted.revenue = (await db.revenue.deleteMany({ where: { academyId } })).count;
  deleted.expense = (await db.expense.deleteMany({ where: { academyId } })).count;

  // 6. Reports, notes, audit trail
  deleted.studentReport = (
    await db.studentReport.deleteMany({ where: { academyId } })
  ).count;
  deleted.note = (
    await db.note.deleteMany({
      where: noteScope(academyId, academyUserIds, tutorIds, studentIds),
    })
  ).count;
  deleted.history = (await db.history.deleteMany({ where: { academyId } })).count;

  // 7. Availability / usage / messaging / exchange rates
  deleted.tutorAvailability = (
    await db.tutorAvailability.deleteMany({ where: { tutor: { academyId } } })
  ).count;
  deleted.studentAvailability = (
    await db.studentAvailability.deleteMany({ where: { student: { academyId } } })
  ).count;
  deleted.featureUsage = (
    await db.featureUsage.deleteMany({ where: { academyId } })
  ).count;
  deleted.whatsAppMessage = (
    await db.whatsAppMessage.deleteMany({ where: { academyId } })
  ).count;
  deleted.academyCurrencyRate = (
    await db.academyCurrencyRate.deleteMany({ where: { academyId } })
  ).count;

  // 8. Core profiles (order matters for FK safety)
  deleted.student = (await db.student.deleteMany({ where: { academyId } })).count;
  deleted.tutor = (await db.tutor.deleteMany({ where: { academyId } })).count;
  deleted.supervisor = (
    await db.supervisor.deleteMany({
      where: { academyId, NOT: { id: keptSupervisorId } },
    })
  ).count;

  // 9. User accounts of the deleted profiles (only when every reference is gone)
  deleted.pushSubscription = (
    await db.pushSubscription.deleteMany({ where: { userId: { in: usersToDelete } } })
  ).count;
  deleted.user = (
    await db.user.deleteMany({ where: { id: { in: usersToDelete } } })
  ).count;

  // 10. Re-seed the blank academy
  await db.academySettings.upsert({
    where: { academyId },
    create: {
      academyId,
      tutorsCanCreateSessions: true,
      tutorsCanEditSessionTime: true,
    },
    update: {},
  });
  if (academy.defaultCurrencyId) {
    await db.academyCurrencyRate.upsert({
      where: {
        academyId_currencyId: {
          academyId,
          currencyId: academy.defaultCurrencyId,
        },
      },
      create: {
        academyId,
        currencyId: academy.defaultCurrencyId,
        rate: 1,
      },
      update: {},
    });
  }

  return {
    academyId: academy.id,
    academyName: academy.name,
    admin: { id: admin.id, userId: admin.userId },
    keptSupervisor,
    deleted,
  };
}