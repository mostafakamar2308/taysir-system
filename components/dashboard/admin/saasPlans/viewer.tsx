"use client";

import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Plus,
  Pencil,
  Trash2,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import {
  createSaasPlan,
  updateSaasPlan,
  deleteSaasPlan,
} from "@/actions/saasPlans";

interface SaasPlanRow {
  id: number;
  name: string;
  dollarPrice: number;
  egyptianPrice: number;
  maxStudents: number;
  maxTutors: number;
  billingPeriod: number;
  academiesCount: number;
}

interface SaasPlansClientProps {
  plans: SaasPlanRow[];
}

const emptyForm = {
  name: "",
  dollarPrice: 0,
  egyptianPrice: 0,
  maxStudents: 0,
  maxTutors: 0,
  billingPeriod: 30,
};

export default function SaasPlansClient({ plans }: SaasPlansClientProps) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<SaasPlanRow | null>(null);
  const [deleting, setDeleting] = useState<SaasPlanRow | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  const handleOpen = (plan?: SaasPlanRow) => {
    if (plan) {
      setEditing(plan);
      setForm({
        name: plan.name,
        dollarPrice: plan.dollarPrice,
        egyptianPrice: plan.egyptianPrice,
        maxStudents: plan.maxStudents,
        maxTutors: plan.maxTutors,
        billingPeriod: plan.billingPeriod,
      });
    } else {
      setEditing(null);
      setForm(emptyForm);
    }
    setOpen(true);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = editing
        ? await updateSaasPlan(editing.id, form)
        : await createSaasPlan(form);
      if (!res.ok) throw new Error(res.error);
      setOpen(false);
      toast({
        title: editing ? "تم تحديث الخطة" : "تم إنشاء الخطة",
      });
    } catch (err) {
      toast({
        title: "حدث خطأ",
        description: err instanceof Error ? err.message : undefined,
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    const res = await deleteSaasPlan(deleting.id);
    if (!res.ok) {
      toast({
        title: "حدث خطأ",
        description: res.error,
        variant: "destructive",
      });
    } else {
      toast({ title: "تم حذف الخطة" });
    }
    setDeleting(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">خطط النظام</h1>
          <p className="text-muted-foreground">
            إدارة خطط الاشتراك المتاحة للأكاديميات
          </p>
        </div>
        <Button onClick={() => handleOpen()}>
          <Plus className="h-4 w-4" />
          خطة جديدة
        </Button>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>الخطة</TableHead>
                <TableHead>السعر (دولار)</TableHead>
                <TableHead>السعر (جنية)</TableHead>
                <TableHead>حد الطلاب</TableHead>
                <TableHead>حد المعلمين</TableHead>
                <TableHead>فترة الفوترة</TableHead>
                <TableHead>الأكاديميات</TableHead>
                <TableHead></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {plans.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center text-muted-foreground py-8">
                    لا توجد خطط بعد — أنشئ أول خطة
                  </TableCell>
                </TableRow>
              ) : (
                plans.map((plan) => (
                  <TableRow key={plan.id}>
                    <TableCell className="font-medium">{plan.name}</TableCell>
                    <TableCell>{plan.dollarPrice}</TableCell>
                    <TableCell>{plan.egyptianPrice}</TableCell>
                    <TableCell>{plan.maxStudents}</TableCell>
                    <TableCell>{plan.maxTutors}</TableCell>
                    <TableCell>{plan.billingPeriod} يوم</TableCell>
                    <TableCell>{plan.academiesCount}</TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleOpen(plan)}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setDeleting(plan)}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editing ? "تعديل الخطة" : "خطة جديدة"}
            </DialogTitle>
            <DialogDescription>
              {editing
                ? "تعديل تفاصيل خطة الاشتراك"
                : "إنشاء خطة اشتراك جديدة للأكاديميات"}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4" dir="rtl">
            <div className="space-y-2">
              <label className="text-sm font-medium">اسم الخطة</label>
              <Input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="مثال: الخطة الأساسية"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">السعر بالدولار</label>
                <Input
                  type="number"
                  value={form.dollarPrice || ""}
                  onChange={(e) =>
                    setForm({ ...form, dollarPrice: parseFloat(e.target.value) || 0 })
                  }
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">السعر بالجنية</label>
                <Input
                  type="number"
                  value={form.egyptianPrice || ""}
                  onChange={(e) =>
                    setForm({ ...form, egyptianPrice: parseFloat(e.target.value) || 0 })
                  }
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">حد الطلاب</label>
                <Input
                  type="number"
                  value={form.maxStudents ?? ""}
                  onChange={(e) =>
                    setForm({ ...form, maxStudents: parseInt(e.target.value) || 0 })
                  }
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">حد المعلمين</label>
                <Input
                  type="number"
                  value={form.maxTutors ?? ""}
                  onChange={(e) =>
                    setForm({ ...form, maxTutors: parseInt(e.target.value) || 0 })
                  }
                />
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">فترة الفوترة (بالأيام)</label>
              <Input
                type="number"
                value={form.billingPeriod ?? ""}
                onChange={(e) =>
                  setForm({ ...form, billingPeriod: parseInt(e.target.value) || 0 })
                }
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              إلغاء
            </Button>
            <Button onClick={handleSave} disabled={saving || !form.name}>
              {saving ? "جاري الحفظ..." : "حفظ"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleting} onOpenChange={() => setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>حذف الخطة؟</AlertDialogTitle>
            <AlertDialogDescription>
              هل تريد حذف خطة {deleting?.name}؟ لا يمكن حذف خطط مستخدمة من
              أكاديميات.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>إلغاء</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive">
              حذف
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}