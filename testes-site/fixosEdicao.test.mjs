// Testes dos fixos: trazer, editar, apagar, repetir, e a previsão.
// Rode com:  node testes/fixosEdicao.test.mjs
import {
  copiarFixasDespesas, copiarFixasReceitas, copiarRecorrentesDevedores,
  fixasDespesasACopiar, fixasReceitasACopiar, recorrentesACopiar, pararDeRepetir,
} from '../site/js/dominio.js';
import { calcularPainel } from '../site/js/calculos.js';
import { juntar as juntarDados } from '../site/js/juntar.js';

let passou = 0, falhou = 0;
const teste = (nome, fn) => {
  try { fn(); passou++; console.log('  ok   ' + nome); }
  catch (e) { falhou++; console.log('  FALHOU ' + nome + '\n         ' + e.message); }
};
const igual = (a, b, oque) => {
  const x = JSON.stringify(a), y = JSON.stringify(b);
  if (x !== y) throw new Error(`${oque}\n         esperado: ${y}\n         obtido:   ${x}`);
};
const perto = (a, b, oque) => { if (Math.abs(a - b) > 0.001) throw new Error(`${oque}: esperado ${b}, obtido ${a}`); };
const dados = (x = {}) => ({ receitas: [], despesas: [], devedores: [], investimento: [], removidos: [], config: {}, ...x });
const desp = (id, data, valor, descricao, fixa = 'Sim', status = 'Pago') => ({ id, data, valor, descricao, fixa, status, categoria: 'Moradia', formaPgto: 'Pix' });
const rec = (id, data, valor, descricao, fixa = 'Sim', status = 'Recebido') => ({ id, data, valor, descricao, fixa, status, categoria: 'Renda fixa', origem: 'Empresa' });
const doMes = (lista, mes) => lista.filter((x) => (x.data || x.pgtoPrevisto).startsWith(mes));

console.log('\ntrazer');
teste('traz despesas e receitas fixas, com o recibo veioDe', () => {
  const d = dados({ despesas: [desp('d1', '2026-12-05', 1000, 'Aluguel'), desp('d2', '2026-12-08', 30, 'Pizza', 'Não')],
                    receitas: [rec('r1', '2026-12-05', 2000, 'Salário')] });
  igual(copiarFixasDespesas(d, 2027, 1), 1, 'uma despesa fixa');
  igual(copiarFixasReceitas(d, 2027, 1), 1, 'uma receita fixa');
  const nd = doMes(d.despesas, '2027-01')[0], nr = doMes(d.receitas, '2027-01')[0];
  igual([nd.veioDe, nd.status, nd.data, nd.fixa], ['d1', 'Pendente', '2027-01-05', 'Sim'], 'despesa copiada');
  igual([nr.veioDe, nr.status, nr.data], ['r1', 'Pendente', '2027-01-05'], 'receita copiada');
});
teste('apertar três vezes não duplica', () => {
  const d = dados({ despesas: [desp('d1', '2026-12-05', 1000, 'Aluguel')], receitas: [rec('r1', '2026-12-05', 2000, 'Salário')] });
  for (let i = 0; i < 3; i++) { copiarFixasDespesas(d, 2027, 1); copiarFixasReceitas(d, 2027, 1); }
  igual([doMes(d.despesas, '2027-01').length, doMes(d.receitas, '2027-01').length], [1, 1], 'uma de cada');
});
teste('a cadeia segue: dez → jan → fev, cada um apontando para o de antes', () => {
  const d = dados({ despesas: [desp('d1', '2026-12-05', 1000, 'Aluguel')] });
  copiarFixasDespesas(d, 2027, 1); copiarFixasDespesas(d, 2027, 2);
  const jan = doMes(d.despesas, '2027-01')[0], fev = doMes(d.despesas, '2027-02')[0];
  igual([jan.veioDe, fev.veioDe], ['d1', jan.id], 'recibos');
});
teste('dia 31 cai no último dia de fevereiro', () => {
  const d = dados({ despesas: [desp('d1', '2027-01-31', 50, 'Assinatura')] });
  copiarFixasDespesas(d, 2027, 2);
  igual(doMes(d.despesas, '2027-02')[0].data, '2027-02-28', 'fevereiro');
});
teste('não fixo e fixo de outro mês não vêm', () => {
  const d = dados({ despesas: [desp('d1', '2026-11-05', 10, 'Velha'), desp('d2', '2026-12-05', 10, 'Avulsa', 'Não')] });
  igual(fixasDespesasACopiar(d, 2027, 1).length, 0, 'nada');
});

console.log('\neditar a cópia');
for (const [nome, mexe] of [
  ['valor', (x) => { x.valor = 1150; }],
  ['dia', (x) => { x.data = '2027-01-10'; }],
  ['nome', (x) => { x.descricao = 'Aluguel do apê'; }],
  ['status para pago', (x) => { x.status = 'Pago'; }],
  ['tudo de uma vez', (x) => { x.valor = 1; x.data = '2027-01-28'; x.descricao = 'Outro'; x.categoria = 'Lazer'; }],
]) {
  teste(`editar o ${nome} não faz o fixo voltar`, () => {
    const d = dados({ despesas: [desp('d1', '2026-12-05', 1000, 'Aluguel')] });
    copiarFixasDespesas(d, 2027, 1);
    mexe(doMes(d.despesas, '2027-01')[0]);
    igual(fixasDespesasACopiar(d, 2027, 1).length, 0, 'não falta nada');
    igual(copiarFixasDespesas(d, 2027, 1), 0, 'apertar de novo não traz');
    igual(doMes(d.despesas, '2027-01').length, 1, 'continua um só');
  });
}
teste('editar a receita copiada também não faz voltar', () => {
  const d = dados({ receitas: [rec('r1', '2026-12-05', 2000, 'Salário')] });
  copiarFixasReceitas(d, 2027, 1);
  Object.assign(doMes(d.receitas, '2027-01')[0], { valor: 2100, data: '2027-01-06', status: 'Recebido' });
  igual(fixasReceitasACopiar(d, 2027, 1).length, 0, 'não falta');
});
teste('o valor editado é o que segue para o mês seguinte', () => {
  const d = dados({ despesas: [desp('d1', '2026-12-05', 1000, 'Aluguel')] });
  copiarFixasDespesas(d, 2027, 1);
  doMes(d.despesas, '2027-01')[0].valor = 1150;
  copiarFixasDespesas(d, 2027, 2);
  igual(doMes(d.despesas, '2027-02')[0].valor, 1150, 'fevereiro com o valor novo');
});
teste('desmarcar "se repete" na cópia: o mês seguinte não traz', () => {
  const d = dados({ despesas: [desp('d1', '2026-12-05', 1000, 'Aluguel')] });
  copiarFixasDespesas(d, 2027, 1);
  doMes(d.despesas, '2027-01')[0].fixa = 'Não';
  igual(copiarFixasDespesas(d, 2027, 2), 0, 'fevereiro sem aluguel');
  igual(fixasDespesasACopiar(d, 2027, 1).length, 0, 'e janeiro não pede de novo');
});
teste('desmarcar "se repete" no original antes de trazer: não vem', () => {
  const d = dados({ despesas: [desp('d1', '2026-12-05', 1000, 'Aluguel')] });
  d.despesas[0].fixa = 'Não';
  igual(copiarFixasDespesas(d, 2027, 1), 0, 'nada');
});

console.log('\nlançamentos antigos (sem veioDe)');
teste('antigo com valor e dia diferentes conta como já trazido', () => {
  const d = dados({ despesas: [desp('d1', '2026-12-05', 1000, 'Aluguel'), desp('d2', '2027-01-09', 1150, 'Aluguel', 'Sim', 'Pendente')] });
  igual(fixasDespesasACopiar(d, 2027, 1).length, 0, 'o aluguel já está em janeiro');
});
teste('maiúscula e espaço não importam', () => {
  const d = dados({ despesas: [desp('d1', '2026-12-05', 1000, 'Aluguel'), desp('d2', '2027-01-05', 1000, '  aluguel ', 'Sim', 'Pendente')] });
  igual(fixasDespesasACopiar(d, 2027, 1).length, 0, 'é o mesmo');
});
teste('dois fixos de mesmo nome e só um no mês: falta um', () => {
  const d = dados({ despesas: [desp('d1', '2026-12-05', 100, 'Pix Mãe'), desp('d2', '2026-12-20', 100, 'Pix Mãe'),
                               desp('d3', '2027-01-05', 100, 'Pix Mãe', 'Sim', 'Pendente')] });
  igual(fixasDespesasACopiar(d, 2027, 1).length, 1, 'falta um');
  copiarFixasDespesas(d, 2027, 1);
  igual(doMes(d.despesas, '2027-01').length, 2, 'ficam dois, como em dezembro');
  igual(copiarFixasDespesas(d, 2027, 1), 0, 'e não passa de dois');
});
teste('uma cópia de outro fixo não serve de par por ter o mesmo nome', () => {
  const d = dados({ despesas: [desp('d1', '2026-12-05', 100, 'Pix Mãe'), desp('d2', '2026-12-20', 100, 'Pix Mãe')] });
  copiarFixasDespesas(d, 2027, 1);
  igual(doMes(d.despesas, '2027-01').map((x) => x.veioDe).sort(), ['d1', 'd2'], 'cada um com o seu');
});

console.log('\napagar');
teste('apagar a cópia: o fixo para de se repetir e não volta', () => {
  const d = dados({ despesas: [desp('d1', '2026-12-05', 40, 'Academia')] });
  copiarFixasDespesas(d, 2027, 1);
  const copia = doMes(d.despesas, '2027-01')[0];
  const origem = pararDeRepetir(d, 'despesas', copia);
  d.despesas = d.despesas.filter((x) => x !== copia);
  igual([origem.id, origem.parouEm], ['d1', '2027-01'], 'marcou o original');
  igual(fixasDespesasACopiar(d, 2027, 1).length, 0, 'janeiro não pede de novo');
  igual(copiarFixasDespesas(d, 2027, 2), 0, 'fevereiro também não');
  igual(d.despesas[0].fixa, 'Sim', 'dezembro continua como era');
});
teste('apagar a cópia de um antigo (sem veioDe) acha o original pelo nome', () => {
  const d = dados({ despesas: [desp('d1', '2026-12-05', 40, 'Academia'), desp('d2', '2027-01-07', 45, 'academia', 'Sim', 'Pendente')] });
  const origem = pararDeRepetir(d, 'despesas', d.despesas[1]);
  d.despesas.splice(1, 1);
  igual(origem && origem.id, 'd1', 'achou');
  igual(fixasDespesasACopiar(d, 2027, 1).length, 0, 'não volta');
});
teste('apagar receita fixa copiada também para', () => {
  const d = dados({ receitas: [rec('r1', '2026-12-05', 300, 'Freela')] });
  copiarFixasReceitas(d, 2027, 1);
  const c = doMes(d.receitas, '2027-01')[0];
  pararDeRepetir(d, 'receitas', c); d.receitas = d.receitas.filter((x) => x !== c);
  igual(fixasReceitasACopiar(d, 2027, 1).length, 0, 'não volta');
});
teste('apagar algo que não é fixo não marca nada', () => {
  const d = dados({ despesas: [desp('d1', '2026-12-05', 40, 'Pizza'), desp('d2', '2027-01-05', 40, 'Pizza', 'Não')] });
  igual(pararDeRepetir(d, 'despesas', d.despesas[1]), null, 'nada');
  igual(d.despesas[0].parouEm, undefined, 'sem marca');
});
teste('apagar um fixo que nasceu neste mês (sem original) não quebra', () => {
  const d = dados({ despesas: [desp('d1', '2027-01-05', 40, 'Nova')] });
  igual(pararDeRepetir(d, 'despesas', d.despesas[0]), null, 'sem original');
});
teste('apagar uma de duas cópias repetidas deixa a outra seguir', () => {
  const d = dados({ despesas: [desp('d1', '2026-12-05', 40, 'Academia'),
    desp('d2', '2027-01-05', 40, 'Academia', 'Sim', 'Pendente'), desp('d3', '2027-01-05', 40, 'Academia', 'Sim', 'Pendente')] });
  pararDeRepetir(d, 'despesas', d.despesas[2]); d.despesas.splice(2, 1);
  igual(fixasDespesasACopiar(d, 2027, 1).length, 0, 'janeiro tem a dele');
  igual(copiarFixasDespesas(d, 2027, 2), 1, 'fevereiro recebe da que ficou');
});
teste('a marca parouEm não viaja para a cópia', () => {
  const d = dados({ despesas: [{ ...desp('d1', '2026-12-05', 40, 'Academia'), parouEm: '2027-03' }],
                    receitas: [{ ...rec('r1', '2026-12-05', 40, 'Bico'), parouEm: '2027-03' }] });
  copiarFixasDespesas(d, 2027, 1); copiarFixasReceitas(d, 2027, 1);
  igual([doMes(d.despesas, '2027-01')[0].parouEm, doMes(d.receitas, '2027-01')[0].parouEm], [undefined, undefined], 'limpa');
});
teste('parouEm no futuro ainda deixa trazer antes dele', () => {
  const d = dados({ despesas: [{ ...desp('d1', '2026-12-05', 40, 'Academia'), parouEm: '2027-03' }] });
  igual(copiarFixasDespesas(d, 2027, 1), 1, 'janeiro ainda vem');
});
teste('a marca sobrevive à junção com outro aparelho', () => {
  const base = dados({ despesas: [{ ...desp('d1', '2026-12-05', 40, 'Academia'), atualizadoEm: '2026-12-01T00:00:00.000Z' }] });
  const aqui = structuredClone(base);
  const c = { ...desp('d9', '2027-01-05', 40, 'Academia', 'Sim', 'Pendente'), veioDe: 'd1' };
  aqui.despesas.push(c); pararDeRepetir(aqui, 'despesas', c);
  const junto = juntarDados(aqui, base).dados;
  igual(junto.despesas.find((x) => x.id === 'd1').parouEm, '2027-01', 'a versão marcada é a mais nova');
});

console.log('\ndevedores recorrentes');
const dev = (id, pgto, valor, nome, extra = {}) => ({ id, nome, valor, pgtoPrevisto: pgto, recorrente: 'Sim', tipo: 'Streaming', pagouEm: '', ...extra });
teste('trazer, editar o valor e não duplicar', () => {
  const d = dados({ devedores: [dev('v1', '2026-12-10', 17, 'Laysa', { pagouEm: '2026-12-10' })] });
  igual(copiarRecorrentesDevedores(d, 2027, 1), 1, 'veio');
  doMes(d.devedores, '2027-01')[0].valor = 20;
  igual(recorrentesACopiar(d, 2027, 1).length, 0, 'não volta');
  igual(copiarRecorrentesDevedores(d, 2027, 1), 0, 'nem apertando');
});
teste('apagar o devedor copiado para de repetir', () => {
  const d = dados({ devedores: [dev('v1', '2026-12-10', 17, 'Laysa', { pagouEm: '2026-12-10' })] });
  copiarRecorrentesDevedores(d, 2027, 1);
  const c = doMes(d.devedores, '2027-01')[0];
  igual(pararDeRepetir(d, 'devedores', c)?.id, 'v1', 'marcou');
  d.devedores = d.devedores.filter((x) => x !== c);
  igual(recorrentesACopiar(d, 2027, 1).length, 0, 'não volta');
});

console.log('\na previsão (meses do meio)');
teste('janeiro desconta o que ainda falta pagar em dezembro', () => {
  const d = dados({ config: { ajusteSaldo: 1000 },
    despesas: [desp('d1', '2026-12-20', 300, 'Fatura', 'Não', 'Pendente'), desp('d2', '2027-01-05', 200, 'Aluguel', 'Sim', 'Pendente'),
               desp('d3', '2026-12-02', 50, 'Paga', 'Não', 'Pago')] });
  const sem = calcularPainel(d, 2027, 1);
  const com = calcularPainel(d, 2027, 1, { pendentesDesde: '2026-12-01' });
  perto(sem.possoGastar, 1000 - 50 - 200, 'sem a opção, como era');
  perto(com.possoGastar, 1000 - 50 - 200 - 300, 'com a opção, a fatura de dezembro sai também');
  perto(com.despesasDoMes, 200, 'o cartão do mês não muda');
});
teste('devedores dos meses do meio contam, e saem no "sem devedores"', () => {
  const d = dados({ devedores: [dev('v1', '2026-12-28', 100, 'Fulano')] });
  const p = calcularPainel(d, 2027, 1, { pendentesDesde: '2026-12-01' });
  perto(p.possoGastar, 100, 'conta com ele');
  perto(p.possoGastarSemDevedores, 0, 'sem devedores tira');
  perto(p.pendenteAntes.devedores, 100, 'informa');
});
teste('receita pendente de dezembro entra; recebida não conta duas vezes', () => {
  const d = dados({ receitas: [rec('r1', '2026-12-30', 500, 'Salário', 'Não', 'Pendente'), rec('r2', '2026-12-05', 70, 'Pix', 'Não', 'Recebido')] });
  const p = calcularPainel(d, 2027, 1, { pendentesDesde: '2026-12-01' });
  perto(p.possoGastar, 570, 'saldo 70 + 500 a receber');
});
teste('estornado e pago dos meses do meio ficam de fora', () => {
  const d = dados({ despesas: [desp('d1', '2026-12-20', 300, 'X', 'Não', 'Estornado'), desp('d2', '2026-12-21', 10, 'Y', 'Não', 'Pago')] });
  perto(calcularPainel(d, 2027, 1, { pendentesDesde: '2026-12-01' }).possoGastar, -10, 'só o pago, uma vez');
});
teste('último dia do mês de antes entra, primeiro dia do mês alvo não conta duas vezes', () => {
  const d = dados({ despesas: [desp('d1', '2026-12-31', 10, 'A', 'Não', 'Pendente'), desp('d2', '2027-01-01', 20, 'B', 'Não', 'Pendente')] });
  perto(calcularPainel(d, 2027, 1, { pendentesDesde: '2026-12-01' }).possoGastar, -30, '10 + 20');
});

console.log(`\n${passou} passaram, ${falhou} falharam`);
process.exit(falhou ? 1 : 0);
