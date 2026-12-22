// Recebe a notificação de pedido pronto, mesmo com a tela bloqueada ou a página fechada.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data.json();
  } catch {}
  event.waitUntil(
    self.registration.showNotification(data.title || "Seu pedido está pronto!", {
      body: data.body || "Pode retirar no balcão.",
      icon: "/icon-192.png",
      vibrate: [400, 150, 400, 150, 800],
      tag: `pedido-${data.id || ""}`,
      renotify: true,
      requireInteraction: true,
      data: { url: data.id ? `/p/${data.id}` : "/" },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = event.notification.data.url;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((pages) => {
      const page = pages.find((p) => new URL(p.url).pathname === url);
      return page ? page.focus() : self.clients.openWindow(url);
    })
  );
});
