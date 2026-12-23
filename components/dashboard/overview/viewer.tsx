"use client";
import dynamic from "next/dynamic";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  MessageSquare,
  Plus,
  AlertTriangle,
  TrendingUp,
  TrendingDown,
} from "lucide-react";
import dayjs from "@/lib/dayjs";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { FEATURES } from "@/lib/features";

const AddStudentDialog = dynamic(
  () => import("@/components/dashboard/dialogs/addStudentDialog"),
  { ssr: false },
);
const AddTutorDialog = dynamic(
  () => import("@/components/dashboard/dialogs/addTutorDialog"),
  { ssr: false },
);
const AddSessionDialog = dynamic(
  () =>
    import("@/components/dashboard/sessions/AddSessionDialog").then(
      (m) => m.AddSessionDialog,
    ),
  { ssr: false },
);
const AddExpenseDialog = dynamic(
  () =>
    import("@/components/dashboard/dialogs/addExpenseDialog").then(
      (m) => m.AddExpenseDialog,
    ),
  { ssr: false },
);
const PayDueDialog = dynamic(() => import("../finances/payDueDialog"), {
  ssr: false,
});
const SendBulkMessagesDialog = dynamic(
  () => import("../common/SendBulkMessagesDialog"),
  { ssr: false },
);

interface StatItem {
  value: number;
  change: number;
}

interface DashboardClientProps {
  featureUsage: { feature: string; count: number }[];
  students: { id: number; name: string; sessionsRemaining: number | null }[];
  tutors: { id: number; name: string | null }[];
  costCenters: { id: number; title: string }[];
  currencies: { id: number; name: string }[];
  specialities: { id: number; title: string }[];
  defaultCurrency: {
    code: string;
    symbol: string;
    name: string;
  };
  stats: {
    totalStudents: StatItem;
    subscribedStudents: StatItem;
    trialStudents: StatItem;
    leadStudents: StatItem;
    newStudentsThisWeek: StatItem;
    activeTutors: StatItem;
    totalSupervisors: StatItem;
    revenueThisMonth: StatItem;
    expenseThisMonth: StatItem;
    leadToTrialRate: StatItem;
    trialToSubscribedRate: StatItem;
  };
  atRiskStudents: Array<{
    id: number;
    name: string;
    phone: string | null;
    reason: string;
  }>;
  attendanceSheet: Array<{
    sessionId: number;
    studentId: number;
    studentName: string;
    studentPhone: string | null;
    tutorName: string | null;
    tutorPhone: string | null;
    startTime: string;
  }>;
  absentSessions: {
    sessionId: number;
    studentId: number;
    studentName: string;
    studentPhone: string | null;
    tutorName: string;
    tutorPhone: string | null;
    startTime: string;
  }[];
  latePayments: Array<{
    id: number;
    studentName: string;
    phone: string | null;
    planTitle: string;
    amountDue: number;
    daysOverdue: number;
  }>;
  nearEndSubscriptions: Array<{
    id: number;
    studentName: string;
    phone: string | null;
    planTitle: string;
    endDate: string;
    daysLeft: number | null;
    sessionsExhausted: boolean;
  }>;
  reportsSheet: Array<{
    sessionId: number;
    studentId: number;
    tutorId: number;
    tutorName: string;
    tutorPhone: string | null;
    studentName: string;
    startTime: string;
  }>;
  recordingSheet: Array<{
    sessionId: number;
    studentId: number;
    tutorId: number;
    tutorName: string;
    tutorPhone: string | null;
    studentName: string;
    startTime: string;
  }>;
  academyId: number;
}

function StatCard({
  label,
  value,
  change,
}: {
  label: string;
  value: number | string;
  change: number;
}) {
  const isPositive = change > 0;
  return (
    <Card>
      <CardContent className="p-4">
        <p className="text-sm text-muted-foreground">{label}</p>
        <div className="flex items-baseline gap-2">
          <p className="text-2xl font-bold">{value}</p>
          {change !== 0 && (
            <span
              className={`text-xs ${isPositive ? "text-green-600" : "text-red-600"} flex items-center`}
            >
              {isPositive ? (
                <TrendingUp className="h-3 w-3 ml-1" />
              ) : (
                <TrendingDown className="h-3 w-3 ml-1" />
              )}
              {Math.abs(change).toFixed(1)}%
            </span>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

type BulkGroup =
  | "at-risk"
  | "late-payment"
  | "near-end"
  | "attendance-missing"
  | "attendance-absent"
  | "reports-missing"
  | "reports-absent"
  | "recording-missing"
  | null;

export default function DashboardClient(props: DashboardClientProps) {
  const t = useTranslations("Dashboard");
  const formatTime = (iso: string) => dayjs(iso).format("h:mm A");

  const handleWhatsApp = (phone: string | null, text?: string) => {
    if (!phone) return;
    const url = `https://wa.me/${phone.replace(/\D/g, "")}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
    window.open(url, "_blank");
  };

  const [sendBulkMessages, setSendBulkMessages] = useState<BulkGroup>(null);
  const [addSessionOpen, setAddSessionOpen] = useState(false);
  const [addStudentOpen, setAddStudentOpen] = useState(false);
  const [addTutorOpen, setAddTutorOpen] = useState(false);
  const [addExpenseOpen, setAddExpenseOpen] = useState(false);
  const [payDueOpen, setPayDueOpen] = useState(false);

  const getBulkUsers = (): { phone: string }[] => {
    switch (sendBulkMessages) {
      case "at-risk":
        return props.atRiskStudents
          .filter((s) => s.phone)
          .map((s) => ({ phone: s.phone! }));
      case "late-payment":
        return props.latePayments
          .filter((p) => p.phone)
          .map((p) => ({ phone: p.phone! }));
      case "near-end":
        return props.nearEndSubscriptions
          .filter((s) => s.phone)
          .map((s) => ({ phone: s.phone! }));
      case "attendance-missing":
        return props.attendanceSheet
          .filter((s) => s.tutorPhone)
          .map((s) => ({ phone: s.tutorPhone! }));
      case "attendance-absent":
        return props.absentSessions
          .filter((s) => s.studentPhone)
          .map((s) => ({ phone: s.studentPhone! }));
      case "reports-missing":
        return props.reportsSheet
          .filter((s) => s.tutorPhone)
          .map((s) => ({ phone: s.tutorPhone! }));
      case "reports-absent":
        return props.absentSessions
          .filter((s) => s.studentPhone)
          .map((s) => ({ phone: s.studentPhone! }));
      case "recording-missing":
        return props.recordingSheet
          .filter((s) => s.tutorPhone)
          .map((s) => ({ phone: s.tutorPhone! }));
      default:
        return [];
    }
  };

  return (
    <div className="space-y-6" dir="rtl">
      <div>
        <h1 className="text-2xl font-bold">{t("title")}</h1>
        <p className="text-muted-foreground">{t("subtitle")}</p>
      </div>

      {/* Quick Actions */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("quickActions")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => setAddStudentOpen(true)}>
            <Plus className="h-4 w-4 ml-2" /> {t("addStudent")}
          </Button>
          <Button size="sm" onClick={() => setAddTutorOpen(true)}>
            <Plus className="h-4 w-4 ml-2" /> {t("addTutor")}
          </Button>
          <Button size="sm" onClick={() => setAddSessionOpen(true)}>
            <Plus className="h-4 w-4 ml-2" /> {t("addSession")}
          </Button>
          <Button size="sm" onClick={() => setAddExpenseOpen(true)}>
            <Plus className="h-4 w-4 ml-2" /> {t("addExpense")}
          </Button>
          <Button size="sm" onClick={() => setPayDueOpen(true)}>
            <Plus className="h-4 w-4 ml-2" /> {t("addRevenue")}
          </Button>
        </CardContent>
      </Card>

      {/* Stats Cards */}
      <div className="space-y-4">
        <h1 className="text-xl font-bold">{t("userStats")}</h1>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          <StatCard
            label={t("totalStudents")}
            value={props.stats.totalStudents.value}
            change={props.stats.totalStudents.change}
          />
          <StatCard
            label={t("activeTutors")}
            value={props.stats.activeTutors.value}
            change={props.stats.activeTutors.change}
          />
          <StatCard
            label={t("totalSupervisors")}
            value={props.stats.totalSupervisors.value}
            change={props.stats.totalSupervisors.change}
          />
        </div>
      </div>
      <div className="space-y-4">
        <h1 className="text-xl font-bold">{t("studentStats")}</h1>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <StatCard
            label={t("subscribedStudents")}
            value={props.stats.subscribedStudents.value}
            change={props.stats.subscribedStudents.change}
          />
          <StatCard
            label={t("trialStudents")}
            value={props.stats.trialStudents.value}
            change={props.stats.trialStudents.change}
          />
          <StatCard
            label={t("leadStudents")}
            value={props.stats.leadStudents.value}
            change={props.stats.leadStudents.change}
          />
          <StatCard
            label={t("newStudentsThisWeek")}
            value={props.stats.newStudentsThisWeek.value}
            change={props.stats.newStudentsThisWeek.change}
          />
        </div>
      </div>
      <div className="space-y-4">
        <h1 className="text-xl font-bold">{t("financeStats")}</h1>
        <div className="grid grid-cols-2 gap-4">
          <StatCard
            label={t("revenueThisMonth", {
              value: props.stats.revenueThisMonth.value,
              currency: props.defaultCurrency.name,
            })}
            value={`${props.stats.revenueThisMonth.value} ${props.defaultCurrency.name}`}
            change={props.stats.revenueThisMonth.change}
          />
          <StatCard
            label={t("expenseThisMonth", {
              value: props.stats.expenseThisMonth.value,
              currency: props.defaultCurrency.name,
            })}
            value={`${props.stats.expenseThisMonth.value} ${props.defaultCurrency.name}`}
            change={props.stats.expenseThisMonth.change}
          />
        </div>
      </div>
      {/* Conversion Rates */}
      <div className="space-y-4">
        <h1 className="text-xl font-bold">{t("conversionRates")}</h1>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">{t("leadToTrialRate")}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-baseline gap-2">
                <p className="text-2xl font-bold">
                  {props.stats.leadToTrialRate.value.toFixed(1)}%
                </p>
                {props.stats.leadToTrialRate.change !== 0 && (
                  <span
                    className={`text-xs ${props.stats.leadToTrialRate.change > 0 ? "text-green-600" : "text-red-600"} flex items-center`}
                  >
                    {props.stats.leadToTrialRate.change > 0 ? (
                      <TrendingUp className="h-3 w-3 ml-1" />
                    ) : (
                      <TrendingDown className="h-3 w-3 ml-1" />
                    )}
                    {Math.abs(props.stats.leadToTrialRate.change).toFixed(1)}%
                  </span>
                )}
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                {t("leadToTrialComparison")}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">
                {t("trialToSubscribedRate")}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-baseline gap-2">
                <p className="text-2xl font-bold">
                  {props.stats.trialToSubscribedRate.value.toFixed(1)}%
                </p>
                {props.stats.trialToSubscribedRate.change !== 0 && (
                  <span
                    className={`text-xs ${props.stats.trialToSubscribedRate.change > 0 ? "text-green-600" : "text-red-600"} flex items-center`}
                  >
                    {props.stats.trialToSubscribedRate.change > 0 ? (
                      <TrendingUp className="h-3 w-3 ml-1" />
                    ) : (
                      <TrendingDown className="h-3 w-3 ml-1" />
                    )}
                    {Math.abs(props.stats.trialToSubscribedRate.change).toFixed(
                      1,
                    )}
                    %
                  </span>
                )}
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                {t("trialToSubscribedComparison")}
              </p>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Danger Signs */}
      {props.atRiskStudents.length > 0 ? (
        <Card className="border-amber-300 bg-amber-50/50">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-600" />{" "}
              {t("atRiskTitle")}
            </CardTitle>
            <Button onClick={() => setSendBulkMessages("at-risk")}>
              {t("sendBulkMessage")}
            </Button>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2">
              {props.atRiskStudents.map((s) => (
                <li
                  key={s.id}
                  className="flex items-center justify-between p-2 bg-white rounded border"
                >
                  <span>
                    {s.name} – {s.reason}
                  </span>
                  {s.phone && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        handleWhatsApp(
                          s.phone,
                          t("whatsapp.atRisk", { name: s.name }),
                        )
                      }
                    >
                      <MessageSquare className="h-4 w-4" />
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : (
        <Card className="border-green-300 bg-green-50/50">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-600" />{" "}
              {t("atRiskSafe")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-center text-primary">{t("atRiskSafe")}</div>
          </CardContent>
        </Card>
      )}

      {/* Tabbed Sheets */}
      <Tabs defaultValue="attendance">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="attendance">{t("attendance")}</TabsTrigger>
          <TabsTrigger value="reconciliation">
            {t("reconciliation")}
          </TabsTrigger>
          <TabsTrigger value="reports">{t("reports")}</TabsTrigger>
          <TabsTrigger value="recording">{t("recording")}</TabsTrigger>
        </TabsList>

        {/* Attendance Sheet */}
        <TabsContent value="attendance">
          <div className="space-y-6">
            {/* 1. حصص بدون حضور */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-base">
                  {t("missingAttendanceTitle")}
                </CardTitle>
                {props.attendanceSheet.length > 0 && (
                  <Button
                    onClick={() => setSendBulkMessages("attendance-missing")}
                  >
                    {t("sendBulkMessage")}
                  </Button>
                )}
              </CardHeader>
              <CardContent>
                {props.attendanceSheet.length === 0 ? (
                  <p className="text-muted-foreground">
                    {t("noMissingAttendance")}
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {props.attendanceSheet.map((item) => (
                      <li
                        key={`${item.sessionId}-${item.studentName}`}
                        className="flex items-center justify-between p-2 border rounded"
                      >
                        <div>
                          <span className="font-medium">
                            {t("missingAttendanceItem", {
                              tutorName: item.tutorName || "-",
                              studentName: item.studentName,
                            })}
                          </span>
                          <span className="text-sm text-muted-foreground mr-2">
                            {formatTime(item.startTime)}
                          </span>
                        </div>
                        {item.tutorPhone && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              handleWhatsApp(
                                item.tutorPhone,
                                t("whatsapp.attendanceReminder", {
                                  studentName: item.studentName,
                                  time: formatTime(item.startTime),
                                }),
                              )
                            }
                          >
                            <MessageSquare className="h-4 w-4 ml-2" />{" "}
                            {t("remind")}
                          </Button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            {/* 2. طلاب غائبون اليوم */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-base text-destructive">
                  {t("absentTodayTitle")}
                </CardTitle>
                {props.absentSessions.length > 0 && (
                  <Button
                    onClick={() => setSendBulkMessages("attendance-absent")}
                  >
                    {t("sendBulkMessage")}
                  </Button>
                )}
              </CardHeader>
              <CardContent>
                {props.absentSessions.length === 0 ? (
                  <p className="text-muted-foreground">{t("noAbsentToday")}</p>
                ) : (
                  <ul className="space-y-2">
                    {props.absentSessions.map((item) => (
                      <li
                        key={`${item.sessionId}-${item.studentId}`}
                        className="flex items-center justify-between p-2 border rounded"
                      >
                        <div>
                          <span className="font-medium">
                            {item.studentName}
                          </span>
                          <span className="text-sm text-muted-foreground mr-2">
                            {t("absentTodayItem", {
                              studentName: item.studentName,
                              tutorName: item.tutorName,
                              time: formatTime(item.startTime),
                            })}
                          </span>
                        </div>
                        {item.studentPhone && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              handleWhatsApp(
                                item.studentPhone,
                                t("whatsapp.absentContact", {
                                  studentName: item.studentName,
                                }),
                              )
                            }
                          >
                            <MessageSquare className="h-4 w-4 ml-2" />{" "}
                            {t("contact")}
                          </Button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Reconciliation Sheet */}
        <TabsContent value="reconciliation">
          <div className="space-y-6">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-base text-destructive">
                  {t("latePaymentsTitle")}
                </CardTitle>
                <Button onClick={() => setSendBulkMessages("late-payment")}>
                  {t("sendBulkMessage")}
                </Button>
              </CardHeader>
              <CardContent>
                {props.latePayments.length === 0 ? (
                  <p className="text-muted-foreground">{t("noLatePayments")}</p>
                ) : (
                  <ul className="space-y-2">
                    {props.latePayments.map((p) => (
                      <li
                        key={p.id}
                        className="flex items-center justify-between p-2 border rounded"
                      >
                        <div>
                          <span className="font-medium">{p.studentName}</span>
                          <span className="text-sm text-muted-foreground mr-2">
                            {t("latePaymentItem", {
                              studentName: p.studentName,
                              planTitle: p.planTitle,
                              amountDue: p.amountDue,
                              currency: props.defaultCurrency.name,
                              daysOverdue: p.daysOverdue,
                            })}
                          </span>
                        </div>
                        {p.phone && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              handleWhatsApp(
                                p.phone,
                                t("whatsapp.latePaymentReminder"),
                              )
                            }
                          >
                            <MessageSquare className="h-4 w-4 ml-2" />{" "}
                            {t("remind")}
                          </Button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-base text-amber-600">
                  {t("nearEndTitle")}
                </CardTitle>
                <Button onClick={() => setSendBulkMessages("near-end")}>
                  {t("sendBulkMessage")}
                </Button>
              </CardHeader>
              <CardContent>
                {props.nearEndSubscriptions.length === 0 ? (
                  <p className="text-muted-foreground">{t("noNearEnd")}</p>
                ) : (
                  <ul className="space-y-2">
                    {props.nearEndSubscriptions.map((s) => (
                      <li
                        key={s.id}
                        className="flex items-center justify-between p-2 border rounded"
                      >
                        <div>
                          <span className="font-medium">{s.studentName}</span>
                          <span className="text-sm text-muted-foreground mr-2">
                            {t("nearEndItem", {
                              studentName: s.studentName,
                              planTitle: s.planTitle,
                              endDate: s.endDate,
                              daysLeft: s.daysLeft ?? "—",
                            })}
                          </span>
                          {s.sessionsExhausted && (
                            <Badge
                              variant="destructive"
                              className="mr-2 align-middle"
                            >
                              {t("sessionsExhausted")}
                            </Badge>
                          )}
                        </div>
                        {s.phone && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              handleWhatsApp(
                                s.phone,
                                t("whatsapp.nearEndContact"),
                              )
                            }
                          >
                            <MessageSquare className="h-4 w-4 ml-2" />{" "}
                            {t("contact")}
                          </Button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Reports Sheet */}
        <TabsContent value="reports">
          <div className="space-y-6">
            {/* 1. حصص بدون تقارير */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-base">
                  {t("missingReportsTitle")}
                </CardTitle>
                {props.reportsSheet.length > 0 && (
                  <Button
                    onClick={() => setSendBulkMessages("reports-missing")}
                  >
                    {t("sendBulkMessage")}
                  </Button>
                )}
              </CardHeader>
              <CardContent>
                {props.reportsSheet.length === 0 ? (
                  <p className="text-muted-foreground">
                    {t("allReportsPresent")}
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {props.reportsSheet.map((item) => (
                      <li
                        key={`${item.sessionId}-${item.studentId}`}
                        className="flex items-center justify-between p-2 border rounded"
                      >
                        <div>
                          <span className="font-medium">{item.tutorName}</span>{" "}
                          <span className="text-sm text-muted-foreground mr-2">
                            {t("missingReportItem", {
                              tutorName: item.tutorName,
                              studentName: item.studentName,
                              time: formatTime(item.startTime),
                            })}
                          </span>
                        </div>
                        {item.tutorPhone && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              handleWhatsApp(
                                item.tutorPhone,
                                t("whatsapp.reportReminder", {
                                  studentName: item.studentName,
                                }),
                              )
                            }
                          >
                            <MessageSquare className="h-4 w-4 ml-2" />{" "}
                            {t("remind")}
                          </Button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            {/* 2. طلاب غائبون (لا يحتاجون تقرير) */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-base">
                  {t("absentTodayTitle")}
                </CardTitle>
                {props.absentSessions.length > 0 && (
                  <Button onClick={() => setSendBulkMessages("reports-absent")}>
                    {t("sendBulkMessage")}
                  </Button>
                )}
              </CardHeader>
              <CardContent>
                {props.absentSessions.length === 0 ? (
                  <p className="text-muted-foreground">{t("noAbsentToday")}</p>
                ) : (
                  <ul className="space-y-2">
                    {props.absentSessions.map((item) => (
                      <li
                        key={`${item.sessionId}-${item.studentId}`}
                        className="flex items-center justify-between p-2 border rounded"
                      >
                        <div>
                          <span className="font-medium">
                            {item.studentName}
                          </span>
                          <span className="text-sm text-muted-foreground mr-2">
                            {t("absentTodayItem", {
                              studentName: item.studentName,
                              tutorName: item.tutorName,
                              time: formatTime(item.startTime),
                            })}
                          </span>
                        </div>
                        {item.studentPhone && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              handleWhatsApp(
                                item.studentPhone,
                                t("whatsapp.absentContact", {
                                  studentName: item.studentName,
                                }),
                              )
                            }
                          >
                            <MessageSquare className="h-4 w-4 ml-2" />{" "}
                            {t("contact")}
                          </Button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Recording Sheet */}
        <TabsContent value="recording">
          <div className="space-y-6">
            {/* حصص بدون رابط تسجيل */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-base">
                  {t("missingRecordingTitle")}
                </CardTitle>
                {props.recordingSheet.length > 0 && (
                  <Button
                    onClick={() => setSendBulkMessages("recording-missing")}
                  >
                    {t("sendBulkMessage")}
                  </Button>
                )}
              </CardHeader>
              <CardContent>
                {props.recordingSheet.length === 0 ? (
                  <p className="text-muted-foreground">
                    {t("allRecordingPresent")}
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {props.recordingSheet.map((item) => (
                      <li
                        key={`${item.sessionId}-${item.studentId}`}
                        className="flex items-center justify-between p-2 border rounded"
                      >
                        <div>
                          <span className="font-medium">{item.tutorName}</span>{" "}
                          <span className="text-sm text-muted-foreground mr-2">
                            {t("missingRecordingItem", {
                              tutorName: item.tutorName,
                              studentName: item.studentName,
                              time: formatTime(item.startTime),
                            })}
                          </span>
                        </div>
                        {item.tutorPhone && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              handleWhatsApp(
                                item.tutorPhone,
                                t("whatsapp.recordingReminder", {
                                  studentName: item.studentName,
                                }),
                              )
                            }
                          >
                            <MessageSquare className="h-4 w-4 ml-2" />{" "}
                            {t("remind")}
                          </Button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>

      {/* Feature Usage (this month) */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            استخدام الميزات (هذا الشهر)
          </CardTitle>
        </CardHeader>
        <CardContent>
          {props.featureUsage.length === 0 ? (
            <p className="text-muted-foreground">لا توجد بيانات استخدام بعد</p>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
              {props.featureUsage.map((u) => {
                const f = FEATURES[u.feature as keyof typeof FEATURES];
                const Icon = f?.icon;
                return (
                  <div
                    key={u.feature}
                    className="flex items-center justify-between p-3 border rounded-lg"
                  >
                    <div>
                      <p className="font-medium text-sm">{f?.labelAr ?? u.feature}</p>
                      <p className="text-sm text-muted-foreground">{u.count}</p>
                    </div>
                    {Icon && <Icon className="h-5 w-5 text-muted-foreground" />}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {sendBulkMessages !== null && (
        <SendBulkMessagesDialog
          open={!!sendBulkMessages}
          setOpen={() => setSendBulkMessages(null)}
          users={getBulkUsers()}
        />
      )}

      {addSessionOpen && (
        <AddSessionDialog
          open={addSessionOpen}
          onOpenChange={setAddSessionOpen}
          academyId={props.academyId}
        />
      )}
      {addStudentOpen && (
        <AddStudentDialog
          open={addStudentOpen}
          onOpenChange={setAddStudentOpen}
          currencies={props.currencies}
          tutors={props.tutors}
          academyId={props.academyId}
        />
      )}
      {addTutorOpen && (
        <AddTutorDialog
          open={addTutorOpen}
          onOpenChange={setAddTutorOpen}
          currencies={props.currencies}
          academyId={props.academyId}
          specialities={props.specialities}
        />
      )}
      {addExpenseOpen && (
        <AddExpenseDialog
          open={addExpenseOpen}
          onOpenChange={setAddExpenseOpen}
          academyId={props.academyId}
          costCenters={props.costCenters}
          currencies={props.currencies}
          tutors={props.tutors}
        />
      )}
      {payDueOpen && (
        <PayDueDialog
          open={payDueOpen}
          onOpenChange={setPayDueOpen}
          defaultCurrency={props.defaultCurrency}
          students={props.students}
        />
      )}
    </div>
  );
}
