// Added to the service worker by vite.config.ts. Shows what api/_push.js sends.
self.addEventListener('push', (event) => {
  const notices = event.data.json();
  const show = async () => {
    const tags = notices.map((notice) => notice.tag);
    for (const old of await self.registration.getNotifications()) {
      if (!tags.includes(old.tag)) old.close();
    }
    await Promise.all(
      notices.map(({ tag, title, body, open }) =>
        self.registration.showNotification(title, {
          tag,
          body,
          data: open,
          icon: '/pwa-192x192.png',
          badge: '/badge-96x96.png',
        }),
      ),
    );
    // Computers show this number. Android counts the notifications itself.
    await self.navigator.setAppBadge?.(notices.length);
  };
  event.waitUntil(show());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const history = event.notification.data === 'history';
  const open = async () => {
    const [app] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (!app) return self.clients.openWindow(history ? '/#transactions' : '/?open=reminders');
    app.postMessage(history ? 'open-history' : 'open-reminders');
    return app.focus();
  };
  event.waitUntil(open());
});
