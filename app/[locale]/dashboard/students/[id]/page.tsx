import db from "@/lib/prisma";
import { notFound, redirect } from "next/navigation";
import StudentProfileClient from "@/components/dashboard/studentProfile/viewer";
import { user } from "@/lib/auth";
import { Role } from "@/types/user";
import { getSessionStatus } from "@/lib/session";
import { StudentProfile, SessionRecord } from "@/types/studentProfile";
import { getStudentFinancialSummary } from "@/actions/studentFinances";
import dayjs from "@/lib/dayjs";
import { SubscriptionStatus } from "@/types/subscription";
import { countSessionsUsed } from "@/lib/studentFinances";
import { getStudentReportItems } from "@/lib/studentReports";

export default async function StudentProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const currentUser = await user();
  if (!currentUser) redirect("/login");
  if (
    currentUser.role !== Role.Admin &&
    currentUser.role !== Role.SuperAdmin
  ) {
    redirect("/ar/dashboard");
  }
  if (!currentUser.academyId) redirect("/login");

  const id = parseInt((await params).id);
  if (isNaN(id)) notFound();

  const [student, tutors, summaryRes, reports] = await Promise.all([
    db.student.findFirst({
      where: { id, academyId: currentUser.academyId! },
      include: {
        user: true,
        currency: true,
        studentAvailabilities: true,
        notes: { include: { author: true }, orderBy: { createdAt: "desc" } },
        payments: { include: { currency: true } },
        // Active groups → currentTutor
        groupMemberships: {
          where: { active: true },
          include: {
            group: {
              include: {
                currentTutor: {
                  include: { user: { select: { id: true, name: true } } },
                },
                _count: { select: { members: { where: { active: true } } } },
              },
            },
            subscriptions: {
              where: { status: SubscriptionStatus.active },
              select: {
                id: true,
                sessionCount: true,
                startDate: true,
                endDate: true,
              },
            },
          },
        },
        sessionParticipants: {
          include: {
            session: {
              include: {
                group: {
                  select: {
                    id: true,
                    title: true,
                    currentTutor: { include: { user: true } },
                  },
                },
              },
            },
            report: true,
            homeworkSolutions: {
              take: 1,
              orderBy: { createdAt: "desc" },
            },
          },
          orderBy: { session: { startTime: "desc" } },
        },
      },
    }),
    db.tutor.findMany({
      where: { academyId: currentUser.academyId },
      include: { user: true },
    }),
    getStudentFinancialSummary(id),
    getStudentReportItems(id),
  ]);

  if (!student) notFound();

  // Build groups array for profile header
  const groups = student.groupMemberships.map((m) => ({
    groupId: m.group.id,
    tutorId: m.group.currentTutor.id,
    tutorUserId: m.group.currentTutor.userId,
    tutorName: m.group.currentTutor.user.name ?? "غير معروف",
    isPrivate: m.group._count.members === 1,
  }));

  // Transform sessions – use group.currentTutor
  const sessions: SessionRecord[] = student.sessionParticipants.map((p) => {
    const solution = p.homeworkSolutions[0] ?? null;
    return {
      id: p.session.id,
      startTime: p.session.startTime.toISOString(),
      endTime: dayjs(p.session.startTime)
        .add(p.session.durationMinutes, "minute")
        .toISOString(),
      durationMinutes: p.session.durationMinutes,
      status: getSessionStatus(p.session),
      topic: p.session.topic,
      notes: p.session.notes,
      tutorId: p.session.group.currentTutor.id,
      tutorName: p.session.group.currentTutor.user.name ?? "",
      groupId: p.session.group.id,
      groupName: p.session.group.title,
      attendance: {
        id: p.id,
        status: p.studentAttendanceStatus,
        reason: p.reason ?? null,
      },
      report: p.report
        ? {
            id: p.report.id,
            rating: p.report.rating,
            outcomes: p.report.outcomes,
            strengths: p.report.strengths,
            weaknesses: p.report.weaknesses,
            nextGoals: p.report.nextGoals,
            comments: p.report.comments,
          }
        : null,
      homeworkSolution: solution
        ? {
            id: solution.id,
            score: solution.score,
            submittedAt: solution.submittedAt.toISOString(),
            gradedAt: solution.gradedAt?.toISOString() ?? null,
          }
        : null,
    };
  });

  let sessionsTotal: number | null = 0;
  let sessionsUsed = 0;
  for (const m of student.groupMemberships) {
    for (const sub of m.subscriptions) {
      if (sub.sessionCount == null) continue;
      sessionsTotal += sub.sessionCount;
      sessionsUsed += countSessionsUsed(
        sub.startDate,
        sub.endDate,
        m.group.id,
        student.sessionParticipants,
      );
    }
  }
  if (sessionsTotal === 0) sessionsTotal = null;

  const transformed: StudentProfile = {
    id: student.id,
    name: student.user.name || "",
    email: student.user.email || "",
    age: student.age,
    phone: student.user.phone || "",
    country: student.country,
    timezone: student.user.timezone,
    status: student.status,
    creditBalance: student.creditBalance,
    sessionsUsed,
    sessionsTotal,
    source: student.source,
    academyId: student.academyId,
    currencyId: student.currencyId,
    currencySymbol: student.currency.symbol,
    preferredLanguage: student.user.preferredLanguage,
    groups,
    notes: student.notes.map((n) => ({
      id: n.id,
      content: n.content,
      authorName: n.author.name ?? "مستخدم",
      createdAt: n.createdAt.toISOString(),
    })),
    payments: student.payments.map((p) => ({
      id: p.id,
      amount: p.amount,
      currency: p.currency.code,
      status: p.status,
      method: p.method,
      date: p.dueDate.toISOString(),
      dueDate: p.dueDate?.toISOString() ?? null,
      description: p.description,
      studentId: p.studentId,
      planId: p.planId,
      invoiceUrl: p.invoiceUrl,
    })),
    sessions,
  };

  let financialSummary: Extract<
    Awaited<ReturnType<typeof getStudentFinancialSummary>>,
    { ok: true }
  >["data"] | null = null;
  if (summaryRes.ok) financialSummary = summaryRes.data;

  return (
    <StudentProfileClient
      tutors={tutors.map((t) => ({ id: t.id, name: t.user.name }))}
      student={transformed}
      financialSummary={financialSummary}
      reports={reports}
    />
  );
}
