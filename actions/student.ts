"use server";

import {
  recordLeadCreatedHistory,
  recordStudentStatusChangeHistory,
  recordStudentTutorChangeHistory,
} from "@/lib/history";
import { withResult, fail, ActionError } from "@/lib/action-result";
import db from "@/lib/prisma";
import { getSessionStatus } from "@/lib/session";
import { trackFeature } from "@/lib/featureUsage";
import { PaymentStatus } from "@/types/payment";
import { StudentStatus } from "@/types/student";
import { SubscriptionStatus } from "@/types/subscription";
import { Role } from "@/types/user";
import {
  buildUsernameSuggestions,
  isValidUsername,
  normalizeUsername,
} from "@/lib/username";
import dayjs from "dayjs";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import bcrypt from "bcrypt";
import { Prisma } from "@/generated/prisma/client";
import { uniqueViolationField } from "@/lib/prisma-error";
import {
  privateRoomPairFields,
  upsertPrivateChatRoom,
} from "@/lib/chat";
import {
  assertStudentInAcademy,
  assertTutorInAcademy,
  requireAdmin,
  requireAuthenticated,
  requireWritableAdmin,
} from "@/lib/authorization";
import { assertStudentCapacity } from "@/lib/entitlements";

const usernameField = z
  .string()
  .min(1, "اسم المستخدم مطلوب")
  .refine(
    (value) => {
      const normalized = normalizeUsername(value);
      return normalized.length >= 3 && isValidUsername(normalized);
    },
    "اسم المستخدم يجب أن يكون 3-30 حرفًا (حروف إنجليزية وأرقام ونقاط وشرطات سفلية)",
  );

const userUpdateSchema = z.object({
  name: z.string().min(1, "الاسم مطلوب"),
  email: z.string().optional().nullable(),
  username: usernameField.optional().nullable(),
  phone: z.string().optional().nullable(),
  timezone: z.string().min(1, "المنطقة الزمنية مطلوبة"),
  preferredLanguage: z.string().optional().nullable(),
});

/** Real-time username availability check used by the add/edit dialogs. */
export const checkUsername = withResult(
  async (rawUsername: string, excludeId?: number) => {
    await requireAuthenticated();
    const username = normalizeUsername(rawUsername);

    if (!username) {
      return {
        username: "",
        valid: false,
        available: false,
        suggestions: [],
      };
    }

    const taken = await db.user.findMany({
      where: {
        username: { not: null },
        ...(excludeId ? { NOT: { id: excludeId } } : {}),
      },
      select: { username: true },
    });
    const takenSet = new Set(
      taken.map((u) => u.username as string),
    );

    const valid = isValidUsername(username);
    if (!valid) {
      return {
        username,
        valid: false,
        available: false,
        suggestions: [],
      };
    }

    const available = !takenSet.has(username);
    return {
      username,
      valid: true,
      available,
      suggestions: available
        ? []
        : buildUsernameSuggestions(username, takenSet),
    };
  },
);

// One subscription enrollment: membership in an existing public group OR a
// private 1-on-1 group (selected via tutor), plus its subscription details.
const subscriptionEnrollmentSchema = z.object({
  groupId: z.number().int().positive().optional().nullable(),
  tutorId: z.number().int().positive().optional().nullable(),
  planId: z.number().int().positive().optional().nullable(),
  price: z.number().positive("سعر الاشتراك مطلوب"),
  sessionCount: z.number().int().positive().optional().nullable(),
  billingCycle: z.number().int().positive("دورة الفوترة مطلوبة"),
  startDate: z.string().min(1, "تاريخ البدء مطلوب"),
});

// Payment split: one allocation per created subscription (by enrollment order).
const createStudentPaymentSchema = z.object({
  amount: z.number().nonnegative("المبلغ المدفوع مطلوب"),
  method: z.number().nullable(),
  date: z.string(),
  allocations: z.array(
    z.object({
      enrollmentIndex: z.number().int().nonnegative(),
      amount: z.number().nonnegative(),
    }),
  ),
});

// Full structured input for the 2-step add-student wizard.
const createStudentSchema = z.object({
  name: z.string().min(1, "الاسم مطلوب"),
  email: z.string().optional().nullable(),
  username: usernameField,
  phone: z.string().optional().nullable(),
  timezone: z.string().min(1, "المنطقة الزمنية مطلوبة"),
  preferredLanguage: z.string().optional().nullable(),
  password: z.string().min(6, "كلمة المرور يجب أن تكون 6 أحرف على الأقل"),
  age: z.number().min(1, "العمر مطلوب"),
  country: z.string().optional().nullable(),
  status: z.number().default(0),
  source: z.string().optional().nullable(),
  currencyId: z.number(),
  enrollments: z.array(subscriptionEnrollmentSchema).default([]),
  payment: createStudentPaymentSchema.optional(),
});

type CreateStudentInput = z.infer<typeof createStudentSchema>;

// Add the student (and tutor when private) as active members of the group's
// chat room, mirroring addStudentsToGroup's behavior.
async function syncEnrollmentChat(
  tx: Prisma.TransactionClient,
  groupId: number,
  academyId: number,
  studentUserId: number,
  tutorUserId: number | null,
) {
  const room = await tx.groupChatRoom.upsert({
    where: { groupId },
    update: {},
    create: { groupId, academyId },
  });
  await tx.groupChatMember.upsert({
    where: {
      roomId_userId: { roomId: room.id, userId: studentUserId },
    },
    update: { active: true, leftAt: null },
    create: { roomId: room.id, userId: studentUserId },
  });
  if (tutorUserId) {
    await tx.groupChatMember.upsert({
      where: { roomId_userId: { roomId: room.id, userId: tutorUserId } },
      update: { active: true, leftAt: null },
      create: { roomId: room.id, userId: tutorUserId },
    });
  }
}

type StudentForTutor = { id: number; userId: number };

// ── Private-group helpers (new group-based model) ────────────────
// "Assigning a tutor" to a student means ensuring the student is an active
// member of a private group (a group with exactly one active member) for that
// tutor, and deactivating memberships in other private groups.

async function getCurrentPrivateTutorId(
  tx: Prisma.TransactionClient,
  studentId: number,
): Promise<number | null> {
  const memberships = await tx.groupStudent.findMany({
    where: { studentId, active: true },
    include: {
      group: {
        include: {
          _count: { select: { members: { where: { active: true } } } },
        },
      },
    },
  });
  const privateMembership = memberships.find(
    (m) => m.group._count.members === 1,
  );
  return privateMembership?.group.currentTutorId ?? null;
}

async function ensurePrivateGroup(
  tx: Prisma.TransactionClient,
  tutorId: number,
  academyId: number,
  student: StudentForTutor,
  studentName: string,
) {
  const candidates = await tx.group.findMany({
    where: { currentTutorId: tutorId, academyId, active: true },
    include: {
      members: { where: { active: true }, select: { studentId: true } },
    },
  });
  const existing = candidates.find(
    (g) =>
      g.members.length === 0 ||
      (g.members.length === 1 && g.members[0].studentId === student.id),
  );

  let groupId = existing?.id;
  if (!groupId) {
    const created = await tx.group.create({
      data: {
        title: `خاص - ${studentName}`,
        academyId,
        currentTutorId: tutorId,
      },
    });
    groupId = created.id;
  }

  await tx.groupStudent.upsert({
    where: { groupId_studentId: { groupId, studentId: student.id } },
    update: { active: true, leftAt: null },
    create: { groupId, studentId: student.id },
  });

  return groupId;
}

async function deactivatePrivateMemberships(
  tx: Prisma.TransactionClient,
  studentId: number,
  exceptGroupId?: number,
): Promise<number[]> {
  const memberships = await tx.groupStudent.findMany({
    where: {
      studentId,
      active: true,
      ...(exceptGroupId ? { groupId: { not: exceptGroupId } } : {}),
    },
    include: {
      group: {
        include: {
          currentTutor: { select: { userId: true } },
          _count: { select: { members: { where: { active: true } } } },
        },
      },
    },
  });

  const affectedTutorUserIds: number[] = [];
  for (const m of memberships) {
    if (m.group._count.members === 1) {
      await tx.groupStudent.update({
        where: { id: m.id },
        data: { active: false, leftAt: new Date() },
      });
      affectedTutorUserIds.push(m.group.currentTutor.userId);
    }
  }
  return affectedTutorUserIds;
}

async function setStudentTutor(
  tx: Prisma.TransactionClient,
  student: StudentForTutor,
  studentName: string,
  tutorId: number | null,
  academyId: number,
): Promise<number | null> {
  const oldTutorId = await getCurrentPrivateTutorId(tx, student.id);

  if (tutorId) {
    const tutor = await tx.tutor.findUnique({
      where: { id: tutorId },
      select: { id: true, userId: true, academyId: true },
    });
    if (!tutor || tutor.academyId !== academyId) return fail("المعلم غير موجود");

    const groupId = await ensurePrivateGroup(
      tx,
      tutorId,
      academyId,
      student,
      studentName,
    );
    await deactivatePrivateMemberships(tx, student.id, groupId);

    await upsertPrivateChatRoom(
      tx,
      academyId,
      tutor.userId,
      student.userId,
      { isClosed: false },
    );
  } else {
    const affectedTutorUserIds = await deactivatePrivateMemberships(
      tx,
      student.id,
    );
    if (affectedTutorUserIds.length > 0) {
      await tx.chatRoom.updateMany({
        where: {
          OR: affectedTutorUserIds.map((tutorUserId) =>
            privateRoomPairFields(student.userId, tutorUserId),
          ),
          isClosed: false,
        },
        data: { isClosed: true },
      });
    }
  }

  return oldTutorId;
}

// ── Create ───────────────────────────────────────────────────────
export const createStudent = withResult(async (input: CreateStudentInput) => {
  const currentUser = await requireWritableAdmin();
  const academyId = currentUser.academyId;

  const validated = createStudentSchema.safeParse(input);
  if (!validated.success) {
    return fail(validated.error.issues[0]?.message ?? "بيانات غير صحيحة");
  }
  const data = validated.data;
  const username = normalizeUsername(data.username);

  const isSubscribed = data.status === StudentStatus.subscribed;

  // Cross-field validation
  if (isSubscribed && data.enrollments.length === 0) {
    return fail("الطالب المشترك يجب أن يكون في مجموعة واحدة على الأقل");
  }
  for (const enc of data.enrollments) {
    if (!enc.groupId && !enc.tutorId) {
      return fail("اختر مجموعة أو معلمًا لكل اشتراك");
    }
    if (enc.groupId && enc.tutorId) {
      return fail("اختر إما مجموعة أو معلمًا لكل اشتراك، وليس كلاهما");
    }
  }
  if (data.payment && data.payment.amount > 0) {
    if (!isSubscribed) {
      return fail("لا يمكن تسجيل دفعة دون اشتراك");
    }
    const allocTotal = data.payment.allocations.reduce(
      (sum, a) => sum + a.amount,
      0,
    );
    if (Math.abs(allocTotal - data.payment.amount) > 0.01) {
      return fail("مجموع توزيع الدفعة لا يساوي المبلغ المدفوع");
    }
    for (const alloc of data.payment.allocations) {
      if (
        alloc.enrollmentIndex < 0 ||
        alloc.enrollmentIndex >= data.enrollments.length
      ) {
        return fail("توزيع الدفعة غير صالح");
      }
    }
  }

  // Hash provided password
  const hashedPassword = await bcrypt.hash(data.password, 10);

  let result: { user: { id: number }; student: { id: number } };
  try {
    result = await db.$transaction(async (tx) => {
      const duplicates = await tx.user.count({
        where: { username },
      });
      if (duplicates > 0) {
        throw new ActionError(
          "اسم المستخدم هذا مستخدم بالفعل، اختر اسمًا آخر",
        );
      }

      if (
        data.status === StudentStatus.trial ||
        data.status === StudentStatus.subscribed
      ) {
        await assertStudentCapacity(tx, academyId, 1);
      }

      // 1. Create User
      const user = await tx.user.create({
        data: {
          name: data.name,
          email: data.email || null,
          username,
          password: hashedPassword,
          phone: data.phone,
          timezone: data.timezone,
          preferredLanguage: data.preferredLanguage || "ar",
          role: Role.Student,
        },
      });

      // 2. Create Student
      const student = await tx.student.create({
        data: {
          userId: user.id,
          academyId,
          age: data.age,
          country: data.country,
          status: data.status,
          currencyId: data.currencyId,
          source: data.source,
        },
      });

      // 3. Enrollments + subscriptions (only when subscribed)
      const subscriptionIds: number[] = [];
      if (isSubscribed) {
        for (const enc of data.enrollments) {
          // Resolve the target group
          let groupId: number;
          let tutorUserId: number | null = null;
          if (enc.groupId) {
            const group = await tx.group.findUnique({
              where: { id: enc.groupId },
              select: {
                id: true,
                academyId: true,
                currentTutor: { select: { userId: true } },
              },
            });
            if (!group || group.academyId !== academyId) {
              throw new ActionError("المجموعة غير موجودة");
            }
            groupId = group.id;
            tutorUserId = group.currentTutor.userId;
          } else {
            const tutor = await tx.tutor.findUnique({
              where: { id: enc.tutorId! },
              select: { id: true, userId: true, academyId: true },
            });
            if (!tutor || tutor.academyId !== academyId) {
              throw new ActionError("المعلم غير موجود");
            }
            groupId = await ensurePrivateGroup(
              tx,
              tutor.id,
              academyId,
              student,
              user.name ?? "",
            );
            tutorUserId = tutor.userId;
            await upsertPrivateChatRoom(
              tx,
              academyId,
              tutor.userId,
              user.id,
              { isClosed: false },
            );
          }

          // Membership
          const gs = await tx.groupStudent.upsert({
            where: {
              groupId_studentId: { groupId, studentId: student.id },
            },
            update: { active: true, leftAt: null },
            create: { groupId, studentId: student.id },
          });

          await syncEnrollmentChat(
            tx,
            groupId,
            academyId,
            user.id,
            tutorUserId,
          );

          // Subscription
          const startDate = dayjs(enc.startDate).toDate();
          const endDate = dayjs(startDate).add(enc.billingCycle, "day").toDate();
          const sub = await tx.subscription.create({
            data: {
              groupStudentId: gs.id,
              planId: enc.planId ?? null,
              price: enc.price,
              currencyId: data.currencyId,
              sessionCount: enc.sessionCount ?? null,
              billingCycle: enc.billingCycle,
              startDate,
              endDate,
              nextBillingDate: endDate,
              status: SubscriptionStatus.active,
            },
          });
          subscriptionIds.push(sub.id);
        }
      }

      // 4. Payment split across the created subscriptions
      if (data.payment && data.payment.amount > 0) {
        const dueDate = dayjs.utc(data.payment.date).toDate();
        for (const alloc of data.payment.allocations) {
          if (alloc.amount <= 0) continue;
          const subId = subscriptionIds[alloc.enrollmentIndex];
          const subInfo = await tx.subscription.findUnique({
            where: { id: subId },
            select: {
              currencyId: true,
              planId: true,
              groupStudent: {
                select: { group: { select: { title: true } } },
              },
            },
          });
          if (!subInfo) throw new ActionError("الاشتراك غير موجود");
          await tx.revenue.create({
            data: {
              amount: alloc.amount,
              currencyId: subInfo.currencyId,
              status: PaymentStatus.PAID,
              method: data.payment.method,
              dueDate,
              description: `دفعة اشتراك ${subInfo.groupStudent.group.title}`,
              academyId,
              studentId: student.id,
              subscriptionId: subId,
              planId: subInfo.planId,
              recordedBy: currentUser.id,
            },
          });
        }
      }

      return { user, student };
    });
  } catch (err) {
    if (err instanceof ActionError) throw err;
    if (uniqueViolationField(err)?.includes("username")) {
      throw new ActionError("اسم المستخدم هذا مستخدم بالفعل، اختر اسمًا آخر");
    }
    throw err;
  }

  // If status is "lead", record lead history
  if (data.status === StudentStatus.lead) {
    await recordLeadCreatedHistory(result.student.id, currentUser.id, academyId);
  }

  revalidatePath("/ar/dashboard/students");
  revalidatePath("/ar/dashboard/groups");
  await trackFeature(academyId, "student_created", 1);
});

// Schema for student fields (tutor is managed via group memberships)
const studentUpdateSchema = z.object({
  age: z.number().min(1, "العمر مطلوب"),
  country: z.string().optional().nullable(),
  source: z.string().optional().nullable(),
});

export const updateStudent = withResult(
  async (id: number, formData: FormData) => {
    const currentUser = await requireWritableAdmin();
    await assertStudentInAcademy(id, currentUser.academyId);

    // 1. Fetch existing student to get userId
    const existingStudent = await db.student.findUnique({
      where: { id },
      include: { user: true },
    });
    if (!existingStudent) return fail("الطالب غير موجود");

    // 2. Extract and validate user fields from formData
    const rawUser = {
      name: formData.get("name") as string,
      email:
        formData.get("email") && (formData.get("email") as string).trim() !== ""
          ? (formData.get("email") as string).trim()
          : null,
      username:
        formData.get("username") && (formData.get("username") as string).trim()
          ? normalizeUsername(formData.get("username") as string)
          : null,
      phone: formData.get("phone") || null,
      timezone: formData.get("timezone") as string,
      preferredLanguage: formData.get("preferredLanguage") || null,
    };
    const validatedUser = userUpdateSchema.safeParse(rawUser);
    if (!validatedUser.success) {
      return fail(validatedUser.error.issues[0]?.message ?? "بيانات غير صحيحة");
    }

    // 3. Extract and validate student fields
    const rawStudent = {
      age: formData.get("age")
        ? parseInt(formData.get("age") as string)
        : undefined,
      country: formData.get("country") || null,
      source: formData.get("source") || null,
    };
    const validatedStudent = studentUpdateSchema.safeParse(rawStudent);
    if (!validatedStudent.success) {
      return fail(
        validatedStudent.error.issues[0]?.message ?? "بيانات غير صحيحة",
      );
    }

    // 4. Perform updates in a transaction
    try {
      await db.$transaction(async (tx) => {
        if (validatedUser.data.username) {
          const duplicates = await tx.user.count({
            where: {
              username: validatedUser.data.username,
              NOT: { id: existingStudent.userId },
            },
          });
          if (duplicates > 0) {
            throw new ActionError(
              "اسم المستخدم هذا مستخدم بالفعل، اختر اسمًا آخر",
            );
          }
        }

        await tx.user.update({
          where: { id: existingStudent.userId },
          data: {
            name: validatedUser.data.name,
            email: validatedUser.data.email || null,
            username:
              validatedUser.data.username ?? existingStudent.user.username,
            phone: validatedUser.data.phone,
            timezone: validatedUser.data.timezone,
            preferredLanguage: validatedUser.data.preferredLanguage || undefined,
          },
        });

        await tx.student.update({
          where: { id },
          data: {
            age: validatedStudent.data.age,
            country: validatedStudent.data.country,
            source: validatedStudent.data.source,
          },
        });
      });
    } catch (err) {
      if (err instanceof ActionError) throw err;
      if (uniqueViolationField(err)?.includes("username")) {
        throw new ActionError("اسم المستخدم هذا مستخدم بالفعل، اختر اسمًا آخر");
      }
      throw err;
    }

    revalidatePath("/ar/dashboard/students");
  },
);

export const getStudent = withResult(async (id: number) => {
  const actor = await requireAdmin();
  await assertStudentInAcademy(id, actor.academyId);

  const student = await db.student.findUnique({
    where: { id },
    include: {
      user: { omit: { password: true } },
      groupMemberships: {
        where: { active: true },
        include: {
          group: {
            include: {
              currentTutor: {
                include: { user: { omit: { password: true } } },
              },
              _count: { select: { members: { where: { active: true } } } },
            },
          },
        },
      },
    },
  });
  if (!student) return null;

  return {
    id: student.id,
    age: student.age,
    country: student.country,
    source: student.source,
    currencyId: student.currencyId,
    user: student.user,
    groupMemberships: student.groupMemberships.map((m) => ({
      id: m.id,
      groupId: m.groupId,
      groupTitle: m.group.title,
      tutorId: m.group.currentTutor.id,
      tutorName: m.group.currentTutor.user.name ?? "غير معروف",
      isPrivate: m.group._count.members === 1,
    })),
  };
});

// ── Status changes (no subscriptions) ────────────────────────────
export const changeStudentStatus = withResult(
  async (studentId: number, status: number, note?: string) => {
    const payload = await requireWritableAdmin();

    await assertStudentInAcademy(studentId, payload.academyId);

    await db.$transaction(async (tx) => {
      const student = await tx.student.findUnique({
        where: { id: studentId },
        select: { status: true, academyId: true },
      });
      if (!student || student.academyId !== payload.academyId) {
        return fail("الطالب غير موجود");
      }

      const wasActive =
        student.status === StudentStatus.trial ||
        student.status === StudentStatus.subscribed;
      const willBeActive =
        status === StudentStatus.trial ||
        status === StudentStatus.subscribed;
      if (!wasActive && willBeActive) {
        await assertStudentCapacity(tx, payload.academyId, 1);
      }

      await tx.student.update({
        where: { id: studentId },
        data: { status },
      });

      await recordStudentStatusChangeHistory(
        studentId,
        student.status,
        status,
        payload.id,
        payload.academyId,
        tx,
      );

      if (note?.trim()) {
        await tx.note.create({
          data: {
            content: note,
            targetType: 0, // student
            targetId: studentId,
            authorId: payload.id,
          },
        });
      }
    });

    revalidatePath("/ar/dashboard/students");
    revalidatePath(`/ar/dashboard/students/${studentId}`);
  },
);

export const assignTutor = withResult(
  async (studentId: number, tutorId: number | null) => {
    const payload = await requireWritableAdmin();

    await assertStudentInAcademy(studentId, payload.academyId);
    if (tutorId != null) await assertTutorInAcademy(tutorId, payload.academyId);

    const student = await db.student.findUnique({
      where: { id: studentId },
      include: { user: { select: { id: true, name: true } } },
    });
    if (!student) return fail("الطالب غير موجود");

    const oldTutorId = await db.$transaction(async (tx) =>
      setStudentTutor(
        tx,
        student,
        student.user.name ?? "",
        tutorId,
        payload.academyId!,
      ),
    );

    await recordStudentTutorChangeHistory(
      studentId,
      oldTutorId,
      tutorId,
      payload.id,
      payload.academyId,
    );

    revalidatePath("/ar/dashboard/students");
    revalidatePath(`/ar/dashboard/students/${studentId}`);
  },
);

export const addNote = withResult(
  async (studentId: number, content: string) => {
    const payload = await requireWritableAdmin();
    await assertStudentInAcademy(studentId, payload.academyId);

    await db.note.create({
      data: {
        content,
        targetType: 0,
        targetId: studentId,
        authorId: payload.id,
      },
    });

    revalidatePath(`/ar/dashboard/students/${studentId}`);
  },
);

export const bulkAssignTutor = withResult(
  async (studentIds: number[], tutorId: number | null) => {
    const payload = await requireWritableAdmin();

    if (tutorId != null) await assertTutorInAcademy(tutorId, payload.academyId);

    const uniqueStudentIds = Array.from(new Set(studentIds));
    const students = await db.student.findMany({
      where: { id: { in: uniqueStudentIds }, academyId: payload.academyId },
      include: { user: { select: { id: true, name: true } } },
    });
    if (students.length !== uniqueStudentIds.length) {
      return fail("أحد الطلاب غير موجود");
    }

    const changes: { studentId: number; oldTutorId: number | null }[] = [];

    await db.$transaction(async (tx) => {
      for (const student of students) {
        const oldTutorId = await setStudentTutor(
          tx,
          student,
          student.user.name ?? "",
          tutorId,
          payload.academyId!,
        );
        changes.push({ studentId: student.id, oldTutorId });
      }
    });

    for (const change of changes) {
      await recordStudentTutorChangeHistory(
        change.studentId,
        change.oldTutorId,
        tutorId,
        payload.id,
        payload.academyId,
      );
    }

    revalidatePath("/ar/dashboard/students");
  },
);

export const bulkChangeStatus = withResult(
  async (studentIds: number[], status: number) => {
    const payload = await requireWritableAdmin();

    const uniqueStudentIds = Array.from(new Set(studentIds));

    await db.$transaction(async (tx) => {
      const students = await tx.student.findMany({
        where: { id: { in: uniqueStudentIds }, academyId: payload.academyId },
        select: { id: true, status: true, academyId: true },
      });
      if (students.length !== uniqueStudentIds.length) {
        return fail("أحد الطلاب غير موجود");
      }

      const willBeActive =
        status === StudentStatus.trial ||
        status === StudentStatus.subscribed;
      const additions = willBeActive
        ? students.filter(
            (student) =>
              student.status !== StudentStatus.trial &&
              student.status !== StudentStatus.subscribed,
          ).length
        : 0;
      if (additions > 0) {
        await assertStudentCapacity(tx, payload.academyId, additions);
      }

      await tx.student.updateMany({
        where: { id: { in: uniqueStudentIds }, academyId: payload.academyId },
        data: { status },
      });

      for (const student of students) {
        if (student.status !== status) {
          await recordStudentStatusChangeHistory(
            student.id,
            student.status,
            status,
            payload.id,
            student.academyId,
            tx,
          );
        }
      }
    });

    revalidatePath("/ar/dashboard/students");
  },
);

export const bulkAddNote = withResult(
  async (studentIds: number[], content: string) => {
    const payload = await requireWritableAdmin();

    const uniqueStudentIds = Array.from(new Set(studentIds));
    const existingCount = await db.student.count({
      where: { id: { in: uniqueStudentIds }, academyId: payload.academyId },
    });
    if (existingCount !== uniqueStudentIds.length) {
      return fail("أحد الطلاب غير موجود");
    }

    await db.note.createMany({
      data: uniqueStudentIds.map((studentId) => ({
        content,
        targetType: 0, // student
        targetId: studentId,
        authorId: payload.id,
      })),
    });

    revalidatePath("/ar/dashboard/students");
  },
);

export const getStudentSessionsForWeek = withResult(
  async (studentId: number, weekStart: string) => {
    const actor = await requireAuthenticated();
    if (actor.role === Role.Admin) {
      await assertStudentInAcademy(studentId, actor.academyId ?? -1);
    } else if (actor.role !== Role.Student || actor.studentId !== studentId) {
      return fail("غير مصرح");
    }

    const start = dayjs.utc(weekStart).startOf("day");
    const end = start.add(7, "day");

    const participants = await db.sessionParticipant.findMany({
      where: {
        studentId,
        session: { startTime: { gte: start.toDate(), lt: end.toDate() } },
      },
      include: {
        session: {
          include: {
            group: {
              select: {
                id: true,
                title: true,
                currentTutor: { include: { user: true } },
              },
            },
          },
        },
        report: true,
        homeworkSolutions: { take: 1, orderBy: { createdAt: "desc" } },
      },
      orderBy: { session: { startTime: "asc" } },
    });

    return participants.map((p) => {
      const solution = p.homeworkSolutions[0] ?? null;
      return {
        id: p.session.id,
        startTime: p.session.startTime.toISOString(),
        endTime: dayjs(p.session.startTime)
          .add(p.session.durationMinutes, "minute")
          .toISOString(),
        durationMinutes: p.session.durationMinutes,
        status: getSessionStatus(p.session),
        topic: p.session.topic,
        notes: p.session.notes,
        tutorId: p.session.group.currentTutor.id,
        tutorName: p.session.group.currentTutor.user.name ?? "",
        groupId: p.session.group.id,
        groupName: p.session.group.title,
        attendance: {
          id: p.id,
          status: p.studentAttendanceStatus,
          reason: p.reason ?? null,
        },
        report: p.report
          ? {
              id: p.report.id,
              rating: p.report.rating,
              outcomes: p.report.outcomes,
              strengths: p.report.strengths,
              weaknesses: p.report.weaknesses,
              nextGoals: p.report.nextGoals,
              comments: p.report.comments,
            }
          : null,
        homeworkSolution: solution
          ? {
              id: solution.id,
              score: solution.score,
              submittedAt: solution.submittedAt.toISOString(),
              gradedAt: solution.gradedAt?.toISOString() ?? null,
            }
          : null,
      };
    });
  },
);
