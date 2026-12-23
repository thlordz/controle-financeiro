// Testes dos fixos como série de agenda: aparecem nos meses seguintes,
// editar e apagar "só este" ou "este e os próximos".
// Rode com:  node testes/fixosSerie.test.mjs
import {
  copiarFixasDespesas, copiarFixasReceitas, copiarRecorrentesDevedores,
  fixasDespesasACopiar, editarSerie, apagarDaSerie, seguintesDe, origemDe,
  garantirSeguinte, mudouNaSerie, pararSerieAqui,
} from '../site/js/dominio.js';
import { juntar } from '../site/js/juntar.js';

let passou = 0, falhou = 0;
const teste = (nome, fn) => {
  try { fn(); passou++; console.log('  ok   ' + nome); }
  catch (e) { falhou++; console.log('  FALHOU ' + nome + '\n         ' + e.message); }
};
const igual = (a, b, oque) => {
  const x = JSON.stringify(a), y = JSON.stringify(b);
  if (x !== y) throw new Error(`${oque}\n         esperado: ${y}\n         obtido:   ${x}`);
};
const dados = (x = {}) => ({ receitas: [], despesas: [], devedores: [], investimento: [], removidos: [], config: {}, ...x });
const desp = (id, data, valor, descricao, fixa = 'Sim', status = 'Pago') => ({ id, data, valor, descricao, fixa, status, categoria: 'Moradia', formaPgto: 'Pix' });
const rec = (id, data, valor, descricao, fixa = 'Sim') => ({ id, data, valor, descricao, fixa, status: 'Recebido', categoria: 'Renda fixa', origem: 'Empresa' });
const dev = (id, data, valor, nome) => ({ id, pgtoPrevisto: data, valor, nome, recorrente: 'Sim', tipo: 'Streaming', pagouEm: '' });
const doMes = (lista, mes) => lista.filter((x) => (x.data || x.pgtoPrevisto).startsWith(mes));
const MESES = ['2027-01', '2027-02', '2027-03', '2027-04', '2027-05', '2027-06'];

/** O que a tela faz ao abrir um mês: traz do mês de hoje até ele. */
function abrirAte(d, ateMes) {
  for (const ym of ['2026-12', ...MESES]) {
    const [a, m] = ym.split('-').map(Number);
    if (ym !== '2026-12') { copiarFixasReceitas(d, a, m); copiarFixasDespesas(d, a, m); copiarRecorrentesDevedores(d, a, m); }
    if (ym === ateMes) break;
  }
}
/** Tira da lista, como a tela faz com o bilhete. */
function remover(d, tipo, ids) { d[tipo] = d[tipo].filter((x) => !ids.includes(x.id)); }
const valoresPorMes = (d, tipo = 'despesas', nome = 'Aluguel') =>
  ['2026-12', ...MESES].map((ym) => doMes(d[tipo], ym).filter((x) => (x.descricao || x.nome) === nome).map((x) => x.valor));

console.log('\naparecer nos meses seguintes');
teste('marcou fixo em dez: abrir mar traz jan, fev e mar', () => {
  const d = dados({ despesas: [desp('d1', '2026-12-05', 1000, 'Aluguel')] });
  abrirAte(d, '2027-03');
  igual(valoresPorMes(d).slice(0, 5), [[1000], [1000], [1000], [1000], []], 'um por mês até março');
});
teste('abrir o mesmo mês de novo não duplica', () => {
  const d = dados({ despesas: [desp('d1', '2026-12-05', 1000, 'Aluguel')] });
  abrirAte(d, '2027-03'); abrirAte(d, '2027-03'); abrirAte(d, '2027-02');
  igual(valoresPorMes(d).slice(0, 4).map((x) => x.length), [1, 1, 1, 1], 'um por mês');
});
teste('não fixo não se repete', () => {
  const d = dados({ despesas: [desp('d1', '2026-12-05', 30, 'Pizza', 'Não')] });
  abrirAte(d, '2027-03');
  igual(d.despesas.length, 1, 'só a original');
});
teste('a série é encadeada: seguintesDe acha jan, fev, mar em ordem', () => {
  const d = dados({ despesas: [desp('d1', '2026-12-05', 1000, 'Aluguel')] });
  abrirAte(d, '2027-03');
  igual(seguintesDe(d, 'despesas', d.despesas[0]).map((x) => x.data), ['2027-01-05', '2027-02-05', '2027-03-05'], 'ordem');
});
teste('dia 31 vira o último dia de fevereiro e volta a 31 em março', () => {
  const d = dados({ despesas: [desp('d1', '2026-12-31', 50, 'Conta')] });
  abrirAte(d, '2027-03');
  igual(d.despesas.map((x) => x.data), ['2026-12-31', '2027-01-31', '2027-02-28', '2027-03-31'], 'março volta ao 31');
});

console.log('\neditar');
teste('só este: muda março, abril e maio continuam com o valor antigo', () => {
  const d = dados({ despesas: [desp('d1', '2026-12-05', 1000, 'Aluguel')] });
  abrirAte(d, '2027-03');
  const mar = doMes(d.despesas, '2027-03')[0];
  editarSerie(d, 'despesas', mar, { valor: 1200 }, 'so');
  abrirAte(d, '2027-05');
  igual(valoresPorMes(d).slice(0, 6), [[1000], [1000], [1000], [1200], [1000], [1000]], 'só março mudou');
});
teste('só este no último mês trazido: o seguinte nasce com o valor antigo', () => {
  const d = dados({ despesas: [desp('d1', '2026-12-05', 1000, 'Aluguel')] });
  editarSerie(d, 'despesas', d.despesas[0], { valor: 900 }, 'so');
  igual(doMes(d.despesas, '2027-01').map((x) => x.valor), [1000], 'janeiro com o antigo');
  abrirAte(d, '2027-02');
  igual(valoresPorMes(d).slice(0, 3), [[900], [1000], [1000]], 'dezembro 900, o resto 1000');
});
teste('este e os próximos: muda março em diante, já trazidos e os que vierem', () => {
  const d = dados({ despesas: [desp('d1', '2026-12-05', 1000, 'Aluguel')] });
  abrirAte(d, '2027-04');
  editarSerie(d, 'despesas', doMes(d.despesas, '2027-02')[0], { valor: 1100, categoria: 'Casa' }, 'proximos');
  abrirAte(d, '2027-06');
  igual(valoresPorMes(d), [[1000], [1000], [1100], [1100], [1100], [1100], [1100]], 'de fevereiro em diante');
  igual(doMes(d.despesas, '2027-06')[0].categoria, 'Casa', 'categoria foi junto');
});
teste('este e os próximos: mudar o dia leva o dia para os seguintes', () => {
  const d = dados({ despesas: [desp('d1', '2026-12-05', 1000, 'Aluguel')] });
  abrirAte(d, '2027-03');
  editarSerie(d, 'despesas', doMes(d.despesas, '2027-01')[0], { data: '2027-01-10' }, 'proximos');
  igual(d.despesas.map((x) => x.data), ['2026-12-05', '2027-01-10', '2027-02-10', '2027-03-10'], 'dia 10 daqui pra frente');
});
teste('este e os próximos: o status de cada mês não muda', () => {
  const d = dados({ despesas: [desp('d1', '2026-12-05', 1000, 'Aluguel')] });
  abrirAte(d, '2027-02');
  doMes(d.despesas, '2027-02')[0].status = 'Pago';
  editarSerie(d, 'despesas', doMes(d.despesas, '2027-01')[0], { valor: 1300 }, 'proximos');
  igual(doMes(d.despesas, '2027-02')[0].status, 'Pago', 'fevereiro continua pago');
});
teste('renomear este e os próximos: a série continua (não reaparece com o nome velho)', () => {
  const d = dados({ despesas: [desp('d1', '2026-12-05', 1000, 'Aluguel')] });
  abrirAte(d, '2027-02');
  editarSerie(d, 'despesas', doMes(d.despesas, '2027-01')[0], { descricao: 'Aluguel novo' }, 'proximos');
  abrirAte(d, '2027-04');
  igual(['2027-01', '2027-02', '2027-03', '2027-04'].map((m) => doMes(d.despesas, m).map((x) => x.descricao)),
    [['Aluguel novo'], ['Aluguel novo'], ['Aluguel novo'], ['Aluguel novo']], 'um por mês, nome novo');
});
teste('mudouNaSerie: status e anotação não contam, valor e dia contam', () => {
  const x = desp('d1', '2026-12-05', 1000, 'Aluguel');
  igual([mudouNaSerie('despesas', x, { ...x, status: 'Pendente', observacao: 'oi' }),
         mudouNaSerie('despesas', x, { ...x, valor: 2 }),
         mudouNaSerie('despesas', x, { ...x, data: '2026-12-09' })], [false, true, true], 'só o que é da série');
});

console.log('\napagar');
teste('só este: março some, abril em diante continua', () => {
  const d = dados({ despesas: [desp('d1', '2026-12-05', 1000, 'Aluguel')] });
  abrirAte(d, '2027-03');
  const r = apagarDaSerie(d, 'despesas', doMes(d.despesas, '2027-03')[0], 'so');
  remover(d, 'despesas', r.remover);
  abrirAte(d, '2027-06');
  igual(valoresPorMes(d).map((x) => x.length), [1, 1, 1, 0, 1, 1, 1], 'buraco só em março');
});
teste('só este: reabrir o mês apagado não traz de volta', () => {
  const d = dados({ despesas: [desp('d1', '2026-12-05', 1000, 'Aluguel')] });
  abrirAte(d, '2027-03');
  remover(d, 'despesas', apagarDaSerie(d, 'despesas', doMes(d.despesas, '2027-03')[0], 'so').remover);
  abrirAte(d, '2027-03'); abrirAte(d, '2027-05');
  igual(doMes(d.despesas, '2027-03').length, 0, 'março continua vazio');
  igual(fixasDespesasACopiar(d, 2027, 3).length, 0, 'nada a trazer em março');
});
teste('só este no último trazido: a série continua no mês seguinte', () => {
  const d = dados({ despesas: [desp('d1', '2026-12-05', 1000, 'Aluguel')] });
  abrirAte(d, '2027-02');
  remover(d, 'despesas', apagarDaSerie(d, 'despesas', doMes(d.despesas, '2027-02')[0], 'so').remover);
  abrirAte(d, '2027-05');
  igual(valoresPorMes(d).slice(0, 6).map((x) => x.length), [1, 1, 0, 1, 1, 1], 'só fevereiro vazio');
});
teste('só este no primeiro (o original): os seguintes continuam', () => {
  const d = dados({ despesas: [desp('d1', '2026-12-05', 1000, 'Aluguel')] });
  remover(d, 'despesas', apagarDaSerie(d, 'despesas', d.despesas[0], 'so').remover);
  abrirAte(d, '2027-03');
  igual(valoresPorMes(d).slice(0, 4).map((x) => x.length), [0, 1, 1, 1], 'dezembro vazio, resto ok');
});
teste('só este em dois meses seguidos: a corrente pula os dois', () => {
  const d = dados({ despesas: [desp('d1', '2026-12-05', 1000, 'Aluguel')] });
  abrirAte(d, '2027-04');
  remover(d, 'despesas', apagarDaSerie(d, 'despesas', doMes(d.despesas, '2027-02')[0], 'so').remover);
  remover(d, 'despesas', apagarDaSerie(d, 'despesas', doMes(d.despesas, '2027-03')[0], 'so').remover);
  abrirAte(d, '2027-06');
  igual(valoresPorMes(d).map((x) => x.length), [1, 1, 0, 0, 1, 1, 1], 'fev e mar vazios');
});
teste('este e os próximos: março em diante some e não volta', () => {
  const d = dados({ despesas: [desp('d1', '2026-12-05', 1000, 'Aluguel')] });
  abrirAte(d, '2027-05');
  const r = apagarDaSerie(d, 'despesas', doMes(d.despesas, '2027-03')[0], 'proximos');
  remover(d, 'despesas', r.remover);
  abrirAte(d, '2027-06');
  igual(valoresPorMes(d).map((x) => x.length), [1, 1, 1, 0, 0, 0, 0], 'até fevereiro');
});
teste('este e os próximos no original: some tudo', () => {
  const d = dados({ despesas: [desp('d1', '2026-12-05', 1000, 'Aluguel')] });
  abrirAte(d, '2027-03');
  remover(d, 'despesas', apagarDaSerie(d, 'despesas', d.despesas[0], 'proximos').remover);
  abrirAte(d, '2027-06');
  igual(d.despesas.length, 0, 'nada');
});
teste('desmarcar "todo mês" em fevereiro: tira os seguintes', () => {
  const d = dados({ despesas: [desp('d1', '2026-12-05', 1000, 'Aluguel')] });
  abrirAte(d, '2027-04');
  const fev = doMes(d.despesas, '2027-02')[0];
  remover(d, 'despesas', pararSerieAqui(d, 'despesas', fev));
  fev.fixa = 'Não';
  abrirAte(d, '2027-06');
  igual(valoresPorMes(d).map((x) => x.length), [1, 1, 1, 0, 0, 0, 0], 'fevereiro fica, o resto sai');
});

console.log('\nreceitas e devedores');
teste('receita: só este muda um mês, próximos muda o resto', () => {
  const d = dados({ receitas: [rec('r1', '2026-12-05', 2000, 'Salário')] });
  abrirAte(d, '2027-04');
  editarSerie(d, 'receitas', doMes(d.receitas, '2027-01')[0], { valor: 2500 }, 'so');
  editarSerie(d, 'receitas', doMes(d.receitas, '2027-03')[0], { valor: 2200 }, 'proximos');
  abrirAte(d, '2027-05');
  igual(valoresPorMes(d, 'receitas', 'Salário').slice(0, 6), [[2000], [2500], [2000], [2200], [2200], [2200]], 'valores');
});
teste('devedor recorrente: aparece, edita só este e apaga os próximos', () => {
  const d = dados({ devedores: [dev('v1', '2026-12-28', 17, 'Laysa')] });
  abrirAte(d, '2027-03');
  igual(valoresPorMes(d, 'devedores', 'Laysa').slice(0, 4), [[17], [17], [17], [17]], 'aparece todo mês');
  editarSerie(d, 'devedores', doMes(d.devedores, '2027-01')[0], { valor: 20 }, 'so');
  remover(d, 'devedores', apagarDaSerie(d, 'devedores', doMes(d.devedores, '2027-03')[0], 'proximos').remover);
  abrirAte(d, '2027-05');
  igual(valoresPorMes(d, 'devedores', 'Laysa').slice(0, 6), [[17], [20], [17], [], [], []], 'até fevereiro');
});
teste('devedor que não pagou: o mês seguinte vem com o valor normal (sem somar)', () => {
  const d = dados({ devedores: [dev('v1', '2026-12-28', 17, 'Laysa')] });
  abrirAte(d, '2027-02');
  igual(d.devedores.map((x) => x.valor), [17, 17, 17], 'sempre 17');
});
teste('a cópia não leva comprovante nem marcas da série', () => {
  const d = dados({ despesas: [{ ...desp('d1', '2026-12-05', 1000, 'Aluguel'), anexo: { id: 'x' }, pulou: ['2026-10'] }],
                    receitas: [{ ...rec('r1', '2026-12-05', 2000, 'Salário'), anexo: { id: 'y' }, parouEm: '2028-01' }] });
  abrirAte(d, '2027-01');
  const nd = doMes(d.despesas, '2027-01')[0], nr = doMes(d.receitas, '2027-01')[0];
  igual([nd.anexo, nd.pulou, nr.anexo, nr.parouEm], [undefined, undefined, undefined, undefined], 'limpas');
});
teste('origemDe e garantirSeguinte não duplicam quando o seguinte já existe', () => {
  const d = dados({ despesas: [desp('d1', '2026-12-05', 1000, 'Aluguel')] });
  abrirAte(d, '2027-01');
  const jan = doMes(d.despesas, '2027-01')[0];
  igual(origemDe(d, 'despesas', jan).id, 'd1', 'origem');
  garantirSeguinte(d, 'despesas', d.despesas[0]); garantirSeguinte(d, 'despesas', d.despesas[0]);
  igual(doMes(d.despesas, '2027-01').length, 1, 'janeiro um só');
});

console.log('\ndois aparelhos');
teste('celular e computador trazem o mesmo mês: depois de sincronizar fica um só', () => {
  const base = dados({ despesas: [desp('d1', '2026-12-05', 1000, 'Aluguel')] });
  const cel = structuredClone(base), pc = structuredClone(base);
  abrirAte(cel, '2027-02'); abrirAte(pc, '2027-03');
  const junto = juntar(cel, pc).dados || juntar(cel, pc);
  igual(['2027-01', '2027-02', '2027-03'].map((m) => doMes(junto.despesas, m).length), [1, 1, 1], 'um por mês');
});
teste('a cópia apagada não renasce com o mesmo id', () => {
  const d = dados({ despesas: [desp('d1', '2026-12-05', 1000, 'Aluguel')] });
  abrirAte(d, '2027-01');
  const jan = doMes(d.despesas, '2027-01')[0];
  igual(jan.id, 'd1~2027-01', 'id da série');
  d.removidos.push({ tipo: 'despesas', id: jan.id, em: new Date().toISOString() });
  remover(d, 'despesas', [jan.id]);
  abrirAte(d, '2027-01');
  const nova = doMes(d.despesas, '2027-01')[0];
  igual(nova && nova.id !== 'd1~2027-01', true, 'veio com outro id');
});

console.log(`\n${passou} passaram, ${falhou} falharam`);
process.exit(falhou ? 1 : 0);
