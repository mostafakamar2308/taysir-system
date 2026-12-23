"use client";

import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import type { TimeSeriesItem } from "@/actions/finances";
import { formatCurrency } from "@/lib/finances";

interface RevenueExpensesChartProps {
  data: TimeSeriesItem[];
  symbol: string;
}

export default function RevenueExpensesChart({
  data,
  symbol,
}: RevenueExpensesChartProps) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data}>
        <defs>
          <linearGradient id="revenue" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.8} />
            <stop offset="95%" stopColor="#4f46e5" stopOpacity={0} />
          </linearGradient>
          <linearGradient id="expenses" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#ef4444" stopOpacity={0.8} />
            <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
        <XAxis dataKey="date" className="text-xs" />
        <YAxis className="text-xs" />
        <Tooltip
          formatter={(value) =>
            typeof value === "number" ? formatCurrency(value, symbol) : ""
          }
        />
        <Area
          type="monotone"
          dataKey="revenue"
          stroke="#4f46e5"
          fillOpacity={1}
          fill="url(#revenue)"
          name="الإيرادات"
        />
        <Area
          type="monotone"
          dataKey="expenses"
          stroke="#ef4444"
          fillOpacity={1}
          fill="url(#expenses)"
          name="المصروفات"
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
