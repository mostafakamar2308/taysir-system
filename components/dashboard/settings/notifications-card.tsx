"use client";

import { useState } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Bell, BellOff } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { usePushNotifications } from "@/hooks/use-push-notifications";

/**
 * Opt-in control for browser push notifications.
 *
 * Permission is requested from the click handler of the enable button, because
 * browsers reject `requestPermission()` that is not tied to a user gesture. The
 * hook silently re-syncs an existing subscription on mount, so this component
 * only needs to surface state and the two actions.
 */
export default function NotificationSettingsCard() {
  const {
    supported,
    checking,
    permission,
    subscribed,
    loading,
    enable,
    disable,
  } = usePushNotifications();
  const { toast } = useToast();
  const [pending, setPending] = useState<"enable" | "disable" | null>(null);

  const handleEnable = async () => {
    setPending("enable");
    try {
      const ok = await enable();
      if (ok) {
        toast({ title: "تم تفعيل إشعارات المتصفح" });
      } else {
        toast({
          title: "لم يتم تفعيل الإشعارات",
          description:
            "يجب السماح بالإشعارات من إعدادات المتصفح لهذا الموقع.",
          variant: "destructive",
        });
      }
    } finally {
      setPending(null);
    }
  };

  const handleDisable = async () => {
    setPending("disable");
    try {
      await disable();
      toast({ title: "تم إيقاف إشعارات المتصفح" });
    } finally {
      setPending(null);
    }
  };

  const busy = loading || checking || pending !== null;

  const statusLabel = checking
    ? "جاري التحقق..."
    : !supported
      ? "غير مدعوم"
      : permission === "denied"
        ? "محظور من المتصفح"
        : subscribed
          ? "مفعّل"
          : "غير مفعّل";

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Bell className="h-5 w-5" />
          إشعارات المتصفح
        </CardTitle>
        <CardDescription>
          استقبل إشعارات فورية على هذا الجهاز عند وصول رسائل جديدة أو تغيّر
          حالة الاتصال.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center gap-3">
          <span className="text-sm font-medium">الحالة:</span>
          {subscribed && supported ? (
            <Badge className="bg-green-100 text-green-800 hover:bg-green-200">
              {statusLabel}
            </Badge>
          ) : (
            <Badge variant="secondary">{statusLabel}</Badge>
          )}
        </div>

        {!checking && !supported && (
          <p className="text-xs text-muted-foreground">
            هذا المتصفح لا يدعم إشعارات الدفع، أو لم يتم إعداد مفاتيح VAPID على
            الخادم.
          </p>
        )}

        {supported && permission === "denied" && (
          <p className="text-xs text-muted-foreground">
            الإذن محظور من إعدادات المتصفح. فعّله من إعدادات الموقع ثم أعد تحميل
            الصفحة.
          </p>
        )}

        {supported && (
          <div className="flex gap-3">
            {!subscribed ? (
              <Button
                onClick={handleEnable}
                disabled={busy || permission === "denied"}
                className="gap-2"
              >
                <Bell className="h-4 w-4" />
                {pending === "enable" ? "جاري التفعيل..." : "تفعيل الإشعارات"}
              </Button>
            ) : (
              <Button
                variant="destructive"
                onClick={handleDisable}
                disabled={busy}
                className="gap-2"
              >
                <BellOff className="h-4 w-4" />
                {pending === "disable" ? "جاري الإيقاف..." : "إيقاف الإشعارات"}
              </Button>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
