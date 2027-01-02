// 알림만 맡는다. 화면이나 일정은 저장하지 않는다.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (e) => {
  let m = { title: "내 일정", body: "" };
  try { m = e.data.json(); } catch {}
  e.waitUntil(self.registration.showNotification(m.title, { body: m.body, icon: "/icon-512.png", lang: "ko" }));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window" }).then((all) => (all[0] ? all[0].focus() : self.clients.openWindow("/"))));
});
