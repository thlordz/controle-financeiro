// "Seus gastos": o retrato de um período.
import { retratoDoPeriodo, datasDoPeriodo, mesesDoPeriodo, periodoAnterior } from '../site/js/retrato.js';
import { calcularPainel } from '../site/js/calculos.js';
let ok = 0, ruim = 0;
const ver = (n, a, b) => { if (JSON.stringify(a) === JSON.stringify(b)) { ok++; console.log('  ok   ' + n); } else { ruim++; console.log(`  FALHOU ${n}: esperado ${JSON.stringify(b)}, veio ${JSON.stringify(a)}`); } };
const des = (id, data, valor, categoria, x = {}) => ({ id, data, valor, descricao: id, categoria, status: 'Pago', fixa: 'Não', formaPgto: 'Pix', ...x });
const rec = (id, data, valor, x = {}) => ({ id, data, valor, descricao: id, categoria: 'Renda fixa', status: 'Recebido', ...x });
const base = (x = {}) => ({ config: { ajusteSaldo: 0 }, receitas: x.receitas || [], despesas: x.despesas || [], devedores: x.devedores || [], investimento: [] });

// --- períodos prontos
ver('este ano', datasDoPeriodo('ano', '2026-12-22'), { de: '2026-01-01', ate: '2026-12-31' });
ver('ano passado', datasDoPeriodo('passado', '2026-12-22'), { de: '2025-01-01', ate: '2025-12-31' });
ver('6 meses conta o de hoje', datasDoPeriodo('6m', '2026-12-22'), { de: '2026-07-01', ate: '2026-12-31' });
ver('6 meses virando o ano', datasDoPeriodo('6m', '2026-03-10'), { de: '2025-10-01', ate: '2026-03-31' });
ver('12 meses', datasDoPeriodo('12m', '2026-12-22'), { de: '2026-01-01', ate: '2026-12-31' });
ver('12 meses em fevereiro', datasDoPeriodo('12m', '2026-02-05'), { de: '2025-03-01', ate: '2026-02-28' });
ver('meses de nov a fev', mesesDoPeriodo('2025-11-15', '2026-02-03').map((k) => `${k.ano}-${k.mes}`), ['2025-11', '2025-12', '2026-1', '2026-2']);
ver('um mês só', mesesDoPeriodo('2026-08-01', '2026-08-31').length, 1);
ver('ano todo tem 12 meses', mesesDoPeriodo('2026-01-01', '2026-12-31').length, 12);
ver('período anterior de um ano', periodoAnterior('2026-01-01', '2026-12-31'), { de: '2025-01-01', ate: '2025-12-31' });
ver('período anterior de 10 dias', periodoAnterior('2026-08-11', '2026-08-20'), { de: '2026-08-01', ate: '2026-08-10' });

// --- um ano com de tudo
const D = base({
  receitas: [rec('sal8', '2026-08-05', 1800), rec('sal9', '2026-09-05', 1800), rec('sal12', '2026-12-30', 845.57, { status: 'Pendente' }),
    rec('tirei', '2026-09-20', 100, { categoria: 'Investimento' }), rec('fora', '2026-09-21', 999, { foraDaConta: 'Sim' })],
  despesas: [des('aluguel8', '2026-08-02', 900, 'Moradia', { fixa: 'Sim' }), des('cinema', '2026-08-10', 77.7, 'Lazer'),
    des('lanche', '2026-08-15', 30, 'Alimentação'), des('mercado', '2026-08-16', 400, 'Alimentação', { fixa: 'Sim' }),
    des('aluguel9', '2026-09-02', 900, 'Moradia', { fixa: 'Sim' }), des('tv', '2026-09-14', 2000, 'Casa'),
    des('guardei', '2026-08-20', 300, 'Investimentos'), des('voltou', '2026-09-10', 500, 'Lazer', { status: 'Estornado' }),
    des('emprestei', '2026-09-11', 200, 'Empréstimo'), des('spotify', '2026-12-10', 40.9, 'Lazer', { fixa: 'Sim', status: 'Pendente' }),
    des('antes', '2025-12-10', 100, 'Lazer')],
  devedores: [{ id: 'v1', valor: 50, pgtoPrevisto: '2026-09-25', tipo: 'Venda', pago: 'Sim', dataPgto: '2026-09-25' }],
});
const r = retratoDoPeriodo(D, '2026-01-01', '2026-12-31');
ver('não está vazio', r.vazio, false);
ver('entrou: salários (com o pendente) e devedor; tirar do cofrinho e fora da conta não', r.entrou, 1800 + 1800 + 845.57 + 50);
ver('gastou: sem cofrinho, sem estorno, sem empréstimo', Math.round(r.gastou * 100) / 100, 4348.6);
ver('guardou: guardou 300 e tirou 100', r.guardou, 200);
ver('sobrou = entrou - gastou', Math.round(r.sobrou * 100) / 100, Math.round((r.entrou - r.gastou) * 100) / 100);
ver('diversão: cinema e lanche (spotify fixo e mercado fixo não)', Math.round(r.diversao * 100) / 100, 107.7);
ver('lançamentos de gasto', r.lancamentos, 7);
ver('12 meses na lista', r.meses.length, 12);
ver('3 meses com movimento', r.mesesComMovimento, 3);
ver('média por mês', r.mediaPorMes, Math.round(r.gastou / 3 * 100) / 100);
ver('categoria que mais gastou', r.categorias[0].nome, 'Casa');
ver('categorias em ordem', r.categorias.map((c) => c.nome), ['Casa', 'Moradia', 'Alimentação', 'Lazer']);
ver('as partes somam 100%', Math.round(r.categorias.reduce((s, c) => s + c.parte, 0) * 1000) / 1000, 1);
ver('maiores de Alimentação', r.categorias[2].maiores.map((x) => x.descricao), ['mercado', 'lanche']);
ver('maior gasto', [r.maiorGasto.descricao, r.maiorGasto.valor], ['tv', 2000]);
ver('mês mais caro', [r.mesMaisCaro.ano, r.mesMaisCaro.mes], [2026, 9]);
ver('mês mais tranquilo', [r.mesMaisBarato.mes, r.mesMaisBarato.gastou], [12, 40.9]);
ver('dia da semana que mais gasta (14/09/2026 é segunda)', r.diaDaSemana, 1);
ver('comparação com 2025: 1 mês, média de 100', [r.anterior.gastou, r.anterior.meses, r.anterior.mediaPorMes], [100, 1, 100]);
ver('comparação é por mês', r.anterior.diferencaPorMes, (Math.round(r.gastou * 100 / 3) - 10000) / 100);
ver('6 meses antes de jul-dez é jan-jun', periodoAnterior('2026-07-01', '2026-12-31'), { de: '2026-01-01', ate: '2026-06-30' });
ver('março inteiro: antes é fevereiro inteiro', periodoAnterior('2026-03-01', '2026-03-31'), { de: '2026-02-01', ate: '2026-02-28' });
ver('12 meses virando o ano', periodoAnterior('2025-03-01', '2026-02-28'), { de: '2024-03-01', ate: '2025-02-28' });
ver('janeiro: antes é dezembro do ano anterior', periodoAnterior('2026-01-01', '2026-01-31'), { de: '2025-12-01', ate: '2025-12-31' });
ver('mês de antes só com receita conta como mês', retratoDoPeriodo(base({ receitas: [rec('a', '2026-02-05', 10)], despesas: [des('y', '2026-03-07', 30, 'Lazer')] }), '2026-03-01', '2026-03-31').anterior.mediaPorMes, 0);
ver('mês anterior com 1 mês', retratoDoPeriodo(base({ despesas: [des('x', '2026-02-07', 40, 'Lazer'), des('y', '2026-03-07', 30, 'Lazer')] }), '2026-03-01', '2026-03-31').anterior.diferencaPorMes, -10);

// --- bate com o cartão do mês do Início
for (const m of [8, 9, 12]) {
  const p = calcularPainel(D, 2026, m).mesReal;
  const k = r.meses[m - 1];
  ver(`mês ${m}: entrou igual ao Início`, Math.round(k.entrou * 100), Math.round(p.receitas * 100));
  ver(`mês ${m}: gastou igual ao Início`, Math.round(k.gastou * 100), Math.round(p.despesas * 100));
}

// --- datas soltas
const s = retratoDoPeriodo(D, '2026-08-10', '2026-08-15');
ver('datas soltas: só o que está dentro', [s.gastou, s.entrou], [107.7, 0]);
ver('datas soltas: um mês na lista', s.meses.length, 1);
ver('datas trocadas são desviradas', retratoDoPeriodo(D, '2026-08-15', '2026-08-10').gastou, 107.7);
ver('um mês só não tem mês mais caro', s.mesMaisCaro, null);
ver('período vazio', retratoDoPeriodo(D, '2024-01-01', '2024-12-31').vazio, true);
ver('sem datas é vazio', retratoDoPeriodo(D, '', '').vazio, true);
ver('sem período anterior com dados', retratoDoPeriodo(D, '2025-12-01', '2025-12-31').anterior, null);
ver('só cofrinho já conta como movimento', retratoDoPeriodo(base({ despesas: [des('g', '2026-05-02', 50, 'Investimentos')] }), '2026-05-01', '2026-05-31').vazio, false);
ver('lista vazia não quebra', retratoDoPeriodo({}, '2026-01-01', '2026-12-31').vazio, true);

console.log(`\n${ok} passaram, ${ruim} falharam`);
process.exit(ruim ? 1 : 0);
