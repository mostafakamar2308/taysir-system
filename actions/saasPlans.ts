"use server";

import db from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { withResult, fail } from "@/lib/action-result";
import { requireSuperAdmin } from "@/lib/authorization";
import {
  PLAN_ENTITLEMENTS,
  assertPlanLimitsCoverUsage,
  resolvePlanTier,
} from "@/lib/entitlements";
import { PLAN_IDS } from "@/lib/pricing";
import { recordAcademyPlanHistory } from "@/lib/history";
import { HistoryActionType } from "@/types/history";

const saasPlanSchema = z.object({
  name: z.string().min(1, "اسم الخطة مطلوب"),
  tier: z.enum(PLAN_IDS).optional(),
  dollarPrice: z.number().min(0),
  egyptianPrice: z.number().min(0),
  maxStudents: z.number().int().min(0),
  maxTutors: z.number().int().min(0),
  billingPeriod: z.number().int().min(1, "فترة الفوترة مطلوبة (بالأيام)"),
  features: z.array(z.string().trim().min(1)).optional(),
});

function canonicalFeatures(tier: keyof typeof PLAN_ENTITLEMENTS): string[] {
  return Array.from(PLAN_ENTITLEMENTS[tier].features).sort();
}

function normalizeFeatures(
  features: string[] | undefined,
  tier: keyof typeof PLAN_ENTITLEMENTS,
): string[] {
  if (!features) return canonicalFeatures(tier);
  return Array.from(new Set(features.map((feature) => feature.trim())))
    .filter(Boolean)
    .sort();
}

export const listSaasPlans = withResult(async () => {
  await requireSuperAdmin();

  const plans = await db.saasPlan.findMany({
    include: { _count: { select: { academies: true } } },
    orderBy: { createdAt: "asc" },
  });

  return plans.map((p) => ({
    id: p.id,
    name: p.name,
    tier: resolvePlanTier(p),
    dollarPrice: p.dollarPrice,
    egyptianPrice: p.egyptianPrice,
    maxStudents: p.maxStudents,
    maxTutors: p.maxTutors,
    billingPeriod: p.billingPeriod,
    features: p.features,
    academiesCount: p._count.academies,
  }));
});

export const createSaasPlan = withResult(
  async (data: z.infer<typeof saasPlanSchema>) => {
    await requireSuperAdmin();

    const validated = saasPlanSchema.safeParse(data);
    if (!validated.success) {
      return fail(validated.error.issues[0]?.message ?? "بيانات غير صحيحة");
    }

    const tier =
      validated.data.tier ?? resolvePlanTier({ name: validated.data.name });
    if (!tier) {
      return fail("حدد فئة الخطة (Management أو Complete أو Enterprise)");
    }

    const plan = await db.saasPlan.create({
      data: {
        name: validated.data.name,
        tier,
        dollarPrice: validated.data.dollarPrice,
        egyptianPrice: validated.data.egyptianPrice,
        maxStudents: validated.data.maxStudents,
        maxTutors: validated.data.maxTutors,
        billingPeriod: validated.data.billingPeriod,
        features: normalizeFeatures(validated.data.features, tier),
      },
    });
    revalidatePath("/ar/dashboard/admin/plans");
    return plan;
  },
);

export const updateSaasPlan = withResult(
  async (id: number, data: z.infer<typeof saasPlanSchema>) => {
    const actor = await requireSuperAdmin();

    const validated = saasPlanSchema.safeParse(data);
    if (!validated.success) {
      return fail(validated.error.issues[0]?.message ?? "بيانات غير صحيحة");
    }

    const existing = await db.saasPlan.findUnique({ where: { id } });
    if (!existing) return fail("الخطة غير موجودة");

    const tier =
      validated.data.tier ??
      resolvePlanTier({ name: validated.data.name }) ??
      resolvePlanTier(existing);
    if (!tier) {
      return fail("حدد فئة الخطة (Management أو Complete أو Enterprise)");
    }

    const nextLimits = {
      maxStudents: validated.data.maxStudents,
      maxTutors: validated.data.maxTutors,
    };
    const nextFeatures = normalizeFeatures(validated.data.features, tier);

    await db.$transaction(async (tx) => {
      const academies = await tx.academy.findMany({
        where: { saasPlanId: id },
        select: {
          id: true,
          maxStudents: true,
          maxTutors: true,
        },
      });

      const syncTargets = new Map<
        number,
        { maxStudents: number; maxTutors: number }
      >();

      for (const academy of academies) {
        const hasDefaultLimits =
          academy.maxStudents === existing.maxStudents &&
          academy.maxTutors === existing.maxTutors;
        const target = hasDefaultLimits
          ? nextLimits
          : {
              maxStudents: academy.maxStudents,
              maxTutors: academy.maxTutors,
            };
        await assertPlanLimitsCoverUsage(tx, academy.id, target);
        syncTargets.set(academy.id, target);
      }

      await tx.saasPlan.update({
        where: { id },
        data: {
          name: validated.data.name,
          tier,
          dollarPrice: validated.data.dollarPrice,
          egyptianPrice: validated.data.egyptianPrice,
          maxStudents: validated.data.maxStudents,
          maxTutors: validated.data.maxTutors,
          billingPeriod: validated.data.billingPeriod,
          features: nextFeatures,
        },
      });

      for (const academy of academies) {
        const target = syncTargets.get(academy.id)!;
        if (
          target.maxStudents !== academy.maxStudents ||
          target.maxTutors !== academy.maxTutors
        ) {
          await tx.academy.update({
            where: { id: academy.id },
            data: target,
          });
          await recordAcademyPlanHistory(
            academy.id,
            actor.id,
            HistoryActionType.AcademyLimitsChanged,
            {
              saasPlanId: id,
              tier,
              maxStudents: target.maxStudents,
              maxTutors: target.maxTutors,
            },
            tx,
          );
        }
      }
    });

    revalidatePath("/ar/dashboard/admin/plans");
    revalidatePath("/ar/dashboard/admin/subscriptions");
    revalidatePath("/ar/dashboard/admin/academies");
  },
);

export const deleteSaasPlan = withResult(async (id: number) => {
  await requireSuperAdmin();

  const academiesUsing = await db.academy.count({ where: { saasPlanId: id } });
  if (academiesUsing > 0) {
    return fail("لا يمكن حذف هذه الخطة لأن أكاديميات تستخدمها حالياً");
  }

  await db.saasPlan.delete({ where: { id } });
  revalidatePath("/ar/dashboard/admin/plans");
});
