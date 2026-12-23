// =========================================================
// O parcelado do lançamento novo.
//
// Era um botão à parte ("Parcelar"), com um formulário só dele. Agora
// é uma das respostas do "Repete?" no lançamento de sempre. A conta
// mora aqui, sem tela, para poder ser testada sozinha.
//
// A pessoa digita o total da compra (é como a gente pensa: "comprei
// de 600 em 12x") ou o valor de cada parcela (é o que vem na fatura).
// Dividindo o total, os centavos que sobram vão para a última parcela,
// para a soma bater com o total certinho.
// =========================================================

import { proximoMes } from './dominio.js';

export const VEZES = { minimo: 2, maximo: 60, padrao: 2 };

const centavos = (v) => Math.round((Number(v) || 0) * 100);
const dois = (n) => String(n).padStart(2, '0');
const paraIso = (d) => `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;

/** Quantas vezes, sempre um número inteiro entre 2 e 60. */
export function limitarVezes(n) {
  const v = Math.round(Number(n));
  if (!Number.isFinite(v)) return VEZES.padrao;
  return Math.max(VEZES.minimo, Math.min(VEZES.maximo, v));
}

/**
 * Os valores de cada parcela, em reais.
 *   modo 'total': `valor` é a compra inteira; divide e ajusta a última.
 *   modo 'cada':  `valor` é o de cada parcela; todas iguais.
 */
export function valoresDasParcelas(valor, vezes, modo = 'total') {
  const n = limitarVezes(vezes);
  const c = centavos(valor);
  if (modo === 'cada') return Array(n).fill(c / 100);
  const base = Math.floor(c / n);
  return Array.from({ length: n }, (_, i) => (i === n - 1 ? c - base * (n - 1) : base) / 100);
}

/**
 * As parcelas prontas para virar lançamento: [{ n, de, data, valor }].
 * A primeira cai em `dataInicial` ('AAAA-MM-DD'); as outras, no mesmo
 * dia dos meses seguintes (dia 31 vira o último dia de fevereiro, sem
 * pular mês).
 */
export function montarParcelas({ valor, vezes, modo = 'total', dataInicial }) {
  const n = limitarVezes(vezes);
  const [a, m, d] = String(dataInicial || '').split('-').map(Number);
  if (!a || !m || !d) return [];
  const inicio = new Date(a, m - 1, d);
  return valoresDasParcelas(valor, n, modo).map((v, i) => ({ n: i + 1, de: n, data: paraIso(proximoMes(inicio, i)), valor: v }));
}

/** O nome de cada parcela: "Notebook (3/12)". Tira um "(x/y)" que já estivesse no nome. */
export function nomeDaParcela(descricao, n, de) {
  const base = String(descricao || '').replace(/\s*\(\d+\/\d+\)\s*$/, '').trim() || 'Parcela';
  return `${base} (${n}/${de})`;
}

// ---------------------------------------------------------
// As parcelas de uma mesma compra.
//
// As novas levam um código escondido da compra (`compra`), igual em
// todas: mudar o nome, a categoria ou o valor de uma não separa nada.
// As antigas não têm o código e são reconhecidas como antes: o "(3/12)"
// no nome ("Notebook (3/12)") ou na observação ("Parcela (3/12)", do
// botão "Parcelar" da planilha), com o mesmo nome, o mesmo total de
// parcelas e a mesma categoria. O valor nunca entra na conta: ele muda
// (a última leva os centavos, juros, desconto).
//
// O nome não é renumerado quando parcelas saem: "(1/6)" continua
// "(1/6)", que é o histórico da compra.
// ---------------------------------------------------------

const PARCELA = /\(\s*(\d+)\s*\/\s*(\d+)\s*\)/;
const normal = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** Um código novo para as parcelas de uma compra. */
export function novoCodigoDaCompra() {
  return `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

/** O nome sem o "(n/N)". */
export function nomeSemParcela(descricao) {
  return String(descricao || '').replace(/\s*\(\s*\d+\s*\/\s*\d+\s*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
}

/** { n, de, chave } se o lançamento é uma parcela; senão null. n e de podem faltar se só tiver o código. */
export function parcelaDe(item) {
  if (!item) return null;
  const m = String(item.descricao || '').match(PARCELA) || String(item.observacao || '').match(PARCELA);
  let n = m ? Number(m[1]) : null, de = m ? Number(m[2]) : null;
  if (m && !(n >= 1 && de >= 2 && n <= de)) { n = null; de = null; }
  if (item.compra) return { n, de, chave: `compra:${item.compra}` };
  if (n === null) return null;
  return { n, de, chave: `${normal(nomeSemParcela(item.descricao))}|${de}|${normal(item.categoria)}` };
}

const ordem = (a, b) => String(a.x.data || '').localeCompare(String(b.x.data || '')) || (a.q.n || 0) - (b.q.n || 0);

/** Todas as outras parcelas da mesma compra, em ordem. Não inclui esta. */
export function irmasDaParcela(lista, item) {
  const p = parcelaDe(item);
  if (!p) return [];
  return (lista || [])
    .filter((x) => x !== item && x.id !== item.id)
    .map((x) => ({ x, q: parcelaDe(x) }))
    .filter(({ q }) => q && q.chave === p.chave)
    .sort(ordem)
    .map(({ x }) => x);
}

/** As parcelas que vêm depois desta (da mesma compra), em ordem. Não inclui esta. */
export function proximasParcelas(lista, item) {
  const p = parcelaDe(item);
  if (!p) return [];
  return irmasDaParcela(lista, item).filter((x) => {
    const q = parcelaDe(x);
    if (p.n !== null && q.n !== null && p.de === q.de) return q.n > p.n;
    return String(x.data || '') > String(item.data || '');
  });
}

/** Já saiu (despesa paga) ou já entrou (receita recebida)? */
export const jaPaga = (x) => ['pago', 'recebido'].includes(normal(x?.status));

/** O nome de uma parcela com outro nome de compra, mantendo o "(n/N)" dela. */
export function renomearParcela(descricao, novoNome) {
  const m = String(descricao || '').match(PARCELA);
  const base = nomeSemParcela(novoNome) || 'Parcela';
  return m ? `${base} (${m[1]}/${m[2]})` : base;
}
