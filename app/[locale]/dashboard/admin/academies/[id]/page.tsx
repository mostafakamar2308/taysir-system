import db from "@/lib/prisma";
import { user } from "@/lib/auth";
import { redirect, notFound } from "next/navigation";
import { Role } from "@/types/user";
import AcademyProfileClient from "@/components/dashboard/admin/academyProfile/viewer";
import { getFeatureUsage } from "@/lib/featureUsage";
import dayjs from "@/lib/dayjs";

export default async function AcademyProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const currentUser = await user();
  if (!currentUser || currentUser.role !== Role.SuperAdmin) {
    redirect("/login");
  }
  const id = parseInt((await params).id);
  if (isNaN(id)) notFound();

  const academy = await db.academy.findUnique({
    where: { id },
    include: {
      admin: { include: { user: true } },
      students: true,
      tutors: true,
      revenues: {
        where: { status: 1 }, // paid only
      },
      expenses: {
        where: { status: 1 }, // paid only
      },
      saasPlan: true,
      academySettings: true,
    },
  });
  if (!academy) notFound();

  const saasPlans = await db.saasPlan.findMany({
    orderBy: { createdAt: "asc" },
  });

  const featureUsage = await getFeatureUsage(id);

  const totalRevenue = academy.revenues.reduce((sum, r) => sum + r.amount, 0);
  const totalExpenses = academy.expenses.reduce((sum, e) => sum + e.amount, 0);
  const currentMonth = dayjs().format("YYYY-MM");
  const monthlyRevenue = academy.revenues
    .filter((r) => r.dueDate.toISOString().slice(0, 7) === currentMonth)
    .reduce((sum, r) => sum + r.amount, 0);
  const monthlyExpenses = academy.expenses
    .filter((e) => e.date.toISOString().slice(0, 7) === currentMonth)
    .reduce((sum, e) => sum + e.amount, 0);

  return (
    <AcademyProfileClient
      academy={{
        id: academy.id,
        name: academy.name,
        adminName: academy.admin?.user.name || null,
        adminEmail: academy.admin?.user.email || null,
        studentCount: academy.students.length,
        tutorCount: academy.tutors.length,
        totalRevenue,
        totalExpenses,
        monthlyRevenue,
        monthlyExpenses,
        saasPlan: academy.saasPlan
          ? {
              id: academy.saasPlan.id,
              name: academy.saasPlan.name,
              price: academy.saasPlan.egyptianPrice,
              maxStudents: academy.saasPlan.maxStudents,
              maxTutors: academy.saasPlan.maxTutors,
              billingPeriod: academy.saasPlan.billingPeriod,
            }
          : null,
        saasPlanStartDate: academy.saasPlanStartDate,
        saasPlanEndDate: academy.saasPlanEndDate,
        isTrial: academy.isTrial,
        trialStartedAt: academy.trialStartedAt,
        trialEndsAt: academy.trialEndsAt,
      }}
      academyId={academy.id}
      featureUsage={featureUsage.map((u) => ({
        feature: u.feature,
        count: u.count,
      }))}
      saasPlans={saasPlans.map((p) => ({
        id: p.id,
        name: p.name,
        dollarPrice: p.dollarPrice,
        egyptianPrice: p.egyptianPrice,
        maxStudents: p.maxStudents,
        maxTutors: p.maxTutors,
        billingPeriod: p.billingPeriod,
      }))}
      canCreateSessions={academy.academySettings?.tutorsCanCreateSessions ?? true}
      canEditSessionTime={
        academy.academySettings?.tutorsCanEditSessionTime ?? true
      }
    />
  );
}
