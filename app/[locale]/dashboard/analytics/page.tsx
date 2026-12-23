import db from "@/lib/prisma";
import { AttendanceStatus } from "@/types/session";
import AnalyticsClient from "@/components/dashboard/analytics/viewer";
import { redirect } from "next/navigation";
import { PaymentStatus } from "@/types/payment";
import dayjs from "@/lib/dayjs";
import { user } from "@/lib/auth";
import { Role } from "@/types/user";

export default async function AnalyticsPage() {
  const currentUser = await user();
  if (!currentUser || currentUser.role !== Role.Admin || !currentUser.academyId)
    redirect("/login");
  const { academyId } = currentUser;

  const now = dayjs();
  const nowDate = now.toDate();

  const last6Months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date();
    d.setMonth(d.getMonth() - i);
    return {
      monthKey: d.toISOString().slice(0, 7),
      label: d.toLocaleDateString("ar-EG", { month: "long" }),
    };
  }).reverse();

  const [studentGrowth, revenueExpense, tutors, students] = await Promise.all([
    Promise.all(
      last6Months.map(async ({ monthKey, label }) => {
        const start = new Date(monthKey + "-01");
        const end = new Date(start);
        end.setMonth(end.getMonth() + 1);
        const count = await db.student.count({
          where: { academyId, createdAt: { lt: end } },
        });
        return { month: monthKey, label, value: count };
      }),
    ),
    Promise.all(
      last6Months.map(async ({ monthKey, label }) => {
        const start = new Date(monthKey + "-01");
        const end = new Date(start);
        end.setMonth(end.getMonth() + 1);

        const [revenueResult, expenseResult] = await Promise.all([
          db.revenue.aggregate({
            where: {
              academyId,
              student: { academyId },
              dueDate: { gte: start, lt: end },
              status: PaymentStatus.PAID,
            },
            _sum: { amount: true },
          }),
          db.expense.aggregate({
            where: {
              academyId,
              date: { gte: start, lt: end },
              status: PaymentStatus.PAID,
            },
            _sum: { amount: true },
          }),
        ]);

        return {
          month: label,
          revenue: revenueResult._sum.amount || 0,
          expenses: expenseResult._sum.amount || 0,
        };
      }),
    ),
    db.tutor.findMany({
      where: { academyId, active: true },
      include: { user: true },
    }),
    db.student.findMany({
      where: { academyId },
      select: { id: true, user: { select: { name: true } } },
    }),
  ]);

  const tutorIds = tutors.map((tutor) => tutor.id);
  const studentIds = students.map((student) => student.id);

  const [tutorSessionCounts, studentParticipantTotals, studentAttendedTotals] =
    await Promise.all([
      db.session.groupBy({
        by: ["tutorId"],
        where: {
          tutorId: { in: tutorIds },
          cancelledBy: null,
          startTime: { lte: nowDate },
        },
        _count: { _all: true },
      }),
      db.sessionParticipant.groupBy({
        by: ["studentId"],
        where: {
          studentId: { in: studentIds },
          session: {
            startTime: { lte: nowDate },
            cancelledBy: null,
          },
        },
        _count: { _all: true },
      }),
      db.sessionParticipant.groupBy({
        by: ["studentId"],
        where: {
          studentId: { in: studentIds },
          studentAttendanceStatus: {
            in: [AttendanceStatus.ATTENDED, AttendanceStatus.LATE],
          },
          session: {
            startTime: { lte: nowDate },
            cancelledBy: null,
          },
        },
        _count: { _all: true },
      }),
    ]);

  const sessionCountByTutor = new Map(
    tutorSessionCounts.map((row) => [row.tutorId, row._count._all]),
  );
  const totalByStudent = new Map(
    studentParticipantTotals.map((row) => [row.studentId, row._count._all]),
  );
  const attendedByStudent = new Map(
    studentAttendedTotals.map((row) => [row.studentId, row._count._all]),
  );

  const tutorCompletion = tutors.map((tutor) => {
    const totalSessions = sessionCountByTutor.get(tutor.id) ?? 0;
    return {
      tutorId: tutor.id,
      tutorName: tutor.user.name ?? "",
      completionRate: totalSessions > 0 ? 100 : 0,
      totalSessions,
    };
  });

  const topTutorCompletion = tutorCompletion
    .sort((a, b) => b.completionRate - a.completionRate)
    .slice(0, 5);

  const topStudents = students.map((student) => {
    const totalParticipants = totalByStudent.get(student.id) ?? 0;
    const attendedParticipants = attendedByStudent.get(student.id) ?? 0;
    const attendanceRate =
      totalParticipants > 0
        ? Math.round((attendedParticipants / totalParticipants) * 100)
        : 0;
    return {
      studentId: student.id,
      studentName: student.user.name || "",
      attendanceRate,
    };
  });

  const topFiveStudents = topStudents
    .sort((a, b) => b.attendanceRate - a.attendanceRate)
    .slice(0, 5);

  return (
    <AnalyticsClient
      studentGrowth={studentGrowth}
      revenueExpense={revenueExpense}
      tutorCompletion={topTutorCompletion}
      topStudents={topFiveStudents}
    />
  );
}
