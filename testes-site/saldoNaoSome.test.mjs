// O saldo inicial não pode sumir ao sair e entrar (R$ -X, dez/2026).
// Roda o motor de verdade contra um banco falso.
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.window = { addEventListener() {}, location: { href: '' } };
const { sincronizar } = await import('../site/js/sincronia.js');
const { normalizar } = await import('../site/js/armazenamento.js');

let passou = 0, falhou = 0;
const teste = async (nome, fn) => { try { await fn(); passou++; console.log('  ok   ' + nome); }
  catch (e) { falhou++; console.log('  FALHOU ' + nome + ': ' + e.message); } };
const igual = (a, b, oque) => { if (a !== b) throw new Error(`${oque}: esperado ${b}, obtido ${a}`); };

let relogio = Date.now() - 864e5;
const T = () => new Date(relogio += 60000).toISOString();
function novoBanco() {
  const linhas = new Map();
  return { linhas, async executar(cs) { return (Array.isArray(cs) ? cs : [cs]).map((c) => {
    const sql = (c.sql || c).trim(), a = c.args || [], todas = [...linhas.values()].map((l) => ({ ...l }));
    if (/^INSERT/.test(sql)) { const [tipo, id, conteudo, em, r] = a, k = `${tipo}:${id}`, v = linhas.get(k);
      if (!v || em > v.atualizado_em) linhas.set(k, { tipo, id, conteudo, atualizado_em: em, removido: Number(r) }); return { linhas: [] }; }
    if (/\(tipo = \? AND id = \?\)/.test(sql)) return { linhas: todas.filter((l) => !l.removido
      && a.some((x, i) => i % 2 === 0 && x === l.tipo && a[i + 1] === l.id)) };
    if (/atualizado_em > \?/.test(sql)) return { linhas: todas.filter((l) => l.atualizado_em > a[0]) };
    return { linhas: /^SELECT/.test(sql) ? todas : [] }; }); } };
}
const despesa = (id = 'd-abc') => ({ id, data: '2026-12-01', valor: 100, descricao: id, atualizadoEm: T() });
class Aparelho {
  constructor(banco, d = {}) { this.b = banco; this.D = normalizar(d); this.marca = ''; }
  async sinc(vezes = 1) { for (let i = 0; i < vezes; i++) {
    const r = await sincronizar({ cliente: this.b, dados: this.D, desde: this.marca });
    this.marca = r.marca; this.D = normalizar(r.dados); this.D.salvoEm = T(); } return this; }
  sair() { this.D = normalizar({}); this.D.config = {}; this.D.logAcesso = []; return this; }  // a marca FICA
  reajustar(v) { const em = T(); Object.assign(this.D.config, { ajusteSaldo: v, atualizadoEm: em, ajusteSaldoEm: em }); return this; }
  get saldo() { return this.D.config.ajusteSaldo; }
}
const comSaldo = async () => { const b = novoBanco(), d = despesa(), em = T();
  const pc = await new Aparelho(b, { config: { ajusteSaldo: 5000, metaInvestimento: 300, atualizadoEm: em }, despesas: [d], salvoEm: em }).sinc();
  return { b, pc }; };

await teste('sair e entrar com a marca antiga no localStorage', async () => {
  const { b, pc } = await comSaldo(); await pc.sair().sinc(3);
  igual(pc.saldo, 5000, 'no aparelho'); igual(pc.D.config.metaInvestimento, 300, 'meta');
  igual((await new Aparelho(b).sinc()).saldo, 5000, 'num aparelho novo');
});
await teste('sair, lançar algo, reabrir, trocar o mês e entrar', async () => {
  const { b, pc } = await comSaldo(); pc.sair(); pc.D.despesas.push(despesa('d-fora'));
  pc.D = normalizar(pc.D); pc.D.config.mesSelecionado = 'Janeiro'; pc.D.config.atualizadoEm = T();
  await pc.sinc(3); igual(pc.saldo, 5000, 'no aparelho');
  igual((await new Aparelho(b).sinc()).saldo, 5000, 'num aparelho novo');
});
await teste('versão antiga do app zera a config na conta: o saldo fica', async () => {
  const { b, pc } = await comSaldo(); const em = T();
  b.linhas.set('estado:config', { tipo: 'estado', id: 'config', atualizado_em: em, removido: 0,
    conteudo: JSON.stringify({ ajusteSaldo: 0, atualizadoEm: em }) });
  await pc.sinc(2); igual(pc.saldo, 5000, 'no aparelho');
  igual((await new Aparelho(b).sinc()).saldo, 5000, 'num aparelho novo');
});
await teste('acertar o saldo num aparelho chega no outro', async () => {
  const { b, pc } = await comSaldo(); const cel = await new Aparelho(b).sinc();
  await pc.reajustar(5300.25).sinc(); await cel.sinc(); igual(cel.saldo, 5300.25, 'no celular');
});
await teste('zerar de propósito vale nos dois', async () => {
  const { b, pc } = await comSaldo(); const cel = await new Aparelho(b).sinc();
  await pc.reajustar(0).sinc(); await cel.sinc(2); await pc.sinc();
  igual(cel.saldo, 0, 'no celular'); igual(pc.saldo, 0, 'no pc');
});
await teste('em repouso não fica subindo nada', async () => {
  const { b, pc } = await comSaldo(); await pc.sinc(2);
  const antes = b.linhas.get('estado:saldo')?.atualizado_em; await pc.sinc(2);
  igual(b.linhas.get('estado:saldo')?.atualizado_em, antes, 'carimbo do saldo');
});
console.log(`${passou} passaram, ${falhou} falharam`);
process.exit(falhou ? 1 : 0);
