"use server";

import db from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { withResult, fail } from "@/lib/action-result";
import { z } from "zod";
import { requireSuperAdmin } from "@/lib/authorization";

const currencySchema = z.object({
  code: z.string().length(3, "يجب أن يكون الرمز 3 أحرف").toUpperCase(),
  name: z.string().min(1, "الاسم مطلوب"),
  symbol: z.string().min(1, "الرمز مطلوب"),
});

export const createCurrency = withResult(async (data: z.infer<typeof currencySchema>) => {
  await requireSuperAdmin();

  const validated = currencySchema.safeParse(data);
  if (!validated.success) {
    return fail(validated.error.issues[0]?.message ?? "بيانات غير صحيحة");
  }
  // Check if code already exists
  const existing = await db.currency.findUnique({
    where: { code: validated.data.code },
  });
  if (existing) return fail("الرمز موجود بالفعل");

  await db.currency.create({ data: validated.data });
  revalidatePath("/ar/dashboard/admin/currencies");
});

export const updateCurrency = withResult(
  async (id: number, data: z.infer<typeof currencySchema>) => {
    await requireSuperAdmin();

    const validated = currencySchema.safeParse(data);
    if (!validated.success) {
      return fail(validated.error.issues[0]?.message ?? "بيانات غير صحيحة");
    }
    // Check if code exists for another currency
    const existing = await db.currency.findFirst({
      where: { code: validated.data.code, NOT: { id } },
    });
    if (existing) return fail("الرمز موجود بالفعل");

    await db.currency.update({ where: { id }, data: validated.data });
    revalidatePath("/ar/dashboard/admin/currencies");
  },
);

export const deleteCurrency = withResult(async (id: number) => {
  await requireSuperAdmin();

  // Check if currency is used by any academy, student, tutor, etc.
  const used = await db.academy.count({ where: { defaultCurrencyId: id } });
  if (used > 0)
    return fail("لا يمكن حذف عملة مستخدمة من قبل أكاديميات");

  await db.currency.delete({ where: { id } });
  revalidatePath("/ar/dashboard/admin/currencies");
});
