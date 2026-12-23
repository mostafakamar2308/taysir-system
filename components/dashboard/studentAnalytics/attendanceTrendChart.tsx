"use client";

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

interface AttendanceTrendChartProps {
  data: { month: string; label: string; value: number }[];
}

export default function AttendanceTrendChart({
  data,
}: AttendanceTrendChartProps) {
  return (
    <ResponsiveContainer width="100%" height={250}>
      <BarChart data={data}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
        <XAxis dataKey="label" tick={{ fontSize: 12 }} />
        <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
        <Tooltip contentStyle={{ direction: "rtl" }} />
        <Bar
          dataKey="value"
          fill="#10b981"
          radius={[4, 4, 0, 0]}
          name="نسبة الحضور %"
        />
      </BarChart>
    </ResponsiveContainer>
  );
}
