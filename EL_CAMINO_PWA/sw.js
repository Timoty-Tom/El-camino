const CACHE = 'elcamino-v1', CFG = 'elcamino-cfg';
const FILES = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('elcamino-') && k !== CACHE && k !== CFG).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).then(r => {
    if (new URL(e.request.url).origin === location.origin && r.ok) { const cp = r.clone(); caches.open(CACHE).then(c => c.put(e.request, cp)); }
    return r;
  }).catch(() => caches.match(e.request).then(m => m || caches.match('./index.html'))));
});

const cfgReq = () => new Request('./__cfg');
const pad = n => String(n).padStart(2, '0');
async function loadCfg() { const c = await caches.open(CFG); const r = await c.match(cfgReq()); return r ? r.json() : null; }
async function saveCfg(cfg) { const c = await caches.open(CFG); const old = await loadCfg(); if (old && old.fired && !cfg.fired) cfg.fired = old.fired; await c.put(cfgReq(), new Response(JSON.stringify(cfg))); }
self.addEventListener('message', e => { if (e.data && e.data.type === 'cfg') e.waitUntil(saveCfg(e.data.cfg)); });

function msg(cfg, hour, fresh) {
  const n = cfg.name || 'Aventurero';
  if (!fresh && cfg.pending === 0) return `¡Día completo, ${n}! Pasá por la bitácora y cerrá el día.`;
  if (fresh) return `Nuevo día, ${n}. Abrí El Camino y marcá tus hábitos.`;
  if (hour < 12) return `Buen día, ${n}. Tenés ${cfg.pending} hábitos por cumplir hoy. A subir de nivel.`;
  if (hour < 19) return `Quedan ${cfg.pending} hábitos hoy. Tu racha de ${cfg.streak} días depende de esto.`;
  return `Última llamada: ${cfg.pending} hábitos sin marcar. ¡No rompas la racha de ${cfg.streak} días!`;
}
async function checkAndNotify() {
  const cfg = await loadCfg(); if (!cfg || !cfg.on || !cfg.times || !cfg.times.length) return;
  const now = new Date(), hm = pad(now.getHours()) + ':' + pad(now.getMinutes());
  const day = now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate());
  const fired = cfg.fired && cfg.fired.day === day ? cfg.fired.list : [];
  const mins = t => +t.slice(0, 2) * 60 + +t.slice(3);
  const nowM = mins(hm);
  const due = cfg.times.filter(t => t <= hm && nowM - mins(t) <= 240 && !fired.includes(t)).sort().pop();
  if (!due) return;
  const fresh = cfg.day !== day;
  if (!fresh && cfg.pending === 0 && +due.slice(0, 2) < 19) return;
  await self.registration.showNotification('EL CAMINO', {
    body: msg(cfg, +due.slice(0, 2), fresh), tag: 'elcamino-' + day + '-' + due, icon: 'icon-192.png', badge: 'icon-192.png', vibrate: [80, 40, 80], data: {url: './index.html'}
  });
  cfg.fired = {day, list: [...fired, ...cfg.times.filter(t => t <= due)]};
  await saveCfg(cfg);
}
self.addEventListener('periodicsync', e => { if (e.tag === 'elcamino-remind') e.waitUntil(checkAndNotify()); });
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({type: 'window', includeUncontrolled: true}).then(ws => {
    for (const w of ws) if ('focus' in w) return w.focus();
    return self.clients.openWindow('./index.html');
  }));
});
