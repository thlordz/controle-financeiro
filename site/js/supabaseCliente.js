// =========================================================
// A sincronia pela conta (Supabase), com a mesma cara do turso.js.
//
// O motor da sincronia (sincronia.js) foi escrito falando SQL com o
// Turso, e ele é a parte mais testada e mais sofrida do app: cada
// regra ali nasceu de um lançamento que sumiu. Em vez de mexer nele,
// este cliente oferece o mesmo `executar()` e traduz cada uma das
// poucas instruções que o motor usa para a API do Supabase.
//
// A lista é fechada de propósito: instrução que não estiver aqui dá
// erro na hora, em vez de fazer outra coisa em silêncio. Mudou uma
// consulta no sincronia.js? O teste testes/supabaseCliente.test.mjs
// avisa.
//
// Quem é o dono de cada linha é o banco quem decide (auth.uid() nas
// regras do supabase/esquema.sql); daqui não sai id de ninguém.
// =========================================================

import { SUPABASE_CHAVE } from './contaConfig.js';
import { tokenAtual, enderecoDoSupabase } from './conta.js';

const PAGINA = 1000;          // o máximo que o Supabase devolve por vez
const POR_PEDIDO_DE_IDS = 40; // pares (tipo, id) por consulta, para o endereço não ficar enorme

const vazio = () => ({ colunas: [], linhas: [] });

/** O valor de um filtro do PostgREST, sempre entre aspas. */
const aspas = (v) => `"${String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

export function criarClienteSupabase({ enviar = null, token = null } = {}) {
  /** Um pedido à API, com uma nova tentativa se o token tiver vencido. */
  async function pedir(caminho, { metodo = 'GET', corpo } = {}, tentativa = 0) {
    const acesso = token || await tokenAtual({ forcar: tentativa > 0 });
    const url = `${enderecoDoSupabase()}/rest/v1/${caminho}`;
    const cabecalhos = {
      apikey: SUPABASE_CHAVE,
      Authorization: `Bearer ${acesso}`,
      'Content-Type': 'application/json',
    };
    const r = enviar
      ? await enviar({ url, metodo, cabecalhos, corpo })
      : await fetch(url, { method: metodo, headers: cabecalhos, body: corpo ? JSON.stringify(corpo) : undefined })
        .then(async (x) => ({ ok: x.ok, status: x.status, texto: await x.text() }));
    if (r.status === 401 && !tentativa && !token) return pedir(caminho, { metodo, corpo }, 1);
    if (!r.ok) throw new Error(`Supabase respondeu ${r.status}. ${String(r.texto || '').slice(0, 200)}`);
    try { return r.texto ? JSON.parse(r.texto) : null; }
    catch { throw new Error('O Supabase respondeu algo que não é JSON.'); }
  }

  /** Busca todas as páginas de uma consulta. */
  async function todas(consulta) {
    const linhas = [];
    for (let desde = 0; ; desde += PAGINA) {
      const pagina = await pedir(`${consulta}&limit=${PAGINA}&offset=${desde}`) || [];
      linhas.push(...pagina);
      if (pagina.length < PAGINA) return linhas;
    }
  }

  // As instruções que o motor usa, cada uma com a sua tradução.
  const TRADUCOES = [
    {
      // A tabela é criada uma vez, pelo supabase/esquema.sql.
      reconhece: (sql) => /^\s*CREATE\s+(TABLE|INDEX)/i.test(sql),
      fazer: async () => vazio(),
    },
    {
      reconhece: (sql) => /^\s*SELECT\s+1\s+AS\s+ok\s*$/i.test(sql),
      fazer: async () => {
        await pedir('registros?select=id&limit=1');
        return { colunas: ['ok'], linhas: [{ ok: 1 }] };
      },
    },
    {
      // baixar(): o que mudou desde a última visita.
      reconhece: (sql) => /FROM\s+registros\s+WHERE\s+atualizado_em\s*>\s*\?\s+ORDER\s+BY\s+atualizado_em/i.test(sql),
      fazer: async (args) => {
        const desde = args[0] || '';
        const filtro = desde ? `&atualizado_em=gt.${encodeURIComponent(desde)}` : '';
        const linhas = await todas(
          `registros?select=tipo,id,conteudo,atualizado_em,removido${filtro}&order=atualizado_em.asc,tipo.asc,id.asc`);
        return { colunas: ['tipo', 'id', 'conteudo', 'atualizado_em', 'removido'], linhas };
      },
    },
    {
      // conferirSobras(): de quando é cada lançamento da conta.
      reconhece: (sql) => /^\s*SELECT\s+tipo,\s*id,\s*atualizado_em,\s*removido\s+FROM\s+registros\s*$/i.test(sql),
      fazer: async () => ({
        colunas: ['tipo', 'id', 'atualizado_em', 'removido'],
        linhas: await todas('registros?select=tipo,id,atualizado_em,removido&order=tipo.asc,id.asc'),
      }),
    },
    {
      // mandarNoBanco(): a lista de ids que existem.
      reconhece: (sql) => /^\s*SELECT\s+tipo,\s*id\s+FROM\s+registros\s+WHERE\s+removido\s*=\s*0\s+AND\s+tipo\s*!=\s*'estado'\s*$/i.test(sql),
      fazer: async () => ({
        colunas: ['tipo', 'id'],
        linhas: await todas('registros?select=tipo,id&removido=eq.0&tipo=neq.estado&order=tipo.asc,id.asc'),
      }),
    },
    {
      // legadosDoBanco() e conferirSobras(): o conteúdo de alguns ids.
      reconhece: (sql) => /^\s*SELECT\s+([\w,\s]+?)\s+FROM\s+registros\s+WHERE\s+removido\s*=\s*0\s+AND\s+\(\(tipo\s*=\s*\?\s+AND\s+id\s*=\s*\?\)/i.test(sql),
      fazer: async (args, sql) => {
        const colunas = sql.match(/^\s*SELECT\s+([\w,\s]+?)\s+FROM/i)[1].split(',').map((c) => c.trim());
        const pares = [];
        for (let i = 0; i < args.length; i += 2) pares.push([args[i], args[i + 1]]);
        const linhas = [];
        for (let i = 0; i < pares.length; i += POR_PEDIDO_DE_IDS) {
          const ou = pares.slice(i, i + POR_PEDIDO_DE_IDS)
            .map(([t, id]) => `and(tipo.eq.${aspas(t)},id.eq.${aspas(id)})`).join(',');
          linhas.push(...(await pedir(
            `registros?select=${colunas.join(',')}&removido=eq.0&or=${encodeURIComponent(`(${ou})`)}`) || []));
        }
        return { colunas, linhas };
      },
    },
  ];

  const ehGravacao = (sql) => /^\s*INSERT\s+INTO\s+registros\b/i.test(sql);

  /**
   * As gravações seguidas vão numa viagem só, pela função
   * gravar_registros, que só troca o que chega mais novo — a mesma
   * regra do ON CONFLICT do Turso.
   */
  async function gravar(lote) {
    // Duas linhas com a mesma chave no mesmo pedido o Postgres recusa;
    // fica a mais nova, que é a que o Turso também deixaria.
    const porChave = new Map();
    for (const [tipo, id, conteudo, atualizado_em, removido] of lote) {
      const chave = `${tipo}|${id}`;
      const antes = porChave.get(chave);
      if (!antes || String(atualizado_em || '') >= String(antes.atualizado_em || '')) {
        porChave.set(chave, { tipo, id, conteudo, atualizado_em, removido: Number(removido) || 0 });
      }
    }
    if (porChave.size) await pedir('rpc/gravar_registros', { metodo: 'POST', corpo: { linhas: [...porChave.values()] } });
  }

  async function executar(comandos) {
    const lista = (Array.isArray(comandos) ? comandos : [comandos])
      .map((c) => (typeof c === 'string' ? { sql: c, args: [] } : { sql: c.sql, args: c.args || [] }));
    const saida = [];
    let lote = [];

    for (const c of lista) {
      if (ehGravacao(c.sql)) { lote.push(c.args); saida.push(vazio()); continue; }
      if (lote.length) { await gravar(lote); lote = []; }
      const t = TRADUCOES.find((x) => x.reconhece(c.sql));
      if (!t) throw new Error(`Instrução que a sincronia pela conta não conhece: ${c.sql.slice(0, 80)}`);
      saida.push(await t.fazer(c.args, c.sql));
    }
    if (lote.length) await gravar(lote);
    return saida;
  }

  async function testar() {
    const [r] = await executar('SELECT 1 AS ok');
    return r?.linhas?.[0]?.ok === 1;
  }

  return { endereco: enderecoDoSupabase(), executar, testar };
}
