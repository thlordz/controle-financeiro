// =========================================================
// O lembrete diário saiu do app.
//
// Ele só existia no Android, e desde o redesenho dos Ajustes o
// interruptor da tela já não falava com o agendador. O que sobra aqui
// é a faxina: quem tinha avisos agendados por uma versão antiga não
// pode continuar recebendo "Anotou os gastos de hoje?" de um recurso
// que não existe mais. A cada abertura, os avisos da nossa faixa são
// cancelados.
// =========================================================

// A faixa de identificadores que o lembrete antigo usava.
const PRIMEIRO_ID = 7100;
const ULTIMO_ID = PRIMEIRO_ID + 40;

const CHAVE_ANTIGA = 'controle-financeiro:lembretes';

/** Cancela os avisos que uma versão antiga deixou agendados. */
export async function limparAvisosAntigos() {
  try { localStorage.removeItem(CHAVE_ANTIGA); } catch { /* segue */ }
  const p = window.Capacitor?.Plugins?.LocalNotifications;
  if (!p) return;
  try {
    const pendentes = await p.getPending();
    const meus = (pendentes?.notifications || [])
      .filter((n) => n.id >= PRIMEIRO_ID && n.id <= ULTIMO_ID)
      .map((n) => ({ id: n.id }));
    if (meus.length) await p.cancel({ notifications: meus });
  } catch { /* nada pendente, ou o sistema não deixou ler: segue */ }
}
