// A sincronia inteira falando pelo cliente da conta, com um Supabase de mentira.
globalThis.window ??= { addEventListener() {} };
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
const { criarClienteSupabase } = await import('../site/js/supabaseCliente.js');
const { sincronizar } = await import('../site/js/sincronia.js');
const { normalizar } = await import('../site/js/armazenamento.js');
const L = new Map();
const enviar = async ({ url, corpo }) => {
  const u = new URL(url); let out = null;
  if (/rpc\/gravar_registros/.test(url)) { for (const l of corpo.linhas) { const v = L.get(l.tipo + l.id); if (!v || l.atualizado_em > v.atualizado_em) L.set(l.tipo + l.id, l); } }
  else { const p = u.searchParams; let r = [...L.values()];
    if (p.get('atualizado_em')) r = r.filter((l) => l.atualizado_em > p.get('atualizado_em').slice(3));
    if (p.get('removido')) r = r.filter((l) => !l.removido);
    if (p.get('or')) r = r.filter((l) => p.get('or').includes(`tipo.eq."${l.tipo}",id.eq."${l.id}"`));
    out = r.slice(+p.get('offset') || 0, (+p.get('offset') || 0) + (+p.get('limit') || 1e9)); }
  return { ok: true, status: 200, texto: JSON.stringify(out) };
};
const cliente = criarClienteSupabase({ enviar, token: 't' });
const D = (v, m) => normalizar({ config: { atualizadoEm: '2026-12-21T17:00:00.000Z' }, sincroniaIniciada: true, salvoEm: '2026-12-21T17:00:00.000Z',
  devedores: Array.from({ length: 1300 }, (_, i) => ({ id: 'v-' + i, nome: 'n' + i, valor: i === 1250 ? v : 1, pgtoPrevisto: '2026-12-10', atualizadoEm: i === 1250 ? `2026-12-21T17:${m}:00.000Z` : '2026-12-21T17:01:00.000Z' })) });
await sincronizar({ cliente, dados: D(6.8, 16), desde: '' });
const r = await sincronizar({ cliente, dados: D(20.4, 7), desde: '2026-12-21T17:30:00.000Z' });
const v = r.dados.devedores.find((x) => x.id === 'v-1250').valor;
const certo = v === 6.8 && r.dados.devedores.length === 1300 && r.resumo.resgatados === 1;
console.log(certo ? '1 passaram, 0 falharam' : `FALHOU valor ${v}, ${r.dados.devedores.length}, ${r.resumo.resgatados}`); process.exit(certo ? 0 : 1);
