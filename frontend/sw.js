// Venture Built service worker: phone alerts only. It does not cache pages, so the app can never get stuck on an old version.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch (e) { d = { title: 'Venture Built', body: event.data ? event.data.text() : '' }; }
  event.waitUntil(self.registration.showNotification(d.title || 'Venture Built', {
    body: d.body || '',
    icon: '/images/favicon/icon-192.png',
    badge: '/images/favicon/favicon-32.png',
    tag: d.tag || undefined,
    renotify: !!d.tag,
    data: { url: d.url || '/' },
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const raw = (event.notification.data && event.notification.data.url) || '/';
  // Only ever open pages on this site.
  let target = '/';
  try { const u = new URL(raw, self.location.origin); if (u.origin === self.location.origin) target = u.pathname + u.search; } catch (e) {}
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) {
      if (new URL(c.url).origin === self.location.origin) { await c.focus(); if ('navigate' in c) { try { await c.navigate(target); } catch (e) {} } return; }
    }
    await self.clients.openWindow(target);
  })());
});
