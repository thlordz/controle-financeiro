// =========================================================
// O plano do mês: quanto do que sobra vai pra guardar e quanto
// fica pra se divertir. E o resumo do mês que passou.
//
// Tudo aqui é conta pura, sem tela, para poder ser testado sozinho.
//
// O cuidado principal: a sugestão não pode encolher conforme você a
// segue. Guardar R$ 40 ou gastar R$ 30 de lanche baixa o "quanto vai
// sobrar"; se a sugestão fosse uma fatia dele, ela diminuiria a cada
// passo. Por isso a base é o que sobra MAIS o que já foi pra
// diversão e pro cofrinho no mês: seguir o plano não mexe nela.
//
// A porcentagem também não pode pular no meio do mês (repor tudo
// mudaria a regra de 50% pra 40%), então ela olha só o que existia
// antes do mês começar.
// =========================================================

import { texto } from './util.js';
import { calcularPainel, foraDaConta } from './calculos.js';
import { praRepor } from './dominio.js';

export const MINIMO_PRA_SUGERIR = 30;
export const FATIA = { repor: 0.5, meta: 0.4, livre: 0.25 };
// Com prazo apertado, guardar no máximo isto: o mês continua vivível.
export const TETO_DO_PRAZO = 0.7;
// A folga pra imprevisto: 10% da base, no mínimo R$ 10. Não é dividida.
export const FOLGA = { parte: 0.1, minimo: 10 };

const centavos = (v) => Math.round((Number(v) || 0) * 100);
const reais = (c) => c / 100;
const doisDig = (n) => String(n).padStart(2, '0');
const mesISO = (ano, mes) => `${ano}-${doisDig(mes)}`;

function limitesDoMes(ano, mes) {
  const ultimo = new Date(ano, mes, 0).getDate();
  return { inicio: `${mesISO(ano, mes)}-01`, fim: `${mesISO(ano, mes)}-${doisDig(ultimo)}` };
}
const noIntervalo = (iso, { inicio, fim }) => { const d = String(iso || '').slice(0, 10); return d >= inicio && d <= fim; };

/**
 * A parcela 2 em diante de uma compra parcelada: "(2/4)" na descrição
 * ou "Parcela (2/4)" na observação. A primeira é a compra do mês.
 */
export function ehParcelaAntiga(d) {
  const m = `${d?.descricao || ''} ${d?.observacao || ''}`.match(/\(\s*(\d+)\s*\/\s*(\d+)\s*\)/);
  return !!m && Number(m[1]) >= 2;
}

/**
 * Diversão é o que se decide gastar no mês: Lazer e Alimentação.
 * Ficam de fora o que já estava combinado antes do mês começar:
 * o que é fixo (assinaturas, o mercado) e parcelas de compras antigas.
 * Esses contam como conta do mês, igual aluguel.
 */
export function ehDiversao(d) {
  if (!d || foraDaConta(d) || texto(d.status) === 'estornado') return false;
  const cat = texto(d.categoria);
  if (cat !== 'lazer' && cat !== 'alimentação') return false;
  return texto(d.fixa) !== 'sim' && !ehParcelaAntiga(d);
}

const ehAporte = (d) => !foraDaConta(d) && texto(d.categoria) === 'investimentos' && texto(d.status) !== 'estornado';
const ehRetirada = (r) => !foraDaConta(r) && texto(r.categoria) === 'investimento';

/** O total guardado, como a tela Investir mostra, só com o que é de antes de `antesDe`. */
export function guardadoAte(dados, antesDe) {
  let c = 0;
  const vale = (x) => String(x.data || '') < antesDe;
  for (const d of dados.despesas || [])
    if (texto(d.categoria) === 'investimentos' && texto(d.status) === 'pago' && vale(d)) c += centavos(d.valor);
  for (const r of dados.receitas || [])
    if (texto(r.categoria) === 'investimento' && texto(r.status) === 'recebido' && vale(r)) c -= centavos(r.valor);
  for (const i of dados.investimento || []) if (vale(i)) c += centavos(i.valor);
  return reais(c);
}

/** Quantos meses de `de` até `ate` (os dois 'AAAA-MM'), contando os dois. */
export function mesesAte(de, ate) {
  const [a1, m1] = de.split('-').map(Number), [a2, m2] = ate.split('-').map(Number);
  return (a2 - a1) * 12 + (m2 - m1) + 1;
}

/**
 * O plano do mês, ou null quando não há o que sugerir.
 *
 *   sobra   o "quanto vai sobrar" SEM os devedores (o dinheiro garantido)
 *   ano/mes o mês olhado (mes de 1 a 12); só o mês de hoje tem plano
 *   hojeISO 'AAAA-MM-DD' de hoje
 *   saldo   o que está na conta agora (o botão não guarda salário que não caiu)
 */
export function planoDoMes(dados, { ano, mes, sobra, hojeISO, saldo = Infinity }) {
  if (!hojeISO || mesISO(ano, mes) !== String(hojeISO).slice(0, 7)) return null;
  const lim = limitesDoMes(ano, mes);

  let diversaoC = 0, guardadoC = 0, tiradoC = 0;
  for (const d of dados.despesas || []) {
    if (!noIntervalo(d.data, lim)) continue;
    if (ehDiversao(d)) diversaoC += centavos(d.valor);
    else if (ehAporte(d)) guardadoC += centavos(d.valor);
  }
  // O que saiu do cofrinho no mês entrou na conta e engordou a sobra.
  // Não é dinheiro novo pra dividir: sai da base. (Repor é com o
  // "Pra repor", que já cuida disso.)
  for (const r of dados.receitas || [])
    if (noIntervalo(r.data, lim) && ehRetirada(r)) tiradoC += centavos(r.valor);

  const baseC = centavos(sobra) + diversaoC + guardadoC - tiradoC;
  if (baseC < MINIMO_PRA_SUGERIR * 100) return null;
  const folgaC = Math.max(FOLGA.minimo * 100, Math.round(baseC * FOLGA.parte / 100) * 100);
  const dividirC = baseC - folgaC;

  // Como as coisas estavam quando o mês começou.
  const antes = {
    receitas: (dados.receitas || []).filter((r) => String(r.data || '') < lim.inicio),
    despesas: (dados.despesas || []).filter((d) => String(d.data || '') < lim.inicio),
  };
  const reporAntes = praRepor(antes).falta;
  const meta = Number(dados.config?.metaInvestimento) || 0;
  const guardadoAntes = guardadoAte(dados, lim.inicio);
  const metaAberta = meta > 0 && guardadoAntes < meta;

  let motivo = reporAntes > 0 ? 'repor' : metaAberta ? 'meta' : 'livre';
  let guardarC = Math.round(dividirC * FATIA[motivo] / 100) * 100; // real inteiro

  // A meta com prazo troca a fatia fixa pelo que precisa por mês.
  const prazo = /^\d{4}-\d{2}$/.test(String(dados.config?.metaPrazo || '')) ? dados.config.metaPrazo : '';
  const extra = { meta, reporAntes };
  if (prazo && metaAberta) {
    const meses = mesesAte(mesISO(ano, mes), prazo);
    if (meses >= 1) {
      const precisaC = Math.ceil((meta - guardadoAntes) * 100 / meses / 100) * 100;
      extra.prazo = prazo; extra.porMes = reais(precisaC); extra.meses = meses;
      extra.aperto = precisaC > dividirC;
      const minimo = motivo === 'repor' ? guardarC : 0;
      const tetoC = Math.round(dividirC * TETO_DO_PRAZO / 100) * 100;
      guardarC = Math.max(minimo, Math.min(precisaC, tetoC));
      motivo = 'prazo';
    } else {
      extra.prazoPassou = prazo;
    }
  }
  guardarC = Math.min(guardarC, dividirC);
  const diversaoPlanoC = dividirC - guardarC;

  return {
    motivo, ...extra,
    base: reais(baseC),
    folga: reais(folgaC),
    dividir: reais(dividirC),
    guardar: reais(guardarC),
    diversao: reais(diversaoPlanoC),
    porcentoGuardar: dividirC > 0 ? Math.round(guardarC / dividirC * 100) : 0,
    guardado: reais(guardadoC),
    faltaGuardar: reais(Math.max(0, guardarC - guardadoC)),
    gastoDiversao: reais(diversaoC),
    restaDiversao: reais(diversaoPlanoC - diversaoC),
    // O botão "Guardar agora" só oferece o que já está sobrando de verdade.
    guardarAgora: Math.floor(Math.min(Math.max(0, guardarC - guardadoC), Math.max(0, centavos(sobra)),
      Math.max(0, saldo === Infinity ? Infinity : centavos(saldo))) / 100),
  };
}

/* ---------------- o resumo do mês que passou ---------------- */

export function mesAnterior(ano, mes) { return mes === 1 ? { ano: ano - 1, mes: 12 } : { ano, mes: mes - 1 }; }

/** O resumo de um mês, ou null se não houve nada lançado nele. */
export function resumoDoMes(dados, ano, mes) {
  const lim = limitesDoMes(ano, mes);
  const doMes = (l) => (l || []).filter((x) => noIntervalo(x.data, lim) && !foraDaConta(x));
  const desp = doMes(dados.despesas), rec = doMes(dados.receitas);
  if (!desp.length && !rec.length) return null;

  const p = calcularPainel(dados, ano, mes).mesReal;
  let guardadoC = 0;
  const porCategoria = new Map();
  for (const d of desp) {
    if (texto(d.status) === 'estornado') continue;
    if (texto(d.categoria) === 'investimentos') { guardadoC += centavos(d.valor); continue; }
    if (texto(d.categoria) === 'empréstimo') continue;
    const cat = d.categoria || 'Outros';
    porCategoria.set(cat, (porCategoria.get(cat) || 0) + centavos(d.valor));
  }
  for (const r of rec) if (texto(r.categoria) === 'investimento') guardadoC -= centavos(r.valor);
  const [maior] = [...porCategoria].sort((a, b) => b[1] - a[1]);

  const ant = mesAnterior(ano, mes);
  const limAnt = limitesDoMes(ant.ano, ant.mes);
  const temAnterior = (dados.despesas || []).some((d) => noIntervalo(d.data, limAnt) && !foraDaConta(d));
  const gastouAntes = temAnterior ? calcularPainel(dados, ant.ano, ant.mes).mesReal.despesas : null;

  return {
    ano, mes,
    entrou: p.receitas,
    gastou: p.despesas,
    sobrou: reais(centavos(p.receitas) - centavos(p.despesas)),
    guardou: reais(guardadoC),
    maiorCategoria: maior ? { nome: maior[0], valor: reais(maior[1]) } : null,
    gastouAntes,
    diferenca: gastouAntes === null ? null : reais(centavos(p.despesas) - centavos(gastouAntes)),
  };
}
