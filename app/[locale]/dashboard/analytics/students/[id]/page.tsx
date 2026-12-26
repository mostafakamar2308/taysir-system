import db from "@/lib/prisma";
import { notFound, redirect } from "next/navigation";
import { user } from "@/lib/auth";
import { Role } from "@/types/user";
import StudentAnalyticsClient from "@/components/dashboard/studentAnalytics/viewer";
import { AttendanceStatus } from "@/types/session";
import dayjs from "@/lib/dayjs";

export default async function StudentAnalyticsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const currentUser = await user();
  if (!currentUser || currentUser.role !== Role.Admin || !currentUser.academyId) {
    redirect("/login");
  }
  const studentId = parseInt((await params).id);
  if (isNaN(studentId)) notFound();

  const now = dayjs().toDate();
  const attendedStatuses = [
    AttendanceStatus.ATTENDED,
    AttendanceStatus.LATE,
  ];

  // Monthly trend (last 6 months)
  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date();
    d.setMonth(d.getMonth() - i);
    return {
      label: d.toLocaleDateString("ar-EG", { month: "short" }),
      start: new Date(d.getFullYear(), d.getMonth(), 1),
      end: new Date(d.getFullYear(), d.getMonth() + 1, 1),
    };
  }).reverse();

  const [
    student,
    totalSessions,
    attendedSessions,
    ...monthlyCounts
  ] = await Promise.all([
    db.student.findFirst({
      where: { id: studentId, academyId: currentUser.academyId },
      select: {
        id: true,
        status: true,
        user: { select: { name: true } },
      },
    }),
    db.sessionParticipant.count({
      where: {
        studentId,
        session: {
          cancelledBy: null,
          startTime: { lte: now },
        },
      },
    }),
    db.sessionParticipant.count({
      where: {
        studentId,
        studentAttendanceStatus: { in: attendedStatuses },
        session: {
          cancelledBy: null,
          startTime: { lte: now },
        },
      },
    }),
    ...months.flatMap(({ start, end }) => [
      db.sessionParticipant.count({
        where: {
          studentId,
          session: {
            cancelledBy: null,
            startTime: { gte: start, lt: end, lte: now },
          },
        },
      }),
      db.sessionParticipant.count({
        where: {
          studentId,
          studentAttendanceStatus: { in: attendedStatuses },
          session: {
            cancelledBy: null,
            startTime: { gte: start, lt: end, lte: now },
          },
        },
      }),
    ]),
  ]);
  if (!student) notFound();

  const attendanceRate =
    totalSessions > 0
      ? Math.round((attendedSessions / totalSessions) * 100)
      : 0;

  const attendanceTrend = months.map(({ label }, index) => {
    const monthTotal = monthlyCounts[index * 2];
    const monthAttended = monthlyCounts[index * 2 + 1];
    const rate =
      monthTotal > 0 ? Math.round((monthAttended / monthTotal) * 100) : 0;
    return { month: label, label, value: rate };
  });

  return (
    <StudentAnalyticsClient
      studentName={student.user.name || ""}
      studentStatus={student.status}
      totalSessions={totalSessions}
      attendanceRate={attendanceRate}
      attendanceTrend={attendanceTrend}
    />
  );
}
