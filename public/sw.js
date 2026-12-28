// Lets phones show DentCare notifications and reopen the app when one is tapped.
self.addEventListener("notificationclick", (event) => {
  event.notification.close()
  event.waitUntil(clients.matchAll({ type: "window" }).then((open) => (open[0] ? open[0].focus() : clients.openWindow("/"))))
})
