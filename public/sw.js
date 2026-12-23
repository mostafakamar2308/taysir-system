// public/sw.js
function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(base64);
  return Uint8Array.from([...rawData].map((char) => char.charCodeAt(0)));
}

self.addEventListener("push", function (event) {
  if (!event.data) return;

  // A malformed or non-JSON payload must not throw: an exception here silently
  // drops the notification and leaves the push undelivered.
  let data = {};
  try {
    data = event.data.json();
  } catch {
    data = { title: "تنبيه", body: event.data.text() };
  }

  const options = {
    body: data.body,
    icon: data.icon || "/icons/web-app-manifest-192x192.png",
    badge: "/icons/web-app-manifest-192x192.png",
    data: {
      url: data.url || "/",
    },
  };
  event.waitUntil(self.registration.showNotification(data.title, options));
});

self.addEventListener("notificationclick", function (event) {
  event.notification.close();
  const rawUrl = event.notification.data?.url || "/";
  let targetUrl;
  try {
    targetUrl = new URL(rawUrl, self.location.origin);
    if (targetUrl.origin !== self.location.origin) {
      targetUrl = new URL("/", self.location.origin);
    }
  } catch {
    targetUrl = new URL("/", self.location.origin);
  }

  event.waitUntil(
    clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          try {
            const clientUrl = new URL(client.url);
            if (
              clientUrl.origin === targetUrl.origin &&
              clientUrl.pathname === targetUrl.pathname &&
              clientUrl.search === targetUrl.search &&
              "focus" in client
            ) {
              return client.focus();
            }
          } catch {
            continue;
          }
        }
        if (clients.openWindow) {
          return clients.openWindow(targetUrl.href);
        }
      }),
  );
});

self.addEventListener("pushsubscriptionchange", function (event) {
  event.waitUntil(
    (async () => {
      try {
        let subscription = event.newSubscription;
        if (!subscription) {
          const response = await fetch("/api/push/config", {
            cache: "no-store",
          });
          if (!response.ok) return;
          const config = await response.json();
          if (!config?.publicKey) return;
          subscription = await self.registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(config.publicKey),
          });
        }

        const json = subscription.toJSON();
        if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) return;
        await fetch("/api/push/subscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({
            endpoint: json.endpoint,
            keys: {
              p256dh: json.keys.p256dh,
              auth: json.keys.auth,
            },
          }),
        });
      } catch (err) {
        console.error("Push subscription refresh failed:", err);
      }
    })(),
  );
});
