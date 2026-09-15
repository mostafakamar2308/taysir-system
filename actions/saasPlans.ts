"use server";

import db from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { getTokenFromCookie, verifyToken } from "@/lib/jwt";
import { z } from "zod";
import { Role } from "@/types/user";
import { withResult, fail } from "@/lib/action-result";

const saasPlanSchema = z.object({
  name: z.string().min(1, "اسم الخطة مطلوب"),
  dollarPrice: z.number().min(0),
  egyptianPrice: z.number().min(0),
  maxStudents: z.number().int().min(0),
  maxTutors: z.number().int().min(0),
  billingPeriod: z.number().int().min(1, "فترة الفوترة مطلوبة (بالأيام)"),
});

export const listSaasPlans = withResult(async () => {
  const token = await getTokenFromCookie();
  if (!token) return fail("غير مصرح");
  const payload = verifyToken(token);
  if (!payload || payload.role !== Role.SuperAdmin) return fail("غير مصرح");

  const plans = await db.saasPlan.findMany({
    include: { _count: { select: { academies: true } } },
    orderBy: { createdAt: "asc" },
  });

  return plans.map((p) => ({
    id: p.id,
    name: p.name,
    dollarPrice: p.dollarPrice,
    egyptianPrice: p.egyptianPrice,
    maxStudents: p.maxStudents,
    maxTutors: p.maxTutors,
    billingPeriod: p.billingPeriod,
    academiesCount: p._count.academies,
  }));
});

export const createSaasPlan = withResult(
  async (data: z.infer<typeof saasPlanSchema>) => {
    const token = await getTokenFromCookie();
    if (!token) return fail("غير مصرح");
    const payload = verifyToken(token);
    if (!payload || payload.role !== Role.SuperAdmin) return fail("غير مصرح");

    const validated = saasPlanSchema.safeParse(data);
    if (!validated.success) {
      return fail(validated.error.issues[0]?.message ?? "بيانات غير صحيحة");
    }

    const plan = await db.saasPlan.create({ data: validated.data });
    revalidatePath("/ar/dashboard/admin/plans");
    return plan;
  },
);

export const updateSaasPlan = withResult(
  async (id: number, data: z.infer<typeof saasPlanSchema>) => {
    const token = await getTokenFromCookie();
    if (!token) return fail("غير مصرح");
    const payload = verifyToken(token);
    if (!payload || payload.role !== Role.SuperAdmin) return fail("غير مصرح");

    const validated = saasPlanSchema.safeParse(data);
    if (!validated.success) {
      return fail(validated.error.issues[0]?.message ?? "بيانات غير صحيحة");
    }

    await db.saasPlan.update({ where: { id }, data: validated.data });
    revalidatePath("/ar/dashboard/admin/plans");
  },
);

export const deleteSaasPlan = withResult(async (id: number) => {
  const token = await getTokenFromCookie();
  if (!token) return fail("غير مصرح");
  const payload = verifyToken(token);
  if (!payload || payload.role !== Role.SuperAdmin) return fail("غير مصرح");

  const academiesUsing = await db.academy.count({ where: { saasPlanId: id } });
  if (academiesUsing > 0) {
    return fail("لا يمكن حذف هذه الخطة لأن أكاديميات تستخدمها حالياً");
  }

  await db.saasPlan.delete({ where: { id } });
  revalidatePath("/ar/dashboard/admin/plans");
});