// Service worker do app Vélora: deixa o app abrir rápido e mostra um aviso sem internet.
// Sempre tenta a rede primeiro (para nunca prender uma versão velha); a cópia guardada só serve
// quando a internet cai. A API (/api) nunca é guardada: dados de clientes não ficam no aparelho.
const CACHE = "velora-v1";
const BASICOS = ["/", "/manifest.webmanifest", "/icone-192.png", "/icone-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(BASICOS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((nomes) => Promise.all(nomes.filter((n) => n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;
  e.respondWith(
    fetch(req)
      .then((resp) => {
        if (resp.ok && (req.mode === "navigate" || url.pathname.startsWith("/assets/") || BASICOS.includes(url.pathname))) {
          const copia = resp.clone();
          caches.open(CACHE).then((c) => c.put(req.mode === "navigate" ? "/" : req, copia));
        }
        return resp;
      })
      .catch(async () => (await caches.match(req.mode === "navigate" ? "/" : req)) || Response.error()),
  );
});
