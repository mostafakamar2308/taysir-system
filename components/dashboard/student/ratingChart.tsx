"use client";

import dynamic from "next/dynamic";

const RatingLineChart = dynamic(() => import("./ratingLineChart"), {
  ssr: false,
  loading: () => <div className="h-[200px] w-full animate-pulse rounded bg-muted" />,
});

interface RatingChartProps {
  ratings: { sessionDate: string; rating: number }[];
}

export function RatingChart({ ratings }: RatingChartProps) {
  // ترتيب تصاعدي حسب التاريخ
  const sorted = [...ratings].sort(
    (a, b) =>
      new Date(a.sessionDate).getTime() - new Date(b.sessionDate).getTime(),
  );

  if (sorted.length < 2) {
    return (
      <div className="flex items-center justify-center h-40 text-muted-foreground text-sm">
        لا توجد بيانات كافية لعرض الرسم البياني
      </div>
    );
  }

  const chartData = sorted.map((item) => ({
    date: new Date(item.sessionDate).toLocaleDateString("ar-EG", {
      month: "short",
      day: "numeric",
    }),
    rating: item.rating,
  }));

  return (
    <div className="w-full bg-card rounded-lg border p-4">
      <h4 className="text-sm font-medium mb-2 text-center">تطور التقييمات</h4>
      <RatingLineChart data={chartData} />
    </div>
  );
}
