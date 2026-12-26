"use server";

import db from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import dayjs from "@/lib/dayjs";
import { SubscriptionStatus } from "@/types/subscription";
import { PaymentStatus } from "@/types/payment";
import { markStudentSubscribed } from "@/lib/studentStatus";
import { Prisma } from "@/generated/prisma/client";
import { trackFeature } from "@/lib/featureUsage";
import { withResult, fail } from "@/lib/action-result";
import {
  assertTutorInAcademy,
  requireAdmin,
  requireWritableAdmin,
} from "@/lib/authorization";

async function ensureAdmin() {
  return requireAdmin();
}

// ---------- Group chat room helpers ----------

// Create the group chat room for a group if it does not exist yet.
async function ensureGroupChatRoom(
  tx: Prisma.TransactionClient,
  groupId: number,
  academyId: number,
) {
  return tx.groupChatRoom.upsert({
    where: { groupId },
    update: {},
    create: { groupId, academyId },
  });
}

// Add/activate a chat member for a group room (soft-join).
async function addGroupChatMember(
  tx: Prisma.TransactionClient,
  roomId: number,
  userId: number,
) {
  return tx.groupChatMember.upsert({
    where: { roomId_userId: { roomId, userId } },
    update: { active: true, leftAt: null },
    create: { roomId, userId },
  });
}

// Deactivate a chat member for a group room (soft-leave).
async function deactivateGroupChatMember(
  tx: Prisma.TransactionClient,
  roomId: number,
  userId: number,
) {
  return tx.groupChatMember.updateMany({
    where: { roomId, userId, active: true },
    data: { active: false, leftAt: new Date() },
  });
}

// Ensure the room exists and every group student + the current tutor are members.
async function syncGroupChatMembers(
  tx: Prisma.TransactionClient,
  groupId: number,
  academyId: number,
  studentIds: number[],
  tutorUserId: number | null,
) {
  const room = await ensureGroupChatRoom(tx, groupId, academyId);
  for (const studentId of studentIds) {
    const student = await tx.student.findUnique({
      where: { id: studentId },
      select: { userId: true },
    });
    if (student) await addGroupChatMember(tx, room.id, student.userId);
  }
  if (tutorUserId) await addGroupChatMember(tx, room.id, tutorUserId);
  return room;
}

// Create an active subscription for an enrollment when no active one exists.
async function autoCreateSubscription(
  tx: Prisma.TransactionClient,
  groupStudentId: number,
  price: number,
  currencyId: number,
  studentId: number,
  recordedBy: number,
  academyId: number,
) {
  const existing = await tx.subscription.findFirst({
    where: { groupStudentId, status: SubscriptionStatus.active },
    select: { id: true },
  });
  if (existing) return null;

  const startDate = new Date();
  const endDate = dayjs().add(30, "day").toDate();
  const sub = await tx.subscription.create({
    data: {
      groupStudentId,
      price,
      currencyId,
      billingCycle: 30,
      startDate,
      endDate,
      nextBillingDate: endDate,
      status: SubscriptionStatus.active,
    },
  });

  await markStudentSubscribed(tx, studentId, recordedBy, academyId);
  return sub;
}

// Fetch all active tutors for the academy (for dropdowns)
export const getAcademyTutors = withResult(async () => {
  const admin = await ensureAdmin();

  const academyId = admin?.academyId;
  if (!academyId) return [];
  const tutors = await db.tutor.findMany({
    where: { academyId, active: true },
    select: {
      id: true,
      user: { select: { name: true } },
      baseGroupHourlyRate: true,
    },
    orderBy: { user: { name: "asc" } },
  });
  return tutors.map((t) => ({
    id: t.id,
    name: t.user.name ?? "",
    baseGroupHourlyRate: t.baseGroupHourlyRate,
  }));
});

// Fetch all students for the academy (for add to group)
export const getAcademyStudents = withResult(async () => {
  const admin = await ensureAdmin();
  const academyId = admin?.academyId;
  if (!academyId) return [];
  const students = await db.student.findMany({
    where: { academyId },
    select: { id: true, user: { select: { name: true } } },
    orderBy: { user: { name: "asc" } },
  });
  return students.map((s) => ({ id: s.id, name: s.user.name ?? "" }));
});

// Fetch all public groups (≥ 2 active members) for the academy with their
// tutor + default per-session price (for the add-student wizard).
export const getAcademyGroups = withResult(async () => {
  const admin = await ensureAdmin();
  const academyId = admin?.academyId;
  if (!academyId) return [];
  const groups = await db.group.findMany({
    where: { academyId, active: true },
    include: {
      currentTutor: {
        select: { id: true, user: { select: { name: true } } },
      },
      _count: { select: { members: { where: { active: true } } } },
    },
    orderBy: { title: "asc" },
  });
  return groups
    .filter((g) => g._count.members >= 2)
    .map((g) => ({
      id: g.id,
      title: g.title,
      currentTutorId: g.currentTutor.id,
      currentTutorName: g.currentTutor.user.name ?? "—",
      studentSessionPrice: g.studentSessionPrice ?? 0,
    }));
});

// Create group
export const createGroup = withResult(async (formData: FormData) => {
  const admin = await requireWritableAdmin();
  const academyId = admin?.academyId;
  if (!academyId) return fail("غير مصرح");

  const title = formData.get("title") as string;
  const tutorId = parseInt(formData.get("tutorId") as string);
  const tutorHourlyRateStr = formData.get("tutorHourlyRate") as string | null;
  const tutorHourlyRate = tutorHourlyRateStr
    ? parseFloat(tutorHourlyRateStr)
    : null;

  const rawStudentIds = formData
    .getAll("studentIds")
    .map((v) => parseInt(v as string));
  const studentIds = [...new Set(rawStudentIds.filter((id) => !isNaN(id)))];

  if (!title || !tutorId) return fail("العنوان والمعلم مطلوبان");
  if (studentIds.length < 2)
    return fail("يجب اختيار طالبين على الأقل لإنشاء مجموعة");

  await assertTutorInAcademy(tutorId, academyId);
  const tutor = await db.tutor.findUnique({
    where: { id: tutorId },
    select: { userId: true },
  });
  if (!tutor) return fail("المعلم غير موجود");

  const validStudents = await db.student.findMany({
    where: {
      id: { in: studentIds },
      academyId,
    },
    select: { id: true },
  });
  if (validStudents.length !== studentIds.length)
    return fail("أحد الطلاب غير موجود");

  await db.$transaction(async (tx) => {
    const group = await tx.group.create({
      data: {
        title,
        academyId,
        currentTutorId: tutorId,
        tutorHourlyRate,
      },
    });

    for (const studentId of studentIds) {
      await tx.groupStudent.upsert({
        where: { groupId_studentId: { groupId: group.id, studentId } },
        update: { active: true, leftAt: null },
        create: { groupId: group.id, studentId },
      });
    }

    await syncGroupChatMembers(
      tx,
      group.id,
      academyId,
      studentIds,
      tutor.userId,
    );
  });

  await trackFeature(academyId, "group_created", 1);
  revalidatePath("/ar/dashboard/groups");
});

// Update group (title, tutor, rate)
export const updateGroup = withResult(
  async (groupId: number, formData: FormData) => {
    const admin = await requireWritableAdmin();
    const academyId = admin.academyId;
    if (!academyId) return fail("غير مصرح");

    const group = await db.group.findUnique({
      where: { id: groupId },
      select: { academyId: true, currentTutorId: true },
    });
    if (!group || group.academyId !== academyId) return fail("غير مصرح");

    const title = formData.get("title") as string;
    const tutorId = parseInt(formData.get("tutorId") as string);
    const tutorHourlyRateStr = formData.get("tutorHourlyRate") as string | null;
    const tutorHourlyRate = tutorHourlyRateStr
      ? parseFloat(tutorHourlyRateStr)
      : null;

    if (!title || !tutorId) return fail("العنوان والمعلم مطلوبان");
    await assertTutorInAcademy(tutorId, academyId);

    await db.$transaction(async (tx) => {
      await tx.group.update({
        where: { id: groupId },
        data: {
          title,
          currentTutorId: tutorId,
          tutorHourlyRate,
        },
      });

      const room = await ensureGroupChatRoom(tx, groupId, academyId);

      if (group.currentTutorId !== tutorId) {
        const oldTutor = await tx.tutor.findUnique({
          where: { id: group.currentTutorId },
          select: { userId: true },
        });
        if (oldTutor) await deactivateGroupChatMember(tx, room.id, oldTutor.userId);

        const newTutor = await tx.tutor.findUnique({
          where: { id: tutorId },
          select: { userId: true },
        });
        if (newTutor) await addGroupChatMember(tx, room.id, newTutor.userId);
      }
    });

    revalidatePath("/ar/dashboard/groups");
  },
);

// Add students to group (by student IDs).
// Auto-creates an active Subscription per enrollment when the group has a
// determinable default student price (> 0).
export const addStudentsToGroup = withResult(
  async (
    groupId: number,
    studentIds: number[],
  ) => {
    const admin = await requireWritableAdmin();
    const academyId = admin?.academyId;
    if (!academyId) return fail("غير مصرح");

    const group = await db.group.findUnique({
      where: { id: groupId },
      select: {
        academyId: true,
        studentSessionPrice: true,
        currentTutor: { select: { userId: true } },
      },
    });
    if (!group || group.academyId !== academyId) return fail("غير مصرح");

    const uniqueStudentIds = Array.from(new Set(studentIds));
    const validStudents = await db.student.count({
      where: { id: { in: uniqueStudentIds }, academyId },
    });
    if (validStudents !== uniqueStudentIds.length) {
      return fail("أحد الطلاب غير موجود");
    }

    await db.$transaction(async (tx) => {
      for (const sid of uniqueStudentIds) {
        const gs = await tx.groupStudent.upsert({
          where: { groupId_studentId: { groupId, studentId: sid } },
          update: { active: true, leftAt: null },
          create: { groupId, studentId: sid },
        });

        const price = group.studentSessionPrice;
        if (price && price > 0) {
          const student = await tx.student.findUnique({
            where: { id: sid },
            select: { currencyId: true },
          });
          await autoCreateSubscription(
            tx,
            gs.id,
            price,
            student?.currencyId ?? 1,
            sid,
            admin!.id,
            academyId,
          );
        }
      }

      await syncGroupChatMembers(
        tx,
        groupId,
        academyId,
        uniqueStudentIds,
        group.currentTutor.userId,
      );
    });

    revalidatePath("/ar/dashboard/groups");
  },
);

// Remove students from group (deactivate membership)
export const removeStudentsFromGroup = withResult(
  async (
    groupId: number,
    studentIds: number[],
  ) => {
    const admin = await requireWritableAdmin();
    const academyId = admin?.academyId;
    if (!academyId) return fail("غير مصرح");

    const group = await db.group.findUnique({
      where: { id: groupId },
      select: { academyId: true },
    });
    if (!group || group.academyId !== academyId) return fail("غير مصرح");

    const uniqueStudentIds = Array.from(new Set(studentIds));
    const validStudents = await db.student.count({
      where: { id: { in: uniqueStudentIds }, academyId },
    });
    if (validStudents !== uniqueStudentIds.length) {
      return fail("أحد الطلاب غير موجود");
    }

    await db.$transaction(async (tx) => {
      await tx.groupStudent.updateMany({
        where: { groupId, studentId: { in: uniqueStudentIds } },
        data: { active: false, leftAt: new Date() },
      });

      const room = await tx.groupChatRoom.findUnique({ where: { groupId } });
      if (room) {
        const students = await tx.student.findMany({
          where: { id: { in: uniqueStudentIds }, academyId },
          select: { userId: true },
        });
        for (const s of students) {
          await deactivateGroupChatMember(tx, room.id, s.userId);
        }
      }
    });

    revalidatePath("/ar/dashboard/groups");
  },
);

// Activate / deactivate membership
export const toggleStudentMembership = withResult(
  async (
    groupId: number,
    studentId: number,
    active: boolean,
  ) => {
    const admin = await requireWritableAdmin();
    const academyId = admin?.academyId;
    if (!academyId) return fail("غير مصرح");

    const group = await db.group.findUnique({
      where: { id: groupId },
      select: {
        academyId: true,
        studentSessionPrice: true,
        currentTutor: { select: { userId: true } },
      },
    });
    if (!group || group.academyId !== academyId) return fail("غير مصرح");

    await db.$transaction(async (tx) => {
      const room = await ensureGroupChatRoom(tx, groupId, academyId);
      const student = await tx.student.findUnique({
        where: { id: studentId, academyId },
        select: { userId: true, currencyId: true, academyId: true },
      });
      if (!student) return fail("الطالب غير موجود");

      if (active) {
        const gs = await tx.groupStudent.upsert({
          where: { groupId_studentId: { groupId, studentId } },
          update: { active: true, leftAt: null },
          create: { groupId, studentId },
        });
        const price = group.studentSessionPrice;
        if (price && price > 0) {
          await autoCreateSubscription(
            tx,
            gs.id,
            price,
            student.currencyId,
            studentId,
            admin!.id,
            academyId,
          );
        }
        await addGroupChatMember(tx, room.id, student.userId);
      } else {
        await tx.groupStudent.updateMany({
          where: { groupId, studentId },
          data: { active: false, leftAt: new Date() },
        });
        await tx.subscription.updateMany({
          where: {
            groupStudent: { groupId, studentId },
            status: SubscriptionStatus.active,
          },
          data: {
            status: SubscriptionStatus.cancelled,
            endDate: new Date(),
          },
        });
        await deactivateGroupChatMember(tx, room.id, student.userId);
      }
    });

    revalidatePath("/ar/dashboard/groups");
  },
);

// ---------- Subscription management (per enrollment) ----------

async function getManagedGroupStudent(
  groupStudentId: number,
  academyId: number,
) {
  return db.groupStudent.findFirst({
    where: { id: groupStudentId, group: { academyId } },
    select: {
      id: true,
      studentId: true,
      group: { select: { academyId: true, title: true } },
    },
  });
}

export const createSubscriptionForEnrollment = withResult(
  async (
    groupStudentId: number,
    data: {
      price: number;
      currencyId: number;
      planId?: number | null;
      sessionCount?: number | null;
      billingCycle?: number;
      startDate?: string;
      payment?: {
        amount: number;
        method: number | null;
        date?: string;
      };
    },
  ) => {
    const admin = await requireWritableAdmin();
    const academyId = admin?.academyId;
    if (!academyId) return fail("غير مصرح");

    const gs = await getManagedGroupStudent(groupStudentId, academyId);
    if (!gs || gs.group.academyId !== academyId) return fail("غير مصرح");

    const paidAmount = data.payment?.amount ?? 0;
    if (paidAmount < 0) return fail("أدخل مبلغًا مدفوعًا صحيحًا");

    const start = data.startDate ? dayjs(data.startDate).toDate() : new Date();
    const billingCycle = data.billingCycle || 30;
    const endDate = dayjs(start).add(billingCycle, "day").toDate();

    await db.$transaction(async (tx) => {
      const sub = await tx.subscription.create({
        data: {
          groupStudentId,
          planId: data.planId ?? null,
          price: data.price,
          currencyId: data.currencyId,
          sessionCount: data.sessionCount ?? null,
          billingCycle,
          startDate: start,
          endDate,
          nextBillingDate: endDate,
          status: SubscriptionStatus.active,
        },
      });

      if (paidAmount > 0) {
        const dueDate = data.payment?.date
          ? dayjs.utc(data.payment.date).toDate()
          : new Date();
        await tx.revenue.create({
          data: {
            amount: paidAmount,
            currencyId: data.currencyId,
            status: PaymentStatus.PAID,
            method: data.payment?.method ?? null,
            dueDate,
            description: `دفعة اشتراك ${gs.group.title}`,
            academyId,
            studentId: gs.studentId,
            subscriptionId: sub.id,
            planId: data.planId ?? null,
            recordedBy: admin!.id,
          },
        });
      }

      await markStudentSubscribed(tx, gs.studentId, admin!.id, academyId);
    });

    revalidatePath("/ar/dashboard/groups");
    revalidatePath(`/ar/dashboard/students/${gs.studentId}`);
  },
);

export const updateSubscription = withResult(
  async (
    subscriptionId: number,
    data: {
      price?: number;
      planId?: number | null;
      sessionCount?: number | null;
      billingCycle?: number;
      endDate?: string | null;
      nextBillingDate?: string | null;
      status?: number;
    },
  ) => {
    const admin = await requireWritableAdmin();
    const academyId = admin?.academyId;
    if (!academyId) return fail("غير مصرح");

    const sub = await db.subscription.findUnique({
      where: { id: subscriptionId },
      include: {
        groupStudent: {
          select: {
            studentId: true,
            group: { select: { academyId: true } },
          },
        },
      },
    });
    if (!sub || sub.groupStudent.group.academyId !== academyId)
      return fail("غير مصرح");

    await db.subscription.update({
      where: { id: subscriptionId },
      data: {
        price: data.price,
        planId: data.planId,
        sessionCount: data.sessionCount,
        billingCycle: data.billingCycle,
        endDate: data.endDate ? new Date(data.endDate) : data.endDate === null ? null : undefined,
        nextBillingDate: data.nextBillingDate
          ? new Date(data.nextBillingDate)
          : data.nextBillingDate === null
            ? null
            : undefined,
        status: data.status,
      },
    });

    revalidatePath("/ar/dashboard/groups");
    revalidatePath(`/ar/dashboard/students/${sub.groupStudent.studentId}`);
  },
);

export const cancelSubscription = withResult(async (subscriptionId: number) => {
  const admin = await requireWritableAdmin();
  const academyId = admin?.academyId;
  if (!academyId) return fail("غير مصرح");

  const sub = await db.subscription.findUnique({
    where: { id: subscriptionId },
    include: {
      groupStudent: {
        select: {
          studentId: true,
          group: { select: { academyId: true } },
        },
      },
    },
  });
  if (!sub || sub.groupStudent.group.academyId !== academyId)
    return fail("غير مصرح");

  await db.subscription.update({
    where: { id: subscriptionId },
    data: { status: SubscriptionStatus.cancelled, endDate: new Date() },
  });

  revalidatePath("/ar/dashboard/groups");
  revalidatePath(`/ar/dashboard/students/${sub.groupStudent.studentId}`);
});

// Active subscription + payments for one enrollment
export const getEnrollmentSubscription = withResult(async (groupStudentId: number) => {
  const admin = await ensureAdmin();
  const academyId = admin?.academyId;
  if (!academyId) return null;

  const gs = await db.groupStudent.findUnique({
    where: { id: groupStudentId },
    include: { group: { select: { academyId: true } } },
  });
  if (!gs || gs.group.academyId !== academyId) return null;

  const sub = await db.subscription.findFirst({
    where: { groupStudentId, status: SubscriptionStatus.active },
    include: {
      plan: { select: { id: true, title: true } },
      currency: { select: { code: true, symbol: true } },
      payments: {
        select: {
          id: true,
          amount: true,
          status: true,
          method: true,
          dueDate: true,
        },
        orderBy: { dueDate: "desc" },
      },
    },
    orderBy: { startDate: "desc" },
  });

  if (!sub) return null;
  return {
    id: sub.id,
    groupStudentId: sub.groupStudentId,
    planId: sub.planId,
    planTitle: sub.plan?.title ?? null,
    price: sub.price,
    currencyCode: sub.currency.code,
    currencySymbol: sub.currency.symbol,
    sessionCount: sub.sessionCount,
    billingCycle: sub.billingCycle,
    startDate: sub.startDate.toISOString(),
    endDate: sub.endDate?.toISOString() ?? null,
    nextBillingDate: sub.nextBillingDate?.toISOString() ?? null,
    status: sub.status,
    payments: sub.payments.map((p) => ({
      id: p.id,
      amount: p.amount,
      status: p.status,
      method: p.method,
      dueDate: p.dueDate.toISOString(),
    })),
  };
});
