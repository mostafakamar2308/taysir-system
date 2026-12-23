"use client";

import dynamic from "next/dynamic";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const GroupPerformanceChart = dynamic(() => import("./groupPerformanceChart"), {
  ssr: false,
  loading: () => <div className="h-[300px] w-full animate-pulse rounded bg-muted" />,
});

interface Props {
  performances: {
    studentId: number;
    studentName: string;
    averageRating: number | null;
  }[];
}

export default function GroupPerformanceCard({ performances }: Props) {
  const data = performances
    .filter((p) => p.averageRating !== null)
    .map((p) => ({
      name: p.studentName,
      rating: Math.round((p.averageRating ?? 0) * 10) / 10,
    }));

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">أداء الطلاب (متوسط التقييمات)</CardTitle>
      </CardHeader>
      <CardContent>
        {data.length === 0 ? (
          <p className="text-muted-foreground text-sm">لا توجد تقييمات بعد</p>
        ) : (
          <GroupPerformanceChart data={data} />
        )}
      </CardContent>
    </Card>
  );
}
