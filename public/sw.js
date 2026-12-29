// Hors ligne (ADR-0026). Deux caches, et rien d'autre n'est gardé sur l'appareil :
// - fichiers immuables de Next.js et images publiques (aucune donnée) ;
// - pages des seuls écrans de terrain de la billetterie, faits pour marcher sans réseau, effacées
//   à la déconnexion.
// Toute autre page porte des données de personnes et peut être ouverte sur un poste partagé :
// réseau seulement. L'activation efface les caches des versions précédentes, qui gardaient tout.
const STATIC_CACHE = "koinonia-static-v9";
const PAGES_CACHE = "koinonia-pages-v9";

/** Écrans de terrain disponibles hors ligne : liste fermée. */
const OFFLINE_PAGE = /^\/evenements\/billetterie\/[^/]+\/(controle|restauration)$/;
/** Fichiers publics (`public/`), sans donnée. */
const PUBLIC_FILE = /^\/(?:brand\/)?[^/]+\.(?:png|svg|ico|webp|jpg|woff2)$/;
/** Changement de vendeur à la caisse (ADR-0037) : l'appareil change de compte. */
const SELLER_SWITCH = /^\/api\/bookshop\/(?:quick-login|public\/till-login)\/complete$/;

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== STATIC_CACHE && key !== PAGES_CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

// Seules les réponses directes sont gardées : une réponse obtenue après redirection (ancienne
// adresse d'écran, spec 092 ; session expirée) ne doit jamais être servie sous l'adresse demandée.
const keepable = (response) => response.ok && !response.redirected;

function keep(cacheName, request, response) {
  const clone = response.clone();
  return caches.open(cacheName).then((cache) => cache.put(request, clone));
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.method !== "GET") {
    if (SELLER_SWITCH.test(url.pathname)) event.waitUntil(caches.delete(PAGES_CACHE));
    return;
  }

  // Page de connexion affichée = plus de session sur cet appareil (déconnexion, expiration) :
  // les pages gardées pour le hors-ligne sont effacées.
  if (url.pathname === "/" && request.mode === "navigate") {
    event.respondWith(
      fetch(request).then((response) => {
        if (keepable(response)) event.waitUntil(caches.delete(PAGES_CACHE));
        return response;
      })
    );
    return;
  }

  // Fichiers statiques à empreinte : cache d'abord. Immuables, ils permettent aux écrans de
  // terrain de se recharger hors ligne après une première visite (spec 074, ADR-0026).
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            if (keepable(response)) event.waitUntil(keep(STATIC_CACHE, request, response));
            return response;
          })
      )
    );
    return;
  }

  // Écrans de terrain et images publiques : réseau d'abord, cache en repli.
  const cacheName = OFFLINE_PAGE.test(url.pathname) ? PAGES_CACHE : PUBLIC_FILE.test(url.pathname) ? STATIC_CACHE : null;
  if (!cacheName) return;
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (keepable(response)) event.waitUntil(keep(cacheName, request, response));
        return response;
      })
      .catch(() => caches.match(request).then((cached) => cached || new Response("Offline", { status: 503 })))
  );
});

// ─── Notifications natives (spec 068, ADR-0024) ─────────────────────────────
// Le contenu est celui de la cloche : titre, message, lien relatif à Koinonia.
self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = {};
  }
  const title = payload.title || "Koinonia";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: payload.body || "",
      // Icône réglable (spec 069) : déposée, ou redirection vers l'icône livrée.
      icon: "/api/app-icon/icon-192.png",
      badge: "/api/app-icon/badge-96.png",
      tag: payload.tag,
      data: { url: payload.url || "/accueil" },
    })
  );
});

// Ouvre l'écran de la notification, comme un clic dans la cloche. Toujours sur l'origine de
// Koinonia : un lien externe ramène à l'accueil.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const raw = (event.notification.data && event.notification.data.url) || "/accueil";
  const target = new URL(raw, self.location.origin);
  const url = target.origin === self.location.origin ? target.href : new URL("/accueil", self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      const open = windows.find((client) => new URL(client.url).origin === self.location.origin);
      if (open) {
        return open.focus().then((client) => (client && "navigate" in client ? client.navigate(url) : client));
      }
      return self.clients.openWindow(url);
    })
  );
});
