// public/sw.js
self.addEventListener("push", function (event) {
  if (!event.data) return;

  // A malformed or non-JSON payload must not throw: an exception here silently
  // drops the notification and leaves the push undelivered.
  let data = {};
  try {
    data = event.data.json();
  } catch (err) {
    data = { title: "تنبيه", body: event.data.text() };
  }

  const options = {
    body: data.body,
    icon: data.icon || "/icons/web-app-manifest-192x192.png",
    badge: "/icons/web-app-manifest-192x192.png",
    data: {
      url: data.url || "/ar/dashboard/chat",
    },
  };
  event.waitUntil(self.registration.showNotification(data.title, options));
});

self.addEventListener("notificationclick", function (event) {
  event.notification.close();
  const url = event.notification.data?.url || "/ar/dashboard/chat";
  event.waitUntil(
    clients.matchAll({ type: "window" }).then((clientList) => {
      for (const client of clientList) {
        if (client.url === url && "focus" in client) {
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(url);
      }
    }),
  );
});
