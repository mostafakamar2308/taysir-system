"use client";
import { useCallback, useEffect, useState } from "react";
import {
  subscribeToPush,
  unsubscribeFromPush,
} from "@/actions/notifications";

const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

function urlBase64ToUint8Array(base64String: string) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  return Uint8Array.from([...rawData].map((char) => char.charCodeAt(0)));
}

function isSupported() {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window &&
    !!VAPID_PUBLIC_KEY
  );
}

async function registerServiceWorker() {
  const registration = await navigator.serviceWorker.register("/sw.js", {
    scope: "/",
    updateViaCache: "none",
  });
  await navigator.serviceWorker.ready;
  return registration;
}

async function pushSubscriptionToServer(subscription: PushSubscription) {
  const json = subscription.toJSON();
  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) return false;
  const res = await subscribeToPush({
    endpoint: json.endpoint,
    keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
  });
  return res.ok;
}

/**
 * Registers the service worker and keeps the server's copy of this device's push
 * subscription in sync.
 *
 * Permission is never requested on mount. Browsers penalise (and eventually
 * hard-block) unprompted `requestPermission()` calls, so a device only opts in
 * through `enable()`, which a settings control calls from a real user gesture.
 * An already-granted subscription is re-synced silently on every mount so a
 * dropped server row self-heals.
 */
export function usePushNotifications() {
  const [subscribed, setSubscribed] = useState(false);
  const [loading, setLoading] = useState(false);

  // Support and permission are properties of the browser, not of this component's
  // lifecycle, so derive them during render instead of pushing them into state from
  // an effect (which would cause an extra cascading render on every mount).
  const [supported] = useState(() =>
    typeof window === "undefined" ? false : isSupported(),
  );
  const [permission, setPermission] = useState<NotificationPermission>(() =>
    typeof window === "undefined" ? "default" : Notification.permission,
  );

  useEffect(() => {
    if (!isSupported()) return;

    let cancelled = false;

    const sync = async () => {
      const registration = await registerServiceWorker();
      if (cancelled) return;

      const existing = await registration.pushManager.getSubscription();
      if (cancelled) return;

      if (!existing) {
        setSubscribed(false);
        return;
      }

      // Re-register with the server in case the row is missing server-side.
      await pushSubscriptionToServer(existing);
      if (cancelled) return;
      setSubscribed(true);
    };

    sync().catch((error) => console.error("Push sync failed:", error));

    return () => {
      cancelled = true;
    };
  }, []);

  const enable = useCallback(async () => {
    if (!isSupported()) return false;
    setLoading(true);
    try {
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result !== "granted") return false;

      const registration = await registerServiceWorker();
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY!),
      });

      const ok = await pushSubscriptionToServer(subscription);
      if (!ok) return false;

      setSubscribed(true);
      return true;
    } catch (error) {
      console.error("Push subscribe failed:", error);
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  const disable = useCallback(async () => {
    if (!isSupported()) return;
    setLoading(true);
    try {
      const registration = await registerServiceWorker();
      const subscription = await registration.pushManager.getSubscription();
      if (!subscription) return;
      await unsubscribeFromPush(subscription.endpoint);
      await subscription.unsubscribe();
      setSubscribed(false);
    } catch (error) {
      console.error("Push unsubscribe failed:", error);
    } finally {
      setLoading(false);
    }
  }, []);

  return { supported, permission, subscribed, loading, enable, disable };
}

