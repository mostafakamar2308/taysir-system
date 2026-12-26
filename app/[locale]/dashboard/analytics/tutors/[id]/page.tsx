import db from "@/lib/prisma";
import { notFound, redirect } from "next/navigation";
import { user } from "@/lib/auth";
import { Role } from "@/types/user";
import TutorAnalyticsClient from "@/components/dashboard/tutorAnalytics/viewer";
import { AttendanceStatus } from "@/types/session";
import dayjs from "@/lib/dayjs";

export default async function TutorAnalyticsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const currentUser = await user();
  if (!currentUser || currentUser.role !== Role.Admin || !currentUser.academyId) {
    redirect("/login");
  }
  const tutorId = parseInt((await params).id);
  if (isNaN(tutorId)) notFound();

  const tutor = await db.tutor.findFirst({
    where: { id: tutorId, academyId: currentUser.academyId },
    include: {
      user: true,
      specialities: true,
      groups: {
        where: { active: true },
        include: {
          members: {
            where: { active: true },
            select: {
              student: { include: { user: { select: { name: true } } } },
            },
          },
        },
      },
    },
  });

  if (!tutor) notFound();

  const now = dayjs().toDate();
  const studentMap = new Map<number, string>();
  tutor.groups.forEach((g) =>
    g.members.forEach((m) => {
      if (!studentMap.has(m.student.id))
        studentMap.set(m.student.id, m.student.user.name || "");
    }),
  );
  const studentCount = studentMap.size;
  const studentIds = Array.from(studentMap.keys());

  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date();
    d.setMonth(d.getMonth() - i);
    return {
      monthKey: d.toISOString().slice(0, 7),
      label: d.toLocaleDateString("ar-EG", { month: "short" }),
    };
  }).reverse();

  const [
    totalSessions,
    attendanceStats,
    salaryTotal,
    sessionsTaught,
    studentAttendanceStats,
  ] = await Promise.all([
    db.session.count({
      where: {
        tutorId,
        startTime: { lte: now },
        cancelledBy: null,
      },
    }),
    db.sessionParticipant.groupBy({
      by: ["studentAttendanceStatus"],
      where: {
        session: {
          tutorId,
          startTime: { lte: now },
          cancelledBy: null,
        },
      },
      _count: true,
    }),
    db.expense.aggregate({
      where: { tutorId },
      _sum: { amount: true },
    }),
    Promise.all(
      months.map(async ({ monthKey, label }) => {
        const start = new Date(monthKey + "-01");
        const end = new Date(start);
        end.setMonth(end.getMonth() + 1);
        const count = await db.session.count({
          where: {
            tutorId,
            startTime: { gte: start, lt: end },
          },
        });
        return { month: monthKey, label, value: count };
      }),
    ),
    db.sessionParticipant.groupBy({
      by: ["studentId", "studentAttendanceStatus"],
      where: {
        studentId: { in: studentIds },
        session: {
          tutorId,
          startTime: { lte: now },
          cancelledBy: null,
        },
      },
      _count: true,
    }),
  ]);

  const totalSalary = salaryTotal._sum.amount ?? 0;

  const totalParticipations = attendanceStats.reduce(
    (sum, g) => sum + g._count,
    0,
  );
  const attendedCount = attendanceStats
    .filter(
      (g) =>
        g.studentAttendanceStatus !== null &&
        [AttendanceStatus.ATTENDED, AttendanceStatus.LATE].includes(
          g.studentAttendanceStatus,
        ),
    )
    .reduce((sum, g) => sum + g._count, 0);

  const avgAttendance =
    totalParticipations > 0
      ? Math.round((attendedCount / totalParticipations) * 100)
      : 0;

  const statusMap: Record<number, string> = {
    [AttendanceStatus.ATTENDED]: "حاضر",
    [AttendanceStatus.LATE]: "متأخر",
    [AttendanceStatus.ABSENT_EXCUSED]: "غائب بعذر",
    [AttendanceStatus.ABSENT_UNEXCUSED]: "غائب بدون عذر",
  };
  const statusColors: Record<number, string> = {
    [AttendanceStatus.ATTENDED]: "hsl(20 24% 52%)",
    [AttendanceStatus.LATE]: "hsl(25 95% 53%)",
    [AttendanceStatus.ABSENT_EXCUSED]: "hsl(43 74% 52%)",
    [AttendanceStatus.ABSENT_UNEXCUSED]: "hsl(var(--destructive))",
  };

  const attendanceBreakdown = attendanceStats
    .filter((g) => g.studentAttendanceStatus !== null)
    .map((g) => ({
      name: statusMap[g.studentAttendanceStatus!] ?? "غير معروف",
      value: g._count,
      fill: statusColors[g.studentAttendanceStatus!] ?? "hsl(var(--muted))",
    }))
    .filter((item) => item.value > 0);

  const studentTotals = new Map<number, { total: number; attended: number }>();
  for (const row of studentAttendanceStats) {
    const entry = studentTotals.get(row.studentId) ?? {
      total: 0,
      attended: 0,
    };
    entry.total += row._count;
    if (
      row.studentAttendanceStatus !== null &&
      [AttendanceStatus.ATTENDED, AttendanceStatus.LATE].includes(
        row.studentAttendanceStatus,
      )
    ) {
      entry.attended += row._count;
    }
    studentTotals.set(row.studentId, entry);
  }

  const topStudents = studentIds
    .map((studentId) => {
      const stats = studentTotals.get(studentId) ?? { total: 0, attended: 0 };
      return {
        studentId,
        studentName: studentMap.get(studentId) ?? "",
        attendanceRate:
          stats.total > 0
            ? Math.round((stats.attended / stats.total) * 100)
            : 0,
        programName: "—",
      };
    })
    .sort((a, b) => b.attendanceRate - a.attendanceRate)
    .slice(0, 5);

  return (
    <TutorAnalyticsClient
      tutorName={tutor.user.name ?? ""}
      specialities={tutor.specialities.map((s) => s.title)}
      studentCount={studentCount}
      totalSessions={totalSessions}
      avgAttendance={avgAttendance}
      totalSalary={totalSalary}
      sessionsTaught={sessionsTaught}
      attendanceBreakdown={attendanceBreakdown}
      topStudents={topStudents}
    />
  );
}
