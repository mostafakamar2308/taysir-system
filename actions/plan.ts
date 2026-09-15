"use server";

import db from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getTokenFromCookie, verifyToken } from "@/lib/jwt";
import { withResult, fail } from "@/lib/action-result";
import { PaymentStatus } from "@/types/payment";
import { SubscriptionStatus } from "@/types/subscription";
import { trackFeature } from "@/lib/featureUsage";

const planSchema = z.object({
  title: z.string().min(1, "العنوان مطلوب"),
  sessionCount: z.number().int().positive("يجب أن تكون 1 أو أكثر"),
  price: z.number().positive("السعر يجب أن يكون أكبر من 0"),
  billingPeriod: z.number().int().positive("فترة الفوترة يجب أن تكون إيجابية"),
  currencyId: z.number().int().positive("العملة مطلوبة"),
  academyId: z.number(),
});

export const createPlan = withResult(async (formData: FormData) => {
  const token = await getTokenFromCookie();
  if (!token) return fail("غير مصرح");
  const payload = verifyToken(token);
  if (!payload) return fail("غير مصرح");

  const rawData = {
    title: formData.get("title"),
    sessionCount: parseInt(formData.get("sessionCount") as string),
    price: parseFloat(formData.get("price") as string),
    billingPeriod: parseInt(formData.get("billingPeriod") as string),
    currencyId: parseInt(formData.get("currencyId") as string),
    academyId: parseInt(formData.get("academyId") as string),
  };
  const validated = planSchema.safeParse(rawData);
  if (!validated.success) {
    return fail(validated.error.issues[0]?.message ?? "بيانات غير صحيحة");
  }

  await db.plan.create({ data: validated.data });

  await trackFeature(validated.data.academyId, "plan_created", 1);
  revalidatePath("/ar/dashboard/plans");
});

export const updatePlan = withResult(
  async (id: number, formData: FormData) => {
    const token = await getTokenFromCookie();
    if (!token) return fail("غير مصرح");
    const payload = verifyToken(token);
    if (!payload) return fail("غير مصرح");

    const rawData = {
      title: formData.get("title"),
      sessionCount: parseInt(formData.get("sessionCount") as string),
      price: parseFloat(formData.get("price") as string),
      billingPeriod: parseInt(formData.get("billingPeriod") as string),
      currencyId: parseInt(formData.get("currencyId") as string),
    };
    const validated = planSchema.omit({ academyId: true }).safeParse(rawData);
    if (!validated.success) {
      return fail(validated.error.issues[0]?.message ?? "بيانات غير صحيحة");
    }

    await db.plan.update({ where: { id }, data: validated.data });

    revalidatePath("/ar/dashboard/plans");
    revalidatePath(`/ar/dashboard/plans/${id}`);
  },
);

export const deletePlan = withResult(async (id: number) => {
  const token = await getTokenFromCookie();
  if (!token) return fail("غير مصرح");
  const payload = verifyToken(token);
  if (!payload) return fail("غير مصرح");

  // Check if plan has active subscriptions
  const activeSubscriptions = await db.subscription.count({
    where: { planId: id, status: 0 }, // 0 = active
  });
  if (activeSubscriptions > 0) {
    return fail("لا يمكن حذف خطة لها مشتركين نشطين");
  }

  await db.plan.delete({ where: { id } });

  revalidatePath("/ar/dashboard/plans");
});

export const getPlans = withResult(async (academyId: number) => {
  const plans = await db.plan.findMany({
    where: { academyId },
    include: {
      currency: true,
      subscriptions: {
        where: { status: SubscriptionStatus.active },
        include: {
          groupStudent: {
            include: {
              student: { include: { user: { select: { name: true } } } },
            },
          },
        },
      },
      revenues: {
        where: { status: PaymentStatus.PAID },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return plans.map((plan) => ({
    id: plan.id,
    title: plan.title,
    sessionCount: plan.sessionCount,
    price: plan.price,
    billingPeriod: plan.billingPeriod,
    currency: plan.currency.name,
    activeStudents: plan.subscriptions.length,
    totalRevenue: plan.revenues.reduce((sum, r) => sum + r.amount, 0),
    subscriptions: plan.subscriptions,
  }));
});
