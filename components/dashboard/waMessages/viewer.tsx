"use client";

import { useState, useCallback, useEffect } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Loader2, RefreshCw, MessageSquare, Phone } from "lucide-react";
import dayjs from "@/lib/dayjs";
import {
  getWhatsAppMessages,
  getWhatsAppMessageStats,
} from "@/actions/whatsapp/messages";

const STATUS_FILTERS = [
  { value: "all", label: "الكل" },
  { value: "pending", label: "معلق" },
  { value: "sent", label: "مرسل" },
  { value: "delivered", label: "تم التسليم" },
  { value: "read", label: "مقروء" },
  { value: "failed", label: "فشل" },
];

const STATUS_BADGE: Record<
  string,
  "default" | "secondary" | "destructive" | "outline"
> = {
  pending: "outline",
  sent: "secondary",
  delivered: "default",
  read: "default",
  failed: "destructive",
};

interface WhatsAppMessageRow {
  id: string;
  academyName: string | null;
  leadName: string | null;
  leadPhone: string | null;
  remoteJid: string;
  type: string;
  content: string | null;
  status: string;
  sentAt: string;
  deliveredAt: string | null;
  readAt: string | null;
  errorMessage: string | null;
}

export default function WhatsAppMessagesClient({
  scope,
  academies = [],
}: {
  scope: "admin" | "superadmin";
  academies?: { id: number; name: string }[];
}) {
  const [status, setStatus] = useState("all");
  const [academyFilter, setAcademyFilter] = useState<string>("all");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [rows, setRows] = useState<WhatsAppMessageRow[]>([]);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState({
    total: 0,
    sent: 0,
    delivered: 0,
    read: 0,
    failed: 0,
  });

  const pageSize = 30;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));

  const load = useCallback(async () => {
    setLoading(true);
    const res = await getWhatsAppMessages({
      status,
      page,
      academyId: academyFilter === "all" ? null : parseInt(academyFilter),
    });
    if (res.ok && res.data) {
      setRows(res.data.messages);
      setTotal(res.data.total);
    }
    setLoading(false);
  }, [status, page, academyFilter]);

  const loadStats = useCallback(async () => {
    const res = await getWhatsAppMessageStats(
      academyFilter === "all" ? undefined : parseInt(academyFilter),
    );
    if (res.ok && res.data) setStats(res.data);
  }, [academyFilter]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    loadStats();
  }, [load, loadStats]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await Promise.all([load(), loadStats()]);
    setRefreshing(false);
  };

  const contactName =
    (m: WhatsAppMessageRow) =>
    m.leadName ||
    m.leadPhone ||
    (m.remoteJid.includes("@g.us")
      ? "مجموعة"
      : m.remoteJid.split("@")[0] || m.remoteJid);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">رسائل الواتس اب</h1>
          <p className="text-muted-foreground">سجل الرسائل المرسلة</p>
        </div>
        <Button variant="outline" size="icon" onClick={handleRefresh}>
          {refreshing ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <RefreshCw className="h-4 w-4" />
          )}
        </Button>
      </div>

      {/* Summary stats */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <StatCard label="إجمالي الرسائل" value={stats.total} icon="total" />
        <StatCard label="مرسلة" value={stats.sent} icon="sent" />
        <StatCard label="تم التسليم" value={stats.delivered} icon="delivered" />
        <StatCard label="مقروءة" value={stats.read} icon="read" />
        <StatCard label="فشلت" value={stats.failed} icon="failed" />
      </div>

      {/* Status filter */}
      <div className="flex flex-wrap gap-2">
        {scope === "superadmin" && (
          <Select
            value={academyFilter}
            onValueChange={(v) => {
              setAcademyFilter(v);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-[220px]">
              <SelectValue placeholder="كل الأكاديميات" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">كل الأكاديميات</SelectItem>
              {academies.map((a) => (
                <SelectItem key={a.id} value={String(a.id)}>
                  {a.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {STATUS_FILTERS.map((f) => (
          <Button
            key={f.value}
            variant={status === f.value ? "default" : "outline"}
            size="sm"
            onClick={() => {
              setStatus(f.value);
              setPage(1);
            }}
          >
            {f.label}
          </Button>
        ))}
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                {scope === "superadmin" && <TableHead>الأكاديمية</TableHead>}
                <TableHead>المستلم</TableHead>
                <TableHead>الحالة</TableHead>
                <TableHead>الرسالة</TableHead>
                <TableHead>وقت الإرسال</TableHead>
                <TableHead>التسليم / القراءة</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell
                    colSpan={scope === "superadmin" ? 6 : 5}
                    className="text-center py-8"
                  >
                    <Loader2 className="h-6 w-6 animate-spin mx-auto" />
                  </TableCell>
                </TableRow>
              ) : rows.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={scope === "superadmin" ? 6 : 5}
                    className="text-center text-muted-foreground py-8"
                  >
                    لا توجد رسائل
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((m) => (
                  <TableRow key={m.id}>
                    {scope === "superadmin" && (
                      <TableCell className="font-medium">
                        {m.academyName || "—"}
                      </TableCell>
                    )}
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Phone className="h-4 w-4 text-muted-foreground shrink-0" />
                        <div className="min-w-0">
                          <p className="font-medium truncate max-w-[180px]">
                            {contactName(m)}
                          </p>
                          {m.leadPhone && (
                            <p className="text-xs text-muted-foreground truncate max-w-[180px]" dir="ltr">
                              {m.leadPhone}
                            </p>
                          )}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={STATUS_BADGE[m.status] ?? "outline"}>
                        {statusLabel(m.status)}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {m.content ? (
                        <p className="text-sm text-muted-foreground max-w-[260px] truncate">
                          {m.content}
                        </p>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <p className="text-sm" dir="ltr">
                        {dayjs(m.sentAt).format("DD/MM/YYYY HH:mm")}
                      </p>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col gap-0.5">
                        {m.deliveredAt ? (
                          <p className="text-xs text-muted-foreground" dir="ltr">
                            تسليم: {dayjs(m.deliveredAt).format("DD/MM HH:mm")}
                          </p>
                        ) : null}
                        {m.readAt ? (
                          <p className="text-xs text-green-600" dir="ltr">
                            قراءة: {dayjs(m.readAt).format("DD/MM HH:mm")}
                          </p>
                        ) : null}
                        {m.errorMessage && (
                          <p className="text-xs text-destructive truncate max-w-[200px]">
                            {m.errorMessage}
                          </p>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {total > pageSize && (
        <Pagination>
          <PaginationContent>
            <PaginationItem>
              <PaginationPrevious
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className={
                  page <= 1 ? "pointer-events-none opacity-50" : "cursor-pointer"
                }
              />
            </PaginationItem>
            {Array.from({ length: pageCount }, (_, i) => i + 1)
              .filter(
                (p) =>
                  p === 1 ||
                  p === pageCount ||
                  Math.abs(p - page) <= 1,
              )
              .map((p) => (
                <PaginationItem key={p}>
                  <PaginationLink
                    isActive={p === page}
                    onClick={() => setPage(p)}
                    className="cursor-pointer"
                  >
                    {p}
                  </PaginationLink>
                </PaginationItem>
              ))}
            <PaginationItem>
              <PaginationNext
                onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
                className={
                  page >= pageCount
                    ? "pointer-events-none opacity-50"
                    : "cursor-pointer"
                }
              />
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      )}
    </div>
  );
}

function statColor(icon: string) {
  switch (icon) {
    case "total":
      return "bg-primary/10 text-primary";
    case "sent":
      return "bg-blue-100 text-blue-600";
    case "delivered":
      return "bg-teal-100 text-teal-600";
    case "read":
      return "bg-green-100 text-green-600";
    case "failed":
      return "bg-red-100 text-red-600";
    default:
      return "bg-muted text-muted-foreground";
  }
}

function StatCard({
  label,
  value,
  icon,
}: {
  label: string;
  value: number;
  icon: string;
}) {
  return (
    <Card>
      <CardContent className="p-4 flex items-center gap-3">
        <div
          className={`h-9 w-9 rounded-lg flex items-center justify-center ${statColor(icon)}`}
        >
          <MessageSquare className="h-4 w-4" />
        </div>
        <div>
          <p className="text-xs text-muted-foreground">{label}</p>
          <p className="text-xl font-bold">{value}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function statusLabel(status: string): string {
  switch (status) {
    case "pending":
      return "معلق";
    case "sent":
      return "مرسل";
    case "delivered":
      return "تم التسليم";
    case "read":
      return "مقروء";
    case "failed":
      return "فشل";
    default:
      return status;
  }
}