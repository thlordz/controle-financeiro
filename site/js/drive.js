// =========================================================
// Google Drive: onde moram os arquivos (comprovantes e fundo).
//
// Cada pessoa conecta o Drive DELA. O app pede só a permissão
// "drive.file": enxerga apenas o que ele mesmo criou, nunca o resto
// do Drive. Os lançamentos continuam na conta do Meus Gastos; aqui
// vão só os arquivos, numa pasta "Meus Gastos" com duas subpastas.
//
// Sem servidor próprio não existe "ficar logado para sempre": o
// Google entrega um acesso que vale cerca de uma hora. Ele fica só na
// memória desta aba (e no sessionStorage, para sobreviver a um
// recarregar). Para renovar é preciso um toque da pessoa, porque o
// Google abre uma janelinha e o navegador só deixa abrir janela a
// partir de um toque.
// =========================================================

export const CLIENT_ID = '791511171574-0e4p0cr94obj5bcmutr38qb3v2upq764.apps.googleusercontent.com';
const ESCOPO = 'https://www.googleapis.com/auth/drive.file';
const API = 'https://www.googleapis.com/drive/v3';
const ENVIO = 'https://www.googleapis.com/upload/drive/v3';
const PASTA = 'application/vnd.google-apps.folder';
const GUARDA = 'cf:driveAcesso';

let acesso = null;            // { token, expira }
let carregando = null;        // a promessa de carregar o script do Google
let cliente = null;           // o "tokenClient" do Google

try {
  const guardado = JSON.parse(sessionStorage.getItem(GUARDA) || 'null');
  if (guardado && guardado.expira > Date.now()) acesso = guardado;
} catch { /* sem sessionStorage, fica só na memória */ }

/** Tem um acesso que ainda vale por pelo menos um minuto? */
export function temAcesso() {
  return Boolean(acesso && acesso.expira - Date.now() > 60_000);
}

function carregarGoogle() {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  if (carregando) return carregando;
  carregando = new Promise((aceite, recuse) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => aceite();
    s.onerror = () => { carregando = null; recuse(new Error('Não consegui falar com o Google. Tem internet?')); };
    document.head.appendChild(s);
  });
  return carregando;
}

/** Carrega o script antes do toque, para a janelinha abrir na hora. */
export function prepararDrive() { carregarGoogle().catch(() => {}); }

/**
 * Pede o acesso ao Google. TEM que ser chamado direto de um toque:
 * fora dele o navegador bloqueia a janelinha.
 *
 * `primeira` força a tela de escolher conta e autorizar; depois disso
 * a renovação passa quase sem a pessoa ver.
 */
export function pedirAcesso({ primeira = false, email = '' } = {}) {
  return new Promise((aceite, recuse) => {
    const pedir = () => {
      cliente = window.google.accounts.oauth2.initTokenClient({
        client_id: CLIENT_ID,
        scope: ESCOPO,
        callback: (r) => {
          if (r.error) { recuse(new Error(traduzirErro(r.error))); return; }
          if (!window.google.accounts.oauth2.hasGrantedAllScopes(r, ESCOPO)) {
            recuse(new Error('Sem a permissão de arquivos o Drive não funciona. Tenta de novo e deixa marcada.'));
            return;
          }
          acesso = { token: r.access_token, expira: Date.now() + (Number(r.expires_in) || 3600) * 1000 };
          try { sessionStorage.setItem(GUARDA, JSON.stringify(acesso)); } catch { /* paciência */ }
          aceite(acesso.token);
        },
        error_callback: (e) => recuse(new Error(e?.type === 'popup_closed'
          ? 'A janelinha do Google foi fechada antes de terminar'
          : e?.type === 'popup_failed_to_open'
            ? 'O navegador bloqueou a janelinha do Google. Libera os pop-ups deste site e tenta de novo'
            : 'O Google não respondeu. Tenta de novo')),
      });
      cliente.requestAccessToken({ prompt: primeira ? 'select_account consent' : '', login_hint: email || undefined });
    };
    // Se o script já está carregado, a janelinha abre ainda dentro do
    // toque. Se não, carrega e tenta: na maioria dos navegadores passa.
    if (window.google?.accounts?.oauth2) pedir();
    else carregarGoogle().then(pedir, recuse);
  });
}

function traduzirErro(codigo) {
  if (codigo === 'access_denied') return 'Você não autorizou o acesso ao Drive';
  if (codigo === 'admin_policy_enforced') return 'Essa conta Google não deixa apps de fora usarem o Drive';
  return 'O Google recusou: ' + codigo;
}

/** Esquece o acesso nesta aba e avisa o Google que não queremos mais. */
export function soltarAcesso() {
  const t = acesso?.token;
  acesso = null;
  try { sessionStorage.removeItem(GUARDA); } catch { /* paciência */ }
  if (t && window.google?.accounts?.oauth2) window.google.accounts.oauth2.revoke(t, () => {});
}

async function chamar(url, opcoes = {}) {
  if (!temAcesso()) throw Object.assign(new Error('Precisa conectar o Drive de novo'), { semAcesso: true });
  const r = await fetch(url, {
    ...opcoes,
    headers: { ...(opcoes.headers || {}), Authorization: 'Bearer ' + acesso.token },
  });
  if (r.status === 401) {
    acesso = null;
    try { sessionStorage.removeItem(GUARDA); } catch { /* paciência */ }
    throw Object.assign(new Error('O acesso ao Drive venceu, toca de novo'), { semAcesso: true });
  }
  if (r.status === 404) throw Object.assign(new Error('Não achei esse arquivo no Drive'), { sumiu: true });
  if (!r.ok) {
    let msg = '';
    try { msg = (await r.json())?.error?.message || ''; } catch { /* sem corpo */ }
    throw new Error('O Drive recusou' + (msg ? ': ' + msg : ''));
  }
  return r;
}

/** Quem é a conta conectada (só o e-mail, para mostrar nos Ajustes). */
export async function quemEsta() {
  const r = await chamar(`${API}/about?fields=user(emailAddress,displayName)`);
  const u = (await r.json()).user || {};
  return { email: u.emailAddress || '', nome: u.displayName || '' };
}

async function existe(id) {
  if (!id) return false;
  try {
    const r = await chamar(`${API}/files/${id}?fields=id,trashed`);
    return !(await r.json()).trashed;
  } catch (e) {
    if (e.sumiu) return false;
    throw e;
  }
}

async function acharPasta(nome, pai) {
  const q = [`name = '${nome.replace(/'/g, "\\'")}'`, `mimeType = '${PASTA}'`, 'trashed = false',
    pai ? `'${pai}' in parents` : `'root' in parents`].join(' and ');
  const r = await chamar(`${API}/files?q=${encodeURIComponent(q)}&fields=files(id)&spaces=drive`);
  return (await r.json()).files?.[0]?.id || '';
}

async function criarPasta(nome, pai) {
  const r = await chamar(`${API}/files?fields=id`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: nome, mimeType: PASTA, ...(pai ? { parents: [pai] } : {}) }),
  });
  return (await r.json()).id;
}

/**
 * Garante "Meus Gastos/Comprovantes" e "Meus Gastos/Fundo". Usa os
 * ids que já conhecemos (vêm da conta, então servem em qualquer
 * aparelho com a mesma conta Google) e só procura/cria o que faltar.
 */
export async function garantirPastas(conhecidas = {}) {
  const p = { ...conhecidas };
  if (!(await existe(p.pasta))) p.pasta = (await acharPasta('Meus Gastos')) || (await criarPasta('Meus Gastos'));
  for (const [chave, nome] of [['comprovantes', 'Comprovantes'], ['fundo', 'Fundo']]) {
    if (!(await existe(p[chave]))) p[chave] = (await acharPasta(nome, p.pasta)) || (await criarPasta(nome, p.pasta));
  }
  return p;
}

/**
 * Manda um arquivo para uma pasta. Envio "retomável": serve do PDF
 * pequeno ao vídeo de fundo de dezenas de megas.
 */
export async function enviarArquivo(arquivo, pastaId, nome) {
  const tipo = arquivo.type || 'application/octet-stream';
  const inicio = await chamar(`${ENVIO}/files?uploadType=resumable&fields=id,name,mimeType,size`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': tipo },
    body: JSON.stringify({ name: nome || arquivo.name || 'arquivo', parents: [pastaId] }),
  });
  const destino = inicio.headers.get('Location');
  if (!destino) throw new Error('O Drive não aceitou começar o envio');
  const r = await fetch(destino, { method: 'PUT', headers: { 'Content-Type': tipo }, body: arquivo });
  if (!r.ok) throw new Error('O envio para o Drive falhou no meio. Tenta de novo');
  const f = await r.json();
  return { id: f.id, nome: f.name, tipo: f.mimeType || tipo, tamanho: Number(f.size) || arquivo.size || 0 };
}

/** Baixa o conteúdo de um arquivo do app como Blob. */
export async function baixarArquivo(id) {
  const r = await chamar(`${API}/files/${id}?alt=media`);
  return r.blob();
}

/** Manda para a lixeira do Drive (dá para recuperar por lá). */
export async function jogarNaLixeira(id) {
  if (!id) return;
  try {
    await chamar(`${API}/files/${id}?fields=id`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ trashed: true }),
    });
  } catch (e) {
    if (!e.sumiu) throw e;
  }
}

/** Endereço para abrir o arquivo no próprio Drive (não precisa de acesso do app). */
export const linkDoDrive = (id) => `https://drive.google.com/file/d/${encodeURIComponent(id)}/view`;
