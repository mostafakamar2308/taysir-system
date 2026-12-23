"use client";

import {
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import type {
  MonthlyData,
  TutorAttendanceData,
  RevenueExpenseData,
} from "@/types/analytics";

export function StudentGrowthChart({ data }: { data: MonthlyData[] }) {
  return (
    <ResponsiveContainer width="100%" height={280}>
      <LineChart data={data}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
        <XAxis dataKey="label" tick={{ fontSize: 12 }} />
        <YAxis tick={{ fontSize: 12 }} />
        <Tooltip contentStyle={{ direction: "rtl" }} />
        <Line
          type="monotone"
          dataKey="value"
          stroke="#10b981"
          strokeWidth={2}
          name="طلاب جدد"
          dot={{ fill: "#10b981", r: 4 }}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}

export function TutorCompletionChart({
  data,
}: {
  data: TutorAttendanceData[];
}) {
  return (
    <ResponsiveContainer width="100%" height={280}>
      <BarChart data={data} layout="vertical">
        <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
        <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 12 }} />
        <YAxis
          dataKey="tutorName"
          type="category"
          tick={{ fontSize: 12 }}
          width={100}
        />
        <Tooltip contentStyle={{ direction: "rtl" }} />
        <Bar
          dataKey="completionRate"
          fill="#10b981"
          radius={[0, 4, 4, 0]}
          name="نسبة الإكمال %"
        />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function RevenueExpenseChart({
  data,
}: {
  data: RevenueExpenseData[];
}) {
  return (
    <ResponsiveContainer width="100%" height={280}>
      <LineChart data={data}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
        <XAxis dataKey="month" tick={{ fontSize: 12 }} />
        <YAxis tick={{ fontSize: 12 }} />
        <Tooltip contentStyle={{ direction: "rtl" }} />
        <Legend />
        <Line
          type="monotone"
          dataKey="revenue"
          stroke="#10b981"
          strokeWidth={2}
          name="الإيرادات"
          dot={{ r: 4, fill: "#10b981" }}
        />
        <Line
          type="monotone"
          dataKey="expenses"
          stroke="#ef4444"
          strokeWidth={2}
          name="المصروفات"
          dot={{ r: 4, fill: "#ef4444" }}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}
