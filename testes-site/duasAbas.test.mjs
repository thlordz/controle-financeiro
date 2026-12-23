// Duas abas do mesmo navegador: memória própria, marca e arquivo divididos.
import { sincronizar } from '../site/js/sincronia.js';
globalThis.window ??= { addEventListener() {} };
const { normalizar } = await import('../site/js/armazenamento.js');
let ok = 0, ruim = 0;
const ver = (n, a, b) => { if (JSON.stringify(a) === JSON.stringify(b)) { ok++; console.log('  ok   ' + n); } else { ruim++; console.log(`  FALHOU ${n}: esperado ${JSON.stringify(b)}, veio ${JSON.stringify(a)}`); } };
const H = (m, s = 0) => new Date(Date.UTC(2026, 11, 21, 17, m, s)).toISOString();
function banco() {
  const L = new Map(); let gravacoes = 0;
  return { L, get gravacoes() { return gravacoes; }, async executar(cs) {
    const out = [];
    for (const c of Array.isArray(cs) ? cs : [cs]) {
      const sql = c.sql || c, a = c.args || [];
      const todas = [...L.values()];
      if (/^\s*INSERT/.test(sql)) { gravacoes++; const [tipo, id, conteudo, em, removido] = a; const k = tipo + id, v = L.get(k);
        if (!v || em > v.atualizado_em) L.set(k, { tipo, id, conteudo, atualizado_em: em, removido }); out.push({ linhas: [] }); }
      else if (/atualizado_em > \?/.test(sql)) out.push({ linhas: todas.filter((l) => l.atualizado_em > a[0]).sort((x, y) => x.atualizado_em < y.atualizado_em ? -1 : 1) });
      else if (/\(tipo = \?/.test(sql)) { const q = new Set(); for (let i = 0; i < a.length; i += 2) q.add(a[i] + a[i + 1]); out.push({ linhas: todas.filter((l) => !l.removido && q.has(l.tipo + l.id)) }); }
      else if (/^\s*SELECT/.test(sql)) out.push({ linhas: todas.filter((l) => (!/removido = 0/.test(sql) || !l.removido)) });
      else out.push({ linhas: [] });
    } return out; } };
}
const dev = (id, valor, em) => ({ id, nome: id, valor, pgtoPrevisto: '2026-12-10', atualizadoEm: em });
const base = (devs) => normalizar({ config: { atualizadoEm: H(0) }, devedores: devs, salvoEm: H(0), sincroniaIniciada: true });
async function cena() {
  const b = banco(); const nav = { marca: '' };
  const rodada = async (aba) => { const r = await sincronizar({ cliente: b, dados: aba.d, desde: nav.marca }); aba.d = normalizar(r.dados); nav.marca = r.marca; return r.resumo; };
  const A = { d: base([dev('laysa', 20.4, H(7)), dev('leticia', 6.8, H(7))]) }; await rodada(A);
  const B = { d: structuredClone(A.d) };
  return { b, nav, rodada, A, B };
}
const val = (aba, id) => aba.d.devedores.find((x) => x.id === id)?.valor;
const troca = (aba, id, valor, em) => { const x = aba.d.devedores.find((y) => y.id === id); x.valor = valor; x.atualizadoEm = em; };
{ const { b, rodada, A, B } = await cena(); troca(A, 'laysa', 6.8, H(16)); await rodada(A); await rodada(B);
  ver('a aba parada recebe a edição da outra', val(B, 'laysa'), 6.8);
  const g = b.gravacoes; const r = await rodada(B); ver('e depois sossega', [b.gravacoes - g, r.resgatados, r.atualizados], [0, 0, 0]); }
{ const { rodada, A, B } = await cena(); A.d.devedores = A.d.devedores.filter((x) => x.id !== 'laysa'); A.d.removidos = [{ tipo: 'devedores', id: 'laysa', em: H(16) }]; await rodada(A); await rodada(B);
  ver('a aba parada recebe a exclusão', val(B, 'laysa'), undefined); }
{ const { b, rodada, A, B } = await cena(); troca(B, 'leticia', 9, H(16)); troca(A, 'laysa', 6.8, H(16, 1)); await rodada(A); await rodada(B);
  ver('edição feita segundos antes da marca também sobe', JSON.parse(b.L.get('devedoresleticia').conteudo).valor, 9);
  await rodada(A); ver('e chega na outra aba', val(A, 'leticia'), 9); }
{ const { b, rodada, A, B } = await cena(); B.d.devedores.push(dev('novo', 50, H(16))); troca(A, 'laysa', 6.8, H(16, 1)); await rodada(A); await rodada(B);
  ver('lançamento novo também sobe', !!b.L.get('devedoresnovo'), true); }
{ const { b, rodada, A, B } = await cena(); B.d.devedores = B.d.devedores.filter((x) => x.id !== 'leticia'); B.d.removidos = [{ tipo: 'devedores', id: 'leticia', em: H(16) }]; troca(A, 'laysa', 6.8, H(16, 1)); await rodada(A); await rodada(B); await rodada(A);
  ver('exclusão feita segundos antes também sobe', [b.L.get('devedoresleticia').removido, val(A, 'leticia')], [1, undefined]); }
console.log(`\n${ok} passaram, ${ruim} falharam`); process.exit(ruim ? 1 : 0);
