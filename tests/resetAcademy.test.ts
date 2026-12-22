import { describe, it, expect, beforeEach, afterEach } from "vitest";
import db from "@/lib/prisma";
import { seed, cleanupWorld, addSubscription, isoFuture } from "./helpers/seed";
import type { TestWorld } from "./helpers/seed";
import { academyCounts, resetAcademy } from "@/lib/resetAcademy";
import { Role } from "@/types/user";
import { privateRoomPairFields } from "@/lib/chat";

const makeName = (label: string) => `${label}-${Date.now()}-${Math.random()}`;

async function createExtraSupervisor(w: TestWorld) {
  const user = await db.user.create({
    data: { name: "EXTRA-SUP", username: makeName("EXTRA-SUP"), password: "x", role: Role.Supervisor },
  });
  return db.supervisor.create({
    data: { userId: user.id, academyId: w.academyId, active: true },
  });
}

describe("resetAcademy", () => {
  let w: TestWorld;

  beforeEach(async () => {
    w = await seed();
  });

  afterEach(async () => {
    await cleanupWorld(w);
  });

  it("reports (dry-run) the rows owned by an academy without changing anything", async () => {
    const extraSup = await createExtraSupervisor(w);
    void extraSup;

    const sess = await db.session.create({
      data: {
        startTime: isoFuture(),
        durationMinutes: 60,
        groupId: w.groupAId,
        tutorId: w.tutorId,
        tutorRate: 40,
        academyId: w.academyId,
        supervisorId: w.supervisorId,
      },
    });
    await db.sessionParticipant.create({
      data: { sessionId: sess.id, studentId: w.student1Id },
    });
    await db.revenue.create({
      data: {
        amount: 100,
        currencyId: w.currencyId,
        academyId: w.academyId,
        studentId: w.student1Id,
      },
    });
    await addSubscription(w, w.groupAId, w.student1Id, 8);

    const summary = await academyCounts(w.academyId);

    expect(summary.supervisors).toBe(2);
    expect(summary.tutors).toBe(2);
    expect(summary.students).toBe(3);
    expect(summary.usersToDelete).toBe(2 + 3 + 1); // tutors + students + extra supervisor

    // Dry-run must not delete anything.
    expect(
      await db.group.findMany({
        where: { academyId: w.academyId },
        select: { id: true },
      }),
    ).toHaveLength(4);
    expect(summary.tables.session).toBe(1);
    expect(summary.tables.sessionParticipant).toBe(1);
    expect(summary.tables.revenue).toBe(1);
    expect(summary.tables.subscription).toBe(1);
    expect(await db.revenue.count({ where: { academyId: w.academyId } })).toBe(1);
  });

  it("keeps the academy, admin, and one supervisor while wiping all academy data", async () => {
    const extraSup = await createExtraSupervisor(w);
    const currencyId = w.currencyId;

    // Group chats
    const gcr = await db.groupChatRoom.create({
      data: { groupId: w.groupAId, academyId: w.academyId },
    });
    await db.groupChatMember.create({
      data: { roomId: gcr.id, userId: w.tutor.userId },
    });
    await db.groupChatMessage.create({
      data: { roomId: gcr.id, senderId: w.tutor.userId, content: "hi" },
    });

    // Private tutor<->student chat
    const cr = await db.chatRoom.create({
      data: {
        ...privateRoomPairFields(w.tutor.userId, w.student1UserId),
        academyId: w.academyId,
      },
    });
    await db.chatMessage.create({
      data: { roomId: cr.id, senderId: w.tutor.userId, content: "yo" },
    });

    // Plans / revenues / expenses
    const plan = await db.plan.create({
      data: { title: "P1", sessionCount: 8, price: 100, currencyId, academyId: w.academyId },
    });
    await db.revenue.create({
      data: {
        amount: 100,
        currencyId,
        academyId: w.academyId,
        studentId: w.student1Id,
        planId: plan.id,
      },
    });
    await db.expense.create({
      data: {
        date: new Date(),
        description: "x",
        amount: 5,
        currencyId,
        academyId: w.academyId,
        tutorId: w.tutorId,
        recordedBy: w.tutor.userId,
      },
    });

    // Reports / notes / history
    await db.studentReport.create({
      data: {
        studentId: w.student1Id,
        academyId: w.academyId,
        title: "R1",
        createdById: w.tutor.userId,
      },
    });
    await db.note.create({
      data: {
        content: "tutor note",
        targetType: 1,
        targetId: 1,
        authorId: w.tutor.userId,
        tutorId: w.tutorId,
        studentId: w.student1Id,
      },
    });
    await db.note.create({
      data: {
        content: "supervisor note about a student",
        targetType: 2,
        targetId: 2,
        authorId: w.supervisorUserId,
        studentId: w.student1Id,
      },
    });
    await db.history.create({
      data: {
        targetType: 1,
        targetId: 1,
        action: 1,
        recordedBy: w.tutor.userId,
        recorderType: 1,
        academyId: w.academyId,
      },
    });

    // Availabilities / messaging / usage
    await db.tutorAvailability.create({
      data: {
        tutorId: w.tutorId,
        dayOfWeek: 0,
        startTime: new Date(),
        endTime: new Date(),
      },
    });
    await db.studentAvailability.create({
      data: {
        studentId: w.student1Id,
        dayOfWeek: 0,
        startTime: new Date(),
        endTime: new Date(),
      },
    });
    await db.whatsAppMessage.create({
      data: {
        academyId: w.academyId,
        remoteJid: "123",
        type: "text",
        status: "sent",
        content: "hi",
      },
    });
    await db.featureUsage.create({
      data: { academyId: w.academyId, feature: "sessions", period: "2026-09" },
    });

    // Sessions + attachments
    const sess = await db.session.create({
      data: {
        startTime: isoFuture(),
        durationMinutes: 60,
        groupId: w.groupAId,
        tutorId: w.tutorId,
        tutorRate: 40,
        academyId: w.academyId,
        supervisorId: w.supervisorId,
      },
    });
    const sp = await db.sessionParticipant.create({
      data: { sessionId: sess.id, studentId: w.student1Id },
    });
    await db.sessionReport.create({ data: { participantId: sp.id, rating: 5 } });
    await db.tutorAttendance.create({
      data: { sessionId: sess.id, status: 1, reviewedBy: w.supervisorId },
    });
    await db.timeExtensionRequest.create({
      data: {
        sessionId: sess.id,
        requestedById: w.tutor.userId,
        addedMinutes: 15,
        requestedEndTime: new Date(),
      },
    });
    const assignment = await db.assignment.create({
      data: {
        sessionId: sess.id,
        filePath: "/a",
        originalFileName: "a.pdf",
        fileSize: 1,
        mimeType: "pdf",
      },
    });
    await db.homeworkSolution.create({
      data: {
        assignmentId: assignment.id,
        participantId: sp.id,
        filePath: "/b",
        originalFileName: "b.pdf",
        fileSize: 1,
        mimeType: "pdf",
      },
    });
    await db.recurringSchedule.create({
      data: {
        groupId: w.groupAId,
        tutorId: w.tutorId,
        academyId: w.academyId,
        dayOfWeek: 0,
        startTime: new Date(),
        durationMinutes: 60,
      },
    });
    await addSubscription(w, w.groupAId, w.student1Id, 8);
    await db.pushSubscription.create({
      data: {
        userId: w.tutor.userId,
        endpoint: `https://example.com/push/${Date.now()}`,
        p256dh: "aaaa",
        auth: "bbbb",
      },
    });

    const report = await resetAcademy(w.academyId);

    // Academy + admin + single supervisor retained.
    expect(report.academyId).toBe(w.academyId);
    expect(report.admin.userId).toBe(w.admin.userId);
    expect(report.keptSupervisor?.id).toBe(w.supervisorId); // lowest active id

    expect(
      await db.academy.findUnique({ where: { id: w.academyId } }),
    ).not.toBeNull();
    expect(await db.admin.findUnique({ where: { academyId: w.academyId } })).toMatchObject({
      userId: w.admin.userId,
    });
    const sups = await db.supervisor.findMany({ where: { academyId: w.academyId } });
    expect(sups).toHaveLength(1);
    expect(sups[0].id).toBe(w.supervisorId);
    expect(sups[0].userId).toBe(w.supervisorUserId);

    // Deleted profiles' users are gone; kept users remain.
    expect(await db.user.findUnique({ where: { id: w.tutor.userId } })).toBeNull();
    expect(await db.user.findUnique({ where: { id: w.student1UserId } })).toBeNull();
    expect(await db.user.findUnique({ where: { id: extraSup.userId } })).toBeNull();
    expect(await db.user.findUnique({ where: { id: w.admin.userId } })).not.toBeNull();
    expect(
      await db.user.findUnique({ where: { id: w.supervisorUserId } }),
    ).not.toBeNull();

    // Re-seeded fresh state.
    const settings = await db.academySettings.findUnique({
      where: { academyId: w.academyId },
    });
    expect(settings).toMatchObject({
      tutorsCanCreateSessions: true,
      tutorsCanEditSessionTime: true,
    });
    const rate = await db.academyCurrencyRate.findUnique({
      where: {
        academyId_currencyId: { academyId: w.academyId, currencyId },
      },
    });
    expect(rate?.rate).toBe(1);

    // Every academy-owned table is now empty, except the re-seeded rate.
    const summary = await academyCounts(w.academyId);
    for (const [key, count] of Object.entries(summary.tables)) {
      if (key === "academyCurrencyRate") continue;
      expect(count, `expected 0 rows in ${key}`).toBe(0);
    }
    expect(summary.tables.academyCurrencyRate).toBe(1); // the re-seeded base rate
    expect(summary.usersToDelete).toBe(0);
    expect(summary.tutors).toBe(0);
    expect(summary.students).toBe(0);
    expect(summary.supervisors).toBe(1);
    expect(summary.profiledUsers).toBe(2);
  });

  it("keeps an explicitly requested supervisor instead of the first active one", async () => {
    const extraSup = await createExtraSupervisor(w);

    const report = await resetAcademy(w.academyId, {
      keepSupervisorId: extraSup.id,
    });

    expect(report.keptSupervisor?.id).toBe(extraSup.id);
    const sups = await db.supervisor.findMany({ where: { academyId: w.academyId } });
    expect(sups).toHaveLength(1);
    expect(sups[0].id).toBe(extraSup.id);
    // The original supervisor (and its user) must be gone.
    expect(await db.user.findUnique({ where: { id: w.supervisorUserId } })).toBeNull();
    expect(await db.user.findUnique({ where: { id: extraSup.userId } })).not.toBeNull();
  });

  it("rejects a keep-supervisor id from another academy", async () => {
    await expect(
      resetAcademy(w.academyId, { keepSupervisorId: w.supervisorId + 10_000 }),
    ).rejects.toThrow(/does not belong/i);
  });
});