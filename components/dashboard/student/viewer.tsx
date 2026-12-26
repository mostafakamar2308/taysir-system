"use client";

import { useMemo } from "react";
import { useTranslations } from "next-intl";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import dayjs from "@/lib/dayjs";
import {
  CheckCircle,
  XCircle,
  AlertCircle,
  CreditCard,
  BookOpen,
  Repeat,
  Calendar,
  FileText,
  DollarSign,
  Download,
  Video,
} from "lucide-react";
import { SessionReportCard } from "./sessionReportCard";
import { SessionStatus } from "@/types/session";
import { RatingChart } from "./ratingChart";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { StudentDashboardProps } from "@/types/student/types";
import { SessionCountdownBanner } from "../common/sessionCountdownBanner";
import { UploadSolutionDialog } from "../common/uploadSolutionDialog";
import StudentReportsTab from "@/components/dashboard/groups/studentReports/studentReportsTab";
import { useRouter } from "next/navigation";

export function StudentDashboardClient(props: StudentDashboardProps) {
  const t = useTranslations("StudentDashboard");
  const {
    student,
    nextSession,
    liveUpcomingSessions,
    monthlyAnalytics,
    lastReport,
    sessions,
    reports,
    activeSubscription,
    activeSubscriptions,
    lastAssignment,
    pendingAssignmentsCount,
    studentReports,
  } = props;
  const router = useRouter();

  const subscriptionList =
    activeSubscriptions.length > 0
      ? activeSubscriptions
      : activeSubscription
        ? [activeSubscription]
        : [];
  const allPayments = subscriptionList.flatMap((sub) =>
    sub.payments.map((p) => ({ ...p, planTitle: sub.planTitle })),
  );

  const bannerSessions = useMemo(
    () =>
      liveUpcomingSessions.map((s) => ({
        key: String(s.id),
        startTime: s.startTime,
        endTime: s.endTime,
        joinUrl: s.zoomJoinUrl,
        renderMessage: (time: string) =>
          t("banner.message", { tutorName: s.tutorName, time }),
      })),
    [liveUpcomingSessions, t],
  );

  const chartData = reports
    .filter((r) => r.rating !== null)
    .map((r) => ({
      sessionDate: r.sessionDate,
      rating: r.rating as number,
    }));

  const getStatusBadge = (status: number) => {
    let variant: "default" | "secondary" | "destructive" | "outline" =
      "default";
    let icon = null;
    let labelKey = "";
    if (status === SessionStatus.COMPLETED) {
      variant = "secondary";
      icon = <CheckCircle className="h-4 w-4 ml-1 text-green-600" />;
      labelKey = "status.completed";
    } else if (status === SessionStatus.CANCELLED) {
      variant = "destructive";
      icon = <XCircle className="h-4 w-4 ml-1 text-red-600" />;
      labelKey = "status.cancelled";
    } else if (status === SessionStatus.SCHEDULED) {
      variant = "outline";
      icon = <AlertCircle className="h-4 w-4 ml-1 text-blue-600" />;
      labelKey = "status.scheduled";
    } else {
      labelKey = "status.unknown";
    }
    return { label: t(labelKey), variant, icon };
  };

  const hasUpcomingSession = nextSession !== null;

  return (
    <div className="min-h-screen pb-10 relative" dir="rtl">
      {/* Live / upcoming session banner */}
      {liveUpcomingSessions.length > 0 && (
        <SessionCountdownBanner
          sessions={bannerSessions}
          nowLabel={t("countdown.now")}
          joinLabel={t("banner.joinButton")}
        />
      )}
      {pendingAssignmentsCount > 0 && (
        <div className="bg-amber-50 mt-2 border border-amber-300 text-amber-800 p-3 rounded-lg shadow-sm">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-5 w-5 text-amber-600" />
            <span>
              لديك {pendingAssignmentsCount} واجبات معلقة لم يتم تسليمها بعد
            </span>
          </div>
        </div>
      )}
      <div className="max-w-5xl mx-auto p-4 md:p-6 space-y-6 pt-14">
        {/* Welcome Card */}
        <Card>
          <CardContent className="p-6 flex items-center gap-4">
            <Avatar className="h-16 w-16">
              <AvatarImage src={student.imageUrl ?? undefined} />
              <AvatarFallback>{student.name.charAt(0)}</AvatarFallback>
            </Avatar>
            <div className="flex-1">
              <h2 className="text-2xl font-bold">
                {t("welcome.title", { name: student.name })}
              </h2>
              {hasUpcomingSession ? (
                <p className="text-muted-foreground mt-1">
                  {t("welcome.nextSession", {
                    tutorName: nextSession!.tutorName,
                    time: dayjs(nextSession!.startTime).format("dddd hh:mm A"),
                  })}
                </p>
              ) : (
                <p className="text-muted-foreground mt-1">
                  {t("welcome.noNextSession")}
                </p>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Monthly Analytics */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card>
            <CardContent className="p-4 text-center">
              <p className="text-sm text-muted-foreground">
                {t("analytics.totalSessions")}
              </p>
              <p className="text-3xl font-bold">
                {monthlyAnalytics.totalMonthlySessions}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 text-center">
              <p className="text-sm text-muted-foreground">
                {t("analytics.remainingSessions")}
              </p>
              <p className="text-3xl font-bold">
                {monthlyAnalytics.remainingMonthlySessions}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 text-center">
              <p className="text-sm text-muted-foreground">
                {t("analytics.renewalDate")}
              </p>
              <p className="text-3xl font-bold">
                {monthlyAnalytics.renewalDate
                  ? dayjs(monthlyAnalytics.renewalDate).format("DD/MM/YYYY")
                  : "—"}
              </p>
            </CardContent>
          </Card>
        </div>

        {lastAssignment && (
          <Card className="col-span-2">
            <CardContent className="p-4">
              <h3 className="text-lg font-semibold mb-2">
                آخر واجب –{" "}
                {dayjs(lastAssignment.sessionDate).format("DD/MM/YYYY HH:mm")}
                {lastAssignment.topic && (
                  <span className="text-sm font-normal">
                    {" "}
                    ({lastAssignment.topic})
                  </span>
                )}
              </h3>
              <div className="space-y-2">
                <p className="text-sm text-muted-foreground">
                  {lastAssignment.assignment.title || "واجب"}
                </p>
                {lastAssignment.assignment.description && (
                  <p className="text-sm">
                    {lastAssignment.assignment.description}
                  </p>
                )}
                <div className="flex gap-4 text-sm">
                  <span>
                    الدرجة القصوى: {lastAssignment.assignment.maxScore}
                  </span>
                  {lastAssignment.assignment.deadline && (
                    <span>
                      آخر موعد:{" "}
                      {dayjs(lastAssignment.assignment.deadline).format(
                        "DD/MM/YYYY",
                      )}
                    </span>
                  )}
                </div>
                <div>
                  {lastAssignment.solution ? (
                    lastAssignment.solution.score !== null ? (
                      <Badge
                        variant="secondary"
                        className="bg-green-100 text-green-700"
                      >
                        تم التصحيح – {lastAssignment.solution.score}/
                        {lastAssignment.assignment.maxScore}
                      </Badge>
                    ) : (
                      <Badge
                        variant="outline"
                        className="border-blue-300 text-blue-700"
                      >
                        تم الرفع – بانتظار التصحيح
                      </Badge>
                    )
                  ) : (
                    <div className="flex items-center gap-2">
                      <Badge variant="destructive">لم يتم الرفع بعد</Badge>
                      <UploadSolutionDialog
                        participantId={lastAssignment.participantId}
                        onSuccess={() => router.refresh()}
                      />
                    </div>
                  )}
                </div>
                <div className="flex gap-2 pt-2">
                  <a
                    href={`/api/file/assignment/${lastAssignment.assignment.id}`}
                    download
                    className="text-primary underline text-sm"
                  >
                    تحميل ملف الواجب
                  </a>
                  {lastAssignment.solution && (
                    <a
                      href={`/api/file/solution/${lastAssignment.solution.id}`}
                      download
                      className="text-primary underline text-sm"
                    >
                      تحميل حلي
                    </a>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {lastReport && (
          <div className="grid grid-cols-1 md:grid-cols-4 flex-wrap gap-4">
            <Card className="col-span-2">
              <CardContent className="p-4">
                <h3 className="text-lg font-semibold mb-2">
                  {t("lastReport.title", {
                    date: dayjs(lastReport.sessionDate).format(
                      "DD/MM/YYYY HH:mm",
                    ),
                  })}
                </h3>
                <SessionReportCard
                  report={{
                    ...lastReport.report,
                    sessionDate: lastReport.sessionDate,
                    topic: lastReport.topic,
                  }}
                />
              </CardContent>
            </Card>
            <div className="col-span-2">
              <RatingChart ratings={chartData} />
            </div>
          </div>
        )}

        {/* Tabs */}
        <Tabs defaultValue="sessions">
          <TabsList dir="rtl" className="w-full">
            <TabsTrigger value="sessions" className="flex-1">
              {t("tabs.sessions")}
            </TabsTrigger>
            <TabsTrigger value="homework" className="flex-1">
              {t("tabs.homework")}
            </TabsTrigger>
            <TabsTrigger value="reports" className="flex-1">
              {t("tabs.reports")}
            </TabsTrigger>
            <TabsTrigger value="studentReports" className="flex-1">
              {t("tabs.studentReports")}
            </TabsTrigger>
            <TabsTrigger value="billing" className="flex-1">
              {t("tabs.billing")}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="sessions">
            <div
              dir="rtl"
              className="rounded-lg border bg-card overflow-hidden"
            >
              <Table>
                <TableHeader>
                  <TableRow className="bg-linear-to-l from-primary/10 to-primary/5 hover:bg-linear-to-l hover:from-primary/10 hover:to-primary/5">
                    <TableHead className="text-right font-semibold">
                      {t("sessionsTable.date")}
                    </TableHead>
                    <TableHead className="text-right font-semibold">
                      {t("sessionsTable.time")}
                    </TableHead>
                    <TableHead className="text-right font-semibold">
                      {t("sessionsTable.tutor")}
                    </TableHead>
                    <TableHead className="text-right font-semibold">
                      {t("sessionsTable.topic")}
                    </TableHead>
                    <TableHead className="text-right font-semibold">
                      {t("sessionsTable.status")}
                    </TableHead>
                    <TableHead className="text-right font-semibold">
                      {t("sessionsTable.recording")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sessions.map((s, idx) => {
                    const badge = getStatusBadge(s.status);
                    const isEven = idx % 2 === 0;
                    return (
                      <TableRow
                        key={s.id}
                        className={`${
                          isEven ? "bg-card" : "bg-muted/20"
                        } hover:bg-primary/5 transition-colors`}
                      >
                        <TableCell className="font-medium">
                          {dayjs(s.startTime).format("DD/MM/YYYY")}
                        </TableCell>
                        <TableCell>
                          <span className="bg-muted px-2 py-1 rounded text-xs">
                            {dayjs(s.startTime).format("HH:mm")} -{" "}
                            {dayjs(s.endTime).format("HH:mm")}
                          </span>
                        </TableCell>
                        <TableCell>{s.tutorName}</TableCell>
                        <TableCell>{s.topic ?? "—"}</TableCell>
                        <TableCell className="flex">
                          <Badge
                            variant={badge.variant}
                            className="flex w-fit items-center gap-1"
                          >
                            {badge.icon}
                            {badge.label}
                          </Badge>
                          {s.hasReport && (
                            <span className="mr-2 text-green-600 text-xs">
                              {t("sessionsTable.hasReport")}
                            </span>
                          )}
                        </TableCell>
                        <TableCell>
                          {s.recordingLink ? (
                            <Button variant="outline" size="sm" asChild>
                              <a
                                href={s.recordingLink}
                                target="_blank"
                                rel="noreferrer"
                                className="gap-1"
                              >
                                <Video className="h-3.5 w-3.5" />
                                {t("sessionsTable.watchRecording")}
                              </a>
                            </Button>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </TabsContent>
          <TabsContent value="homework">
            <div className="space-y-4">
              {sessions.filter((s) => s.assignment).length === 0 ? (
                <p className="text-muted-foreground text-center py-8">
                  لا توجد واجبات بعد
                </p>
              ) : (
                sessions
                  .filter((s) => s.assignment)
                  .map((s) => (
                    <Card key={s.id}>
                      <CardContent className="p-4 space-y-3">
                        <div className="flex justify-between">
                          <div>
                            <h4 className="font-semibold">
                              {s.assignment!.title || "واجب"}
                            </h4>
                            <p className="text-sm text-muted-foreground">
                              {dayjs(s.startTime).format("DD/MM/YYYY HH:mm")} –{" "}
                              {s.tutorName}
                            </p>
                          </div>
                          {s.solution ? (
                            s.solution.score !== null ? (
                              <Badge
                                variant="secondary"
                                className="bg-green-100 text-green-700"
                              >
                                {s.solution.score}/{s.assignment!.maxScore}
                              </Badge>
                            ) : (
                              <Badge
                                variant="outline"
                                className="border-blue-300 text-blue-700"
                              >
                                بانتظار التصحيح
                              </Badge>
                            )
                          ) : (
                            <Badge variant="destructive">لم ترفع</Badge>
                          )}
                        </div>
                        {s.assignment!.description && (
                          <p className="text-sm">{s.assignment!.description}</p>
                        )}
                        <div className="flex gap-3 items-center flex-wrap">
                          <a
                            href={`/api/file/assignment/${s.assignment!.id}`}
                            download
                            className="text-primary underline text-sm flex items-center gap-1"
                          >
                            <Download className="h-4 w-4" /> تحميل ملف الواجب
                          </a>
                          {s.solution && (
                            <a
                              href={`/api/file/solution/${s.solution.id}`}
                              download
                              className="text-primary underline text-sm flex items-center gap-1"
                            >
                              <Download className="h-4 w-4" /> تحميل حلي
                            </a>
                          )}
                          {!s.solution && (
                            <UploadSolutionDialog
                              participantId={s.participantId}
                              onSuccess={() => router.refresh()}
                            />
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  ))
              )}
            </div>
          </TabsContent>

          <TabsContent value="reports">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {reports.map((r, idx) => (
                <SessionReportCard key={idx} report={r} />
              ))}
              {reports.length === 0 && (
                <p className="text-muted-foreground col-span-full text-center py-8">
                  {t("reports.empty")}
                </p>
              )}
            </div>
          </TabsContent>

          <TabsContent value="studentReports">
            <StudentReportsTab
              reports={studentReports}
              studentId={student.id}
              studentName={student.name}
            />
          </TabsContent>

          <TabsContent value="billing">
            {subscriptionList.length > 0 ? (
              <div className="space-y-4">
                {subscriptionList.map((sub) => (
                  <Card
                    key={sub.id}
                    className="bg-linear-to-br from-card to-primary/5 border shadow-sm"
                  >
                    <CardContent className="p-5">
                      <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
                        <CreditCard className="h-5 w-5 text-primary" />
                        {t("billing.currentSubscription")}
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                        <div className="flex items-center gap-2">
                          <BookOpen className="h-4 w-4 text-muted-foreground" />
                          <span className="text-muted-foreground">
                            {t("billing.plan")}:
                          </span>
                          <span className="font-medium">{sub.planTitle}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Repeat className="h-4 w-4 text-muted-foreground" />
                          <span className="text-muted-foreground">
                            {t("billing.weekly")}:
                          </span>
                          <span className="font-medium">
                            {sub.planSessionsPerWeek} {t("billing.sessions")}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <DollarSign className="h-4 w-4 text-muted-foreground" />
                          <span className="text-muted-foreground">
                            {t("billing.price")}:
                          </span>
                          <span className="font-semibold text-primary">
                            {sub.planPrice}
                          </span>
                          <span className="text-muted-foreground">
                            {sub.planCurrency}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Calendar className="h-4 w-4 text-muted-foreground" />
                          <span className="text-muted-foreground">
                            {t("billing.startDate")}:
                          </span>
                          <span className="font-medium">
                            {dayjs(sub.startDate).format("DD/MM/YYYY")}
                          </span>
                        </div>
                        {sub.endDate && (
                          <div className="flex items-center gap-2">
                            <Calendar className="h-4 w-4 text-muted-foreground" />
                            <span className="text-muted-foreground">
                              {t("billing.endDate")}:
                            </span>
                            <span className="font-medium">
                              {dayjs(sub.endDate).format("DD/MM/YYYY")}
                            </span>
                          </div>
                        )}
                        {sub.nextBillingDate && (
                          <div className="flex items-center gap-2">
                            <Repeat className="h-4 w-4 text-muted-foreground" />
                            <span className="text-muted-foreground">
                              {t("billing.renewalDate")}:
                            </span>
                            <span className="font-medium text-primary">
                              {dayjs(sub.nextBillingDate).format("DD/MM/YYYY")}
                            </span>
                          </div>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                ))}

                {/* Payment History */}
                <Card className="border shadow-sm">
                  <CardContent className="p-5">
                    <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
                      <FileText className="h-5 w-5 text-primary" />
                      {t("billing.paymentHistory")}
                    </h3>
                    {allPayments.length === 0 ? (
                      <p className="text-muted-foreground text-sm text-center py-6">
                        {t("billing.noPayments")}
                      </p>
                    ) : (
                      <div
                        dir="rtl"
                        className="rounded-lg border bg-card overflow-hidden"
                      >
                        <Table>
                          <TableHeader>
                            <TableRow className="bg-linear-to-l from-primary/10 to-primary/5 hover:bg-linear-to-l hover:from-primary/10 hover:to-primary/5">
                              <TableHead className="text-right font-semibold">
                                {t("billing.plan")}
                              </TableHead>
                              <TableHead className="text-right font-semibold">
                                {t("billing.paymentDate")}
                              </TableHead>
                              <TableHead className="text-right font-semibold">
                                {t("billing.amount")}
                              </TableHead>
                              <TableHead className="text-right font-semibold">
                                {t("billing.status")}
                              </TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {allPayments.map((p, i) => {
                              const isEven = i % 2 === 0;
                              const isPaid = p.status === 1;
                              return (
                                <TableRow
                                  key={`${p.planTitle}-${p.date}-${i}`}
                                  className={`${
                                    isEven ? "bg-card" : "bg-muted/20"
                                  } hover:bg-primary/5 transition-colors`}
                                >
                                  <TableCell className="font-medium">
                                    {p.planTitle}
                                  </TableCell>
                                  <TableCell className="font-medium">
                                    {dayjs(p.date).format("DD/MM/YYYY")}
                                  </TableCell>
                                  <TableCell>
                                    {p.amount} {p.currency}
                                  </TableCell>
                                  <TableCell>
                                    <Badge
                                      variant={isPaid ? "secondary" : "outline"}
                                      className={`flex w-fit items-center gap-1 ${
                                        isPaid
                                          ? "bg-green-100 text-green-700"
                                          : "text-orange-600"
                                      }`}
                                    >
                                      {isPaid ? (
                                        <CheckCircle className="h-3.5 w-3.5 text-green-600" />
                                      ) : (
                                        <AlertCircle className="h-3.5 w-3.5 text-orange-500" />
                                      )}
                                      {isPaid
                                        ? t("billing.paid")
                                        : t("billing.pending")}
                                    </Badge>
                                  </TableCell>
                                </TableRow>
                              );
                            })}
                          </TableBody>
                        </Table>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            ) : (
              <Card className="border shadow-sm">
                <CardContent className="p-6 text-center text-muted-foreground">
                  <CreditCard className="h-10 w-10 mx-auto mb-3 opacity-50" />
                  <p>{t("billing.noActiveSubscription")}</p>
                </CardContent>
              </Card>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
