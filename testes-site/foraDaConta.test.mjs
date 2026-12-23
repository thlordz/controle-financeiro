// Perdoado não é dinheiro a receber, e "fora do saldo" não conta em nada.
// Rode com:  node testes/foraDaConta.test.mjs
import { calcularPainel } from '../site/js/calculos.js';
import { copiarFixasDespesas, mudouNaSerie, editarSerie } from '../site/js/dominio.js';
let passou = 0, falhou = 0;
const teste = (n, fn) => { try { fn(); passou++; console.log('  ok   ' + n); } catch (e) { falhou++; console.log('  FALHOU ' + n + '\n         ' + e.message); } };
const igual = (a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`esperado: ${JSON.stringify(b)} obtido: ${JSON.stringify(a)}`); };
const base = () => ({ config: { ajusteSaldo: 1000 }, receitas: [], despesas: [], devedores: [] });
const dev = (o) => ({ id: 'v', nome: 'Mãe', valor: 700, pgtoPrevisto: '2026-12-31', pagouEm: '', ...o });
const desp = (o) => ({ id: 'd', descricao: 'Devolver', valor: 700, data: '2026-12-31', status: 'Pendente', categoria: 'Investimentos', formaPgto: 'Pix', fixa: 'Não', ...o });
const jan = { pendentesDesde: '2026-12-01' };
teste('perdoado não entra no quanto vai sobrar do mês', () => {
  const p = calcularPainel({ ...base(), devedores: [dev({ pagouEm: '-' })] }, 2026, 12);
  igual([p.possoGastar, p.devedoresPendentes, p.receitasDoMes, p.saldoConta], [1000, 0, 0, 1000]);
});
teste('perdoado de mês antes também não', () => {
  const p = calcularPainel({ ...base(), devedores: [dev({ pagouEm: '-' })] }, 2027, 1, jan);
  igual([p.possoGastar, p.pendenteAntes.devedores], [1000, 0]);
});
teste('pendente comum continua contando', () => igual(calcularPainel({ ...base(), devedores: [dev()] }, 2026, 12).possoGastar, 1700));
teste('empréstimo do cofrinho: sem marcar, a conta sem devedores fica 700 menor', () => {
  igual(calcularPainel({ ...base(), devedores: [dev()], despesas: [desp()] }, 2027, 1, jan).possoGastarSemDevedores, 300);
});
teste('marcado fora nos dois lados: nada muda, pagando ou não', () => {
  const f = { foraDaConta: 'Sim' };
  for (const [a, b] of [[{}, {}], [{ pagouEm: '2026-12-20' }, {}], [{ pagouEm: '2026-12-20' }, { status: 'Pago' }]]) {
    const d = { ...base(), devedores: [dev({ ...f, ...a })], despesas: [desp({ ...f, ...b })] };
    for (const p of [calcularPainel(d, 2026, 12), calcularPainel(d, 2027, 1, jan)]) igual([p.saldoConta, p.possoGastar, p.possoGastarSemDevedores], [1000, 1000, 1000]);
  }
});
teste('fora do saldo não entra na fatura', () => {
  const p = calcularPainel({ ...base(), despesas: [desp({ foraDaConta: 'Sim', formaPgto: 'Cartão de Crédito' })] }, 2026, 12);
  igual([p.faturaAtual, p.faturaTotalPrevista], [0, 0]);
});
teste('fixo leva a marca para os próximos meses', () => {
  const d = { ...base(), despesas: [desp({ fixa: 'Sim', foraDaConta: 'Sim' })] };
  copiarFixasDespesas(d, 2027, 1); igual(d.despesas[1].foraDaConta, 'Sim');
  editarSerie(d, 'despesas', d.despesas[0], { foraDaConta: '' }, 'proximos'); igual(d.despesas[1].foraDaConta, '');
});
teste('fixo antigo, sem o campo, não pergunta à toa', () => { const x = desp({ fixa: 'Sim' }); igual(mudouNaSerie('despesas', x, { ...x, foraDaConta: '' }), false); });
console.log(`\n${passou} passaram, ${falhou} falharam`); process.exit(falhou ? 1 : 0);
