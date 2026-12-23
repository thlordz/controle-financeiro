// Service worker do site (PWA).
//
// Serve para duas coisas: o navegador aceitar "instalar como app" e o
// app abrir mesmo sem internet. A regra é "rede primeiro": com
// internet, vem sempre o arquivo mais novo do site (uma versão nova
// chega sozinha, sem ficar presa num cache velho); sem internet, vem a
// última cópia guardada.
//
// Só o próprio site passa por aqui. A conta (Supabase) e as fontes do
// Google seguem direto, sem cópia: dado financeiro não fica guardado no
// cache do navegador.

// Trocar o número limpa a caixa velha de quem já tinha o site aberto.
const CAIXA = 'cf-site-v2';
const ESSENCIAL = ['./index.html', './css/estilo.css', './js/app.js', './manifest.webmanifest',
  './icones/icone-192.png', './icones/icone-512.png'];

// Um por um, e sem deixar um arquivo que falhou derrubar a instalação
// inteira (o addAll é tudo ou nada). O resto vai sendo guardado no uso.
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CAIXA)
    .then((c) => Promise.all(ESSENCIAL.map((u) => c.add(u).catch(() => {}))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((nomes) => Promise.all(nomes.filter((n) => n !== CAIXA).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const pedido = e.request;
  if (pedido.method !== 'GET' || new URL(pedido.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(pedido)
      .then((resposta) => {
        if (resposta.ok) {
          const copia = resposta.clone();
          caches.open(CAIXA).then((c) => c.put(pedido, copia));
        }
        return resposta;
      })
      .catch(() => caches.match(pedido, { ignoreSearch: true })
        .then((guardada) => guardada || caches.match('./index.html'))));
});
