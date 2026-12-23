// =========================================================
// "Seus gastos": o retrato de um período inteiro (um ano, os
// últimos meses ou as datas que a pessoa escolher).
//
// Conta pura, sem tela, para poder ser testada sozinha.
//
// As regras são as mesmas dos cartões do mês no Início, para os
// números baterem quando a pessoa olhar um mês só:
//   - estornado não conta;
//   - o que está "fora da conta" não conta;
//   - cofrinho e empréstimo são dinheiro de passagem: não são renda
//     nem gasto (o que foi pro cofrinho aparece à parte, em "guardou");
//   - o que ainda vai acontecer dentro do período (pendente) conta,
//     como no cartão do mês.
// =========================================================

import { texto } from './util.js';
import { foraDaConta, ehPassagem, statusDevedor, aindaVaiPagar } from './calculos.js';
import { ehDiversao } from './plano.js';

const centavos = (v) => Math.round((Number(v) || 0) * 100);
const reais = (c) => c / 100;
const dois = (n) => String(n).padStart(2, '0');
const iso = (a, m, d) => `${a}-${dois(m)}-${dois(d)}`;
const ultimoDia = (a, m) => new Date(a, m, 0).getDate();
const dia = (x) => String(x || '').slice(0, 10);

export const PERIODOS = [
  { chave: '6m', nome: '6 meses' },
  { chave: 'ano', nome: 'Este ano' },
  { chave: '12m', nome: '12 meses' },
  { chave: 'passado', nome: 'Ano passado' },
  { chave: 'datas', nome: 'Escolher datas' },
];

/** As datas de um período pronto. `hojeISO` é 'AAAA-MM-DD'. */
export function datasDoPeriodo(chave, hojeISO) {
  const [a, m] = hojeISO.split('-').map(Number);
  const fimDoMes = iso(a, m, ultimoDia(a, m));
  const voltar = (n) => { let mm = m - n, aa = a; while (mm < 1) { mm += 12; aa--; } return iso(aa, mm, 1); };
  if (chave === '6m') return { de: voltar(5), ate: fimDoMes };
  if (chave === '12m') return { de: voltar(11), ate: fimDoMes };
  if (chave === 'passado') return { de: iso(a - 1, 1, 1), ate: iso(a - 1, 12, 31) };
  return { de: iso(a, 1, 1), ate: iso(a, 12, 31) }; // 'ano'
}

/** Os meses que o período toca, em ordem: [{ano, mes}] (mes de 1 a 12). */
export function mesesDoPeriodo(de, ate) {
  const [a1, m1] = de.split('-').map(Number), [a2, m2] = ate.split('-').map(Number);
  const lista = [];
  for (let a = a1, m = m1; a < a2 || (a === a2 && m <= m2); m++) {
    if (m > 12) { m = 1; a++; if (a > a2) break; }
    lista.push({ ano: a, mes: m });
    if (lista.length > 240) break; // 20 anos é mais que o bastante
  }
  return lista;
}

/** Quantos dias tem o período, contando os dois lados. */
function diasEntre(de, ate) {
  return Math.round((Date.UTC(...ate.split('-').map((n, i) => i === 1 ? n - 1 : +n))
    - Date.UTC(...de.split('-').map((n, i) => i === 1 ? n - 1 : +n))) / 864e5) + 1;
}
function somarDias(isoData, n) {
  const [a, m, d] = isoData.split('-').map(Number);
  const t = new Date(Date.UTC(a, m - 1, d + n));
  return iso(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}

/**
 * O período de mesmo tamanho logo antes deste. Se ele é feito de meses
 * inteiros (do dia 1 ao último dia), o de antes também é: os 6 meses
 * antes de jul-dez são jan-jun, e não "184 dias".
 */
export function periodoAnterior(de, ate) {
  const [a1, m1, d1] = de.split('-').map(Number), [a2, m2, d2] = ate.split('-').map(Number);
  if (d1 === 1 && d2 === ultimoDia(a2, m2)) {
    const qtd = (a2 - a1) * 12 + (m2 - m1) + 1;
    let ma = m1 - qtd, aa = a1; while (ma < 1) { ma += 12; aa--; }
    let mf = m1 - 1, af = a1; if (mf < 1) { mf = 12; af--; }
    return { de: iso(aa, ma, 1), ate: iso(af, mf, ultimoDia(af, mf)) };
  }
  const n = diasEntre(de, ate);
  return { de: somarDias(de, -n), ate: somarDias(de, -1) };
}

/**
 * Só o gasto e os meses com movimento, para comparar com o período de
 * antes. A comparação é pela média por mês: o período de antes pode ter
 * só um mês lançado (quem começou a usar o app agora), e comparar o
 * total daria uma diferença enorme e sem sentido.
 */
function totais(dados, de, ate) {
  const dentro = (x) => { const d = dia(x); return d >= de && d <= ate; };
  const meses = new Set();
  let gastou = 0;
  for (const r of dados.receitas || []) if (dentro(r.data) && !foraDaConta(r)) meses.add(dia(r.data).slice(0, 7));
  for (const d of dados.despesas || []) {
    if (!dentro(d.data) || foraDaConta(d) || texto(d.status) === 'estornado') continue;
    meses.add(dia(d.data).slice(0, 7));
    if (!ehPassagem(d.categoria)) gastou += centavos(d.valor);
  }
  return { gastou, meses: meses.size };
}

/**
 * O retrato do período de `de` até `ate` (os dois 'AAAA-MM-DD').
 * Devolve `vazio: true` quando não tem nada lançado nele.
 */
export function retratoDoPeriodo(dados, de, ate) {
  if (!de || !ate) return { de, ate, vazio: true };
  if (de > ate) [de, ate] = [ate, de];
  const dentro = (x) => { const d = dia(x); return d >= de && d <= ate; };
  const meses = mesesDoPeriodo(de, ate).map(({ ano, mes }) => ({ ano, mes, entrou: 0, gastou: 0, guardou: 0, tem: false }));
  const doMes = (x) => { const [a, m] = dia(x).split('-').map(Number); return meses.find((k) => k.ano === a && k.mes === m); };

  let entrou = 0, gastou = 0, guardou = 0, diversao = 0, lancamentos = 0;
  const porCategoria = new Map();
  const porDiaDaSemana = Array(7).fill(0);
  let maior = null;

  for (const r of dados.receitas || []) {
    if (!dentro(r.data) || foraDaConta(r)) continue;
    const k = doMes(r.data), c = centavos(r.valor);
    if (k) k.tem = true;
    if (texto(r.categoria) === 'investimento') { guardou -= c; if (k) k.guardou -= c; continue; }
    if (ehPassagem(r.categoria)) continue;
    entrou += c; if (k) k.entrou += c;
  }
  for (const v of dados.devedores || []) {
    if (!dentro(v.pgtoPrevisto) || foraDaConta(v) || ehPassagem(v.tipo)) continue;
    if (texto(statusDevedor(v)) !== 'pago' && !aindaVaiPagar(v)) continue;
    const k = doMes(v.pgtoPrevisto), c = centavos(v.valor);
    entrou += c; if (k) { k.entrou += c; k.tem = true; }
  }
  for (const d of dados.despesas || []) {
    if (!dentro(d.data) || foraDaConta(d) || texto(d.status) === 'estornado') continue;
    const k = doMes(d.data), c = centavos(d.valor);
    if (k) k.tem = true;
    if (texto(d.categoria) === 'investimentos') { guardou += c; if (k) k.guardou += c; continue; }
    if (ehPassagem(d.categoria)) continue;
    gastou += c; if (k) k.gastou += c;
    lancamentos++;
    if (ehDiversao(d)) diversao += c;
    const nome = String(d.categoria || '').trim() || 'Outros';
    const cat = porCategoria.get(nome) || { nome, c: 0, qtd: 0, itens: [] };
    cat.c += c; cat.qtd++; cat.itens.push(d);
    porCategoria.set(nome, cat);
    const [a, m, dd] = dia(d.data).split('-').map(Number);
    porDiaDaSemana[new Date(a, m - 1, dd).getDay()] += c;
    if (!maior || c > centavos(maior.valor)) maior = d;
  }

  const comMovimento = meses.filter((k) => k.tem);
  if (!comMovimento.length) return { de, ate, vazio: true };

  const item = (d) => ({ id: d.id, descricao: String(d.descricao || '').trim() || d.categoria || 'Sem nome', data: dia(d.data), valor: Number(d.valor) || 0, categoria: d.categoria || 'Outros' });
  const categorias = [...porCategoria.values()]
    .sort((x, y) => y.c - x.c)
    .map((k) => ({
      nome: k.nome, valor: reais(k.c), qtd: k.qtd,
      parte: gastou > 0 ? k.c / gastou : 0,
      maiores: k.itens.sort((x, y) => centavos(y.valor) - centavos(x.valor)).slice(0, 5).map(item),
    }));

  const comGasto = meses.filter((k) => k.gastou > 0);
  const maisCaro = comGasto.length >= 2 ? comGasto.reduce((x, y) => (y.gastou > x.gastou ? y : x)) : null;
  const maisBarato = comGasto.length >= 2 ? comGasto.reduce((x, y) => (y.gastou < x.gastou ? y : x)) : null;
  const melhorDia = porDiaDaSemana.some((c) => c > 0) ? porDiaDaSemana.indexOf(Math.max(...porDiaDaSemana)) : null;

  const ant = periodoAnterior(de, ate);
  const t = totais(dados, ant.de, ant.ate);
  const mes = (k) => k && { ano: k.ano, mes: k.mes, gastou: reais(k.gastou) };

  return {
    de, ate, vazio: false,
    entrou: reais(entrou),
    gastou: reais(gastou),
    sobrou: reais(entrou - gastou),
    guardou: reais(guardou),
    diversao: reais(diversao),
    lancamentos,
    mediaPorMes: reais(Math.round(gastou / comMovimento.length)),
    mesesComMovimento: comMovimento.length,
    meses: meses.map((k) => ({ ano: k.ano, mes: k.mes, entrou: reais(k.entrou), gastou: reais(k.gastou), guardou: reais(k.guardou), tem: k.tem })),
    categorias,
    maiorGasto: maior ? item(maior) : null,
    mesMaisCaro: mes(maisCaro),
    mesMaisBarato: mes(maisBarato),
    diaDaSemana: melhorDia,
    anterior: t.meses ? (() => {
      const media = Math.round(t.gastou / t.meses), agora = Math.round(gastou / comMovimento.length);
      return { de: ant.de, ate: ant.ate, gastou: reais(t.gastou), meses: t.meses, mediaPorMes: reais(media), diferencaPorMes: reais(agora - media) };
    })() : null,
  };
}
