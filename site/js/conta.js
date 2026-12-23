// =========================================================
// A conta da pessoa (login), pelo Supabase Auth.
//
// Em HTTP puro, sem biblioteca, pelo mesmo motivo do turso.js: o app
// carrega módulos soltos, sem empacotador.
//
// O que fica guardado neste aparelho é a sessão: o token de acesso
// (vale uma hora) e o de renovação. Senha nunca é guardada.
// =========================================================

import { SUPABASE_URL, SUPABASE_CHAVE } from './contaConfig.js';

const CHAVE_SESSAO = 'cf:conta';

/** As contas só existem quando o projeto do Supabase está configurado. */
export const contasDisponiveis = () => Boolean(SUPABASE_URL && SUPABASE_CHAVE);

const endereco = () => SUPABASE_URL.replace(/\/+$/, '');

export function lerSessao() {
  try { return JSON.parse(localStorage.getItem(CHAVE_SESSAO) || 'null'); }
  catch { return null; }
}

function gravarSessao(s) {
  if (s) localStorage.setItem(CHAVE_SESSAO, JSON.stringify(s));
  else localStorage.removeItem(CHAVE_SESSAO);
  avisos.forEach((f) => { try { f(); } catch { /* segue */ } });
}

const avisos = new Set();
/** Para a tela se redesenhar quando a pessoa entra ou sai. */
export function quandoContaMudar(f) { avisos.add(f); return () => avisos.delete(f); }

/** Quem está logado neste aparelho: { id, email } ou null. */
export function contaLogada() {
  if (!contasDisponiveis()) return null;
  const s = lerSessao();
  return s?.usuario?.id ? s.usuario : null;
}

/** Transforma a resposta do Supabase na sessão que guardamos. */
function sessaoDe(r) {
  return {
    acesso: r.access_token,
    renovacao: r.refresh_token,
    expiraEm: Date.now() + (Number(r.expires_in) || 3600) * 1000,
    usuario: { id: r.user?.id, email: r.user?.email || '' },
  };
}

async function pedirAuth(caminho, { metodo = 'POST', corpo, token } = {}) {
  let r;
  try {
    r = await fetch(`${endereco()}/auth/v1/${caminho}`, {
      method: metodo,
      // A chave publishable vai só no "apikey": ela não é um JWT, e o
      // Authorization fica para o token de quem está logado.
      headers: {
        apikey: SUPABASE_CHAVE,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        'Content-Type': 'application/json',
      },
      body: corpo ? JSON.stringify(corpo) : undefined,
    });
  } catch {
    throw new Error('Sem internet agora. Tenta de novo daqui a pouco.');
  }
  let json = {};
  try { json = await r.json(); } catch { /* resposta vazia */ }
  if (!r.ok) throw new Error(emPortugues(json, r.status));
  return json;
}

/** Os erros que aparecem de verdade, em português de gente. */
function emPortugues(json, status) {
  const m = `${json.error_code || ''} ${json.msg || json.message || json.error_description || json.error || ''}`.toLowerCase();
  if (/invalid.*credentials|invalid_grant/.test(m)) return 'E-mail ou senha não conferem.';
  if (/not.*confirmed/.test(m)) return 'Falta confirmar o e-mail. Procura a mensagem que eu mandei (olha o spam também).';
  if (/already.*registered|user_already_exists|email_exists/.test(m)) return 'Esse e-mail já tem conta. Tenta entrar.';
  if (/weak_password|password.*(least|characters|short)/.test(m)) return 'A senha precisa de pelo menos 6 caracteres.';
  if (/rate|too many|over_email_send/.test(m) || status === 429) return 'Muitas tentativas seguidas. Espera um minutinho e tenta de novo.';
  if (/invalid.*email|email_address_invalid/.test(m)) return 'Esse e-mail não parece certo.';
  if (/same_password|different from the old/.test(m)) return 'A senha nova precisa ser diferente da antiga.';
  if (/refresh.*token|session/.test(m)) return 'Sua sessão expirou. Entra de novo, por favor.';
  return `Não rolou (${status}). ${String(json.msg || json.message || '').slice(0, 120)}`.trim();
}

/** Para onde os links dos e-mails (confirmar, nova senha) levam de volta. */
function voltarPara() {
  return /^https?:/.test(location.protocol) ? location.origin + location.pathname : undefined;
}

/**
 * Cria a conta. Com a confirmação por e-mail ligada (o padrão do
 * Supabase), a pessoa só entra depois de clicar no link.
 */
export async function criarConta(email, senha) {
  const para = voltarPara();
  const r = await pedirAuth(`signup${para ? `?redirect_to=${encodeURIComponent(para)}` : ''}`,
    { corpo: { email: email.trim(), password: senha } });
  if (r.access_token) {
    gravarSessao(sessaoDe(r));
    return { entrou: true };
  }
  return { entrou: false, precisaConfirmar: true };
}

export async function entrar(email, senha) {
  const r = await pedirAuth('token?grant_type=password', { corpo: { email: email.trim(), password: senha } });
  gravarSessao(sessaoDe(r));
  return contaLogada();
}

/** Manda o e-mail com o link para criar uma senha nova. */
export async function esqueciSenha(email) {
  const para = voltarPara();
  await pedirAuth(`recover${para ? `?redirect_to=${encodeURIComponent(para)}` : ''}`, { corpo: { email: email.trim() } });
}

/** Troca a senha de quem está logado (ou de quem veio pelo link do e-mail). */
export async function trocarSenha(nova) {
  const token = await tokenAtual();
  await pedirAuth('user', { metodo: 'PUT', corpo: { password: nova }, token });
}

/** Sai da conta. A sessão some daqui mesmo se o servidor não responder. */
export async function sair() {
  const s = lerSessao();
  gravarSessao(null);
  if (s?.acesso) {
    try { await pedirAuth('logout', { token: s.acesso }); } catch { /* já saiu daqui */ }
  }
}

let renovando = null;

/**
 * O token de acesso, renovado quando falta menos de um minuto para
 * vencer. Duas renovações ao mesmo tempo viram uma só: o Supabase
 * invalida o token de renovação usado, e a segunda falharia.
 */
export async function tokenAtual({ forcar = false } = {}) {
  const s = lerSessao();
  if (!s?.renovacao) throw new Error('Sua sessão expirou. Entra de novo, por favor.');
  if (!forcar && s.expiraEm - Date.now() > 60 * 1000) return s.acesso;
  if (!renovando) {
    renovando = pedirAuth('token?grant_type=refresh_token', { corpo: { refresh_token: s.renovacao } })
      .then((r) => { gravarSessao(sessaoDe(r)); return r.access_token; })
      .catch((e) => {
        // Token de renovação recusado: a sessão acabou de verdade.
        if (/sessão expirou|não conferem/.test(e.message)) gravarSessao(null);
        throw e;
      })
      .finally(() => { renovando = null; });
  }
  return renovando;
}

/**
 * A volta dos links do e-mail. O Supabase devolve a pessoa para o site
 * com a sessão no fim do endereço (#access_token=...&type=signup).
 * Lemos, guardamos e limpamos o endereço, para o token não ficar à
 * vista nem no histórico.
 *
 * Devolve 'confirmou', 'novaSenha', um { erro } ou null.
 */
export async function lerVoltaDoEmail() {
  if (!contasDisponiveis() || !location.hash || location.hash.length < 8) return null;
  const p = new URLSearchParams(location.hash.slice(1));
  const limpar = () => history.replaceState(history.state, '', location.pathname + location.search);
  if (p.get('error_description')) {
    limpar();
    return { erro: /expired|invalid/i.test(p.get('error_description'))
      ? 'Esse link já venceu. Pede outro.' : p.get('error_description') };
  }
  const acesso = p.get('access_token');
  if (!acesso) return null;
  limpar();
  const usuario = await pedirAuth('user', { metodo: 'GET', token: acesso });
  gravarSessao(sessaoDe({
    access_token: acesso, refresh_token: p.get('refresh_token'),
    expires_in: p.get('expires_in'), user: usuario,
  }));
  return p.get('type') === 'recovery' ? 'novaSenha' : 'confirmou';
}

export { endereco as enderecoDoSupabase };
