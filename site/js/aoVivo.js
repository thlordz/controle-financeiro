// =========================================================
// Tempo real entre aparelhos.
//
// Lançou no celular, aparece no computador na hora. Mas sem mudar o
// jeito de sincronizar, que é a parte mais testada do app: por aqui
// não passa lançamento nenhum. Passa só um recado, "mudou alguma
// coisa", e quem recebe faz a sincronia de sempre.
//
// Usa o "broadcast" do Realtime do Supabase, que não precisa de nada
// configurado no banco. O canal tem um nome tirado do id da conta por
// um hash (o id não aparece). Se alguém de fora descobrisse o nome,
// o máximo que conseguiria é fazer o app sincronizar à toa, e isso
// tem limite: no máximo uma vez a cada poucos segundos.
//
// Com o app escondido, a conexão fecha (bateria). A olhada de minuto
// em minuto continua existindo: se isto aqui cair, nada se perde.
// =========================================================

import { SUPABASE_CHAVE } from './contaConfig.js';
import { enderecoDoSupabase } from './conta.js';

export const ESPACO_ENTRE_SINCRONIAS = 4000;
const BATIDA = 25000;
const ESPERAS = [2000, 5000, 15000, 30000];

let opcoes = null;
let ws = null, topico = '', ref = 0, juntou = false, batida = null, religar = null, tentativas = 0;
let ultimaSincronia = -Infinity, agendada = null;

const proximoRef = () => String(++ref);

export async function nomeDoCanal(id) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`meus-gastos:${id}`));
  return 'mg-' + [...new Uint8Array(bytes)].slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function enviar(msg) {
  if (ws && ws.readyState === 1) { ws.send(JSON.stringify(msg)); return true; }
  return false;
}

function fechar() {
  clearInterval(batida); batida = null;
  clearTimeout(religar); religar = null;
  juntou = false;
  if (ws) { const v = ws; ws = null; v.onclose = v.onerror = v.onmessage = v.onopen = null; try { v.close(); } catch { /* já fechou */ } }
}

/** Chegou um recado: sincroniza, mas não mais que uma vez a cada poucos segundos. */
function recebeuRecado() {
  if (agendada) return;
  const agora = opcoes.relogio();
  const espera = Math.max(0, ultimaSincronia + ESPACO_ENTRE_SINCRONIAS - agora);
  agendada = setTimeout(() => {
    agendada = null;
    ultimaSincronia = opcoes.relogio();
    opcoes.aoMudar();
  }, espera);
}

async function conectar() {
  fechar();
  const id = opcoes.quemSou();
  if (!id || !opcoes.ligada() || !opcoes.visivel()) return;
  // Sem token de login: o canal é só de recados e não lê dado nenhum.
  // Assim não há token pra vencer e derrubar a conexão a cada hora.
  topico = `realtime:${await nomeDoCanal(id)}`;
  if (opcoes.quemSou() !== id) return; // trocou de conta enquanto isto rodava
  const base = enderecoDoSupabase().replace(/^http/, 'ws');
  const url = `${base}/realtime/v1/websocket?apikey=${encodeURIComponent(SUPABASE_CHAVE)}&vsn=1.0.0`;
  let socket;
  try { socket = new opcoes.WS(url); } catch { agendarReligar(); return; }
  ws = socket;
  socket.onopen = () => {
    const joinRef = proximoRef();
    enviar({ topic: topico, event: 'phx_join', ref: joinRef, join_ref: joinRef,
      payload: { config: { broadcast: { self: false, ack: false }, presence: { key: '' }, postgres_changes: [], private: false } } });
    batida = setInterval(() => enviar({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: proximoRef() }), BATIDA);
  };
  socket.onmessage = (e) => {
    let m; try { m = JSON.parse(e.data); } catch { return; }
    if (m.topic !== topico) return;
    if (m.event === 'phx_reply' && m.payload?.status === 'ok' && !juntou) { juntou = true; tentativas = 0; opcoes.aoConectar?.(); return; }
    if (m.event === 'phx_error' || m.event === 'phx_close') { fechar(); agendarReligar(); return; }
    if (m.event === 'broadcast' && m.payload?.event === 'mudou') recebeuRecado();
  };
  socket.onclose = () => { if (ws === socket) { fechar(); agendarReligar(); } };
  socket.onerror = () => { /* o onclose vem logo depois */ };
}

function agendarReligar() {
  clearTimeout(religar);
  if (!opcoes?.visivel() || !opcoes.quemSou() || !opcoes.ligada()) return;
  const espera = ESPERAS[Math.min(tentativas, ESPERAS.length - 1)];
  tentativas++;
  religar = setTimeout(conectar, espera);
}

/** Avisa os outros aparelhos que algo subiu. */
export function avisarOutros() {
  if (!juntou) return false;
  return enviar({ topic: topico, event: 'broadcast', ref: proximoRef(),
    payload: { type: 'broadcast', event: 'mudou', payload: {} } });
}

export const aoVivoConectado = () => juntou;

/**
 * Liga o tempo real. `quemSou` devolve o id da conta (ou nada),
 * `ligada` diz se a sincronia está ligada, `aoMudar` sincroniza.
 */
export function ligarAoVivo(o) {
  opcoes = {
    WS: globalThis.WebSocket,
    relogio: () => Date.now(),
    visivel: () => typeof document === 'undefined' || document.visibilityState === 'visible',
    ...o,
  };
  if (!opcoes.WS || !globalThis.crypto?.subtle) return () => {};
  const aoVer = () => { if (opcoes.visivel()) { tentativas = 0; conectar(); } else fechar(); };
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', aoVer);
  const naRede = () => { tentativas = 0; conectar(); };
  if (typeof window !== 'undefined') window.addEventListener('online', naRede);
  conectar();
  return {
    religarAgora: () => { tentativas = 0; conectar(); },
    desligar: () => {
      fechar(); clearTimeout(agendada); agendada = null;
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', aoVer);
      if (typeof window !== 'undefined') window.removeEventListener('online', naRede);
    },
  };
}
