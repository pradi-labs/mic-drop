// The service worker, only for the practice reminder: it shows the notification and opens the
// app when it's tapped. It caches nothing, so it can't serve an old version of a page.
// The words come from the server (analysis/app/reminders.py).

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let message = {};
  try {
    message = event.data ? event.data.json() : {};
  } catch {
    // Unreadable: a notification must still be shown, or the browser may stop allowing them.
  }
  event.waitUntil(
    self.registration.showNotification(message.title || "Your mic is waiting", {
      body: message.body || "Today’s session takes 5 minutes.",
      icon: "/icon",
      tag: "practice-reminder", // a new one replaces yesterday's
      data: { url: message.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/", self.location.origin).href;
  event.waitUntil(
    (async () => {
      const open = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      // Already open: bring it forward as it is. They may be in the middle of a recording.
      if (open.length) return open[0].focus();
      return self.clients.openWindow(url);
    })(),
  );
});
