"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Building2,
  Phone,
  Clock,
  TrendingUp,
  Activity,
} from "lucide-react";
import { FEATURES } from "@/lib/features";
import Link from "next/link";

const chartFallback = (
  <div className="h-[280px] w-full animate-pulse rounded bg-muted" />
);

const FeatureUsageBarChart = dynamic(
  () => import("./usageCharts").then((m) => m.FeatureUsageBarChart),
  { ssr: false, loading: () => chartFallback },
);
const FeatureUsageLineChart = dynamic(
  () => import("./usageCharts").then((m) => m.FeatureUsageLineChart),
  { ssr: false, loading: () => chartFallback },
);

interface GlobalUsageRow {
  feature: string;
  total: number;
}

interface OverTimeRow {
  feature: string;
  period: string;
  total: number;
}

interface RankingRow {
  academyId: number;
  academyName: string;
  total: number;
}

interface FeatureUsageClientProps {
  globalUsage: GlobalUsageRow[];
  overTime: OverTimeRow[];
  ranking: RankingRow[];
  whatsappThisMonth: number;
}

const FEATURE_LABEL_AR: Record<string, string> =
  Object.fromEntries(Object.entries(FEATURES).map(([k, v]) => [k, v.labelAr]));

const months = [
  "يناير",
  "فبراير",
  "مارس",
  "أبريل",
  "مايو",
  "يونيو",
  "يوليو",
  "أغسطس",
  "سبتمبر",
  "أكتوبر",
  "نوفمبر",
  "ديسمبر",
];

function periodLabel(period: string): string {
  const [y, m] = period.split("-").map(Number);
  return `${months[m - 1]} ${y}`;
}

export default function FeatureUsageClient({
  globalUsage,
  overTime,
  ranking,
  whatsappThisMonth,
}: FeatureUsageClientProps) {
  const [feature, setFeature] = useState<string>("all");
  const totalThisMonth = globalUsage.reduce((s, g) => s + g.total, 0);

  const chartData = useMemo(() => {
    const periods = [...new Set(overTime.map((o) => o.period))].sort();
    if (feature === "all") {
      return periods.map((p) => {
        const row: Record<string, number | string> = { period: periodLabel(p) };
        for (const f of Object.keys(FEATURES)) {
          row[f] =
            overTime.find((o) => o.period === p && o.feature === f)?.total ?? 0;
        }
        return row;
      });
    }
    return periods.map((p) => ({
      period: periodLabel(p),
      [feature]:
        overTime.find((o) => o.period === p && o.feature === feature)?.total ?? 0,
    }));
  }, [overTime, feature]);

  const keys =
    feature === "all"
      ? Object.keys(FEATURES)
      : [feature];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">مؤشرات استخدام المنصة</h1>
        <p className="text-muted-foreground">
          تحليل استخدام الميزات عبر الأكاديميات
        </p>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center">
              <Activity className="h-5 w-5 text-primary" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">إجمالي الاستخدام هذا الشهر</p>
              <p className="text-xl font-bold">{totalThisMonth}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-blue-100 flex items-center justify-center">
              <Phone className="h-5 w-5 text-blue-600" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">رسائل واتس اب هذا الشهر</p>
              <p className="text-xl font-bold">{whatsappThisMonth}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-green-100 flex items-center justify-center">
              <Building2 className="h-5 w-5 text-green-600" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">أكاديميات نشطة</p>
              <p className="text-xl font-bold">{ranking.length}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-amber-100 flex items-center justify-center">
              <Clock className="h-5 w-5 text-amber-600" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">ميزات مُتبَّعة</p>
              <p className="text-xl font-bold">{Object.keys(FEATURES).length}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Per-feature breakdown this month */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">توزيع استخدام الميزات (هذا الشهر)</CardTitle>
        </CardHeader>
        <CardContent>
          <FeatureUsageBarChart
            data={globalUsage.map((g) => ({
              name: FEATURE_LABEL_AR[g.feature] ?? g.feature,
              total: g.total,
            }))}
          />
        </CardContent>
      </Card>

      {/* Feature over time */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">الاستخدام خلال آخر 6 أشهر</CardTitle>
          <div className="flex flex-wrap gap-2">
            <Button
              variant={feature === "all" ? "default" : "outline"}
              size="sm"
              onClick={() => setFeature("all")}
            >
              الكل
            </Button>
            {Object.keys(FEATURES).map((f) => (
              <Button
                key={f}
                variant={feature === f ? "default" : "outline"}
                size="sm"
                onClick={() => setFeature(f)}
              >
                {FEATURE_LABEL_AR[f]}
              </Button>
            ))}
          </div>
        </CardHeader>
        <CardContent>
          <FeatureUsageLineChart data={chartData} keys={keys} />
        </CardContent>
      </Card>

      {/* Academy ranking */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <TrendingUp className="h-4 w-4" />
            ترتيب الأكاديميات (هذا الشهر)
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>الأكاديمية</TableHead>
                <TableHead>إجمالي الاستخدام</TableHead>
                <TableHead></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {ranking.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={3}
                    className="text-center text-muted-foreground py-8"
                  >
                    لا توجد بيانات استخدام لهذا الشهر بعد
                  </TableCell>
                </TableRow>
              ) : (
                ranking.map((r, idx) => (
                  <TableRow key={r.academyId}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <span className="w-6 h-6 rounded-full bg-primary/10 text-primary text-xs font-bold flex items-center justify-center">
                          {idx + 1}
                        </span>
                        <span className="font-medium">{r.academyName}</span>
                      </div>
                    </TableCell>
                    <TableCell>{r.total}</TableCell>
                    <TableCell>
                      <Link
                        href={`/ar/dashboard/admin/academies/${r.academyId}`}
                        className="text-primary text-sm hover:underline"
                      >
                        عرض
                      </Link>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}