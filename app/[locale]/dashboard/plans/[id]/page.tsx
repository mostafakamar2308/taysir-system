import db from "@/lib/prisma";
import { user } from "@/lib/auth";
import { Role } from "@/types/user";
import { redirect, notFound } from "next/navigation";
import PlanDetailClient from "@/components/dashboard/plans/planDetailViewer";
import { PaymentStatus } from "@/types/payment";
import { SubscriptionStatus } from "@/types/subscription";

export default async function PlanDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const currentUser = await user();
  if (!currentUser || currentUser.role !== Role.Admin || !currentUser.academyId) {
    redirect("/login");
  }
  const academyId = currentUser.academyId;
  const planId = parseInt((await params).id);
  if (isNaN(planId)) notFound();

  const plan = await db.plan.findUnique({
    where: { id: planId, academyId },
    include: {
      currency: true,
      subscriptions: {
        where: { status: SubscriptionStatus.active },
        include: {
          groupStudent: {
            include: {
              student: {
                select: {
                  id: true,
                  user: { select: { name: true, email: true, phone: true } },
                  status: true,
                },
              },
            },
          },
        },
      },
      revenues: {
        where: { status: PaymentStatus.PAID },
      },
    },
  });

  if (!plan) notFound();

  const activeStudents = plan.subscriptions.map((sub) => ({
    id: sub.groupStudent.student.id,
    name: sub.groupStudent.student.user.name || "",
    email: sub.groupStudent.student.user.email,
    phone: sub.groupStudent.student.user.phone || "",
    status: sub.groupStudent.student.status,
    startDate: sub.startDate,
    endDate: sub.endDate,
  }));

  const totalRevenue = plan.revenues.reduce((sum, r) => sum + r.amount, 0);

  const currencies = await db.currency.findMany();

  return (
    <PlanDetailClient
      plan={{
        id: plan.id,
        title: plan.title,
        sessionCount: plan.sessionCount,
        price: plan.price,
        billingPeriod: plan.billingPeriod,
        currency: plan.currency.name,
      }}
      currencies={currencies}
      activeStudents={activeStudents}
      totalRevenue={totalRevenue}
    />
  );
}
