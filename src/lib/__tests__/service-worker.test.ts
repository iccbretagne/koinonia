import { describe, it, expect, vi, beforeEach } from "vitest";
import { readFileSync } from "node:fs";

type Listener = (event: unknown) => void;
const listeners: Record<string, Listener> = {};
const put = vi.fn();
const caches = {
  open: vi.fn(async (name: string) => ({ put: (req: { url: string }) => put(name, new URL(req.url).pathname) })),
  match: vi.fn(async () => undefined),
  keys: vi.fn(async () => ["koinonia-v8", "koinonia-static-v9", "koinonia-pages-v9"]),
  delete: vi.fn(async () => true),
};
const fetchMock = vi.fn(async () => ({ ok: true, redirected: false, clone: () => ({}) }));
const self = { addEventListener: (type: string, fn: Listener) => void (listeners[type] = fn), location: { origin: "https://k.test" }, skipWaiting: vi.fn(), clients: { claim: vi.fn() } };
new Function("self", "caches", "fetch", readFileSync("public/sw.js", "utf8"))(self, caches, fetchMock);

/** Joue une requête ; `true` si le service worker s'en charge. */
async function play(path: string, init: { method?: string; mode?: string } = {}) {
  const waits: Promise<unknown>[] = [];
  const respondWith = vi.fn();
  listeners.fetch({
    request: { method: "GET", mode: "navigate", ...init, url: `https://k.test${path}` },
    respondWith,
    waitUntil: (p: Promise<unknown>) => waits.push(p),
  });
  for (const [p] of respondWith.mock.calls) await p;
  await Promise.all(waits);
  return respondWith.mock.calls.length > 0;
}

describe("service worker : ce qui reste sur l'appareil", () => {
  beforeEach(() => vi.clearAllMocks());

  it.each([
    "/accueil", "/personnes/integration/dossiers/d1", "/pastoral/suivi/entretiens/p1", "/pastoral/suivi?_rsc=1",
    "/ressources/librairie/caisse", "/evenements/billetterie/e1", "/evenements/billetterie/e1/controle/autre", "/api/members",
  ])("ne s'occupe pas de %s", async (path) => {
    expect(await play(path)).toBe(false);
    expect(put).not.toHaveBeenCalled();
  });

  it("garde les écrans de terrain de la billetterie et les fichiers statiques", async () => {
    await play("/evenements/billetterie/e1/controle");
    await play("/evenements/billetterie/e1/restauration");
    await play("/_next/static/chunks/a.js");
    await play("/brand/icc-plumes.svg");
    expect(put.mock.calls).toEqual([
      ["koinonia-pages-v9", "/evenements/billetterie/e1/controle"],
      ["koinonia-pages-v9", "/evenements/billetterie/e1/restauration"],
      ["koinonia-static-v9", "/_next/static/chunks/a.js"],
      ["koinonia-static-v9", "/brand/icc-plumes.svg"],
    ]);
  });

  it("efface les pages gardées à la page de connexion et au changement de vendeur", async () => {
    await play("/");
    expect(caches.delete).toHaveBeenCalledWith("koinonia-pages-v9");
    expect(put).not.toHaveBeenCalled();
    caches.delete.mockClear();
    await play("/api/bookshop/quick-login/complete", { method: "POST", mode: "cors" });
    await play("/api/bookshop/public/till-login/complete", { method: "POST", mode: "cors" });
    expect(caches.delete).toHaveBeenCalledTimes(2);
  });

  it("n'efface rien quand « / » redirige un compte connecté", async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, redirected: false, clone: () => ({}) });
    await play("/");
    expect(caches.delete).not.toHaveBeenCalled();
  });

  it("l'activation efface l'ancien cache", async () => {
    const waits: Promise<unknown>[] = [];
    listeners.activate({ waitUntil: (p: Promise<unknown>) => waits.push(p) });
    await Promise.all(waits);
    expect(caches.delete.mock.calls).toEqual([["koinonia-v8"]]);
  });
});
