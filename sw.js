/* نجد ظفار — app shell on the device.
   The page itself and the fonts live on the phone so the app
   opens instantly and whole even with no connection. Page
   navigations are network-first: online, the newest build
   always wins and an update is never masked by this cache;
   offline, the last opened build opens instead. App files
   (pictures, backgrounds, gift clips, sounds) are kept by the
   page's own on-device store (majlis-assets-v1) — this worker
   never touches that cache. */
var SHELL = "majlis-shell-v1";
var FONTS = "majlis-fonts-v1";

self.addEventListener("install", function (e) {
  self.skipWaiting();
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        if (k !== SHELL && k !== FONTS && k !== "majlis-assets-v1")
          return caches.delete(k);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url;
  try { url = new URL(req.url); } catch (err) { return; }

  /* the page: fresh when online, last build when offline */
  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(SHELL).then(function (c) {
            c.put(new URL("./", self.location.href).href, copy);
          }).catch(function () {});
        }
        return res;
      }).catch(function () {
        return caches.open(SHELL).then(function (c) {
          return c.match(new URL("./", self.location.href).href)
            .then(function (hit) { return hit || Response.error(); });
        });
      })
    );
    return;
  }

  /* fonts: serve from the device, refresh quietly behind */
  if (url.hostname === "fonts.googleapis.com" ||
      url.hostname === "fonts.gstatic.com") {
    e.respondWith(
      caches.open(FONTS).then(function (c) {
        return c.match(req).then(function (hit) {
          var net = fetch(req).then(function (res) {
            if (res && (res.ok || res.type === "opaque"))
              c.put(req, res.clone()).catch(function () {});
            return res;
          }).catch(function () { return hit; });
          return hit || net;
        });
      })
    );
    return;
  }
  /* everything else (asset chunks, update checks, media):
     straight to the network, exactly as before */
});
