import db from "@/lib/prisma";
import { user } from "@/lib/auth";
import { redirect } from "next/navigation";
import { Role } from "@/types/user";
import AdminDashboardClient from "@/components/dashboard/admin/dashboard/viewer";
import dayjs from "@/lib/dayjs";

export default async function AdminDashboardPage() {
  const currentUser = await user();
  if (!currentUser || currentUser.role !== Role.SuperAdmin) {
    redirect("/login");
  }

  // Basic counts
  const [
    totalAcademies,
    totalUsers,
    totalStudents,
    totalTutors,
    activeSubscriptions,
    totalRevenue,
  ] = await Promise.all([
    db.academy.count(),
    db.user.count(),
    db.student.count(),
    db.tutor.count(),
    db.academy.count({
      where: {
        saasPlanEndDate: { gt: new Date() },
      },
    }),
    db.academy
      .findMany({
        where: {
          saasPlanEndDate: { gt: new Date() },
          saasPlan: { egyptianPrice: { gt: 0 } },
        },
        select: { saasPlan: { select: { egyptianPrice: true } } },
      })
      .then((academies) =>
        academies.reduce((sum, a) => sum + (a.saasPlan?.egyptianPrice || 0), 0),
      ),
  ]);

  // Monthly revenue for last 6 months
  const last6Months = Array.from({ length: 6 }, (_, i) => {
    const d = dayjs().subtract(i, "month");
    return {
      month: d.format("MMM YYYY"),
      monthKey: d.format("YYYY-MM"),
      start: d.startOf("month").toDate(),
      end: d.endOf("month").toDate(),
    };
  }).reverse();

  const [
    monthlyRevenue,
    nearEndAcademies,
    expiredTrials,
    academiesExceeding,
    recentAcademies,
  ] =
    await Promise.all([
      Promise.all(
        last6Months.map(async ({ month, start, end }) => {
          // Sum revenue from all academies' SaaS plans that were active during that month
          const academies = await db.academy.findMany({
            where: {
              saasPlanEndDate: { gt: start },
              saasPlanStartDate: { lt: end },
              saasPlan: { egyptianPrice: { gt: 0 } },
            },
            select: { saasPlan: { select: { egyptianPrice: true } } },
          });
          const revenue = academies.reduce(
            (sum, a) => sum + (a.saasPlan?.egyptianPrice || 0),
            0,
          );
          return { month, revenue };
        }),
      ),
      db.academy
        .findMany({
          where: {
            OR: [
              {
                isTrial: true,
                trialEndsAt: {
                  gte: new Date(),
                  lte: dayjs().add(7, "day").toDate(),
                },
              },
              {
                isTrial: false,
                saasPlanEndDate: {
                  gte: new Date(),
                  lte: dayjs().add(7, "day").toDate(),
                },
              },
            ],
          },
          include: {
            admin: { include: { user: true } },
            saasPlan: true,
          },
        })
        .then((academies) =>
          academies.map((a) => ({
            id: a.id,
            name: a.name,
            adminName: a.admin?.user.name || null,
            adminPhone: a.admin?.user.phone || null,
            endDate: a.isTrial ? a.trialEndsAt : a.saasPlanEndDate,
            planName: a.isTrial
              ? `تجربة — ${a.saasPlan?.name || "بدون خطة"}`
              : a.saasPlan?.name || null,
            isTrial: a.isTrial,
          })),
        ),
      db.academy
        .findMany({
          where: {
            isTrial: true,
            trialEndsAt: { lt: new Date() },
          },
          include: {
            admin: { include: { user: true } },
            saasPlan: true,
          },
          orderBy: { trialEndsAt: "desc" },
        })
        .then((academies) =>
          academies.map((a) => ({
            id: a.id,
            name: a.name,
            adminName: a.admin?.user.name || null,
            adminPhone: a.admin?.user.phone || null,
            trialEndsAt: a.trialEndsAt,
            planName: a.saasPlan?.name || null,
          })),
        ),
      db.academy
        .findMany({
          where: {
            saasPlanId: { not: null },
          },
          include: {
            saasPlan: true,
            admin: {
              include: {
                user: true,
              },
            },
            _count: {
              select: { students: true, tutors: true },
            },
          },
        })
        .then((academies) =>
          academies
            .filter((a) => {
              const overStudents =
                a.saasPlan?.maxStudents &&
                a._count.students > a.saasPlan.maxStudents;
              const overTutors =
                a.saasPlan?.maxTutors && a._count.tutors > a.saasPlan.maxTutors;
              return overStudents || overTutors;
            })
            .map((a) => ({
              id: a.id,
              name: a.name,
              adminName: a.admin?.user.name || null,
              adminPhone: a.admin?.user.phone || null,
              studentCount: a._count.students,
              tutorCount: a._count.tutors,
              maxStudents: a.saasPlan?.maxStudents || null,
              maxTutors: a.saasPlan?.maxTutors || null,
            })),
        ),
      db.academy
        .findMany({
          take: 5,
          orderBy: { createdAt: "desc" },
          include: {
            admin: { include: { user: true } },
            saasPlan: true,
          },
        })
        .then((academies) =>
          academies.map((a) => ({
            id: a.id,
            name: a.name,
            adminName: a.admin?.user.name || null,
            createdAt: a.createdAt,
            planName: a.saasPlan?.name || null,
          })),
        ),
    ]);

  return (
    <AdminDashboardClient
      stats={{
        totalAcademies,
        totalUsers,
        totalStudents,
        totalTutors,
        activeSubscriptions,
        totalRevenue,
      }}
      monthlyRevenue={monthlyRevenue}
      nearEndAcademies={nearEndAcademies}
      expiredTrials={expiredTrials}
      academiesExceeding={academiesExceeding}
      recentAcademies={recentAcademies}
    />
  );
}
