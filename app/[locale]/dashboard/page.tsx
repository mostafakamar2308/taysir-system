import db from "@/lib/prisma";
import { user } from "@/lib/auth";
import { Role } from "@/types/user";
import { redirect } from "next/navigation";
import dayjs from "@/lib/dayjs";
import { StudentStatus } from "@/types/student";
import { AttendanceStatus } from "@/types/session";
import { PaymentStatus } from "@/types/payment";
import { HistoryActionType } from "@/types/history";
import DashboardClient from "@/components/dashboard/overview/viewer";
import { countActiveInPeriod } from "@/lib/history";
import { getAcademyStudentFinancialRows } from "@/actions/studentFinances";
import { getFeatureUsage } from "@/lib/featureUsage";

export default async function DashboardPage() {
  const currentUser = await user();
  if (!currentUser || currentUser.role !== Role.Admin || !currentUser.academyId) {
    redirect("/login");
  }
  const academyId = currentUser.academyId;

  const now = dayjs.utc();
  const today = now.startOf("day");
  const startOfWeek = now.startOf("week");
  const endOfWeek = now.endOf("week");
  const startOfLastWeek = startOfWeek.subtract(1, "week");
  const endOfLastWeek = endOfWeek.subtract(1, "week");

  const startOfMonth = now.startOf("month");
  const endOfMonth = now.endOf("month");
  const startOfLastMonth = startOfMonth.subtract(1, "month");
  const endOfLastMonth = endOfMonth.subtract(1, "month");

  const thirtyDaysAgo = now.subtract(30, "day");
  const sixtyDaysAgo = now.subtract(60, "day");
  const todayStart = today.toDate();
  const todayEnd = today.add(1, "day").toDate();

  const [
    academy,
    rates,
    costCenters,
    totalStudents,
    totalStudentsPrev,
    subscribedStudents,
    subscribedPrev,
    trialStudents,
    trialPrev,
    leadStudents,
    leadPrev,
    newStudentsThisWeek,
    newStudentsLastWeek,
    activeTutors,
    activeTutorsPrev,
    totalSupervisors,
    supervisorsPrev,
    revenuesThisMonth,
    revenuesPrevMonth,
    expensesThisMonth,
    expensesPrevMonth,
    leadToTrialCount,
    leadToTrialCountPrev,
    trialToSubscribedCount,
    trialToSubscribedCountPrev,
    totalLeadsLast30,
    totalLeadsPrev30,
    totalTrialsLast30,
    totalTrialsPrev30,
    atRiskStudents,
    todaySessionsRaw,
    financeRes,
    tutors,
    currencies,
    specialities,
    allStudents,
    featureUsage,
  ] = await Promise.all([
    db.academy.findUnique({
      where: { id: academyId },
      include: { defaultCurrency: true },
    }),
    db.academyCurrencyRate.findMany({ where: { academyId } }),
    db.costCenter.findMany(),
    db.student.count({ where: { academyId } }),
    db.student.count({
      where: { academyId, createdAt: { lt: startOfMonth.toDate() } },
    }),
    db.student.count({
      where: { academyId, status: StudentStatus.subscribed },
    }),
    db.student.count({
      where: {
        academyId,
        status: StudentStatus.subscribed,
        createdAt: { lt: startOfMonth.toDate() },
      },
    }),
    db.student.count({ where: { academyId, status: StudentStatus.trial } }),
    db.student.count({
      where: {
        academyId,
        status: StudentStatus.trial,
        createdAt: { lt: startOfMonth.toDate() },
      },
    }),
    db.student.count({ where: { academyId, status: StudentStatus.lead } }),
    db.student.count({
      where: {
        academyId,
        status: StudentStatus.lead,
        createdAt: { lt: startOfMonth.toDate() },
      },
    }),
    db.student.count({
      where: {
        academyId,
        createdAt: { gte: startOfWeek.toDate(), lte: endOfWeek.toDate() },
      },
    }),
    db.student.count({
      where: {
        academyId,
        createdAt: {
          gte: startOfLastWeek.toDate(),
          lte: endOfLastWeek.toDate(),
        },
      },
    }),
    db.tutor.count({ where: { academyId, active: true } }),
    db.tutor.count({
      where: {
        academyId,
        active: true,
        createdAt: { lt: startOfMonth.toDate() },
      },
    }),
    db.supervisor.count({ where: { academyId } }),
    db.supervisor.count({
      where: { academyId, createdAt: { lt: startOfMonth.toDate() } },
    }),
    db.revenue.findMany({
      where: {
        student: { academyId },
        createdAt: { gte: startOfMonth.toDate(), lte: endOfMonth.toDate() },
        status: PaymentStatus.PAID,
      },
      select: { amount: true, currencyId: true },
    }),
    db.revenue.findMany({
      where: {
        student: { academyId },
        createdAt: {
          gte: startOfLastMonth.toDate(),
          lte: endOfLastMonth.toDate(),
        },
        status: PaymentStatus.PAID,
      },
      select: { amount: true, currencyId: true },
    }),
    db.expense.findMany({
      where: {
        academyId,
        date: { gte: startOfMonth.toDate(), lte: endOfMonth.toDate() },
        status: PaymentStatus.PAID,
      },
      select: { amount: true, currencyId: true },
    }),
    db.expense.findMany({
      where: {
        academyId,
        date: { gte: startOfLastMonth.toDate(), lte: endOfLastMonth.toDate() },
        status: PaymentStatus.PAID,
      },
      select: { amount: true, currencyId: true },
    }),
    db.history.count({
      where: {
        academyId,
        action: HistoryActionType.LeadToTrial,
        createdAt: { gte: thirtyDaysAgo.toDate(), lt: now.toDate() },
      },
    }),
    db.history.count({
      where: {
        academyId,
        action: HistoryActionType.LeadToTrial,
        createdAt: { gte: sixtyDaysAgo.toDate(), lt: thirtyDaysAgo.toDate() },
      },
    }),
    db.history.count({
      where: {
        academyId,
        action: HistoryActionType.TrialToSubscription,
        createdAt: { gte: thirtyDaysAgo.toDate(), lt: now.toDate() },
      },
    }),
    db.history.count({
      where: {
        academyId,
        action: HistoryActionType.TrialToSubscription,
        createdAt: { gte: sixtyDaysAgo.toDate(), lt: thirtyDaysAgo.toDate() },
      },
    }),
    countActiveInPeriod(
      academyId,
      thirtyDaysAgo.toDate(),
      now.toDate(),
      HistoryActionType.LeadCreated,
      [HistoryActionType.LeadToTrial, HistoryActionType.LeadToSubscription],
    ),
    countActiveInPeriod(
      academyId,
      sixtyDaysAgo.toDate(),
      thirtyDaysAgo.toDate(),
      HistoryActionType.LeadCreated,
      [HistoryActionType.LeadToTrial, HistoryActionType.LeadToSubscription],
    ),
    countActiveInPeriod(
      academyId,
      thirtyDaysAgo.toDate(),
      now.toDate(),
      HistoryActionType.LeadToTrial,
      [HistoryActionType.TrialToSubscription],
    ),
    countActiveInPeriod(
      academyId,
      sixtyDaysAgo.toDate(),
      thirtyDaysAgo.toDate(),
      HistoryActionType.LeadToTrial,
      [HistoryActionType.TrialToSubscription],
    ),
    db.$queryRaw<
      { id: number; name: string; phone: string | null; reason: string }[]
    >`
      SELECT s.id, u.name, u.phone, 'غياب بدون عذر' as reason
      FROM "Student" s
      JOIN "User" u ON s."userId" = u.id
      JOIN "SessionParticipant" sp ON sp."studentId" = s.id
      JOIN "Session" sess ON sess.id = sp."sessionId"
      WHERE s."academyId" = ${academyId}
        AND s.status = ${StudentStatus.subscribed}
        AND sp."studentAttendanceStatus" = ${AttendanceStatus.ABSENT_UNEXCUSED}
        AND sess."startTime" = (
          SELECT MAX(sess2."startTime")
          FROM "Session" sess2
          JOIN "SessionParticipant" sp2 ON sp2."sessionId" = sess2.id
          WHERE sp2."studentId" = s.id AND sess2."startTime" <= NOW()
        )
      LIMIT 100;
    `,
    db.session.findMany({
      where: {
        academyId,
        startTime: { gte: todayStart, lt: todayEnd },
        cancelledBy: null,
      },
      include: {
        group: { include: { currentTutor: { include: { user: true } } } },
        participants: {
          include: {
            student: {
              select: {
                id: true,
                user: { select: { name: true, phone: true } },
              },
            },
            report: true,
          },
        },
      },
    }),
    getAcademyStudentFinancialRows(),
    db.tutor.findMany({
      where: { academyId, active: true },
      include: { user: true },
    }),
    db.currency.findMany(),
    db.speciality.findMany(),
    db.student.findMany({
      where: { academyId },
      include: { user: { select: { name: true } } },
    }),
    getFeatureUsage(academyId),
  ]);

  if (!academy || !academy.defaultCurrency) redirect("/login");

  const defaultCurrencyId = academy.defaultCurrencyId!;
  const defaultCurrencyCode = academy.defaultCurrency.code;

  const rateMap = new Map<number, number>();
  rates.forEach((r) => rateMap.set(r.currencyId, r.rate));
  const convertToDefault = (amount: number, currencyId: number) => {
    if (currencyId === defaultCurrencyId) return amount;
    const rate = rateMap.get(currencyId);
    if (!rate) return amount;
    return amount * rate;
  };

  const revenueThisMonth = revenuesThisMonth.reduce(
    (sum, r) => sum + convertToDefault(r.amount, r.currencyId),
    0,
  );
  const revenuePrevMonth = revenuesPrevMonth.reduce(
    (sum, r) => sum + convertToDefault(r.amount, r.currencyId),
    0,
  );
  const expenseThisMonth = expensesThisMonth.reduce(
    (sum, e) => sum + convertToDefault(e.amount, e.currencyId),
    0,
  );
  const expensePrevMonth = expensesPrevMonth.reduce(
    (sum, e) => sum + convertToDefault(e.amount, e.currencyId),
    0,
  );

  const leadToTrialRate =
    totalLeadsLast30 > 0 ? (leadToTrialCount / totalLeadsLast30) * 100 : 0;
  const leadToTrialRatePrev =
    totalLeadsPrev30 > 0 ? (leadToTrialCountPrev / totalLeadsPrev30) * 100 : 0;
  const trialToSubscribedRate =
    totalTrialsLast30 > 0
      ? (trialToSubscribedCount / totalTrialsLast30) * 100
      : 0;
  const trialToSubscribedRatePrev =
    totalTrialsPrev30 > 0
      ? (trialToSubscribedCountPrev / totalTrialsPrev30) * 100
      : 0;

  const attendanceSheet = todaySessionsRaw.flatMap((sess) =>
    sess.participants
      .filter((p) => p.studentAttendanceStatus === null)
      .map((p) => ({
        sessionId: sess.id,
        studentId: p.studentId,
        studentName: p.student.user.name || "",
        studentPhone: p.student.user.phone,
        tutorName: sess.group.currentTutor.user.name || "",
        tutorPhone: sess.group.currentTutor.user.phone,
        startTime: sess.startTime.toISOString(),
      })),
  );

  const absentSessions = todaySessionsRaw.flatMap((sess) =>
    sess.participants
      .filter(
        (p) =>
          p.studentAttendanceStatus !== null &&
          [
            AttendanceStatus.ABSENT_EXCUSED,
            AttendanceStatus.ABSENT_UNEXCUSED,
          ].includes(p.studentAttendanceStatus),
      )
      .map((p) => ({
        sessionId: sess.id,
        studentId: p.studentId,
        studentName: p.student.user.name || "",
        studentPhone: p.student.user.phone,
        tutorName: sess.group.currentTutor.user.name || "",
        tutorPhone: sess.group.currentTutor.user.phone,
        startTime: sess.startTime.toISOString(),
      })),
  );

  const sessionsWithoutReport = todaySessionsRaw.flatMap((sess) =>
    sess.participants
      .filter(
        (p) =>
          p.studentAttendanceStatus !== null &&
          [AttendanceStatus.ATTENDED, AttendanceStatus.LATE].includes(
            p.studentAttendanceStatus,
          ) &&
          !p.report,
      )
      .map((p) => ({
        sessionId: sess.id,
        studentId: p.studentId,
        tutorId: sess.group.currentTutor.id,
        tutorName: sess.group.currentTutor.user.name || "",
        tutorPhone: sess.group.currentTutor.user.phone,
        studentName: p.student.user.name || "",
        startTime: sess.startTime.toISOString(),
      })),
  );

  const completedNow = now.toDate().getTime();
  const sessionsWithoutRecording = todaySessionsRaw.flatMap((sess) =>
    sess.recordingLink || sess.startTime.getTime() >= completedNow
      ? []
      : sess.participants.map((p) => ({
          sessionId: sess.id,
          studentId: p.studentId,
          tutorId: sess.group.currentTutor.id,
          tutorName: sess.group.currentTutor.user.name || "",
          tutorPhone: sess.group.currentTutor.user.phone,
          studentName: p.student.user.name || "",
          startTime: sess.startTime.toISOString(),
        })),
  );

  const financeRows = financeRes.ok ? (financeRes.data ?? []) : [];

  const latePayments = financeRows
    .filter((r) => r.overdueAmount > 0)
    .map((r) => ({
      id: r.subId,
      studentName: r.studentName,
      phone: r.phone,
      planTitle: r.planTitle ?? r.groupTitle,
      amountDue: r.overdueAmount,
      daysOverdue: r.daysLeft != null && r.daysLeft < 0 ? -r.daysLeft : 0,
    }))
    .sort((a, b) => b.daysOverdue - a.daysOverdue);

  const nearEndSubscriptions = financeRows
    .filter(
      (r) =>
        r.sessionsExhausted ||
        (r.daysLeft != null && r.daysLeft >= 0 && r.daysLeft <= 7),
    )
    .sort(
      (a, b) =>
        (a.daysLeft ?? Number.MAX_SAFE_INTEGER) -
        (b.daysLeft ?? Number.MAX_SAFE_INTEGER),
    )
    .map((r) => ({
      id: r.subId,
      studentName: r.studentName,
      phone: r.phone,
      planTitle: r.planTitle ?? r.groupTitle,
      endDate: r.billingDate
        ? dayjs(r.billingDate).format("YYYY-MM-DD")
        : "—",
      daysLeft: r.daysLeft,
      sessionsExhausted: r.sessionsExhausted,
    }));

  const remainingMap = new Map<number, number | null>();
  for (const row of financeRows) {
    if (row.sessionCount == null) continue;
    remainingMap.set(
      row.studentId,
      (remainingMap.get(row.studentId) ?? 0) + (row.sessionsRemaining ?? 0),
    );
  }

  const calcPercentChange = (current: number, previous: number) => {
    if (previous === 0) return current > 0 ? 100 : 0;
    return ((current - previous) / previous) * 100;
  };

  const stats = {
    totalStudents: {
      value: totalStudents,
      change: calcPercentChange(totalStudents, totalStudentsPrev),
    },
    subscribedStudents: {
      value: subscribedStudents,
      change: calcPercentChange(subscribedStudents, subscribedPrev),
    },
    trialStudents: {
      value: trialStudents,
      change: calcPercentChange(trialStudents, trialPrev),
    },
    leadStudents: {
      value: leadStudents,
      change: calcPercentChange(leadStudents, leadPrev),
    },
    newStudentsThisWeek: {
      value: newStudentsThisWeek,
      change: calcPercentChange(newStudentsThisWeek, newStudentsLastWeek),
    },
    activeTutors: {
      value: activeTutors,
      change: calcPercentChange(activeTutors, activeTutorsPrev),
    },
    totalSupervisors: {
      value: totalSupervisors,
      change: calcPercentChange(totalSupervisors, supervisorsPrev),
    },
    revenueThisMonth: {
      value: revenueThisMonth,
      change: calcPercentChange(revenueThisMonth, revenuePrevMonth),
    },
    expenseThisMonth: {
      value: expenseThisMonth,
      change: calcPercentChange(expenseThisMonth, expensePrevMonth),
    },
    leadToTrialRate: {
      value: leadToTrialRate,
      change: leadToTrialRate - leadToTrialRatePrev,
    },
    trialToSubscribedRate: {
      value: trialToSubscribedRate,
      change: trialToSubscribedRate - trialToSubscribedRatePrev,
    },
  };

  return (
    <DashboardClient
      costCenters={costCenters}
      stats={stats}
      featureUsage={featureUsage.map((u) => ({
        feature: u.feature,
        count: u.count,
      }))}
      atRiskStudents={atRiskStudents}
      attendanceSheet={attendanceSheet}
      absentSessions={absentSessions}
      latePayments={latePayments}
      nearEndSubscriptions={nearEndSubscriptions}
      reportsSheet={sessionsWithoutReport}
      recordingSheet={sessionsWithoutRecording}
      academyId={academyId}
      currencies={currencies.map((c) => ({ id: c.id, name: c.name }))}
      tutors={tutors.map((t) => ({ id: t.id, name: t.user.name }))}
      students={allStudents.map((s) => ({
        id: s.id,
        name: s.user.name || "",
        sessionsRemaining: remainingMap.get(s.id) ?? null,
      }))}
      specialities={specialities.map((s) => ({ id: s.id, title: s.title }))}
      defaultCurrency={{
        code: defaultCurrencyCode,
        symbol: academy.defaultCurrency.symbol,
        name: academy.defaultCurrency.name,
      }}
    />
  );
}
