// Repor o que saiu do cofrinho. Rode com:  node testes/repor.test.mjs
import { praRepor, sugestaoDeRepor, nomeDaRetirada, copiarFixasReceitas } from '../site/js/dominio.js';
let passou = 0, falhou = 0;
const teste = (n, fn) => { try { fn(); passou++; } catch (e) { falhou++; console.log('  FALHOU ' + n + '\n         ' + e.message); } };
const igual = (a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`esperado: ${JSON.stringify(b)} obtido: ${JSON.stringify(a)}`); };
const ret = (id, data, valor, o = {}) => ({ id, data, valor, descricao: id, categoria: 'Investimento', status: 'Recebido', fixa: 'Não', repor: 'Sim', ...o });
const ap = (id, valor, repoe, o = {}) => ({ id, data: '2026-12-20', valor, categoria: 'Investimentos', status: 'Pago', repoe, ...o });
const cinco = () => [ret('ml', '2026-11-29', 91.2), ret('sal', '2026-12-09', 12), ret('st1', '2026-12-09', 19.98), ret('lan', '2026-12-14', 19.9), ret('st2', '2026-12-14', 49.8)];
const p = (receitas, despesas = []) => praRepor({ receitas, despesas });
teste('os cinco somam 192,88', () => igual([p(cinco()).falta, p(cinco()).abertos.length], [192.88, 5]));
teste('só entra quem disse que vai repor', () => igual(p([ret('a', '2026-12-01', 10, { repor: 'Não' }), ret('b', '2026-12-01', 10, { repor: undefined })]).abertos, []));
teste('aporte comum, como o presente, não abate nada', () => igual(p(cinco(), [ap('x', 668.9, undefined)]).falta, 192.88));
teste('repor uma parte', () => { const r = p(cinco(), [ap('x', 5, ['lan'])]); igual([r.falta, r.reposto, r.abertos.find((i) => i.id === 'lan').falta], [187.88, 5, 14.9]); });
teste('repor um tira ele da lista', () => igual(p(cinco(), [ap('x', 19.9, ['lan'])]).abertos.map((i) => i.id), ['ml', 'sal', 'st1', 'st2']));
teste('repor tudo zera', () => igual([p(cinco(), [ap('x', 192.88, ['ml', 'sal', 'st1', 'lan', 'st2'])]).falta], [0]));
teste('repor tudo com menos cobre os mais antigos', () => igual(p(cinco(), [ap('x', 100, ['ml', 'sal', 'st1', 'lan', 'st2'])]).abertos.map((i) => [i.id, i.falta]), [['sal', 3.2], ['st1', 19.98], ['lan', 19.9], ['st2', 49.8]]));
teste('guardar a mais não vaza para outra', () => igual(p(cinco(), [ap('x', 500, ['lan'])]).falta, 172.98));
teste('aporte pendente ainda não conta', () => igual(p(cinco(), [ap('x', 19.9, ['lan'], { status: 'Pendente' })]).falta, 192.88));
teste('retirada apagada não quebra', () => igual(p([ret('a', '2026-12-01', 10)], [ap('x', 5, ['sumiu', 'a'])]).falta, 5));
teste('sugere a maior que cabe em um quinto da folga', () => {
  const d = { receitas: cinco(), despesas: [] };
  igual([sugestaoDeRepor(d, { folga: 426.25, saldo: 295 })?.id, sugestaoDeRepor(d, { folga: 50, saldo: 295 }), sugestaoDeRepor(d, { folga: -10, saldo: 295 }), sugestaoDeRepor(d, { folga: 900, saldo: 15 })?.id], ['st2', null, null, 'sal']);
});
teste('parcial e depois tudo, no mesmo dia, zera em qualquer ordem da lista', () => {
  const parcial = ap('b', 5, ['lan'], { repoeEm: 1 }), tudo = ap('a', 187.88, ['ml', 'sal', 'st1', 'lan', 'st2'], { repoeEm: 2 });
  igual([p(cinco(), [parcial, tudo]).falta, p(cinco(), [tudo, parcial]).falta], [0, 0]);
});
teste('tudo pela metade, nova retirada, e o resto', () => {
  const l = [...cinco(), ret('novo', '2026-12-21', 30)];
  igual(p(l, [ap('z', 122.88, ['st2', 'novo'].concat(['lan']), { repoeEm: 2 }), ap('a', 100, ['ml', 'sal', 'st1', 'lan', 'st2'], { repoeEm: 1 })]).abertos.map((i) => [i.id, i.falta]), [['sal', 3.2], ['st1', 19.98]]);
});
teste('nomes curtos', () => igual(['Cofrinho: Dinheiro da Steam', 'Cofrinho: Dinheiro do lanche', 'Mercado Livre', 'Cofrinho ', ''].map(nomeDaRetirada), ['Steam', 'Lanche', 'Mercado Livre', 'Retirada', 'Retirada']));
teste('cópia de fixo não herda a marca', () => { const d = { receitas: [ret('a', '2026-12-01', 10, { fixa: 'Sim' })], despesas: [] }; copiarFixasReceitas(d, 2027, 1); igual(d.receitas[1].repor, undefined); });
console.log(`\n${passou} passaram, ${falhou} falharam`); process.exit(falhou ? 1 : 0);
