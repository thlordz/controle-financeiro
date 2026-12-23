// =========================================================
// Até a 7.16 dava para usar foto, GIF ou vídeo de fundo, e o arquivo
// morava no IndexedDB. Isso saiu na 7.17: aqui sobrou só a limpeza de
// quem tinha um guardado, feita ao sair da conta.
// =========================================================

const BANCO = 'controle-financeiro-midia';
const CAIXA = 'fundo';

function abrir() {
  return new Promise((aceite, recuse) => {
    const pedido = indexedDB.open(BANCO, 1);
    pedido.onupgradeneeded = () => {
      if (!pedido.result.objectStoreNames.contains(CAIXA)) {
        pedido.result.createObjectStore(CAIXA);
      }
    };
    pedido.onsuccess = () => aceite(pedido.result);
    pedido.onerror = () => recuse(pedido.error);
  });
}

async function comACaixa(modo, fn) {
  const banco = await abrir();
  return new Promise((aceite, recuse) => {
    const t = banco.transaction(CAIXA, modo);
    const pedido = fn(t.objectStore(CAIXA));
    pedido.onsuccess = () => aceite(pedido.result);
    pedido.onerror = () => recuse(pedido.error);
  });
}

/** Apaga o arquivo que tiver sobrado. */
export async function apagarMidia() {
  try {
    await comACaixa('readwrite', (caixa) => caixa.delete('atual'));
  } catch { /* paciência */ }
}

/** Quanto ocupa, em texto curto, para mostrar nos ajustes. */
export function emTamanho(bytes) {
  if (!bytes) return '';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return mb.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' MB';
  return Math.round(bytes / 1024) + ' KB';
}
