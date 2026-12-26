"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { updateAcademySchedulingSettings } from "@/actions/academySettings";
import {
  setAcademySubscription,
  clearAcademySubscription,
  startAcademyTrial,
} from "@/actions/academy";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Users,
  BookOpen,
  TrendingUp,
  TrendingDown,
  Calendar,
  AlertCircle,
  Settings2,
  Pencil,
} from "lucide-react";
import Link from "next/link";
import { formatCurrency } from "@/lib/finances";
import { FEATURES } from "@/lib/features";
import dayjs from "@/lib/dayjs";

interface AcademyProfileProps {
  academy: {
    id: number;
    name: string;
    adminName: string | null;
    adminEmail: string | null;
    studentCount: number;
    tutorCount: number;
    totalRevenue: number;
    totalExpenses: number;
    monthlyRevenue: number;
    monthlyExpenses: number;
    saasPlan: {
      id: number | null;
      name: string;
      price: number;
      maxStudents: number;
      maxTutors: number;
      billingPeriod: number;
    } | null;
    saasPlanStartDate: Date | null;
    saasPlanEndDate: Date | null;
    isTrial: boolean;
    trialStartedAt: Date | null;
    trialEndsAt: Date | null;
  };
  academyId: number;
  featureUsage: { feature: string; count: number }[];
  saasPlans: {
    id: number;
    name: string;
    dollarPrice: number;
    egyptianPrice: number;
    maxStudents: number;
    maxTutors: number;
    billingPeriod: number;
  }[];
  canCreateSessions: boolean;
  canEditSessionTime: boolean;
}

export default function AcademyProfileClient({
  academy,
  academyId,
  featureUsage,
  saasPlans,
  canCreateSessions,
  canEditSessionTime,
}: AcademyProfileProps) {
  const { toast } = useToast();
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [subDialog, setSubDialog] = useState(false);
  const [subMode, setSubMode] = useState<"paid" | "trial">("paid");
  const [subSaving, setSubSaving] = useState(false);
  const [clearLoading, setClearLoading] = useState(false);
  const [subForm, setSubForm] = useState({
    saasPlanId: "",
    startDate: "",
    endDate: "",
  });
  const trialEndDate =
    academy.trialEndsAt ??
    (academy.trialStartedAt
      ? dayjs(academy.trialStartedAt).add(7, "day").toDate()
      : null);
  const isTrialActive =
    academy.isTrial && trialEndDate && dayjs().isBefore(dayjs(trialEndDate));
  const isTrialExpired =
    academy.isTrial && trialEndDate && !dayjs().isBefore(dayjs(trialEndDate));
  const isExpired =
    !academy.isTrial &&
    academy.saasPlanEndDate &&
    dayjs().isAfter(dayjs(academy.saasPlanEndDate));

  const openSubDialog = (mode: "paid" | "trial" = "paid") => {
    setSubMode(mode);
    setSubForm({
      saasPlanId: String(academy.saasPlan?.id ?? ""),
      startDate: dayjs(academy.saasPlanStartDate ?? new Date()).format(
        "YYYY-MM-DD",
      ),
      endDate: dayjs(academy.saasPlanEndDate ?? new Date()).format(
        "YYYY-MM-DD",
      ),
    });
    setSubDialog(true);
  };

  const handleSubscribe = async () => {
    if (!subForm.saasPlanId) return;
    setSubSaving(true);
    try {
      const res =
        subMode === "trial"
          ? await startAcademyTrial(academyId, {
              saasPlanId: parseInt(subForm.saasPlanId),
            })
          : await setAcademySubscription(academyId, {
              saasPlanId: parseInt(subForm.saasPlanId),
              startDate: subForm.startDate,
              endDate: subForm.endDate,
            });
      if (!res.ok) throw new Error(res.error);
      setSubDialog(false);
      toast({
        title: subMode === "trial" ? "تم بدء الفترة التجريبية" : "تم تحديث الاشتراك",
      });
      router.refresh();
    } catch (err) {
      if (err instanceof Error)
        toast({ title: "خطأ", description: err.message, variant: "destructive" });
    } finally {
      setSubSaving(false);
    }
  };

  const handleClear = async () => {
    setClearLoading(true);
    try {
      const res = await clearAcademySubscription(academyId);
      if (!res.ok) throw new Error(res.error);
      toast({ title: "تم إلغاء الاشتراك" });
      router.refresh();
    } catch (err) {
      if (err instanceof Error)
        toast({ title: "خطأ", description: err.message, variant: "destructive" });
    } finally {
      setClearLoading(false);
    }
  };

  const handleToggle = async (
    key: "tutorsCanCreateSessions" | "tutorsCanEditSessionTime",
    value: boolean,
  ) => {
    setLoading(true);
    try {
      const res = await updateAcademySchedulingSettings(academyId, {
        [key]: value,
      });
      if (!res.ok) throw new Error(res.error);
      toast({ title: "تم تحديث الإعدادات" });
      router.refresh();
    } catch (err) {
      if (err instanceof Error)
        toast({ title: "خطأ", description: err.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold">{academy.name}</h1>
          <p className="text-muted-foreground">إدارة الأكاديمية</p>
        </div>
        <Button variant="outline" asChild>
          <Link href="/ar/dashboard/admin/academies">
            <ArrowRight className="h-4 w-4 ml-2" />
            العودة للقائمة
          </Link>
        </Button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center">
              <Users className="h-5 w-5 text-primary" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">الطلاب</p>
              <p className="text-2xl font-bold">{academy.studentCount}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center">
              <BookOpen className="h-5 w-5 text-primary" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">المعلمين</p>
              <p className="text-2xl font-bold">{academy.tutorCount}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-green-100 flex items-center justify-center">
              <TrendingUp className="h-5 w-5 text-green-600" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">إجمالي الإيرادات</p>
              <p className="text-2xl font-bold">
                {formatCurrency(academy.totalRevenue, "EGP")}
              </p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-red-100 flex items-center justify-center">
              <TrendingDown className="h-5 w-5 text-red-600" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">إجمالي المصروفات</p>
              <p className="text-2xl font-bold">
                {formatCurrency(academy.totalExpenses, "EGP")}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Monthly Stats */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">الإيرادات هذا الشهر</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-primary">
              {formatCurrency(academy.monthlyRevenue, "EGP")}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">المصروفات هذا الشهر</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-destructive">
              {formatCurrency(academy.monthlyExpenses, "EGP")}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Feature Usage */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">استخدام الميزات (هذا الشهر)</CardTitle>
        </CardHeader>
        <CardContent>
          {featureUsage.length === 0 ? (
            <p className="text-muted-foreground">
              لا توجد بيانات استخدام لهذا الشهر
            </p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {featureUsage.map((u) => (
                <div
                  key={u.feature}
                  className="flex items-center justify-between p-3 border rounded-lg"
                >
                  <div>
                    <p className="font-medium">{featureLabel(u.feature)}</p>
                    <p className="text-sm text-muted-foreground">
                      {u.count} عملية
                    </p>
                  </div>
                  {featureIcon(u.feature)}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Admin & Plan */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-base">المشرف والخطة</CardTitle>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => openSubDialog("trial")}
              >
                بدء تجربة 7 أيام
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => openSubDialog("paid")}
              >
                <Pencil className="h-4 w-4 ml-2" />
                إدارة الاشتراك
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <p className="text-sm text-muted-foreground">المشرف</p>
            <p className="font-medium">{academy.adminName || "—"}</p>
            <p className="text-sm text-muted-foreground">
              {academy.adminEmail || "—"}
            </p>
          </div>
          <div>
            <p className="text-sm text-muted-foreground">الخطة</p>
            {academy.saasPlan ? (
              <div>
                <p className="font-medium">{academy.saasPlan.name}</p>
                <p className="text-sm">
                  {formatCurrency(academy.saasPlan.price, "EGP")} /{" "}
                  {academy.saasPlan.billingPeriod} يوم
                </p>
                <p className="text-xs text-muted-foreground">
                  حد الطلاب: {academy.saasPlan.maxStudents}
                </p>
                <p className="text-xs text-muted-foreground">
                  حد المعلمين: {academy.saasPlan.maxTutors}
                </p>
              </div>
            ) : (
              <p className="text-muted-foreground">لا توجد خطة</p>
            )}
            {academy.isTrial && (
              <p className="text-xs text-muted-foreground mt-2">
                بداية التجربة:{" "}
                {academy.trialStartedAt
                  ? dayjs(academy.trialStartedAt).format("DD/MM/YYYY HH:mm")
                  : "—"}
                {" · "}
                نهاية التجربة:{" "}
                {trialEndDate
                  ? dayjs(trialEndDate).format("DD/MM/YYYY HH:mm")
                  : "—"}
              </p>
            )}
            {academy.isTrial &&
              (isTrialActive ? (
                <p className="text-xs text-green-600 flex items-center gap-1 mt-1">
                  <Calendar className="h-3 w-3" /> فترة تجريبية نشطة (7 أيام)
                </p>
              ) : (
                <p className="text-xs text-red-600 flex items-center gap-1 mt-1">
                  <AlertCircle className="h-3 w-3" /> انتهت الفترة التجريبية —
                  الحساب للقراءة فقط
                </p>
              ))}
            {!academy.isTrial && academy.saasPlanStartDate && (
              <p className="text-xs text-muted-foreground mt-2">
                بداية الخطة:{" "}
                {dayjs(academy.saasPlanStartDate).format("DD/MM/YYYY")}
              </p>
            )}
            {!academy.isTrial && academy.saasPlanEndDate && (
              <p className="text-xs text-muted-foreground">
                {isExpired ? (
                  <span className="text-red-600 flex items-center gap-1">
                    <AlertCircle className="h-3 w-3" /> انتهى الاشتراك — الحساب
                    للقراءة فقط
                  </span>
                ) : (
                  <span className="flex items-center gap-1">
                    <Calendar className="h-3 w-3" /> تنتهي{" "}
                    {dayjs(academy.saasPlanEndDate).format("DD/MM/YYYY")}
                  </span>
                )}
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Academy Settings */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Settings2 className="h-4 w-4 text-muted-foreground" />
            إعدادات الأكاديمية
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium">السماح للمعلم بإنشاء حصص</p>
              <p className="text-sm text-muted-foreground">
                إذا عطّلتها، لن يستطيع المعلم إضافة حصص من لوحته
              </p>
            </div>
            <Switch
              checked={canCreateSessions}
              disabled={loading}
              onCheckedChange={(v) =>
                handleToggle("tutorsCanCreateSessions", v)
              }
            />
          </div>
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium">السماح للمعلم بتعديل مواعيد الحصص</p>
              <p className="text-sm text-muted-foreground">
                إذا عطّلتها، لن يستطيع المعلم تغيير وقت أو مدة حصة
              </p>
            </div>
            <Switch
              checked={canEditSessionTime}
              disabled={loading}
              onCheckedChange={(v) =>
                handleToggle("tutorsCanEditSessionTime", v)
              }
            />
          </div>
        </CardContent>
      </Card>

      {/* Subscription management dialog */}
      <Dialog open={subDialog} onOpenChange={setSubDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {subMode === "trial" ? "بدء فترة تجريبية" : "إدارة الاشتراك"}
            </DialogTitle>
            <DialogDescription>
              {subMode === "trial"
                ? "اختر خطة لتطبيق حدودها خلال فترة تجريبية لمدة 7 أيام"
                : "حدد خطة الاشتراك وفترة التفعيل لهذه الأكاديمية"}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4" dir="rtl">
            <div className="space-y-2">
              <label className="text-sm font-medium">الخطة</label>
              <Select
                value={subForm.saasPlanId}
                onValueChange={(v) => setSubForm({ ...subForm, saasPlanId: v })}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="اختر الخطة" />
                </SelectTrigger>
                <SelectContent>
                  {saasPlans.map((p) => (
                    <SelectItem key={p.id} value={String(p.id)}>
                      {p.name} — {formatCurrency(p.egyptianPrice, "EGP")} /{" "}
                      {p.billingPeriod} يوم
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {subMode === "paid" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium">تاريخ البداية</label>
                  <Input
                    type="date"
                    value={subForm.startDate}
                    onChange={(e) =>
                      setSubForm({ ...subForm, startDate: e.target.value })
                    }
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium">تاريخ الانتهاء</label>
                  <Input
                    type="date"
                    value={subForm.endDate}
                    onChange={(e) =>
                      setSubForm({ ...subForm, endDate: e.target.value })
                    }
                  />
                </div>
              </div>
            )}
          </div>
          <DialogFooter>
            {subMode === "paid" && academy.saasPlan && (
              <Button
                variant="destructive"
                className="mr-auto"
                disabled={clearLoading}
                onClick={handleClear}
              >
                {clearLoading ? "جاري الإلغاء..." : "إلغاء الاشتراك"}
              </Button>
            )}
            <Button variant="outline" onClick={() => setSubDialog(false)}>
              إغلاق
            </Button>
            <Button
              onClick={handleSubscribe}
              disabled={
                subSaving ||
                !subForm.saasPlanId ||
                (subMode === "paid" &&
                  (!subForm.startDate || !subForm.endDate))
              }
            >
              {subSaving
                ? "جاري الحفظ..."
                : subMode === "trial"
                  ? "بدء التجربة"
                  : "حفظ"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function featureLabel(feature: string): string {
  return FEATURES[feature as keyof typeof FEATURES]?.labelAr ?? feature;
}

function featureIcon(feature: string) {
  const Icon = FEATURES[feature as keyof typeof FEATURES]?.icon;
  return Icon ? (
    <Icon className="h-5 w-5 text-muted-foreground" />
  ) : null;
}
