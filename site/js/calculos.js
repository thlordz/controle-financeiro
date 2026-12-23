// =========================================================
// Motor de cálculo do painel
// Porte fiel de Início_Módulo.bas -> Sub AtualizarPainel()
// e da fórmula da coluna Status da tabela Devedores.
// =========================================================

import { paraData, hoje, texto, diferencaEmDias } from './util.js';

/**
 * Status do devedor. Porte da fórmula da coluna A de Devedores:
 * =SE(Pgto. Previsto="";"";SE(Pagou em="-";"Perdoado";
 *    SE(Pagou em<>"";"Pago";SE(Pgto. Previsto>=HOJE();"Pendente";"Atrasado"))))
 */
export function statusDevedor(dev, referencia = hoje()) {
  if (!dev.pgtoPrevisto) return '';
  if (dev.pagouEm === '-') return 'Perdoado';
  if (dev.pagouEm) return 'Pago';
  // Não pagou e a dívida foi junto para o mês seguinte: quem cobra
  // agora é o lançamento novo, este fica só de histórico.
  if (dev.somadoEm) return 'Somado';
  const previsto = paraData(dev.pgtoPrevisto);
  if (!previsto) return '';
  return diferencaEmDias(previsto, referencia) >= 0 ? 'Pendente' : 'Atrasado';
}

/**
 * Lançamento que a pessoa pediu para "deixar fora do saldo". É o
 * empréstimo que saiu do cofrinho e volta para ele: aparece na lista,
 * para lembrar de cobrar, mas não é dinheiro da conta.
 */
export const foraDaConta = (x) => texto(x?.foraDaConta) === 'sim';

/** Quem ainda deve de verdade: nem pagou, nem foi somado, nem perdoado. */
export function aindaVaiPagar(dev, referencia = hoje()) {
  return !['pago', 'somado', 'perdoado'].includes(texto(statusDevedor(dev, referencia)));
}

/** Primeiro e último dia do mês, como DateSerial(ano,mes,1) e DateSerial(ano,mes+1,0). */
export function intervaloDoMes(ano, mes) {
  return {
    dtInicio: new Date(ano, mes - 1, 1),
    dtFim: new Date(ano, mes, 0)
  };
}

/**
 * Dinheiro que só passa pela conta: tirar do cofrinho, guardar nele,
 * emprestar, pegar emprestado, receber de volta um empréstimo. Ele
 * entra de um lado e sai do outro, então não é renda nem gasto de
 * verdade. O saldo e o "quanto vai sobrar" continuam contando tudo
 * (o dinheiro passa mesmo pela conta); só os cartões de Receitas e
 * Despesas do mês o deixam de fora, para mostrar o mês de verdade.
 */
const CATEGORIAS_DE_PASSAGEM = new Set(['investimento', 'investimentos', 'empréstimo', 'emprestimo']);
export const ehPassagem = (categoria) => CATEGORIAS_DE_PASSAGEM.has(texto(categoria));

function dentroDoIntervalo(iso, dtInicio, dtFim) {
  const d = paraData(iso);
  if (!d) return false;
  return d >= dtInicio && d <= dtFim;
}

/**
 * Calcula todos os valores do painel de Início para o mês/ano indicados.
 * As chaves mantêm o nome da célula original da planilha para rastreabilidade.
 */
export function calcularPainel(dados, ano, mes, opcoes = {}) {
  const { dtInicio, dtFim } = intervaloDoMes(ano, mes);

  const receitas = (dados.receitas || []).filter((x) => !foraDaConta(x));
  const despesas = (dados.despesas || []).filter((x) => !foraDaConta(x));
  const devedores = (dados.devedores || []).filter((x) => !foraDaConta(x));

  // Ajuste acumulado do saldo (O3), mexido só pelo botão "Reajustar".
  const ajusteSaldo = Number(dados.config?.ajusteSaldo) || 0;

  // O que, do mês, é só dinheiro de passagem (ver ehPassagem).
  const passagem = { entrou: 0, aEntrar: 0, saiu: 0, aSair: 0 };

  // --- RECEITAS (do mês) ---
  let receitaMes = 0;
  let receitaRecebida = 0;
  let receitaPendente = 0;

  for (const r of receitas) {
    if (!dentroDoIntervalo(r.data, dtInicio, dtFim)) continue;
    const valor = Number(r.valor) || 0;
    receitaMes += valor;
    const recebida = texto(r.status) === 'recebido';
    if (recebida) receitaRecebida += valor;
    else receitaPendente += valor;
    if (ehPassagem(r.categoria)) {
      if (recebida) passagem.entrou += valor; else passagem.aEntrar += valor;
    }
  }

  // --- DESPESAS (do mês) ---
  let despesaMes = 0;
  let despesaPaga = 0;
  let despesaPendente = 0;
  let faturaConfirmada = 0; // B13: cartão de crédito só Pendente
  let faturaPaga = 0;       // C15: cartão de crédito já Pago
  let faturaTotal = 0;      // B15: cartão de crédito Pendente + Aguardando

  for (const d of despesas) {
    if (!dentroDoIntervalo(d.data, dtInicio, dtFim)) continue;
    const valor = Number(d.valor) || 0;
    const status = texto(d.status);
    const forma = String(d.formaPgto || '');

    // Estornado é compra que voltou: ela aconteceu, mas o dinheiro não
    // saiu. Fica no app para você ver o histórico e não conta em nada.
    // Pago, pendente e aguardando já a deixavam de fora por não serem
    // ela; o total do mês é o único que somava tudo e precisa saber.
    if (status === 'estornado') continue;

    // Despesa do mês: todas (inclui Aguardando)
    despesaMes += valor;

    if (status === 'pago') despesaPaga += valor;
    if (status === 'pendente' || status === 'aguardando') despesaPendente += valor;
    if (ehPassagem(d.categoria)) {
      if (status === 'pago') passagem.saiu += valor;
      if (status === 'pendente' || status === 'aguardando') passagem.aSair += valor;
    }

    // Fatura do cartão: só Cartão de Crédito
    if (forma.toLowerCase().includes('crédito')) {
      if (status === 'pendente') faturaConfirmada += valor;
      if (status === 'pago') faturaPaga += valor;
      if (status === 'pendente' || status === 'aguardando') faturaTotal += valor;
    }
  }

  // --- DEVEDORES (do mês) ---
  const referencia = hoje();
  let devedoresPagos = 0;
  let devedoresPendentes = 0;

  for (const v of devedores) {
    if (!dentroDoIntervalo(v.pgtoPrevisto, dtInicio, dtFim)) continue;
    const valor = Number(v.valor) || 0;
    const st = texto(statusDevedor(v, referencia));
    if (st === 'pago') devedoresPagos += valor;
    else if (aindaVaiPagar(v, referencia)) devedoresPendentes += valor;
    // Empréstimo voltando é o próprio dinheiro de volta, não renda.
    if (ehPassagem(v.tipo)) {
      if (st === 'pago') passagem.entrou += valor;
      else if (aindaVaiPagar(v, referencia)) passagem.aEntrar += valor;
    }
  }

  // --- HISTÓRICO COMPLETO (para o saldo em conta) ---
  let receitaTotalRecebida = 0;
  for (const r of receitas) {
    if (texto(r.status) === 'recebido') receitaTotalRecebida += Number(r.valor) || 0;
  }

  let despesaTotalPaga = 0;
  for (const d of despesas) {
    if (texto(d.status) === 'pago') despesaTotalPaga += Number(d.valor) || 0;
  }

  let devedoresTotalPagos = 0;
  for (const v of devedores) {
    if (texto(statusDevedor(v, referencia)) === 'pago') devedoresTotalPagos += Number(v.valor) || 0;
  }

  const saldoConta =
    ajusteSaldo + receitaTotalRecebida + devedoresTotalPagos - despesaTotalPaga;

  // Olhando um mês que ainda não chegou, o que ficou pendente nos
  // meses do meio também vai acontecer antes dele: a fatura de dezembro
  // ainda vai sair quando janeiro chegar. Sem isto o "quanto vai sobrar"
  // de janeiro partia do saldo de hoje e só tirava as contas de
  // janeiro, e saía maior do que vai ser. `pendentesDesde` é o
  // primeiro dia do mês de hoje; os cartões do mês não mudam.
  const antes = { entra: 0, devedores: 0, sai: 0 };
  if (opcoes.pendentesDesde) {
    const desde = paraData(opcoes.pendentesDesde);
    const ate = new Date(dtInicio.getTime() - 1);
    if (desde && desde <= ate) {
      for (const r of receitas) {
        if (dentroDoIntervalo(r.data, desde, ate) && texto(r.status) !== 'recebido') antes.entra += Number(r.valor) || 0;
      }
      for (const d of despesas) {
        if (!dentroDoIntervalo(d.data, desde, ate)) continue;
        const st = texto(d.status);
        if (st === 'pendente' || st === 'aguardando') antes.sai += Number(d.valor) || 0;
      }
      for (const v of devedores) {
        if (!dentroDoIntervalo(v.pgtoPrevisto, desde, ate)) continue;
        if (aindaVaiPagar(v, referencia)) antes.devedores += Number(v.valor) || 0;
      }
    }
  }

  const possGastar =
    saldoConta + receitaPendente + devedoresPendentes - despesaPendente
    + antes.entra + antes.devedores - antes.sai;

  return {
    saldoConta,                                              // B5
    receitasDoMes: receitaMes + devedoresPagos + devedoresPendentes, // B8
    recebido: receitaRecebida + devedoresPagos,              // B10
    faltaReceber: receitaPendente + devedoresPendentes,      // C10
    possoGastar: possGastar,                                 // E5
    // O mesmo E5 se nenhum devedor pagar: é a conta do pior caso.
    possoGastarSemDevedores: possGastar - devedoresPendentes - antes.devedores,
    devedoresPendentes,
    // O que os meses do meio ainda devem (só com `pendentesDesde`).
    pendenteAntes: antes,
    despesasDoMes: despesaMes,                               // E8
    pago: despesaPaga,                                       // E10
    faltaPagar: despesaPendente,                             // F10
    faturaAtual: faturaConfirmada,                           // B13
    faturaTotalPrevista: faturaTotal,                        // B15
    faturaPaga,                                              // C15
    // Os mesmos totais do mês sem o dinheiro de passagem (cofrinho e
    // empréstimos): é o que os cartões do Início mostram.
    mesReal: {
      receitas: receitaMes + devedoresPagos + devedoresPendentes - passagem.entrou - passagem.aEntrar,
      recebido: receitaRecebida + devedoresPagos - passagem.entrou,
      faltaReceber: receitaPendente + devedoresPendentes - passagem.aEntrar,
      despesas: despesaMes - passagem.saiu - passagem.aSair,
      pago: despesaPaga - passagem.saiu,
      faltaPagar: despesaPendente - passagem.aSair,
      passagemEntra: passagem.entrou + passagem.aEntrar,
      passagemSai: passagem.saiu + passagem.aSair,
    },
    rotuloPossoGastar: possGastar < 0 ? 'QUANTO ESTOU DEVENDO:' : 'QUANTO VAI SOBRAR:',
    devendo: possGastar < 0
  };
}
