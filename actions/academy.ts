"use server";

import db from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import bcrypt from "bcrypt";
import { Role } from "@/types/user";
import dayjs from "@/lib/dayjs";
import { withResult, fail } from "@/lib/action-result";
import { requireSuperAdmin } from "@/lib/authorization";
import { TRIAL_DURATION_DAYS } from "@/lib/pricing";
import {
  assertPlanLimitsCoverUsage,
  resolvePlanTier,
} from "@/lib/entitlements";
import {
  recordAcademyPlanHistory,
} from "@/lib/history";
import { HistoryActionType } from "@/types/history";

const setSubscriptionSchema = z.object({
  saasPlanId: z.number().int().positive(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  isFreeTrial: z.boolean().optional(),
});

const startTrialSchema = z.object({
  saasPlanId: z.number().int().positive(),
});

const paidSubscriptionSchema = z.object({
  saasPlanId: z.number().int().positive(),
  startDate: z.string().min(1, "تاريخ البداية مطلوب"),
  endDate: z.string().min(1, "تاريخ الانتهاء مطلوب"),
});

const createAcademySchema = z.object({
  name: z.string().min(1),
  adminName: z.string().min(1),
  adminEmail: z.string().email(),
  adminPassword: z.string().min(6),
  saasPlanId: z.number().int().positive().optional(),
  isFreeTrial: z.boolean().optional(),
});

const updateAcademySchema = z.object({
  name: z.string().min(1).optional(),
  saasPlanId: z.number().int().positive().nullable().optional(),
  maxStudents: z.number().int().min(0).optional(),
  maxTutors: z.number().int().min(0).optional(),
});

function refreshAdminPaths(academyId?: number) {
  revalidatePath("/ar/dashboard/admin/academies");
  if (academyId !== undefined) {
    revalidatePath(`/ar/dashboard/admin/academies/${academyId}`);
  }
  revalidatePath("/ar/dashboard/admin/subscriptions");
  revalidatePath("/ar/dashboard/admin/dashboard");
}

async function getValidPlan(planId: number) {
  const plan = await db.saasPlan.findUnique({
    where: { id: planId },
    select: {
      id: true,
      name: true,
      tier: true,
      maxStudents: true,
      maxTutors: true,
    },
  });
  if (!plan) return fail("لا توجد خطة بهذا المعرف");
  const tier = resolvePlanTier(plan);
  if (!tier) return fail("فئة الخطة غير معروفة. حدّث فئة الخطة أولاً.");
  return { ...plan, tier };
}

export const createAcademy = withResult(async (data: z.infer<typeof createAcademySchema>) => {
  const actor = await requireSuperAdmin();

  const validated = createAcademySchema.safeParse(data);
  if (!validated.success) {
    return fail(validated.error.issues[0]?.message ?? "بيانات غير صحيحة");
  }
  if (!validated.data.saasPlanId) return fail("اختر خطة للاشتراك");

  const plan = await getValidPlan(validated.data.saasPlanId);

  const currency = await db.currency.findFirst({});
  if (!currency) return fail("لا توجد عملة");

  const existingUser = await db.user.findUnique({
    where: { email: validated.data.adminEmail },
    select: { id: true },
  });
  if (existingUser) return fail("البريد الإلكتروني مستخدم بالفعل");

  const hashedPassword = await bcrypt.hash(validated.data.adminPassword, 10);
  const now = new Date();
  const isTrial = validated.data.isFreeTrial === true;
  const trialEndsAt = isTrial
    ? dayjs().add(TRIAL_DURATION_DAYS, "day").toDate()
    : null;

  const academy = await db.$transaction(async (tx) => {
    const adminUser = await tx.user.create({
      data: {
        name: validated.data.adminName,
        email: validated.data.adminEmail,
        password: hashedPassword,
        role: Role.Admin,
        timezone: "Africa/Cairo",
      },
    });

    const created = await tx.academy.create({
      data: {
        name: validated.data.name,
        saasPlanId: plan.id,
        saasPlanStartDate: null,
        saasPlanEndDate: null,
        isTrial,
        trialStartedAt: isTrial ? now : null,
        trialEndsAt,
        maxStudents: plan.maxStudents,
        maxTutors: plan.maxTutors,
        defaultCurrencyId: currency.id,
        primaryColor: "#ff0",
      },
    });

    await tx.admin.create({
      data: {
        userId: adminUser.id,
        academyId: created.id,
      },
    });

    if (isTrial) {
      await recordAcademyPlanHistory(
        created.id,
        actor.id,
        HistoryActionType.AcademyTrialStarted,
        {
          saasPlanId: plan.id,
          tier: plan.tier,
          trialStartedAt: now.toISOString(),
          trialEndsAt: trialEndsAt!.toISOString(),
          maxStudents: plan.maxStudents,
          maxTutors: plan.maxTutors,
        },
        tx,
      );
    } else {
      await recordAcademyPlanHistory(
        created.id,
        actor.id,
        HistoryActionType.AcademyPlanChanged,
        {
          saasPlanId: plan.id,
          tier: plan.tier,
          maxStudents: plan.maxStudents,
          maxTutors: plan.maxTutors,
        },
        tx,
      );
    }

    return created;
  });

  refreshAdminPaths(academy.id);
  return academy;
});

export const updateAcademy = withResult(async (
  id: number,
  data: z.infer<typeof updateAcademySchema>,
) => {
  const actor = await requireSuperAdmin();

  const validated = updateAcademySchema.safeParse(data);
  if (!validated.success) {
    return fail(validated.error.issues[0]?.message ?? "بيانات غير صحيحة");
  }

  const academy = await db.academy.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      saasPlanId: true,
      maxStudents: true,
      maxTutors: true,
    },
  });
  if (!academy) return fail("الأكاديمية غير موجودة");

  const hasPlanInput = Object.prototype.hasOwnProperty.call(
    validated.data,
    "saasPlanId",
  );
  const plan =
    hasPlanInput && validated.data.saasPlanId != null
      ? await getValidPlan(validated.data.saasPlanId)
      : null;

  const resultingPlanId = hasPlanInput
    ? (validated.data.saasPlanId ?? null)
    : academy.saasPlanId;
  const resultingLimits = {
    maxStudents: validated.data.maxStudents ?? academy.maxStudents,
    maxTutors: validated.data.maxTutors ?? academy.maxTutors,
  };

  if (plan) {
    const hasCustomLimits =
      (validated.data.maxStudents !== undefined &&
        validated.data.maxStudents !== plan.maxStudents) ||
      (validated.data.maxTutors !== undefined &&
        validated.data.maxTutors !== plan.maxTutors);
    if (hasCustomLimits && plan.tier !== "enterprise") {
      return fail("الحدود المخصصة متاحة فقط لخطط Enterprise");
    }
    if (validated.data.maxStudents === undefined) {
      resultingLimits.maxStudents = plan.maxStudents;
    }
    if (validated.data.maxTutors === undefined) {
      resultingLimits.maxTutors = plan.maxTutors;
    }
  }

  const planChanged = resultingPlanId !== academy.saasPlanId;
  const limitsChanged =
    resultingLimits.maxStudents !== academy.maxStudents ||
    resultingLimits.maxTutors !== academy.maxTutors;

  await db.$transaction(async (tx) => {
    if (planChanged || limitsChanged) {
      await assertPlanLimitsCoverUsage(tx, id, resultingLimits);
    }

    await tx.academy.update({
      where: { id },
      data: {
        name: validated.data.name,
        ...(hasPlanInput
          ? {
              saasPlanId: resultingPlanId,
              isTrial: resultingPlanId === null ? false : undefined,
              trialStartedAt: resultingPlanId === null ? null : undefined,
              trialEndsAt: resultingPlanId === null ? null : undefined,
              saasPlanStartDate: resultingPlanId === null ? null : undefined,
              saasPlanEndDate: resultingPlanId === null ? null : undefined,
            }
          : {}),
        ...(planChanged || limitsChanged
          ? {
              maxStudents: resultingLimits.maxStudents,
              maxTutors: resultingLimits.maxTutors,
            }
          : {}),
      },
    });

    if (planChanged || limitsChanged) {
      await recordAcademyPlanHistory(
        id,
        actor.id,
        planChanged
          ? HistoryActionType.AcademyPlanChanged
          : HistoryActionType.AcademyLimitsChanged,
        {
          previousPlanId: academy.saasPlanId,
          saasPlanId: resultingPlanId,
          tier: plan?.tier ?? null,
          maxStudents: resultingLimits.maxStudents,
          maxTutors: resultingLimits.maxTutors,
        },
        tx,
      );
    }
  });

  refreshAdminPaths(id);
});

export const deleteAcademy = withResult(async (id: number) => {
  await requireSuperAdmin();

  await db.academy.delete({ where: { id } });
  refreshAdminPaths();
});

async function startTrialForAcademy(
  id: number,
  planId: number,
  actorId: number,
) {
  const plan = await getValidPlan(planId);
  const academy = await db.academy.findUnique({
    where: { id },
    select: { id: true, saasPlanId: true },
  });
  if (!academy) return fail("الأكاديمية غير موجودة");

  const now = new Date();
  const trialEndsAt = dayjs(now)
    .add(TRIAL_DURATION_DAYS, "day")
    .toDate();
  const limits = {
    maxStudents: plan.maxStudents,
    maxTutors: plan.maxTutors,
  };

  await db.$transaction(async (tx) => {
    await assertPlanLimitsCoverUsage(tx, id, limits);
    await tx.academy.update({
      where: { id },
      data: {
        saasPlanId: plan.id,
        saasPlanStartDate: null,
        saasPlanEndDate: null,
        isTrial: true,
        trialStartedAt: now,
        trialEndsAt,
        maxStudents: limits.maxStudents,
        maxTutors: limits.maxTutors,
      },
    });
    await recordAcademyPlanHistory(
      id,
      actorId,
      HistoryActionType.AcademyTrialStarted,
      {
        previousPlanId: academy.saasPlanId,
        saasPlanId: plan.id,
        tier: plan.tier,
        trialStartedAt: now.toISOString(),
        trialEndsAt: trialEndsAt.toISOString(),
        maxStudents: limits.maxStudents,
        maxTutors: limits.maxTutors,
      },
      tx,
    );
  });

  refreshAdminPaths(id);
  return { trialStartedAt: now.toISOString(), trialEndsAt: trialEndsAt.toISOString() };
}

async function setPaidSubscriptionForAcademy(
  id: number,
  data: { saasPlanId: number; startDate: string; endDate: string },
  actorId: number,
) {
  const plan = await getValidPlan(data.saasPlanId);
  const start = dayjs(data.startDate);
  const end = dayjs(data.endDate);
  if (!start.isValid() || !end.isValid()) return fail("تاريخ غير صحيح");
  if (!end.isAfter(start)) {
    return fail("تاريخ الانتهاء يجب أن يكون بعد تاريخ البداية");
  }

  const academy = await db.academy.findUnique({
    where: { id },
    select: { id: true, saasPlanId: true, isTrial: true },
  });
  if (!academy) return fail("الأكاديمية غير موجودة");

  const limits = {
    maxStudents: plan.maxStudents,
    maxTutors: plan.maxTutors,
  };

  await db.$transaction(async (tx) => {
    await assertPlanLimitsCoverUsage(tx, id, limits);
    await tx.academy.update({
      where: { id },
      data: {
        saasPlanId: plan.id,
        saasPlanStartDate: start.toDate(),
        saasPlanEndDate: end.toDate(),
        isTrial: false,
        trialStartedAt: null,
        trialEndsAt: null,
        trialReminderDay: null,
        maxStudents: limits.maxStudents,
        maxTutors: limits.maxTutors,
      },
    });
    await recordAcademyPlanHistory(
      id,
      actorId,
      academy.isTrial
        ? HistoryActionType.AcademyTrialConvertedToPaid
        : HistoryActionType.AcademyPlanChanged,
      {
        previousPlanId: academy.saasPlanId,
        saasPlanId: plan.id,
        tier: plan.tier,
        startDate: start.toISOString(),
        endDate: end.toISOString(),
        maxStudents: limits.maxStudents,
        maxTutors: limits.maxTutors,
      },
      tx,
    );
  });

  refreshAdminPaths(id);
  return { startDate: start.toISOString(), endDate: end.toISOString() };
}

export const startAcademyTrial = withResult(
  async (id: number, data: z.infer<typeof startTrialSchema>) => {
    const actor = await requireSuperAdmin();
    const validated = startTrialSchema.safeParse(data);
    if (!validated.success) {
      return fail(validated.error.issues[0]?.message ?? "بيانات غير صحيحة");
    }
    return startTrialForAcademy(id, validated.data.saasPlanId, actor.id);
  },
);

export const setAcademySubscription = withResult(
  async (id: number, data: z.infer<typeof setSubscriptionSchema>) => {
    const actor = await requireSuperAdmin();

    const validated = setSubscriptionSchema.safeParse(data);
    if (!validated.success) {
      return fail(validated.error.issues[0]?.message ?? "بيانات غير صحيحة");
    }

    if (validated.data.isFreeTrial) {
      return startTrialForAcademy(id, validated.data.saasPlanId, actor.id);
    }

    const paid = paidSubscriptionSchema.safeParse(data);
    if (!paid.success) {
      return fail(paid.error.issues[0]?.message ?? "بيانات غير صحيحة");
    }
    return setPaidSubscriptionForAcademy(id, paid.data, actor.id);
  },
);

export const convertAcademyToPaid = withResult(
  async (id: number, data: z.infer<typeof paidSubscriptionSchema>) => {
    const actor = await requireSuperAdmin();
    const validated = paidSubscriptionSchema.safeParse(data);
    if (!validated.success) {
      return fail(validated.error.issues[0]?.message ?? "بيانات غير صحيحة");
    }
    return setPaidSubscriptionForAcademy(id, validated.data, actor.id);
  },
);

export const clearAcademySubscription = withResult(async (id: number) => {
  const actor = await requireSuperAdmin();

  const academy = await db.academy.findUnique({
    where: { id },
    select: { id: true, saasPlanId: true, isTrial: true },
  });
  if (!academy) return fail("الأكاديمية غير موجودة");

  await db.$transaction(async (tx) => {
    await tx.academy.update({
      where: { id },
      data: {
        saasPlanId: null,
        saasPlanStartDate: null,
        saasPlanEndDate: null,
        isTrial: false,
        trialStartedAt: null,
        trialEndsAt: null,
        trialReminderDay: null,
      },
    });
    await recordAcademyPlanHistory(
      id,
      actor.id,
      HistoryActionType.AcademyPlanChanged,
      {
        previousPlanId: academy.saasPlanId,
        saasPlanId: null,
        previousTrial: academy.isTrial,
      },
      tx,
    );
  });

  refreshAdminPaths(id);
});
