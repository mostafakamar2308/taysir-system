"use server";

import db from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import dayjs from "@/lib/dayjs";
import {
  AdminSessionParticipant,
  AttendanceStatus,
  SessionGroup,
} from "@/types/session";
import { Role } from "@/types/user";
import { getSessionStatus } from "@/lib/session";
import { StudentStatus } from "@/types/student";
import { recordStudentStatusChangeHistory } from "@/lib/history";
import { Prisma } from "@/generated/prisma/client";
import { getAcademySchedulingSettings } from "@/lib/academySettings";
import { getRemainingSessionsForStudents } from "./studentFinances";
import { trackFeature } from "@/lib/featureUsage";
import { withResult, fail } from "@/lib/action-result";
import {
  assertAcademyAccess,
  assertTutorInAcademy,
  requireRole,
  requireWritableRole,
} from "@/lib/authorization";
import { assertStudentCapacity } from "@/lib/entitlements";

async function getRemainingSessionsMap(
  studentIds: number[],
  groupId?: number,
): Promise<Map<number, number | null>> {
  const res = await getRemainingSessionsForStudents(studentIds, groupId);
  return res.ok ? res.data ?? new Map() : new Map();
}

async function promoteTrialStudents(
  tx: Prisma.TransactionClient,
  studentIds: number[],
  recordedBy: number,
  academyId: number,
) {
  if (studentIds.length === 0) return;
  const leads = await tx.student.findMany({
    where: {
      id: { in: studentIds },
      academyId,
      status: StudentStatus.lead,
    },
    select: { id: true, status: true },
  });
  if (leads.length === 0) return;

  await assertStudentCapacity(tx, academyId, leads.length);
  for (const student of leads) {
    const updated = await tx.student.updateMany({
      where: { id: student.id, status: StudentStatus.lead },
      data: { status: StudentStatus.trial },
    });
    if (updated.count > 0) {
      await recordStudentStatusChangeHistory(
        student.id,
        student.status,
        StudentStatus.trial,
        recordedBy,
        academyId,
        tx,
      );
    }
  }
}

type CreateSessionInput = {
  groupId?: number; // for group mode
  studentId?: number; // for private mode
  tutorId: number;
  date: string;
  startTime: string;
  duration: number;
  topic?: string;
  notes?: string;
  isTrial?: boolean;
  zoomUrl?: string | null;
};

type GroupWithMembers = Prisma.GroupGetPayload<{
  include: {
    members: {
      where: { active: true };
      include: { student: { include: { user: true } } };
    };
    currentTutor: {
      select: {
        id: true;
        defaultSupervisorId: true;
        baseHourlyRate: true;
        baseGroupHourlyRate: true;
      };
    };
  };
}>;

type ActiveMemberStudent = GroupWithMembers["members"][number]["student"];

export const createSession = withResult(async (input: CreateSessionInput) => {
  const currentUser = await requireWritableRole(Role.Admin, Role.Tutor);
  if (!currentUser.academyId) return fail("غير مصرح");
  await assertTutorInAcademy(input.tutorId, currentUser.academyId);

  // Tutor can only create sessions for themselves
  if (currentUser.role === Role.Tutor) {
    const tutor = await db.tutor.findUnique({
      where: { userId: currentUser.id },
      select: { id: true },
    });
    if (input.tutorId !== tutor?.id) {
      return fail("غير مصرح: يمكنك فقط إضافة حصص لنفسك");
    }

    const schedulingSettings = await getAcademySchedulingSettings(
      currentUser.academyId,
    );
    if (!schedulingSettings.tutorsCanCreateSessions) {
      return fail("غير مصرح: إضافة الحصص غير متاحة لك");
    }
  }

  if (input.zoomUrl && !input.zoomUrl.startsWith("https://")) {
    return fail("رابط غير صحيح");
  }

  if (
    !Number.isFinite(input.duration) ||
    input.duration < 15 ||
    input.duration > 480
  ) {
    return fail("المدة يجب أن تكون بين 15 و 480 دقيقة");
  }

  const start = dayjs.utc(input.startTime);
  const startDate = start.toDate();
  const computedEnd = start.add(input.duration, "minute").toDate();

  if (start.isBefore(dayjs()))
    return fail("لا يمكن أن تكون الحصة في الماضى");

  // ── Fetch group / student based on mode ─────────────────
  let group: GroupWithMembers;
  let students: ActiveMemberStudent[];
  let studentIds: number[];

  if (input.groupId) {
    group = (await db.group.findUnique({
      where: { id: input.groupId },
      include: {
        members: {
          where: { active: true },
          include: { student: { include: { user: true } } },
        },
        currentTutor: {
          select: {
            id: true,
            defaultSupervisorId: true,
            baseHourlyRate: true,
            baseGroupHourlyRate: true,
          },
        },
      },
    })) as GroupWithMembers; // Prisma returns the exact shape, cast is safe

    if (!group || group.academyId !== currentUser.academyId)
      return fail("المجموعة غير موجودة");
    students = group.members.map((m) => m.student);
    studentIds = students.map((s) => s.id);
  } else if (input.studentId) {
    const student = await db.student.findUnique({
      where: { id: input.studentId },
      include: { user: true },
    });
    if (!student || student.academyId !== currentUser.academyId)
      return fail("الطالب غير موجود");

    students = [student];
    studentIds = [student.id];

    // Find or create a private group – keep group non‑nullable
    const existingGroup = (await db.group.findFirst({
      where: {
        currentTutorId: input.tutorId,
        academyId: currentUser.academyId!,
        active: true,
      },
      include: {
        members: {
          where: { active: true },
          include: { student: { include: { user: true } } },
        },
        currentTutor: {
          select: {
            id: true,
            defaultSupervisorId: true,
            baseHourlyRate: true,
            baseGroupHourlyRate: true,
          },
        },
      },
    })) as GroupWithMembers | null;

    if (existingGroup) {
      group = existingGroup;
    } else {
      group = (await db.group.create({
        data: {
          title: `خاص - ${student.user.name}`,
          academyId: currentUser.academyId!,
          currentTutorId: input.tutorId,
        },
        include: {
          members: {
            where: { active: true },
            include: { student: { include: { user: true } } },
          },
          currentTutor: {
            select: {
              id: true,
              defaultSupervisorId: true,
              baseHourlyRate: true,
              baseGroupHourlyRate: true,
            },
          },
        },
      })) as GroupWithMembers;
    }

    // Ensure the student is an active member
    const existing = await db.groupStudent.findFirst({
      where: { groupId: group.id, studentId: input.studentId },
    });
    if (!existing) {
      await db.groupStudent.create({
        data: { groupId: group.id, studentId: input.studentId },
      });
    } else if (!existing.active) {
      await db.groupStudent.update({
        where: { id: existing.id },
        data: { active: true, leftAt: null },
      });
    }
  } else {
    return fail("يجب اختيار مجموعة أو طالب");
  }

  // ── Conflict check ──────────────────────────────────────
  const conflicts = await db.session.findMany({
    where: {
      OR: [
        { tutorId: input.tutorId },
        { participants: { some: { studentId: { in: studentIds } } } },
      ],
      startTime: { lt: computedEnd },
      cancelledBy: null,
    },
    include: {
      participants: { include: { student: { include: { user: true } } } },
      group: { include: { currentTutor: { include: { user: true } } } },
    },
  });

  const overlapping = conflicts.filter((s) => {
    const sEnd = dayjs(s.startTime).add(s.durationMinutes, "minute").toDate();
    return sEnd > startDate;
  });

  if (overlapping.length > 0) {
    const conflictNames = overlapping.flatMap((c) =>
      c.participants.map((p) => p.student.user.name),
    );
    return fail(`تعارض في المواعيد: ${conflictNames.join("، ")}`);
  }

  // ── Trial status change ─────────────────────────────────
  if (input.isTrial) {
    await db.$transaction((tx) =>
      promoteTrialStudents(
        tx,
        studentIds,
        currentUser.id,
        currentUser.academyId!,
      ),
    );
  }

  // ── Supervisor ──────────────────────────────────────────
  // Supervisor is optional — if none exists, the session is created without one.
  const supervisorId =
    group.currentTutor.defaultSupervisorId ??
    (
      await db.supervisor.findFirst({
        where: { academyId: currentUser.academyId!, active: true },
        select: { id: true },
      })
    )?.id ??
    null;

  // ── Effective tutor rate ────────────────────────────────
  const isPrivate = students.length === 1;
  const effectiveRate =
    group.tutorHourlyRate ??
    (isPrivate
      ? group.currentTutor.baseHourlyRate
      : group.currentTutor.baseGroupHourlyRate) ??
    0;

  // ── Tutor zoomUrl ───────────────────────────────────────
  // Sessions start without a meeting link; it's added during creation or later.
  const zoomUrl = input.zoomUrl ?? null;

  // ── Per-student price (frozen at scheduling) ─────────────
  const priceByStudent = new Map<number, number>();
  for (const m of group.members) {
    priceByStudent.set(
      m.studentId,
      m.customSessionPrice ?? group.studentSessionPrice ?? 0,
    );
  }
  const defaultPrice = group.studentSessionPrice ?? 0;

  // ── Remaining-session warnings (informational, never blocks) ──
  const warnings: string[] = [];
  if (!input.isTrial) {
    const remaining = await getRemainingSessionsMap(studentIds, group!.id);
    const noBalance = students.filter((s) => {
      const r = remaining.get(s.id);
      return r != null && r <= 0;
    });
    if (noBalance.length > 0) {
      warnings.push(
        `لا توجد حصص متبقية للطلاب: ${noBalance
          .map((s) => s.user.name ?? "طالب")
          .join("، ")}`,
      );
    }
  }

  // ── Create session + participants ──────────────────────
  const session = await db.$transaction(async (tx) => {
    const created = await tx.session.create({
      data: {
        startTime: startDate,
        durationMinutes: input.duration,
        groupId: group!.id,
        tutorId: input.tutorId,
        tutorRate: effectiveRate,
        supervisorId,
        academyId: currentUser.academyId!,
        topic: input.topic,
        notes: input.notes,
        isTrial: input.isTrial ?? false,
        zoomUrl,
      },
    });

    await tx.sessionParticipant.createMany({
      data: studentIds.map((studentId) => ({
        sessionId: created.id,
        studentId,
        price: input.isTrial
          ? 0
          : (priceByStudent.get(studentId) ?? defaultPrice),
        paymentStatus: 0,
      })),
    });

    return created;
  });

  revalidatePath("/ar/dashboard/sessions");
  revalidatePath("/ar/dashboard/tutor/sessions");
  await trackFeature(currentUser.academyId, "session_created", 1);
  return { ...session, warnings };
});

export type UpdateSessionInput = {
  id: number;
  date?: string; // unused in logic, but passed from dialog
  startTime?: string; // ISO UTC
  duration?: number;
  topic?: string;
  notes?: string;
  isTrial?: boolean;
  tutorId?: number; // may override
  zoomUrl?: string | null;
  recordingLink?: string | null;
};

export const updateSession = withResult(async (input: UpdateSessionInput) => {
  const currentUser = await requireWritableRole(Role.Admin, Role.Tutor);
  if (!currentUser.academyId) return fail("غير مصرح");

  const existing = await db.session.findUnique({
    where: { id: input.id },
    include: {
      group: { select: { currentTutorId: true } },
      participants: { select: { studentId: true } },
    },
  });
  if (!existing) return fail("الجلسة غير موجودة");
  assertAcademyAccess(currentUser, existing.academyId);
  if (
    currentUser.role === Role.Tutor &&
    (currentUser.tutorId == null || existing.tutorId !== currentUser.tutorId)
  ) {
    return fail("غير مصرح");
  }
  if (input.tutorId !== undefined) {
    await assertTutorInAcademy(input.tutorId, currentUser.academyId);
    if (
      currentUser.role === Role.Tutor &&
      input.tutorId !== currentUser.tutorId
    ) {
      return fail("غير مصرح");
    }
  }

  // Tutors may only edit their own sessions and cannot change times
  // when the academy disables it (topic/notes edits remain allowed).
  if (currentUser.role === Role.Tutor) {
    const tutor = await db.tutor.findUnique({
      where: { userId: currentUser.id },
      select: { id: true },
    });
    if (existing.tutorId !== tutor?.id) return fail("غير مصرح");

    if (input.duration !== undefined) {
      return fail("غير مصرح: تعديل مدة الحصة غير متاح لك");
    }

    const changesTime = input.startTime !== undefined;
    if (changesTime) {
      const schedulingSettings = await getAcademySchedulingSettings(
        currentUser.academyId,
      );
      if (!schedulingSettings.tutorsCanEditSessionTime) {
        return fail("غير مصرح: تعديل مواعيد الحصص غير متاح لك");
      }
    }
  }

  if (input.zoomUrl && !input.zoomUrl.startsWith("https://")) {
    return fail("رابط غير صحيح");
  }

  if (input.recordingLink && !input.recordingLink.startsWith("https://")) {
    return fail("رابط غير صحيح");
  }

  const newStart = input.startTime
    ? dayjs.utc(input.startTime).toDate()
    : existing.startTime;
  const newDuration = input.duration ?? existing.durationMinutes;

  // Re-check conflicts when the time window of the session changes.
  if (input.startTime !== undefined || input.duration !== undefined) {
    const computedEnd = dayjs(newStart).add(newDuration, "minute").toDate();
    const studentIds = existing.participants.map((p) => p.studentId);

    const conflicts = await db.session.findMany({
      where: {
        OR: [
          { tutorId: existing.tutorId },
          { participants: { some: { studentId: { in: studentIds } } } },
        ],
        startTime: { lt: computedEnd },
        cancelledBy: null,
        id: { not: existing.id },
      },
      select: { startTime: true, durationMinutes: true },
    });
    const overlapping = conflicts.filter((s) => {
      const sEnd = dayjs(s.startTime).add(s.durationMinutes, "minute").toDate();
      return sEnd > newStart;
    });
    if (overlapping.length > 0) {
      return fail("تعارض في المواعيد: لا يمكن تعديل الحصة لتتداخل مع حصة أخرى");
    }
  }

  const data: Record<string, unknown> = {
    startTime: newStart,
    durationMinutes: newDuration,
    topic: input.topic,
    notes: input.notes,
    isTrial: input.isTrial,
  };
  if (input.tutorId !== undefined) data.tutorId = input.tutorId;
  if (input.zoomUrl !== undefined) data.zoomUrl = input.zoomUrl ?? null;
  if (input.recordingLink !== undefined)
    data.recordingLink = input.recordingLink ?? null;

  await db.session.update({
    where: { id: input.id },
    data,
  });

  revalidatePath("/ar/dashboard/sessions");
});

export const updateAttendance = withResult(async (
  participantId: number,
  studentStatus: AttendanceStatus,
  reason?: string,
) => {
    const actor = await requireWritableRole(Role.Admin, Role.Tutor);
    const participant = await db.sessionParticipant.findUnique({
      where: { id: participantId },
      include: { session: true },
    });
    if (!participant) return fail("المشارك غير موجود");
    if (!actor.academyId || participant.session.academyId !== actor.academyId) {
      return fail("غير مصرح");
    }
    if (
      actor.role === Role.Tutor &&
      (actor.tutorId == null || participant.session.tutorId !== actor.tutorId)
    ) {
      return fail("غير مصرح");
    }

    await db.sessionParticipant.update({
      where: { id: participantId },
      data: {
        studentAttendanceStatus: studentStatus,
        reason: reason ?? null,
      },
    });

    revalidatePath("/ar/dashboard/sessions");
    return participant;
});

export const getSessionDetailsForManagement = withResult(async (
  sessionId: number,
) => {
    const actor = await requireRole(Role.Admin, Role.Supervisor, Role.Tutor);
    const session = await db.session.findUnique({
      where: { id: sessionId },
      include: {
        group: { select: { id: true, title: true } },
        tutor: {
          select: {
            id: true,
            defaultSupervisorId: true,
            user: { select: { name: true } },
          },
        },
        supervisor: {
          select: { id: true, user: { select: { name: true } } },
        },
        participants: {
          include: {
            student: { select: { id: true, user: { select: { name: true } } } },
            report: true,
            homeworkSolutions: true, // if you need them for the assignment tab, otherwise can omit
          },
        },
        assignment: {
          include: {
            solutions: {
              include: {
                participant: { select: { id: true } },
              },
            },
          },
        },
        tutorAttendance: {
          include: {
            supervisor: { select: { user: { select: { name: true } } } },
          },
        },
      },
    });

    if (!session) return null;
    if (!actor.academyId || session.academyId !== actor.academyId) {
      return fail("غير مصرح");
    }
    if (
      actor.role === Role.Tutor &&
      (actor.tutorId == null || session.tutorId !== actor.tutorId)
    ) {
      return fail("غير مصرح");
    }
    if (actor.role === Role.Supervisor) {
      const supervisor = await db.supervisor.findUnique({
        where: { userId: actor.id },
        select: { id: true, academyId: true },
      });
      if (!supervisor || supervisor.academyId !== actor.academyId) {
        return fail("غير مصرح");
      }
      if (
        session.supervisorId !== supervisor.id &&
        session.tutor.defaultSupervisorId !== supervisor.id
      ) {
        return fail("غير مصرح");
      }
    }

    const endTime = dayjs(session.startTime)
      .add(session.durationMinutes, "minute")
      .toISOString();

    const participants: AdminSessionParticipant[] = session.participants.map(
      (p) => {
        const solution = session.assignment?.solutions.find(
          (s) => s.participantId === p.id,
        );
        return {
          id: p.id,
          studentId: p.studentId,
          name: p.student.user.name ?? "",
          status: p.studentAttendanceStatus, // AttendanceStatus | null
          reason: p.reason,
          price: p.price,
          paymentStatus: p.paymentStatus,
          report: p.report
            ? {
                id: p.report.id,
                rating: p.report.rating,
                outcome: p.report.outcomes, // note: field name changed from 'outcomes'
                strengths: p.report.strengths,
                weaknesses: p.report.weaknesses,
                nextGoals: p.report.nextGoals,
                comments: p.report.comments,
              }
            : null,
          homeworkSolution: solution
            ? {
                id: solution.id,
                assignmentId: solution.assignmentId,
                participantId: solution.participantId,
                fileUrl: `/api/file/solution/${solution.id}`,
                score: solution.score,
                feedback: solution.feedback,
                submittedAt: solution.submittedAt.toISOString(),
                gradedAt: solution.gradedAt?.toISOString() ?? null,
                gradedBy: solution.gradedBy,
              }
            : null,
        };
      },
    );

    return {
      id: session.id,
      startTime: session.startTime.toISOString(),
      endTime,
      durationMinutes: session.durationMinutes,
      topic: session.topic,
      isTrial: session.isTrial,
      cancelledBy: session.cancelledBy,

      status: getSessionStatus(session),

      zoomUrl: session.zoomUrl,
      recordingLink: session.recordingLink,

      groupId: session.groupId,
      groupName: session.group.title,

      tutorId: session.tutorId,
      tutorName: session.tutor.user.name ?? "",
      tutorRate: session.tutorRate,

      tutorAttendance: session.tutorAttendance
        ? {
            id: session.tutorAttendance.id,
            name: session.tutorAttendance.supervisor?.user.name ?? null,
            status: session.tutorAttendance.status,
            notes: session.tutorAttendance.notes,
            reviewedAt: session.tutorAttendance.reviewedAt?.toISOString() ?? null,
          }
        : null,

      supervisorId: session.supervisorId,
      supervisorName: session.supervisor?.user.name ?? "",

      participants,
      assignment: session.assignment
        ? {
            id: session.assignment.id,
            title: session.assignment.title,
            description: session.assignment.description,
            deadline: session.assignment.deadline?.toISOString() ?? "",
            maxScore: session.assignment.maxScore,
            fileUrl: `/api/file/assignment/${session.assignment.id}`,
          }
        : null,

      recurringScheduleId: session.recurringScheduleId,

      createdAt: session.createdAt.toISOString(),
    };
});

export const cancelSession = withResult(async (sessionId: number, _cancelledBy: number) => {
  void _cancelledBy;
  const actor = await requireWritableRole(Role.Admin, Role.Tutor);
  if (!actor.academyId) return fail("غير مصرح");

  const session = await db.session.findUnique({
    where: { id: sessionId },
    include: { participants: true },
  });
  if (!session || session.academyId !== actor.academyId)
    return fail("الحصة غير موجودة");
  if (session.cancelledBy !== null)
    return fail("لا يمكن إلغاء هذه الحصة");
  if (
    actor.role === Role.Tutor &&
    (actor.tutorId == null || session.tutorId !== actor.tutorId)
  ) {
    return fail("غير مصرح");
  }

  await db.session.update({
    where: { id: sessionId },
    data: { cancelledBy: actor.id },
  });

  revalidatePath("/ar/dashboard/sessions");
  for (const p of session.participants) {
    revalidatePath(`/ar/dashboard/students/${p.studentId}`);
  }
});

export const deleteSession = withResult(async (sessionId: number) => {
  const actor = await requireWritableRole(Role.Admin, Role.Tutor);
  if (!actor.academyId) return fail("غير مصرح");

  const session = await db.session.findUnique({
    where: { id: sessionId },
  });
  if (!session || session.academyId !== actor.academyId)
    return fail("الحصة غير موجودة");
  if (session.cancelledBy !== null) return fail("الحصة ملغية بالفعل");
  if (
    actor.role === Role.Tutor &&
    (actor.tutorId == null || session.tutorId !== actor.tutorId)
  ) {
    return fail("غير مصرح");
  }

  await db.session.update({
    where: { id: sessionId },
    data: { cancelledBy: actor.id },
  });

  revalidatePath("/ar/dashboard/sessions");
});

type CreateMultipleSessionsInput = {
  groupId?: number;
  studentId?: number;
  tutorId: number;
  startTimes: string[]; // full UTC ISO strings (one per session)
  duration: number;
  topic?: string;
  notes?: string;
  isTrial?: boolean;
  zoomUrl?: string | null;
};

type BatchResult = {
  created: { id: number; startTime: string }[];
  skipped: { date: string; reason: string }[];
};

export const createMultipleSessions = withResult(
  async (input: CreateMultipleSessionsInput): Promise<BatchResult> => {
    const currentUser = await requireWritableRole(Role.Admin, Role.Tutor);
    if (!currentUser.academyId) return fail("غير مصرح");
    await assertTutorInAcademy(input.tutorId, currentUser.academyId);

    if (currentUser.role === Role.Tutor) {
      const tutor = await db.tutor.findUnique({
        where: { userId: currentUser.id },
        select: { id: true },
      });
      if (input.tutorId !== tutor?.id) {
        return fail("غير مصرح: يمكنك فقط إضافة حصص لنفسك");
      }

      const schedulingSettings = await getAcademySchedulingSettings(
        currentUser.academyId,
      );
      if (!schedulingSettings.tutorsCanCreateSessions) {
        return fail("غير مصرح: إضافة الحصص غير متاحة لك");
      }
    }

    if (!input.startTimes || input.startTimes.length === 0) {
      return fail("يجب اختيار تاريخ واحد على الأقل");
    }

    if (input.startTimes.length > 31) {
      return fail("لا يمكن إنشاء أكثر من 31 حصة في المرة الواحدة");
    }

    if (!input.startTimes.every((iso) => dayjs.utc(iso).isValid())) {
      return fail("وقت البدء غير صحيح");
    }
    if (!Number.isFinite(input.duration) || input.duration < 15 || input.duration > 480) {
      return fail("المدة يجب أن تكون بين 15 و 480 دقيقة");
    }

    const seenStartTimes = new Set<number>();
    const uniqueStartTimes = input.startTimes.filter((iso) => {
      const key = dayjs.utc(iso).valueOf();
      if (seenStartTimes.has(key)) return false;
      seenStartTimes.add(key);
      return true;
    });
    const result: BatchResult = { created: [], skipped: [] };

    for (const startISO of uniqueStartTimes) {
      const start = dayjs.utc(startISO);
      const dateStr = start.format("YYYY-MM-DD");

      if (start.isBefore(dayjs())) {
        result.skipped.push({ date: dateStr, reason: "التاريخ في الماضي" });
        continue;
      }

      let group: GroupWithMembers;
      let students: ActiveMemberStudent[];
      let studentIds: number[];

      if (input.groupId) {
        const g = (await db.group.findUnique({
          where: { id: input.groupId },
          include: {
            members: {
              where: { active: true },
              include: { student: { include: { user: true } } },
            },
            currentTutor: {
              select: {
                id: true,
                defaultSupervisorId: true,
                baseHourlyRate: true,
                baseGroupHourlyRate: true,
              },
            },
          },
        })) as GroupWithMembers | null;

        if (!g || g.academyId !== currentUser.academyId) {
          result.skipped.push({ date: dateStr, reason: "المجموعة غير موجودة" });
          continue;
        }
        group = g;
        students = group.members.map((m) => m.student);
        studentIds = students.map((s) => s.id);
      } else if (input.studentId) {
        const student = await db.student.findUnique({
          where: { id: input.studentId },
          include: { user: true },
        });
        if (!student || student.academyId !== currentUser.academyId) {
          result.skipped.push({ date: dateStr, reason: "الطالب غير موجود" });
          continue;
        }

        students = [student];
        studentIds = [student.id];

        const existingGroup = (await db.group.findFirst({
          where: {
            currentTutorId: input.tutorId,
            academyId: currentUser.academyId!,
            active: true,
          },
          include: {
            members: {
              where: { active: true },
              include: { student: { include: { user: true } } },
            },
            currentTutor: {
              select: {
                id: true,
                defaultSupervisorId: true,
                baseHourlyRate: true,
                baseGroupHourlyRate: true,
              },
            },
          },
        })) as GroupWithMembers | null;

        if (existingGroup) {
          group = existingGroup;
        } else {
          group = (await db.group.create({
            data: {
              title: `خاص - ${student.user.name}`,
              academyId: currentUser.academyId!,
              currentTutorId: input.tutorId,
            },
            include: {
              members: {
                where: { active: true },
                include: { student: { include: { user: true } } },
              },
              currentTutor: {
                select: {
                  id: true,
                  defaultSupervisorId: true,
                  baseHourlyRate: true,
                  baseGroupHourlyRate: true,
                },
              },
            },
          })) as GroupWithMembers;
        }

        const existing = await db.groupStudent.findFirst({
          where: { groupId: group.id, studentId: input.studentId },
        });
        if (!existing) {
          await db.groupStudent.create({
            data: { groupId: group.id, studentId: input.studentId },
          });
        } else if (!existing.active) {
          await db.groupStudent.update({
            where: { id: existing.id },
            data: { active: true, leftAt: null },
          });
        }
      } else {
        result.skipped.push({ date: dateStr, reason: "يجب اختيار مجموعة أو طالب" });
        continue;
      }

      const computedEnd = start.add(input.duration, "minute").toDate();

      const conflicts = await db.session.findMany({
        where: {
          OR: [
            { tutorId: input.tutorId },
            { participants: { some: { studentId: { in: studentIds } } } },
          ],
          startTime: { lt: computedEnd },
          cancelledBy: null,
        },
        select: { startTime: true, durationMinutes: true },
      });

      const overlapping = conflicts.filter((s) => {
        const sEnd = dayjs(s.startTime).add(s.durationMinutes, "minute").toDate();
        return sEnd > start.toDate();
      });

      if (overlapping.length > 0) {
        result.skipped.push({ date: dateStr, reason: "تعارض في المواعيد" });
        continue;
      }

      const supervisorId =
        group!.currentTutor.defaultSupervisorId ??
        (
          await db.supervisor.findFirst({
            where: { academyId: currentUser.academyId!, active: true },
            select: { id: true },
          })
        )?.id ??
        null;

      const isPrivate = students.length === 1;
      const effectiveRate =
        group!.tutorHourlyRate ??
        (isPrivate
          ? group!.currentTutor.baseHourlyRate
          : group!.currentTutor.baseGroupHourlyRate) ??
        0;

      const zoomUrl = input.zoomUrl ?? null;

      const priceByStudent = new Map<number, number>();
      for (const m of group!.members) {
        priceByStudent.set(
          m.studentId,
          m.customSessionPrice ?? group!.studentSessionPrice ?? 0,
        );
      }
      const defaultPrice = group!.studentSessionPrice ?? 0;

      const session = await db.$transaction(async (tx) => {
        if (input.isTrial) {
          await promoteTrialStudents(
            tx,
            studentIds,
            currentUser.id,
            currentUser.academyId!,
          );
        }
        const created = await tx.session.create({
          data: {
            startTime: start.toDate(),
            durationMinutes: input.duration,
            groupId: group!.id,
            tutorId: input.tutorId,
            tutorRate: effectiveRate,
            supervisorId,
            academyId: currentUser.academyId!,
            topic: input.topic,
            notes: input.notes,
            isTrial: input.isTrial ?? false,
            zoomUrl,
          },
        });

        await tx.sessionParticipant.createMany({
          data: studentIds.map((studentId) => ({
            sessionId: created.id,
            studentId,
            price: input.isTrial
              ? 0
              : (priceByStudent.get(studentId) ?? defaultPrice),
            paymentStatus: 0,
          })),
        });

        return created;
      });

      result.created.push({
        id: session.id,
        startTime: session.startTime.toISOString(),
      });
    }

    revalidatePath("/ar/dashboard/sessions");
    revalidatePath("/ar/dashboard/tutor/sessions");
    revalidatePath("/ar/dashboard/supervisor/sessions");
    await trackFeature(currentUser.academyId, "session_created", result.created.length);
    return result;
  },
);

export const getSessionFormOptions = withResult(async (
  academyId: number,
  tutorId?: number,
) => {
    const currentUser = await requireRole(Role.Admin, Role.Tutor);
    if (!currentUser.academyId || currentUser.academyId !== academyId)
      return fail("غير مصرح");
    if (
      currentUser.role === Role.Tutor &&
      tutorId !== undefined &&
      currentUser.tutorId !== tutorId
    ) {
      return fail("غير مصرح");
    }

    const groupWhere = {
      academyId,
      active: true,
      ...(tutorId ? { currentTutorId: tutorId } : {}),
    };

    const [groups, tutors, students] = await Promise.all([
      db.group.findMany({
        where: groupWhere,
        include: {
          currentTutor: {
            select: { id: true, user: { select: { name: true } } },
          },
          members: {
            where: { active: true },
            include: {
              student: {
                select: {
                  id: true,
                  user: { select: { name: true } },
                },
              },
            },
          },
        },
        orderBy: { title: "asc" },
      }),
      db.tutor.findMany({
        where: {
          academyId,
          active: true,
          ...(tutorId ? { id: tutorId } : {}),
        },
        select: { id: true, user: { select: { name: true } } },
        orderBy: { user: { name: "asc" } },
      }),
      db.student.findMany({
        where: { academyId },
        select: {
          id: true,
          user: { select: { name: true } },
        },
        orderBy: { user: { name: "asc" } },
      }),
    ]);

    // Total remaining across all groups (used for private sessions).
    const remainingMap = await getRemainingSessionsMap(
      students.map((s) => s.id),
    );

    // Per-group remaining sessions so group sessions warn based on the balance
    // within the selected group's subscription, not totals across other groups.
    const groupOptions: SessionGroup[] = [];
    for (const g of groups) {
      const memberIds = g.members.map((m) => m.student.id);
      const perGroupMap = await getRemainingSessionsMap(memberIds, g.id);
      groupOptions.push({
        id: g.id,
        title: g.title,
        tutorId: g.currentTutor.id,
        tutorName: g.currentTutor.user.name ?? "",
        active: g.active,
        activeMembers: g.members.map((m) => ({
          id: m.student.id,
          name: m.student.user.name ?? "",
          sessionsRemaining: perGroupMap.get(m.student.id) ?? null,
        })),
      });
    }

    const tutorOptions = tutors.map((t) => ({
      id: t.id,
      name: t.user.name ?? "",
    }));

    const studentOptions = students.map((s) => ({
      id: s.id,
      name: s.user.name ?? "",
      sessionsRemaining: remainingMap.get(s.id) ?? null,
    }));

    return { groups: groupOptions, tutors: tutorOptions, students: studentOptions };
});
