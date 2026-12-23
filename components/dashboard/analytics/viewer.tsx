"use client";

import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Users, GraduationCap, Eye } from "lucide-react";
import type {
  MonthlyData,
  TutorAttendanceData,
  RevenueExpenseData,
} from "@/types/analytics";

const chartFallback = (
  <div className="h-[280px] w-full animate-pulse rounded-md bg-muted" />
);

const StudentGrowthChart = dynamic(
  () => import("./analyticsCharts").then((m) => m.StudentGrowthChart),
  { ssr: false, loading: () => chartFallback },
);
const TutorCompletionChart = dynamic(
  () => import("./analyticsCharts").then((m) => m.TutorCompletionChart),
  { ssr: false, loading: () => chartFallback },
);
const RevenueExpenseChart = dynamic(
  () => import("./analyticsCharts").then((m) => m.RevenueExpenseChart),
  { ssr: false, loading: () => chartFallback },
);

interface TopStudent {
  studentId: number;
  studentName: string;
  attendanceRate: number;
}

interface AnalyticsClientProps {
  studentGrowth: MonthlyData[];
  revenueExpense: RevenueExpenseData[];
  tutorCompletion: TutorAttendanceData[]; // renamed prop
  topStudents: TopStudent[];
}

export default function AnalyticsClient({
  studentGrowth,
  revenueExpense,
  tutorCompletion,
  topStudents,
}: AnalyticsClientProps) {
  const router = useRouter();

  const totalActiveStudents =
    studentGrowth.length > 0
      ? studentGrowth[studentGrowth.length - 1].value
      : 0;

  const topTutor = tutorCompletion[0]?.tutorName ?? "—";
  const topTutorRate = tutorCompletion[0]?.completionRate ?? 0;

  const summaryCards = [
    {
      title: "إجمالي الطلاب النشطين",
      value: totalActiveStudents.toString(),
      icon: Users,
      color: "text-primary",
    },
    {
      title: "أعلى نسبة إكمال حصص",
      value: topTutor,
      subtitle: `${topTutorRate}%`,
      icon: GraduationCap,
      color: "text-primary",
    },
  ];

  return (
    <div className="space-y-6" dir="rtl">
      <div>
        <h1 className="text-2xl font-bold text-foreground">لوحة التحليلات</h1>
        <p className="text-muted-foreground mt-1">
          رؤى تفصيلية حول أداء الأكاديمية
        </p>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {summaryCards.map((card, i) => (
          <Card key={i}>
            <CardContent className="pt-6">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">{card.title}</p>
                  <p className="text-2xl font-bold mt-1">{card.value}</p>
                  {card.subtitle && (
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {card.subtitle}
                    </p>
                  )}
                </div>
                <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center">
                  <card.icon className={`h-5 w-5 ${card.color}`} />
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">نمو الطلاب (آخر 6 أشهر)</CardTitle>
          </CardHeader>
          <CardContent>
            <StudentGrowthChart data={studentGrowth} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              نسبة إكمال الحصص حسب المعلم
            </CardTitle>
          </CardHeader>
          <CardContent>
            <TutorCompletionChart data={tutorCompletion} />
          </CardContent>
        </Card>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              الإيرادات مقابل المصروفات
            </CardTitle>
          </CardHeader>
          <CardContent>
            <RevenueExpenseChart data={revenueExpense} />
          </CardContent>
        </Card>

        {/* Tutor Completion Table */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">أداء المعلمين (الإكمال)</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-right">المعلم</TableHead>
                    <TableHead className="text-right">نسبة الإكمال</TableHead>
                    <TableHead className="text-right">إجمالي الحصص</TableHead>
                    <TableHead className="text-right w-20">التحليلات</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {tutorCompletion.map((tutor) => (
                    <TableRow key={tutor.tutorId}>
                      <TableCell className="font-medium">
                        {tutor.tutorName}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            tutor.completionRate >= 85 ? "default" : "secondary"
                          }
                          className={
                            tutor.completionRate >= 85
                              ? "bg-primary/10 text-primary"
                              : ""
                          }
                        >
                          {tutor.completionRate}%
                        </Badge>
                      </TableCell>
                      <TableCell>{tutor.totalSessions}</TableCell>
                      <TableCell>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() =>
                            router.push(
                              `/dashboard/analytics/tutors/${tutor.tutorId}`,
                            )
                          }
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>

        {/* Top Students */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">أفضل الطلاب حضوراً</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-right">الطالب</TableHead>
                    <TableHead className="text-right">نسبة الحضور</TableHead>
                    <TableHead className="text-right w-20">التحليلات</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {topStudents.map((student) => (
                    <TableRow key={student.studentId}>
                      <TableCell className="font-medium">
                        {student.studentName}
                      </TableCell>
                      <TableCell>
                        <Badge
                          className={
                            student.attendanceRate >= 85
                              ? "bg-primary/10 text-primary"
                              : "bg-amber-100 text-amber-700"
                          }
                        >
                          {student.attendanceRate}%
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() =>
                            router.push(
                              `/dashboard/analytics/students/${student.studentId}`,
                            )
                          }
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
