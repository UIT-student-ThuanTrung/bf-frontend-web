/* global self, URL */
// No order data or credentials. Only authenticated pages can resolve a signal.
self.addEventListener("push", event => {
  event.waitUntil((async () => {
    if (!(await self.registration.pushManager.getSubscription())) return;
    const pages = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const tables = pages.filter(page => new URL(page.url).pathname === "/pos/tables");
    for (const page of tables) page.postMessage("refresh");
    if (!tables.some(page => page.visibilityState === "visible")) {
      await self.registration.showNotification("Kiểm tra sơ đồ bàn", {
        body: "Mở ứng dụng để cập nhật món cần phục vụ.", tag: "waiter-refresh",
      });
    }
  })());
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  event.waitUntil((async () => {
    const pages = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const page = pages.find(client => new URL(client.url).pathname === "/pos/tables");
    if (page) return page.focus();
    return self.clients.openWindow("/pos/tables");
  })());
});
