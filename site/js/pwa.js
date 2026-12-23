// Instalar o site como app (PWA).
//
// Só vale para o site aberto no navegador. O app do Windows (Electron)
// e o do Android (Capacitor) já são apps instalados: neles o service
// worker ficaria guardando cópias que atrapalham a atualização deles,
// então aqui ele nem é registrado.

let pedidoDeInstalar = null;
const avisos = new Set();

const ehAppNativo = () =>
  Boolean(window.Capacitor?.isNativePlatform?.()) || /Electron/i.test(navigator.userAgent);

/** Já está aberto como app instalado (sem a barra do navegador)? */
export const jaInstalado = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;

export function prepararPwa() {
  if (ehAppNativo() || !('serviceWorker' in navigator)) return;
  // Service worker só existe em https (e em localhost, para testar).
  if (location.protocol !== 'https:' && location.hostname !== 'localhost') return;
  navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('PWA:', e));

  // O Chrome e o Edge avisam quando o site pode ser instalado; o aviso
  // é guardado para o botão "Instalar" dos Ajustes usar na hora certa.
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    pedidoDeInstalar = e;
    avisos.forEach((f) => f());
  });
  window.addEventListener('appinstalled', () => {
    pedidoDeInstalar = null;
    avisos.forEach((f) => f());
  });
}

/** Dá para mostrar o botão "Instalar"? */
export const podeInstalar = () => Boolean(pedidoDeInstalar) && !jaInstalado();

/** No iPhone não existe o aviso: a instalação é pelo "Compartilhar". */
export const ehIphoneNoNavegador = () =>
  /iPhone|iPad|iPod/i.test(navigator.userAgent) && !jaInstalado() && !ehAppNativo();

export async function instalarApp() {
  if (!pedidoDeInstalar) return false;
  pedidoDeInstalar.prompt();
  const { outcome } = await pedidoDeInstalar.userChoice;
  pedidoDeInstalar = null;
  avisos.forEach((f) => f());
  return outcome === 'accepted';
}

/** Para a tela se redesenhar quando o botão aparece ou some. */
export function quandoMudarInstalacao(f) { avisos.add(f); }
