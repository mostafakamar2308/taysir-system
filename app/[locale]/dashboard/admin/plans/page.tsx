import db from "@/lib/prisma";
import { user } from "@/lib/auth";
import { redirect } from "next/navigation";
import { Role } from "@/types/user";
import SaasPlansClient from "@/components/dashboard/admin/saasPlans/viewer";

export default async function SaasPlansPage() {
  const currentUser = await user();
  if (!currentUser || currentUser.role !== Role.SuperAdmin) {
    redirect("/login");
  }

  const plans = await db.saasPlan.findMany({
    include: { _count: { select: { academies: true } } },
    orderBy: { createdAt: "asc" },
  });

  return (
    <SaasPlansClient
      plans={plans.map((p) => ({
        id: p.id,
        name: p.name,
        dollarPrice: p.dollarPrice,
        egyptianPrice: p.egyptianPrice,
        maxStudents: p.maxStudents,
        maxTutors: p.maxTutors,
        billingPeriod: p.billingPeriod,
        academiesCount: p._count.academies,
        createdAt: p.createdAt,
      }))}
    />
  );
}