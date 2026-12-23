"use client";
import { useCallback, useEffect, useState } from "react";
import {
  subscribeToPush,
  unsubscribeFromPush,
} from "@/actions/notifications";

function urlBase64ToUint8Array(base64String: string) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  return Uint8Array.from([...rawData].map((char) => char.charCodeAt(0)));
}

function browserSupportsPush() {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

async function fetchVapidPublicKey() {
  const res = await fetch("/api/push/config", { cache: "no-store" });
  if (!res.ok) throw new Error(`Failed to load push configuration (${res.status})`);
  const data = (await res.json()) as { publicKey?: unknown };
  return typeof data.publicKey === "string" && data.publicKey.length > 0
    ? data.publicKey
    : null;
}

async function registerServiceWorker() {
  const registration = await navigator.serviceWorker.register("/sw.js", {
    scope: "/",
    updateViaCache: "none",
  });
  await navigator.serviceWorker.ready;
  return registration;
}

function subscriptionUsesKey(
  subscription: PushSubscription,
  applicationServerKey: Uint8Array,
) {
  const appliedKey = subscription.options?.applicationServerKey;
  if (!appliedKey) return true;
  const appliedBytes = new Uint8Array(appliedKey);
  if (appliedBytes.length !== applicationServerKey.length) return false;
  return appliedBytes.every((byte, index) => byte === applicationServerKey[index]);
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

  // Support and permission are properties of the browser, not of this
  // component's lifecycle, so derive them during render instead of pushing them
  // into state from an effect.
  const [browserSupported] = useState(() =>
    typeof window === "undefined" ? false : browserSupportsPush(),
  );
  const [vapidPublicKey, setVapidPublicKey] = useState<string | null>(null);
  const [checkingConfig, setCheckingConfig] = useState(browserSupported);

  const [permission, setPermission] = useState<NotificationPermission>(() =>
    typeof window === "undefined" || !("Notification" in window)
      ? "default"
      : Notification.permission,
  );

  const supported = browserSupported && !!vapidPublicKey;

  useEffect(() => {
    if (!browserSupported) return;

    let cancelled = false;

    const init = async () => {
      try {
        const publicKey = await fetchVapidPublicKey();
        if (cancelled) return;
        setVapidPublicKey(publicKey);
        if (!publicKey) return;

        const registration = await registerServiceWorker();
        if (cancelled) return;

        const existing = await registration.pushManager.getSubscription();
        if (cancelled) return;

        if (!existing) {
          setSubscribed(false);
          return;
        }

        const expectedKey = urlBase64ToUint8Array(publicKey);
        if (!subscriptionUsesKey(existing, expectedKey)) {
          await existing.unsubscribe();
          if (!cancelled) setSubscribed(false);
          return;
        }

        // Re-register with the server in case the row is missing server-side.
        const ok = await pushSubscriptionToServer(existing);
        if (!cancelled) setSubscribed(ok);
      } catch (error) {
        console.error("Push sync failed:", error);
      } finally {
        if (!cancelled) setCheckingConfig(false);
      }
    };

    void init();

    return () => {
      cancelled = true;
    };
  }, [browserSupported]);

  const enable = useCallback(async () => {
    if (!browserSupported || !vapidPublicKey) return false;
    setLoading(true);
    try {
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result !== "granted") return false;

      const registration = await registerServiceWorker();
      const expectedKey = urlBase64ToUint8Array(vapidPublicKey);

      let subscription = await registration.pushManager.getSubscription();
      if (subscription && !subscriptionUsesKey(subscription, expectedKey)) {
        await subscription.unsubscribe();
        subscription = null;
      }
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: expectedKey,
        });
      }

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
  }, [browserSupported, vapidPublicKey]);

  const disable = useCallback(async () => {
    if (!browserSupported) return;
    setLoading(true);
    try {
      const registration = await registerServiceWorker();
      const subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        setSubscribed(false);
        return;
      }
      await unsubscribeFromPush(subscription.endpoint);
      await subscription.unsubscribe();
      setSubscribed(false);
    } catch (error) {
      console.error("Push unsubscribe failed:", error);
    } finally {
      setLoading(false);
    }
  }, [browserSupported]);

  return {
    supported,
    checking: checkingConfig,
    permission,
    subscribed,
    loading,
    enable,
    disable,
  };
}
