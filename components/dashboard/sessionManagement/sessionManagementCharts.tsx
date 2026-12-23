"use client";

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from "recharts";

const COLORS = ["#10b981", "#f59e0b", "#ef4444", "#6366f1"];

export function CancellationPieChart({
  data,
}: {
  data: { name: string; value: number }[];
}) {
  return (
    <PieChart width={300} height={200}>
      <Pie
        data={data}
        cx="50%"
        cy="50%"
        outerRadius={80}
        dataKey="value"
        label={({ name, percent }) =>
          percent ? `${name} ${(percent * 100).toFixed(0)}%` : `${name}`
        }
      >
        {data.map((_, index) => (
          <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
        ))}
      </Pie>
      <Tooltip />
    </PieChart>
  );
}

export function SessionBarChart({
  data,
  color,
  xInterval,
}: {
  data: { name: string; count: number }[];
  color: string;
  xInterval?: number;
}) {
  return (
    <BarChart width={400} height={250} data={data}>
      <CartesianGrid strokeDasharray="3 3" />
      <XAxis dataKey="name" interval={xInterval} />
      <YAxis allowDecimals={false} />
      <Tooltip />
      <Bar dataKey="count" fill={color} />
    </BarChart>
  );
}

export function RatingPieChart({
  data,
}: {
  data: { name: string; value: number }[];
}) {
  return (
    <PieChart width={300} height={200}>
      <Pie
        data={data}
        cx="50%"
        cy="50%"
        outerRadius={80}
        dataKey="value"
        label
      >
        {data.map((_, index) => (
          <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
        ))}
      </Pie>
      <Tooltip />
    </PieChart>
  );
}
