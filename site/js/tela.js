// =========================================================
// A tela.
//
// Todo o desenho do app mora aqui: as telas, os formulários, a folha
// que sobe, os popups e a personalização. O que este arquivo NÃO faz
// é conta: para saber quanto sobra ou qual o saldo, ele chama
// `calculos.js`, que segue coberto pelos testes.
//
// A gravação também não é daqui: qualquer mudança nos dados passa por
// `mexeuNosDados()`, que avisa quem sabe salvar.
// =========================================================

import { calcularPainel, statusDevedor as statusDevedorReal, foraDaConta, aindaVaiPagar } from './calculos.js';
import {
  novoId, carimbar, agora, registrarRemocao, ESTORNADO,
  copiarFixasReceitas, copiarFixasDespesas, copiarRecorrentesDevedores,
  fixasReceitasACopiar, fixasDespesasACopiar, recorrentesACopiar,
  mesAnterior, proximoMes, desfazerSoma, contaDaVirada,
  editarSerie, apagarDaSerie, mudouNaSerie, ehFixo, limparCopiasRepetidas,
  segueFixo, salvarNaSerie, completarSerie,
  praRepor, sugestaoDeRepor, nomeDaRetirada, aporteRepoe, REPOR_AUTOMATICO_DESDE,
} from './dominio.js';
import { hoje, paraISO, paraData, formatarData } from './util.js';
import { planoDoMes, resumoDoMes, guardadoAte, mesAnterior as mesQuePassou } from './plano.js';
import { VERSAO } from './versao.js';
import { montarParcelas, limitarVezes, nomeDaParcela, VEZES, parcelaDe, proximasParcelas, irmasDaParcela, novoCodigoDaCompra, nomeSemParcela, renomearParcela, jaPaga } from './parcelado.js';
import { ligarRetrato, abrirRetrato, fecharRetrato, retratoAberto, atualizarRetrato } from './telaRetrato.js';
import { podeInstalar, instalarApp, ehIphoneNoNavegador, quandoMudarInstalacao } from './pwa.js';
import { PASSOS, GRUPOS, procurarAjuda, grifar, totalDePerguntas } from './ajuda.js';
import {
  contasDisponiveis, contaLogada, criarConta, entrar, sair, esqueciSenha, trocarSenha,
  quandoContaMudar, lerVoltaDoEmail,
} from './conta.js';
import {
  lerConfiguracao, gravarConfiguracao, limparConfiguracao, estaLigada,
} from './sincronia.js';
import {
  sincronizarAgora, testarConexao, estadoDaSincronia, quandoSincroniaMudar,
  contarTempo, trazerTudoDoBanco, mandarNoBanco,
} from './sincroniaApp.js';
import { guardarMidia, lerMidia, apagarMidia, emTamanho, lerArquivoDaMidia } from './midia.js';
import { temAcesso, pedirAcesso, prepararDrive, soltarAcesso, quemEsta, garantirPastas,
  enviarArquivo, baixarArquivo, jogarNaLixeira, linkDoDrive } from './drive.js';
import { temVersaoNova, versaoLaFora } from './atualizacao.js';
import { salvarArquivo } from './arquivos.js';
import { MODOS, movimentos, extratoCsv, relatorioTexto, nomeDoArquivo } from './exportar.js';
import { lerArquivoDoBanco, conferirFatura, aprenderNomes } from './importar.js';
import {
  COLUNAS as COLUNAS_PLANILHA, EXPLICACAO, VAZIO, NOME_DO_CAMPO,
  lerPlanilha, planejarPlanilha, aplicarPlanilha, exportarPlanilha, instrucoesDaPlanilha,
} from './planilha.js';
import {
  lerValor, lerData, dataCurta, categoriaPeloNome, formaPeloNome, ehCredito,
  dataDepoisDoFechamento, aplicarFechamento, notaDaCompra, problemasDaLinha, linhaParaLancamento,
} from './varios.js';

/** No aparelho mesmo, não no navegador nem no Electron. */
const noCelular = () => Boolean(window.Capacitor?.isNativePlatform?.());

/** Chamado toda vez que a tela mexe nos dados. Ligado em app.js. */
let aoMexer = () => {};
export function quandoMexer(fn) { aoMexer = fn; }
/**
 * Avisa que os dados mudaram — e carimba o que mudou.
 *
 * O carimbo é a hora da última alteração do lançamento, e é com ele
 * que a sincronia decide o que subir: ela manda o que for mais novo
 * que a última visita. Um lançamento editado sem carimbo novo carrega
 * a data antiga, fica atrás daquele corte e **nunca sobe** — a
 * alteração existe aqui e em lugar nenhum mais.
 *
 * Era o que acontecia com toda edição desde o redesenho da 4.0:
 * trocar um status no celular não mudava nada no computador, porque
 * a troca não viajava. Quem chama esta função passa o que tocou.
 */
function mexeuNosDados(...tocados) {
  for (const item of tocados) {
    if (item && typeof item === 'object') carimbar(item);
  }
  aoMexer(D);
  conferirReposicao();
}

/**
 * Voltou dinheiro pro cofrinho com esta mudança? Mostra o "Pra repor"
 * descendo. Só o que a pessoa fez aqui chega a este ponto: o que vem
 * de outro aparelho só atualiza a conta (`anotarReposicaoVista`).
 */
let reposicaoVista = null;
function anotarReposicaoVista() {
  try {
    const itens = listaInvestimento();
    reposicaoVista = {
      ...praRepor(D),
      investido: itens.reduce((t, i) => t + i.valor, 0),
      // Só o que entrou (aporte e rendimento). Apagar uma retirada
      // também sobe o total, mas isso não é guardar dinheiro.
      entrou: itens.reduce((t, i) => t + (i.valor > 0 ? i.valor : 0), 0),
    };
  } catch { reposicaoVista = null; }
}
function conferirReposicao() {
  const antes = reposicaoVista;
  anotarReposicaoVista();
  const agora = reposicaoVista;
  if (!antes || !agora) return;
  // Espera a folha do formulário terminar de fechar.
  if (agora.jaVoltou > antes.jaVoltou + 0.001) {
    const abateu = Math.min(agora.jaVoltou - antes.jaVoltou, antes.falta);
    if (abateu > 0) {
      // Abateu retirada: o "Pra repor" é mais urgente e fala sozinho.
      setTimeout(() => mostrarReposicaoDescendo(antes.falta, agora.falta, abateu), 380);
      return;
    }
  }
  if (agora.entrou > antes.entrou + 0.004 && agora.investido > antes.investido + 0.004) {
    setTimeout(() => mostrarMetaSubindo(antes.investido, agora.investido), 380);
  }
}

/**
 * A faixinha dourada da meta: aparece no alto, o anel fecha e some
 * sozinha. De propósito, nada a ver com o cartão do "Pra repor" (que
 * sobe de baixo, é verde e espera um toque): um é dívida com você
 * mesmo, o outro é progresso. Nos marcos de 25, 50, 75 e 100% ela fica
 * maior e demora mais.
 */
const MARCOS_DA_META = [[100, 'Bateu a meta!'], [75, 'Três quartos da meta!'], [50, 'Metade da meta!'], [25, 'Um quarto da meta!']];
function mostrarMetaSubindo(de, para) {
  const meta = Number(D.config.metaInvestimento) || 0;
  if (meta <= 0) return;
  const pDe = Math.max(0, de / meta * 100), pPara = Math.max(0, para / meta * 100);
  const marco = MARCOS_DA_META.find(([m]) => pDe < m && pPara >= m);
  const bateu = para >= meta;
  const titulo = marco ? marco[1] : bateu ? 'Meta batida' : 'Meta';
  const inteiro = (v) => `<span class="meta-faixa__inteiro">${real(v)}</span>`;
  const sub = bateu ? `Você tem ${inteiro(para)} guardados` : `Faltam ${inteiro(meta - para)} de ${inteiro(meta)}`;
  const mostra = (p) => (p >= 100 && bateu ? 100 : Math.min(99, Math.floor(p)));
  const VOLTA = 100.53;   // circunferência do anel (raio 16)
  const furo = (p) => (VOLTA * (1 - Math.min(100, p) / 100)).toFixed(2);

  document.querySelectorAll('.meta-faixa').forEach((v) => v.remove());
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'meta-faixa' + (marco ? ' meta-faixa--marco' : '');
  b.setAttribute('role', 'status');
  b.setAttribute('aria-label', `${titulo}. ${mostra(pPara)}% da meta. ${sub.replace(/<[^>]+>/g, '')}`);
  b.innerHTML = `<svg class="meta-faixa__anel" width="44" height="44" viewBox="0 0 40 40" aria-hidden="true">
      <circle class="trilho" cx="20" cy="20" r="16" fill="none" stroke-width="5"/>
      <circle class="cheio" cx="20" cy="20" r="16" fill="none" stroke-width="5" stroke-linecap="round"
        stroke-dasharray="${VOLTA}" stroke-dashoffset="${furo(pDe)}" transform="rotate(-90 20 20)"/>
      <text x="20" y="23.5" text-anchor="middle" class="meta-faixa__pct">${mostra(pDe)}%</text>
    </svg>
    <span class="meta-faixa__meio">
      <b class="meta-faixa__titulo">${titulo}</b>
      <span class="meta-faixa__sub dinheiro">${sub}</span>
    </span>`;
  document.body.appendChild(b);
  const pct = b.querySelector('.meta-faixa__pct');
  let fechou = false;
  const fechar = () => {
    if (fechou) return; fechou = true;
    b.classList.remove('meta-faixa--vem');
    setTimeout(() => b.remove(), 450);
  };
  b.onclick = fechar;
  requestAnimationFrame(() => requestAnimationFrame(() => {
    b.classList.add('meta-faixa--vem');
    b.querySelector('.cheio').setAttribute('stroke-dashoffset', furo(pPara));
  }));
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) pct.textContent = mostra(pPara) + '%';
  else {
    const inicio = performance.now() + 200, dura = 1100;
    const passo = (t) => {
      if (!b.isConnected) return;
      const k = Math.max(0, Math.min(1, (t - inicio) / dura));
      pct.textContent = mostra(pDe + (pPara - pDe) * (1 - Math.pow(1 - k, 3))) + '%';
      if (k < 1) requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
  }
  setTimeout(fechar, marco ? 5200 : 3200);
}

/* ===================================================================
   Protótipo navegável do Meus Gastos.
   Os dados são os de verdade, exportados do app.
   =================================================================== */

let D = null;   // preenchido por iniciarTela()

const MESES = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
const DIAS_DA_SEMANA = ['domingo','segunda','terça','quarta','quinta','sexta','sábado'];

const estado = {
  tela: 'inicio',
  ano: 2026,
  mes: 8,            // 0 a 11
  escolhido: null,   // id do lançamento aberto
  busca: '',
  // Eram opções em Ajustes → Geral; agora ficam sempre ligadas, que é
  // como todo mundo acabava usando.
  detalheInicio: true,   // os números de "já entrou / ainda falta" na tela inicial
  mostrarObs: true,      // a observação embaixo de cada lançamento
  semDevedores: false,   // "quanto vai sobrar" sem contar o que te devem
  esconderValores: false, // o olho do topo: para abrir o app na rua
  filtro: 'todos',
  formasFora: new Set(),  // formas DESMARCADAS no filtro das despesas (vazio = todas)
  selecao: new Set(),
  ajuste: null,    // seção aberta dentro dos Ajustes
};

/* ---------------- utilidades ---------------- */
// Com "esconder valores" ligado, todo dinheiro da tela vira bolinhas.
// Quase tudo passa por aqui, então um lugar só cobre o app inteiro;
// os campos de digitar valor ficam de fora de propósito.
const real = (n) => estado.esconderValores ? 'R$ •••••'
  : 'R$ ' + (n || 0).toLocaleString('pt-BR', {minimumFractionDigits:2, maximumFractionDigits:2});
const bonito = (s) => s ? s.split('-').reverse().join('/') : '';
const texto = (s) => String(s || '').trim().toLowerCase();
const noMes = (data) => {
  if (!data) return false;
  const [a, m] = data.split('-').map(Number);
  return a === estado.ano && m === estado.mes + 1;
};
const $ = (id) => document.getElementById(id);

function icone(nome, tamanho = 21) {
  const caminhos = {
    casa:'<path d="m3 10 9-7 9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    sobe:'<path d="M12 19V5"/><path d="m5 12 7-7 7 7"/>',
    desce:'<path d="M12 5v14"/><path d="m19 12-7 7-7-7"/>',
    gente:'<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/>',
    sair:'<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
    grafico:'<path d="M3.5 20.5h17"/><rect x="5" y="11" width="3.2" height="6.5" rx="1"/><rect x="10.4" y="5.5" width="3.2" height="12" rx="1"/><rect x="15.8" y="13.5" width="3.2" height="4" rx="1"/>',
    calendario:'<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    porco:'<path d="M19 5c-1.5 0-2.8 1.4-3 2-3.5-1.5-11-.3-11 5 0 1.8 0 3 2 4.5V20h4v-2h3v2h4v-4c1-.5 1.7-1 2-2h2v-4h-2c0-1-.5-1.5-1-2V5Z"/>',
    engrenagem:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1A1.6 1.6 0 0 0 9 19.4a1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1A1.6 1.6 0 0 0 4.6 9a1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z"/>',
    cartao:'<rect x="2" y="6" width="20" height="13" rx="2.5"/><path d="M2 10h20"/>',
    caindo:'<path d="M3 17l5-5 4 4 8-8"/><path d="M15 8h6v6"/><path d="M3 3l18 18"/>',
    subindo:'<path d="M3 17l5-5 4 4 8-8"/><path d="M15 8h6v6"/>',
    seta:'<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
    volta:'<path d="M19 12H5"/><path d="m12 19-7-7 7-7"/>',
    lupa:'<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    mais:'<path d="M12 5v14M5 12h14"/>',
    filtro:'<path d="M4 6h16M7 12h10M10 18h4"/>',
    nuvem:'<path d="M7 18a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 8.5a4 4 0 0 1 0 9.5H7Z"/>',
    clipe:'<path d="M21 8.5 12.5 17a4.6 4.6 0 0 1-6.5-6.5l8-8a3 3 0 0 1 4.3 4.3l-8 8a1.5 1.5 0 0 1-2.1-2.1l7.3-7.3"/>',
    copiar:'<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    parcela:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M9 15h6"/>',
    check:'<path d="M4.5 12.6 9.4 17.5 19.5 7.2"/>',
    sino:'<path d="M18 8a6 6 0 1 0-12 0c0 7-3 8-3 8h18s-3-1-3-8"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
    gota:'<path d="M12 3s6 6.4 6 10.4A6 6 0 0 1 6 13.4C6 9.4 12 3 12 3Z"/>',
    quadro:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m3 16 5-5 4 4 3-3 6 6"/><circle cx="9" cy="9" r="1.4"/>',
    letra:'<path d="M5 19 12 5l7 14M8.2 14h7.6"/>',
    atualizar:'<path d="M21 12a9 9 0 1 1-2.6-6.4"/><path d="M21 3v6h-6"/>',
    filme:'<rect x="2.5" y="5" width="19" height="14" rx="2"/><path d="M7 5v14M17 5v14M2.5 12h19M2.5 8.5h4.5M2.5 15.5h4.5M17 8.5h4.5M17 15.5h4.5"/>',
    fogo:'<path d="M12 22c4 0 6.5-2.6 6.5-6 0-4.5-4.5-6-4-11-2.5 1.5-4 4-4 6.5 0 1.5-1 2-1.5 1.5-1-1-1-2.5-1-2.5S5.5 12 5.5 16c0 3.4 2.5 6 6.5 6Z"/>',
    sol:'<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.2 5.2l1.4 1.4M17.4 17.4l1.4 1.4M18.8 5.2l-1.4 1.4M6.6 17.4l-1.4 1.4"/>',
    lua:'<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z"/>',
    sistema:'<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4"/>',
    olho:'<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/>',
    olhoFechado:'<path d="M3 3l18 18"/><path d="M10.6 5.6A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-3.1 3.9M6.3 7.3A16 16 0 0 0 2.5 12S6 18.5 12 18.5a9 9 0 0 0 4.2-1"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
    alerta:'<path d="M10.3 3.9 2.4 17.6A2 2 0 0 0 4.1 20.6h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/><path d="M12 9.5v4.2"/><circle cx="12" cy="16.9" r=".6" fill="currentColor"/>',
    ajuda:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.6 2.6 0 1 1 3.4 2.5c-.6.2-.9.8-.9 1.4v.6"/><circle cx="12" cy="17" r=".6" fill="currentColor"/>',
  };
  return `<svg width="${tamanho}" height="${tamanho}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">${caminhos[nome]||''}</svg>`;
}

/* ===================================================================
   Ponte com os módulos de cálculo do app.

   Nada aqui recalcula nada: são adaptadores finos que traduzem os
   nomes que a tela usa para os que o `calculos.js` devolve. Foi de propósito, aqueles módulos têm 87 testes em cima
   e não podem ser reescritos por causa de uma troca de desenho.
   =================================================================== */
function statusDevedor(v) { return statusDevedorReal(v); }

function painel(dados = D, opcoes = {}) {
  const p = calcularPainel(dados, estado.ano, estado.mes + 1, opcoes);
  return {
    saldo: p.saldoConta,
    sobra: estado.semDevedores ? p.possoGastarSemDevedores : p.possoGastar,
    sobraComDevedores: p.possoGastar,
    sobraSemDevedores: p.possoGastarSemDevedores,
    // Com a previsão, inclui quem ficou devendo nos meses do meio.
    devedoresAReceber: p.devedoresPendentes + (p.pendenteAntes?.devedores || 0),
    devedoresDoMes: p.devedoresPendentes,
    devendo: p.devendo,
    receitasDoMes: p.receitasDoMes,
    recebido: p.recebido,
    faltaReceber: p.faltaReceber,
    despesasDoMes: p.despesasDoMes,
    pago: p.pago,
    faltaPagar: p.faltaPagar,
    mesReal: p.mesReal,
    // `fatura` é o nome curto que a tela de Despesas usa há tempos.
    // Os outros dois entram com o nome da planilha: a atual é só o que
    // está confirmado, a prevista soma o que ainda pode entrar.
    fatura: p.faturaTotalPrevista,
    faturaAtual: p.faturaAtual,
    faturaTotalPrevista: p.faturaTotalPrevista,
    faturaPaga: p.faturaPaga,
    pendenteAntes: p.pendenteAntes,
  };
}

/* ===================================================================
   A previsão: o mês como ele vai ficar.

   Os fixos só existem num mês depois de alguém apertar "trazer". Até
   lá, o "quanto vai sobrar" do mês que vem não tinha o aluguel, a
   internet, o salário, e mostrava um número que não ia acontecer. Era
   preciso trazer tudo, nas três telas, só para poder olhar.

   Agora o Início faz isso sozinho numa CÓPIA dos dados, que é jogada
   fora em seguida: traz os fixos de cada mês, de hoje até o mês que
   se está olhando, e faz a conta em cima dela. Nada é gravado. Os
   fixos de verdade continuam vindo pelo botão, quando você quiser.
   =================================================================== */
const indiceDoMes = (ano, mes1) => ano * 12 + (mes1 - 1);
const doIndice = (i) => ({ ano: Math.floor(i / 12), mes: (i % 12) + 1 });

/** Traz os fixos dos três tipos, de cada mês, de hoje até o alvo. Devolve quantos. */
function trazerFixosAte(dados, ano, mes1) {
  const h = hoje();
  const de = Math.min(indiceDoMes(h.getFullYear(), h.getMonth() + 1), indiceDoMes(ano, mes1));
  let n = 0;
  for (let i = de; i <= indiceDoMes(ano, mes1); i++) {
    const { ano: a, mes: m } = doIndice(i);
    n += copiarFixasReceitas(dados, a, m) + copiarFixasDespesas(dados, a, m)
       + copiarRecorrentesDevedores(dados, a, m);
  }
  return n;
}

/** O painel do Início: com os fixos que ainda não vieram, e o que ficou pendente antes. */
function painelPrevisto() {
  const h = hoje();
  const atual = indiceDoMes(h.getFullYear(), h.getMonth() + 1);
  const alvo = indiceDoMes(estado.ano, estado.mes + 1);
  // Mês que já passou é história: mostra como está.
  if (alvo < atual) return { ...painel(), fixosFaltando: 0, dadosPrevistos: D };
  const copia = structuredClone(D);
  const fixosFaltando = trazerFixosAte(copia, estado.ano, estado.mes + 1);
  const desde = alvo > atual ? `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, '0')}-01` : '';
  const p = painel(copia, desde ? { pendentesDesde: desde } : {});
  return { ...p, fixosFaltando, dadosPrevistos: copia };
}

/**
 * O alerta do "quanto vai sobrar": o dinheiro que sobra é de quem te deve?
 *
 * Dois casos. Forte: sem os devedores você fica devendo, ou seja, a
 * sobra inteira depende deles pagarem. Fraco: ainda sobra sem eles,
 * mas pouco, menos de um quarto do que aparece. Com a chave "sem
 * devedores" ligada a conta já é a do pior caso, e não há o que avisar.
 */
function alertaDosDevedores(p) {
  if (estado.semDevedores || !(p.sobra > 0.005) || !(p.devedoresAReceber > 0.005)) return null;
  const sem = p.sobraSemDevedores;
  if (sem < -0.005) return { forte: true, texto: `Depende de quem te deve: sem eles, você fica devendo ${real(Math.abs(sem))}` };
  if (sem < p.sobra * 0.25) return { forte: false, texto: `Quase tudo é de quem te deve: sem eles, sobra só ${real(sem)}` };
  return null;
}

/**
 * Quando não há o que avisar, o cartão mostra mesmo assim quanto fica
 * se ninguém pagar: saber que ainda sobra também é resposta.
 */
function notaSemDevedores(p) {
  if (estado.semDevedores || !(p.devedoresAReceber > 0.005) || alertaDosDevedores(p)) return '';
  const sem = p.sobraSemDevedores;
  return `<span class="cartao__nota">Se ninguém te pagar, ${sem < -0.005 ? 'fica devendo' : 'sobra'}
    <b class="dinheiro">${real(Math.abs(sem))}</b></span>`;
}

/* ---------------- navegação ---------------- */
const TELAS = {
  inicio:      { nome: 'Início',      icone: 'casa' },
  receitas:    { nome: 'Receitas',    icone: 'sobe' },
  despesas:    { nome: 'Despesas',    icone: 'desce' },
  devedores:   { nome: 'Devedores',   icone: 'gente' },
  investir:    { nome: 'Investir',    icone: 'porco' },
  ajuda:       { nome: 'Ajuda',       icone: 'ajuda' },
  ajustes:    { nome: 'Ajustes',     icone: 'engrenagem' },
};

/**
 * O voltar do Android.
 *
 * A regra que o Thiago pediu: de qualquer tela, voltar leva para o
 * início; no início, voltar sai do app. Com a folha aberta, voltar
 * fecha a folha e não sai do lugar, senão a pessoa perde o que estava
 * digitando sem querer.
 *
 * Aqui isso é feito com o histórico do navegador, que é justamente o
 * que o Android usa por baixo. No app de verdade o mesmo desenho vira
 * um `App.addListener('backButton', …)` do Capacitor, onde `canGoBack`
 * falso significa fechar o aplicativo.
 */
function voltarDoAndroid() {
  // Com o popup do "?" aberto, voltar não faz nada: só o X fecha ele.
  if (document.getElementById('ajuda-fora')) return true;
  if ($('folha').classList.contains('aberta')) { fecharFolha(); return true; }
  if (retratoAberto()) { fecharRetrato(); return true; }
  if (estado.tela === 'ajustes' && estado.ajuste) {
    if (estado.ajuste.includes('/')) irNoAjuste(estado.ajuste.split('/')[0]);
    else voltarDosAjustes();
    return true;
  }
  if (estado.tela !== 'inicio') { ir('inicio', true); return true; }
  return false; // nada mais para desfazer: o app fecha
}

window.addEventListener('popstate', () => {
  if (voltarDoAndroid()) {
    // Continuamos dentro do app, então repomos a entrada que o voltar
    // consumiu. Sem isso, o próximo voltar pularia uma etapa.
    history.pushState({ dentro: true }, '');
  }
  // Se voltarDoAndroid devolveu falso, deixamos o navegador ir embora:
  // é o equivalente a fechar o aplicativo.
});

/**
 * O botão físico do Android.
 *
 * Sem este trecho o sistema não pergunta nada a ninguém: ele olha se
 * a tela tem histórico e, não tendo, fecha o app. Era o que estava
 * acontecendo, o primeiro toque em voltar matava o aplicativo em vez
 * de ir para o início.
 *
 * Com o ouvinte, quem decide somos nós, e só chamamos `exitApp()`
 * quando realmente não há para onde voltar.
 */
function ligarVoltarDoAndroid() {
  const App = window.Capacitor?.Plugins?.App;
  if (!App?.addListener) return;
  App.addListener('backButton', () => {
    if (!voltarDoAndroid()) App.exitApp();
  });
}

function ir(tela, doVoltar) {
  if (!doVoltar && tela !== estado.tela) history.pushState({ dentro: true }, '');
  estado.tela = tela;
  estado.escolhido = null;
  estado.busca = '';
  marcarPeloTeclado.ligado = false;
  marcarPeloTeclado.buscaNovaNaProxima = false;
  if (tela !== estado.telaDaForma) estado.formasFora.clear();
  estado.selecao.clear();
  if (tela !== 'ajustes') estado.ajuste = null;
  desenhar();
  window.scrollTo({ top: 0 });
  $('conteudo').classList.remove('entrando');
  void $('conteudo').offsetWidth;
  $('conteudo').classList.add('entrando');
}

function mudarMes(passo) {
  let m = estado.mes + passo, a = estado.ano;
  if (m < 0) { m = 11; a--; } else if (m > 11) { m = 0; a++; }
  estado.mes = m; estado.ano = a; estado.escolhido = null; estado.selecao.clear();
  desenhar();
}
function voltarParaHoje() { const h = hoje(); estado.mes = h.getMonth(); estado.ano = h.getFullYear(); desenhar(); }

/* ---------------- fixos que vêm sozinhos ---------------- */

/**
 * Marcou "todo mês"? Ele aparece nos meses seguintes, como evento
 * repetido de agenda: ao abrir um mês, os fixos dele já estão lá.
 *
 * Vai do mês de hoje até o que se está vendo (mês que já passou é
 * história e não ganha nada). Com a sincronia ligada, só depois da
 * primeira volta dela, para um aparelho desatualizado não trazer de
 * novo o que o outro já trouxe.
 */
let podeTrazerSozinho = false;
let viuSincroniaRodar = false;
quandoSincroniaMudar((e) => {
  if (e.rodando) viuSincroniaRodar = true;
  else if (viuSincroniaRodar && !podeTrazerSozinho) { podeTrazerSozinho = true; setTimeout(desenhar, 0); }
});

function trazerFixosSozinho() {
  if (!D) return 0;
  if (!podeTrazerSozinho) {
    if (estadoDaSincronia().ligada) return 0;
    podeTrazerSozinho = true;
  }
  const h = hoje();
  const atual = indiceDoMes(h.getFullYear(), h.getMonth() + 1);
  const alvo = Math.max(atual, indiceDoMes(estado.ano, estado.mes + 1));
  const { ano, mes } = doIndice(alvo);
  const n = trazerFixosAte(D, ano, mes);
  if (n) mexeuNosDados();
  return n;
}

/* ---------------- desenho ---------------- */
function desenhar() {
  trazerFixosSozinho();
  desenharMenu();
  desenharBarra();
  const p = painel();
  const conteudo = $('conteudo');
  // O CSS do computador usa isto para dar mais largura só à tela
  // inicial; as listas leem melhor estreitas.
  document.body.dataset.tela = estado.tela;

  if (estado.tela === 'inicio')        conteudo.innerHTML = telaInicio(painelPrevisto());
  else if (estado.tela === 'ajustes')  conteudo.innerHTML = telaAjustes();
  else if (estado.tela === 'investir') conteudo.innerHTML = telaInvestir();
  else if (estado.tela === 'ajuda')    conteudo.innerHTML = telaAjuda();
  else if (estado.tela === 'devedores')conteudo.innerHTML = telaDevedores();
  else                                 conteudo.innerHTML = telaLancamentos(estado.tela, p);

  // A chegada animada só quando a tela ou o mês mudam: o desenho
  // também roda a cada lançamento salvo e a cada sincronia, e aí a
  // tela tem que ficar parada.
  const onde = `${estado.tela}|${estado.ano}|${estado.mes}|${estado.ajuste || ''}`;
  if (onde !== desenhar.onde) {
    desenhar.onde = onde;
    animarChegada(conteudo);
  }

  // O botão flutua no canto de baixo (celular e computador) e some nas
  // telas sem lista, como o Início.
  const semBotao = ['inicio','ajustes','ajuda'].includes(estado.tela);
  $('fab').classList.toggle('flutuante--some', semBotao);
  preencherAmostrasDeArquivo();
  $('fab').lastChild.textContent = ' ' + (NOME_DO_NOVO[estado.tela] || 'Adicionar');
}

const poucoMovimento = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * A tela chegando: os blocos sobem em fila e os valores grandes
 * contam do zero até o número. Só os primeiros entram na fila — numa
 * lista comprida, esperar a linha 40 aparecer seria lentidão, não
 * graça.
 */
function animarChegada(raiz) {
  if (poucoMovimento()) return;
  // Em ordem de leitura. A pilha, os atalhos e a lista entram pelos
  // filhos, um a um, e não como um bloco só.
  const blocos = raiz.querySelectorAll(':scope > *, .pilha > *, .atalhos > *, #lista > *');
  let i = 0;
  for (const el of blocos) {
    if (el.matches('.pilha, .atalhos, #lista')) continue;
    if (i > 14) break;
    el.style.setProperty('--i', i++);
    el.classList.add('surge');
  }
  for (const el of raiz.querySelectorAll('.cartao__valor, .resumo__valor')) contarAte(el);
}

/** O número sobe de zero até o valor, desacelerando no fim. */
function contarAte(el) {
  const original = el.textContent;
  const achado = original.match(/\d{1,3}(?:\.\d{3})*,\d{2}/);
  if (!achado) return;
  const alvo = Number(achado[0].replace(/\./g, '').replace(',', '.'));
  if (!alvo) return;
  const antes = original.slice(0, achado.index), depois = original.slice(achado.index + achado[0].length);
  const inicio = performance.now(), duracao = 700;
  const passo = (agora) => {
    if (!el.isConnected) return;
    const k = Math.min(1, (agora - inicio) / duracao);
    const suave = 1 - Math.pow(1 - k, 4);
    el.textContent = k < 1
      ? antes + (alvo * suave).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + depois
      : original;
    if (k < 1) requestAnimationFrame(passo);
  };
  requestAnimationFrame(passo);
}

function desenharMenu() {
  const itens = ['inicio', 'receitas', 'despesas', 'devedores', 'investir', 'ajuda', 'ajustes'];
  // No computador o menu é uma coluna à esquerda, com os nomes sempre
  // à vista; o botão de adicionar mora no alto dela.
  $('menu').innerHTML = `
    <div class="menu__marca"><span class="marca marca--mini">$</span>Meus Gastos</div>` +
    // No celular o menu vira a barra de baixo, e lá só cabem seis: a
    // Ajuda fica no "?" do Início.
    itens.map((t) => `
    <button class="menu__item ${estado.tela===t?'ativo':''} ${t === 'ajuda' ? 'menu__item--pc' : ''}" onclick="ir('${t}')" title="${TELAS[t].nome}">
      ${icone(TELAS[t].icone, 19)}<span class="menu__nome">${TELAS[t].nome}</span>
    </button>`).join('') + rodapeDoMenu();
  // Sem sub-itens abrindo debaixo da tela ativa: o menu ficava pulando.
}

/** No pé do menu do computador: quem está logado e o botão de sair. */
function rodapeDoMenu() {
  const u = contaLogada();
  if (!u) return '';
  return `<div class="menu__conta">
    <button class="menu__email" onclick="abrirConta()" title="Sua conta">
      ${icone('gente', 17)}<span>${escapar(u.email)}</span></button>
    <button class="menu__item menu__sair" onclick="pedirParaSair()">
      ${icone('sair', 19)}<span class="menu__nome">Sair</span></button>
  </div>`;
}

function desenharBarra() {
  // Investir conta desde sempre, então o mês ali não muda nada.
  const semMes = ['ajustes','investir','ajuda'].includes(estado.tela);
  const comBusca = ['receitas','despesas','devedores'].includes(estado.tela);
  $('barra').innerHTML = `<div class="barra__interno">
    <div class="barra__titulo">${estado.tela === 'ajustes' && estado.ajuste
      ? fichaDaSecao(estado.ajuste).nome : TELAS[estado.tela].nome}</div>
    ${comBusca ? `<div class="busca">${icone('lupa',17)}
      <input placeholder="Procurar em ${TELAS[estado.tela].nome.toLowerCase()}…" value="${estado.busca}"
             oninput="estado.busca=this.value; redesenharLista()"></div>` : ''}
    <div class="barra__dir">
      ${semMes ? '' : `<div class="mes-pilula">
        <button class="mes-pilula__nome" onclick="voltarParaHoje()" title="Voltar para o mês de hoje">${MESES[estado.mes]} de ${estado.ano}</button>
        <button class="seta" onclick="mudarMes(-1)" aria-label="Mês anterior">‹</button>
        <button class="seta" onclick="mudarMes(1)" aria-label="Próximo mês">›</button>
      </div>`}
      ${botaoDoFiltro()}
      ${botaoDoOlho()}
    </div></div>`;
}

/** O nome do botão flutuante de adicionar em cada tela. */
const NOME_DO_NOVO = { despesas: 'Nova despesa', receitas: 'Nova receita', devedores: 'Novo devedor', investir: 'Registrar' };

/**
 * Troca só as linhas, deixando o campo de busca de pé.
 *
 * Se o recipiente ainda não existir (troca de tela, por exemplo),
 * cai para o desenho completo.
 */
function redesenharLista() {
  const lista = $('lista');
  if (!lista) { desenhar(); return; }
  lista.innerHTML = linhasDaTela();
  marcarBotaoDoFiltro();
}

function cabecalhoCelular(titulo) {
  if (estado.tela === 'inicio') return `
    <header class="topo celular-so">
      <span class="marca">$</span>
      <div>
        <div class="topo__marca">Meus Gastos</div>
        <div class="topo__ola">Olá, ${escapar(seuNome())}</div>
      </div>
      ${botaoDoOlho()}
      <button class="redondo" onclick="ir('ajuda')" aria-label="Ajuda">${icone('ajuda',20)}</button>
      <button class="redondo" onclick="ir('ajustes')" aria-label="Ajustes">${icone('engrenagem',20)}</button>
    </header>`;
  return `
    <div class="voltar celular-so">
      <div class="voltar__titulo">${titulo}</div>
      <span class="voltar__dir">${botaoDoOlho()}</span>
    </div>`;
}

/**
 * Esconder os valores: para abrir o app na rua sem mostrar quanto
 * tem. É do aparelho (fica guardado nele), não da conta: quem esconde
 * no celular pode querer ver tudo no computador de casa.
 */
function botaoDoOlho() {
  const escondido = estado.esconderValores;
  return `<button class="redondo olho" onclick="alternarValores()"
    aria-label="${escondido ? 'Mostrar os valores' : 'Esconder os valores'}"
    title="${escondido ? 'Mostrar os valores' : 'Esconder os valores'}">${icone(escondido ? 'olhoFechado' : 'olho', 20)}</button>`;
}

function alternarValores() {
  estado.esconderValores = !estado.esconderValores;
  guardar('cf:esconderValores', estado.esconderValores);
  desenhar();
  avisar(estado.esconderValores ? 'Valores escondidos' : 'Valores à mostra');
}

/**
 * A pesquisa do celular, no alto, logo abaixo do mês. Ficava depois
 * dos resumos e da fatura, e era preciso rolar para achar. (No
 * computador ela mora na barra de cima.)
 */
function buscaCelular() {
  return `<div class="busca-e-filtro celular-so">
    <div class="busca busca--topo">${icone('lupa',17)}
      <input placeholder="Procurar em ${TELAS[estado.tela].nome.toLowerCase()}…" value="${escapar(estado.busca)}"
             oninput="estado.busca=this.value; redesenharLista()">
    </div>
    ${botaoDoFiltro()}
  </div>`;
}

/**
 * O filtro virou um ícone do lado da busca (era uma ficha a mais no
 * meio dos botões de lançar). O número em cima diz quantos filtros
 * estão valendo; a linha com a soma continua embaixo, na lista.
 */
function botaoDoFiltro() {
  if (!['receitas', 'despesas'].includes(estado.tela)) return '';
  const n = filtrosAtivos().length;
  return `<button class="redondo botao-filtro${n ? ' botao-filtro--ativo' : ''}" onclick="abrirFiltro()" aria-label="Filtrar${n ? ` (${n} valendo)` : ''}" title="Filtrar">
    ${icone('filtro', 19)}<span class="botao-filtro__n">${n || ''}</span></button>`;
}
function marcarBotaoDoFiltro() {
  const n = ['receitas', 'despesas'].includes(estado.tela) ? filtrosAtivos().length : 0;
  document.querySelectorAll('.botao-filtro').forEach((b) => {
    b.classList.toggle('botao-filtro--ativo', n > 0);
    b.querySelector('.botao-filtro__n').textContent = n || '';
    b.setAttribute('aria-label', `Filtrar${n ? ` (${n} valendo)` : ''}`);
  });
}

function barraMesCelular() {
  return `
    <div class="mes-barra celular-so">
      <button class="seta" onclick="mudarMes(-1)" aria-label="Mês anterior">‹</button>
      <button class="mes-barra__meio" onclick="voltarParaHoje()">
        <span class="mes-barra__nome">${MESES[estado.mes]} de ${estado.ano}</span>
        <span class="mes-barra__hoje">hoje: ${formatarData(hoje())}</span>
      </button>
      <button class="seta" onclick="mudarMes(1)" aria-label="Próximo mês">›</button>
    </div>`;
}

/* ---------------- tela inicial ---------------- */
function telaInicio(p) {
  return cabecalhoCelular('') + barraMesCelular() + convitePrimeirosPassos() + conviteDeRepor(p) + `
    <div class="pilha">
      <button class="cartao" onclick="explicarSaldo()">
        <span class="pastilha pastilha--menta">${icone('cartao')}</span>
        <span class="cartao__meio">
          <span class="rotulo">Saldo em conta</span>
          <span class="cartao__valor dinheiro">${real(p.saldo)}</span>
        </span>
        <span class="cartao__acao">${icone('ajuda',16)}</span>
      </button>
      ${(() => { const alerta = alertaDosDevedores(p); return `
      <button class="cartao" onclick="explicarSobra()">
        <span class="pastilha pastilha--${alerta ? 'ouro' : corDaSobra(p)}">${icone(alerta ? 'alerta' : (p.sobra < 0 ? 'caindo' : 'subindo'))}</span>
        <span class="cartao__meio">
          <span class="rotulo">${rotuloDaSobra(p)}${estado.semDevedores ? ' <span class="rotulo__extra">· sem devedores</span>' : ''}</span>
          <span class="cartao__valor ${p.sobra < 0 ? 'cartao__valor--vermelho' : ''} dinheiro">${real(Math.abs(p.sobra))}</span>
          ${alerta ? `<span class="cartao__nota cartao__nota--alerta${alerta.forte ? ' forte' : ''}">${icone('alerta', 13)} ${alerta.texto}</span>` : notaSemDevedores(p)}
          ${p.fixosFaltando ? `<span class="cartao__nota">Já contando ${p.fixosFaltando} ${p.fixosFaltando === 1 ? 'fixo que ainda não veio' : 'fixos que ainda não vieram'}</span>` : ''}
        </span>
        <span class="cartao__acao">${icone('ajuda',16)}</span>
      </button>`; })()}
      <button class="cartao" onclick="ir('receitas')">
        <span class="pastilha pastilha--verde">${icone('sobe')}</span>
        <span class="cartao__meio">
          <span class="rotulo">Receitas do mês</span>
          <span class="cartao__valor dinheiro">${real(p.mesReal.receitas)}</span>
          ${quebra('Já entrou', p.mesReal.recebido, 'Ainda falta', p.mesReal.faltaReceber)}
          ${notaDePassagem(p.mesReal.passagemEntra)}
        </span>
      </button>
      <button class="cartao" onclick="ir('despesas')">
        <span class="pastilha pastilha--vermelha">${icone('desce')}</span>
        <span class="cartao__meio">
          <span class="rotulo">Despesas do mês</span>
          <span class="cartao__valor dinheiro">${real(p.mesReal.despesas)}</span>
          ${quebra('Já paguei', p.mesReal.pago, 'Ainda falta', p.mesReal.faltaPagar)}
          ${notaDePassagem(p.mesReal.passagemSai)}
        </span>
      </button>
      ${cartaoDaFatura(p)}
    </div>

    <div class="titulo-secao">Atalhos</div>
    <div class="atalhos">
      ${atalho('receitas','verde','sobe','Receitas', real(p.mesReal.faltaReceber)+' pendente')}
      ${atalho('despesas','vermelha','desce','Despesas', real(p.mesReal.faltaPagar)+' a pagar')}
      ${atalho('devedores','ouro','gente','Devedores', real(devedoresPendentes())+' a receber')}
      ${atalho('investir','menta','porco','Investir', porcentagemDaMeta()+' da meta')}
    </div>
    ${botaoDoRetrato()}`;
}

/**
 * A porta do "Seus gastos": um botão só, embaixo dos atalhos. A tela
 * cheia abre por cima do app. Dá pra esconder o botão nos Ajustes.
 */
const retratoNoInicio = () => lerGuardado('cf:retratoNoInicio', true);
function botaoDoRetrato() {
  if (!retratoNoInicio()) return '';
  return `<button class="porta-retrato" onclick="abrirRetrato()">
    <span class="pastilha pastilha--quadrada pastilha--menta" aria-hidden="true">${icone('grafico', 20)}</span>
    <span class="porta-retrato__meio">
      <span class="porta-retrato__nome">Seus gastos</span>
      <span class="porta-retrato__sub">O ano, os meses e pra onde foi o dinheiro</span>
    </span>
    <span class="porta-retrato__seta">${icone('seta', 17)}</span>
  </button>`;
}
/**
 * A fatura do cartão (no Início e em Despesas) só serve pra quem usa
 * cartão de crédito. Dá pra esconder nos Ajustes. Mora na configuração
 * da conta, que viaja entre os aparelhos: é do jeito da pessoa, não do celular.
 */
const mostrarFatura = () => !D?.config?.esconderFatura;
function mudarMostrarFatura(ligado) {
  D.config.esconderFatura = !ligado;
  D.config.atualizadoEm = agora();
  mexeuNosDados();
  desenhar();
  avisar(ligado ? 'A fatura do cartão voltou' : 'Escondi a fatura do cartão');
}

function mudarRetratoNoInicio(ligado) {
  guardar('cf:retratoNoInicio', !!ligado);
  avisar(ligado ? '"Seus gastos" voltou pro Início' : '"Seus gastos" saiu do Início');
}

/**
 * A fatura do cartão na tela inicial.
 *
 * Os três números são os mesmos da planilha, com os mesmos nomes: a
 * fatura atual é o que está confirmado (Pendente), a prevista soma o
 * que ainda pode entrar (Aguardando) e a paga é o que já saiu da
 * conta. Era um painel fixo na versão antiga; aqui é opcional, porque
 * quem não usa cartão não precisa de um cartão a mais na tela.
 */
function cartaoDaFatura(p) {
  if (!mostrarFatura()) return '';
  return `<button class="cartao cartao--largo" onclick="ir('despesas')">
    <span class="pastilha pastilha--ouro">${icone('cartao')}</span>
    <span class="cartao__meio">
      <span class="rotulo">Fatura atual</span>
      <span class="cartao__valor dinheiro">${real(p.faturaAtual)}</span>
      <span class="quebra">
        <span class="quebra__parte"><span class="quebra__nome">Total prevista</span>
          <span class="quebra__valor quebra__valor--ouro dinheiro">${real(p.faturaTotalPrevista)}</span></span>
        <span class="quebra__parte"><span class="quebra__nome">Já paguei</span>
          <span class="quebra__valor quebra__valor--menta dinheiro">${real(p.faturaPaga)}</span></span>
      </span>
    </span>
  </button>`;
}

/**
 * A quebra do valor em "o que já aconteceu" e "o que ainda vem".
 *
 * É o mesmo par que as telas de Receitas e Despesas mostram no alto;
 * aqui ele entra dentro do cartão que já existia, em vez de virar
 * cartão novo — a tela inicial já é comprida.
 */
/** A linha que conta o que ficou de fora dos cartões do mês. */
function notaDePassagem(valor) {
  if (!(valor > 0.005)) return '';
  return `<span class="cartao__nota">Fora ${real(valor)} de cofrinho e empréstimos</span>`;
}

function quebra(rotuloA, valorA, rotuloB, valorB) {
  if (!estado.detalheInicio) return '';
  return `<span class="quebra">
    <span class="quebra__parte"><span class="quebra__nome">${rotuloA}</span>
      <span class="quebra__valor quebra__valor--menta dinheiro">${real(valorA)}</span></span>
    <span class="quebra__parte"><span class="quebra__nome">${rotuloB}</span>
      <span class="quebra__valor quebra__valor--ouro dinheiro">${real(valorB)}</span></span>
  </span>`;
}

function atalho(tela, cor, ic, nome, sub) {
  return `<button class="atalho" onclick="ir('${tela}')">
    <span class="atalho__seta">${icone('seta',17)}</span>
    <span class="pastilha pastilha--quadrada pastilha--${cor}">${icone(ic,20)}</span>
    <div class="atalho__nome">${nome}</div>
    <div class="atalho__sub">${sub}</div>
  </button>`;
}

const devedoresPendentes = () => D.devedores.filter((v)=>noMes(v.pgtoPrevisto) && aindaVaiPagar(v))
  .reduce((s,v)=>s+(Number(v.valor)||0),0);
/**
 * A lista de investimento não é guardada: ela é montada a partir do
 * que já está em Despesas e Receitas, como no app.
 *
 *   Aporte     despesa de categoria "Investimentos" já paga
 *   Retirada   receita de categoria "Investimento" já recebida (negativa)
 *   Rendimento o único que mora na própria aba, porque esse dinheiro
 *              não passa pela conta
 *
 * Eu tinha somado só a aba, e por isso o total dava 0,1% em vez dos
 * 9,1% que o app mostra.
 */
function listaInvestimento() {
  const itens = [];
  for (const d of D.despesas)
    if (texto(d.categoria) === 'investimentos' && texto(d.status) === 'pago')
      itens.push({ id:'ap:'+d.id, data:d.data, valor:Number(d.valor)||0, descricao:d.descricao, categoria:'Aporte' });
  for (const r of D.receitas)
    if (texto(r.categoria) === 'investimento' && texto(r.status) === 'recebido')
      itens.push({ id:'rt:'+r.id, data:r.data, valor:-(Number(r.valor)||0), descricao:r.descricao, categoria:'Retirada' });
  for (const i of D.investimento)
    itens.push({ id:'rd:'+i.id, data:i.data, valor:Number(i.valor)||0, descricao:i.descricao, categoria:i.categoria||'Rendimento' });
  return itens.sort((a,b) => (b.data||'').localeCompare(a.data||''));
}

const totalInvestido = () => listaInvestimento().reduce((t,i) => t + i.valor, 0);
const porcentagemDaMeta = () => {
  const meta = D.config.metaInvestimento || 0;
  return meta ? (totalInvestido()/meta*100).toLocaleString('pt-BR',{maximumFractionDigits:1})+'%' : '';
};

/* ===================================================================
   Os três estados do "quanto sobra", e as explicações.
   =================================================================== */

/**
 * Sobrando, devendo, ou exatamente no zero.
 *
 * O zero merece nome próprio: "R$ 0,00 vai sobrar" é uma frase que
 * não alerta ninguém, e a situação é justamente a de parar de gastar.
 */
function estadoDaSobra(p) {
  if (Math.abs(p.sobra) < 0.005) return 'zerado';
  return p.sobra < 0 ? 'devendo' : 'sobrando';
}
const rotuloDaSobra = (p) => ({
  sobrando: 'Quanto vai sobrar',
  devendo:  'Quanto estou devendo',
  zerado:   'Não gaste mais nada!',
})[estadoDaSobra(p)];
const corDaSobra = (p) => ({ sobrando: 'verde', devendo: 'vermelha', zerado: 'ouro' })[estadoDaSobra(p)];

/**
 * Uma linha do quadro de contas.
 *
 * O valor vai sempre em módulo porque quem diz se soma ou subtrai é o
 * sinal ao lado do nome: "+ o que ainda vai entrar", "− o que ainda
 * vai sair". Só que havia um buraco nisso: a linha SEM sinal — o
 * saldo que você tem hoje — também perdia o módulo, e um saldo
 * negativo aparecia como se fosse positivo. R$ 1.170,00 no vermelho
 * virava R$ 1.170,00 no azul, dentro do quadro que explica a conta.
 *
 * A linha de total é exceção de propósito: lá quem carrega o sinal é
 * o título ("Quanto estou devendo"), e um menos ali seria negativa
 * dupla.
 */
function linhaDaConta(nome, valor, sinal, total) {
  const classe = total ? ' conta__linha--total' : '';
  const cor = sinal === '+' ? ' conta__valor--mais' : (sinal === '−' ? ' conta__valor--menos' : '');
  const negativo = !sinal && !total && Number(valor) < 0;
  return `<div class="conta__linha${classe}">
    <span class="conta__nome">${nome}</span>
    <span class="conta__valor${cor}${negativo ? ' conta__valor--menos' : ''} dinheiro">${
      sinal || (negativo ? '−' : '')}${real(Math.abs(valor))}</span>
  </div>`;
}

/**
 * O popup do "quanto vai sobrar".
 *
 * Era um texto comprido, um quadro de cuidado, a conta, outro texto e
 * os "três recados" — muita coisa para quem só queria entender um
 * número. Ficou o essencial: o número com uma frase, o alerta quando
 * houver, a conta (só as linhas que têm valor) e a chave dos devedores.
 */
const FRASE_DA_SOBRA = {
  sobrando: 'Dá pra gastar ou guardar.',
  zerado:   'Está no zero: um gasto a mais já estoura.',
  devendo:  'Falta isso pra fechar o mês.',
};

function explicarSobra() {
  const p = painelPrevisto();
  const est = estadoDaSobra(p);
  const antes = p.pendenteAntes || { entra: 0, devedores: 0, sai: 0 };
  const alerta = alertaDosDevedores(p);
  const contaDevedores = !estado.semDevedores;
  const outro = estado.semDevedores ? p.sobraComDevedores : p.sobraSemDevedores;
  const tem = (v) => Math.abs(v) > 0.005;
  // Todo dinheiro de devedor fica na linha "Te devem", o do mês e o
  // de quem ficou devendo de antes. Antes o de antes ia escondido em
  // "Falta dos meses antes" e o aviso parecia não bater com a conta.
  const doAntes = antes.entra - antes.sai;
  const entra = p.faltaReceber - p.devedoresDoMes;
  const devem = contaDevedores ? p.devedoresDoMes + (antes.devedores || 0) : 0;
  const rotuloDevem = contaDevedores && antes.devedores > 0.005 ? 'Te devem (com meses antes)' : 'Te devem';
  mostrarFolha(`
    <div class="folha__titulo">${rotuloDaSobra(p)}</div>
    <div class="sobra-resumo">
      <div class="sobra-resumo__valor ${p.sobra < 0 ? 'cartao__valor--vermelho' : ''} dinheiro">${real(Math.abs(p.sobra))}</div>
      ${alerta ? '' : `<div class="sobra-resumo__frase">${FRASE_DA_SOBRA[est]}</div>`}
    </div>

    ${alerta ? `<div class="perigo${alerta.forte ? '' : ' perigo--leve'}"><p>${icone('alerta', 15)} ${alerta.texto}.</p></div>` : ''}

    <div class="conta">
      ${linhaDaConta('Na conta hoje', p.saldo, '')}
      ${tem(doAntes) ? linhaDaConta('Falta dos meses antes', doAntes, doAntes < 0 ? '−' : '+') : ''}
      ${tem(entra) ? linhaDaConta('Vai entrar', entra, '+') : ''}
      ${tem(devem) ? linhaDaConta(rotuloDevem, devem, '+') : ''}
      ${tem(p.faltaPagar) ? linhaDaConta('Vai sair', p.faltaPagar, '−') : ''}
      ${linhaDaConta(rotuloDaSobra(p), p.sobra, '', true)}
    </div>

    ${p.fixosFaltando ? `<p class="explica explica--fraco">Inclui ${p.fixosFaltando}
      ${p.fixosFaltando === 1 ? 'fixo que ainda não veio' : 'fixos que ainda não vieram'}.</p>` : ''}

    ${p.devedoresAReceber > 0 || estado.semDevedores ? `
    <label class="chave" style="margin:4px 0 14px">
      <input type="checkbox" ${contaDevedores ? 'checked' : ''}
             onchange="mudarSemDevedores(!this.checked)">
      <span class="chave__trilho"><span class="chave__bola"></span></span>
      <span class="chave__texto">
        <div class="chave__nome">Contar o que me devem</div>
        ${alerta ? '' : `<div class="chave__sub">${contaDevedores ? 'Sem eles' : 'Com eles'}, ${
          outro < 0 ? `fica devendo <b class="dinheiro">${real(Math.abs(outro))}</b>` : `sobra <b class="dinheiro">${real(outro)}</b>`}</div>`}
      </span>
    </label>` : ''}

    ${cartaoDoPlano(p)}

    <button class="principal" onclick="fecharFolha()">Entendi!</button>`);
}

/* ===================================================================
   A sugestão pro que sobrar: quanto guardar, quanto é diversão.
   A conta mora no plano.js; aqui é só o desenho.
   =================================================================== */

const nomeDoPrazo = (ym) => { const [a, m] = String(ym).split('-').map(Number); return `${MESES[m - 1].toLowerCase()} de ${a}`; };

function planoAgora(p = painelPrevisto()) {
  return planoDoMes(p.dadosPrevistos || D, {
    ano: estado.ano, mes: estado.mes + 1, sobra: p.sobraSemDevedores, hojeISO: paraISO(hoje()), saldo: p.saldo,
  });
}

/** Uma linha dizendo por que o app escolheu essa divisão. */
function porqueDoPlano(pl) {
  if (pl.motivo === 'repor')
    return `Metade pra guardar porque o mês começou com <b class="dinheiro">${real(pl.reporAntes)}</b> pra repor no cofrinho. Esse dinheiro vai primeiro pra lá.`;
  if (pl.motivo === 'prazo') return pl.aperto
    ? `Pra chegar na meta até ${nomeDoPrazo(pl.prazo)} precisaria guardar <b class="dinheiro">${real(pl.porMes)}</b> por mês, mais do que sobra. Vale escolher uma data mais longe.`
    : `Pra ter <b class="dinheiro">${real(pl.meta)}</b> até ${nomeDoPrazo(pl.prazo)}, guarde <b class="dinheiro">${real(pl.porMes)}</b> por mês.`;
  if (pl.motivo === 'meta')
    return `${pl.porcentoGuardar}% pra guardar porque você ainda está indo atrás da meta.${pl.prazoPassou ? ' O prazo que você marcou já passou.' : ''}`;
  return pl.meta > 0 ? 'Você já bateu a meta, então sobra mais pra aproveitar.' : 'Sem meta, guardar um quarto já ajuda.';
}

function cartaoDoPlano(p) {
  const pl = planoAgora(p);
  if (!pl) return '';
  const pg = pl.porcentoGuardar, pd = 100 - pg;
  const pct = (feito, total) => total > 0 ? Math.min(100, feito / total * 100).toFixed(1) : '100';
  // Cada linha diz o combinado do mês e o que já aconteceu com ele.
  const guardou = pl.guardar > 0 && pl.faltaGuardar <= 0;
  const linhaGuardar = pl.guardar <= 0 ? '' : `
      <div class="plano__linha${guardou ? ' plano__linha--ok' : ''}">
        <div class="plano__cima">
          <span class="plano__nome">Guardar <b class="dinheiro">${real(pl.guardar)}</b> <small>${pg}%</small></span>
          <span class="plano__estado">${guardou ? `${icone('check', 13)} Guardou` : pl.guardado > 0
            ? `Faltam <b class="dinheiro">${real(pl.faltaGuardar)}</b>` : 'Ainda não guardou'}</span>
        </div>
        <div class="plano__trilho plano__trilho--guardar"><span style="width:${pct(pl.guardado, pl.guardar)}%"></span></div>
      </div>`;
  const passou = pl.restaDiversao < -0.005;
  const linhaDiversao = pl.diversao <= 0 ? `<p class="plano__texto">Esse mês fica tudo pra meta.</p>` : `
      <div class="plano__linha${passou ? ' plano__linha--passou' : ''}">
        <div class="plano__cima">
          <span class="plano__nome">Diversão <b class="dinheiro">${real(pl.diversao)}</b> <small>${pd}%</small></span>
          <span class="plano__estado">${passou ? `Passou <b class="dinheiro">${real(-pl.restaDiversao)}</b>`
            : `Ainda dá <b class="dinheiro">${real(pl.restaDiversao)}</b>`}</span>
        </div>
        <div class="plano__trilho"><span style="width:${pct(pl.gastoDiversao, pl.diversao)}%"></span></div>
        <p class="plano__miudo">${pl.gastoDiversao > 0 ? `Gastou <b class="dinheiro">${real(pl.gastoDiversao)}</b> em lazer e lanches.` : 'Lazer e lanches entram aqui.'} Assinaturas e parcelas antigas não contam.</p>
      </div>`;
  const acao = pl.guardarAgora >= 1
    ? `<button class="plano__botao" onclick="guardarDoPlano(${pl.guardarAgora})">Guardar <span class="dinheiro">${real(pl.guardarAgora)}</span> agora</button>`
    : !guardou && pl.faltaGuardar > 0 ? `<p class="plano__porque">O botão de guardar aparece quando o dinheiro cair na conta.</p>` : '';
  return `
    <div class="plano" id="plano">
      <div class="plano__topo">${icone('porco', 18)}<span class="plano__titulo">Plano do mês</span></div>
      ${linhaGuardar}
      ${linhaDiversao}
      <p class="plano__folga">${icone('check', 13)} <b class="dinheiro">${real(pl.folga)}</b> ficam de folga pra imprevisto.</p>
      <p class="plano__porque">${porqueDoPlano(pl)}</p>
      ${acao}
    </div>`;
}

/** O botão do plano abre o Guardar já com o valor. */
function guardarDoPlano(valor) {
  fecharFolha();
  setTimeout(() => {
    operacaoInvestir('aporte');
    const campo = $('valor-novo');
    if (campo) campo.value = Number(valor).toFixed(2).replace('.', ',');
  }, 320);
}

/* ===================================================================
   O resumo do mês que passou: aparece uma vez por mês, em cada
   aparelho. Fica guardado no aparelho, e não na conta, porque a
   configuração da conta viaja inteira com um carimbo só: marcar
   "vi o resumo" ali podia passar por cima de uma meta trocada no
   outro aparelho.
   =================================================================== */

function talvezMostrarResumo() {
  const entrada = $('entrada');
  if (!D || (entrada && !entrada.hidden)) return;
  if ($('folha').classList.contains('aberta')) return;
  const h = hoje();
  const agoraYM = `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, '0')}`;
  const visto = lerGuardado('cf:resumoVisto', '');
  if (visto === agoraYM) return;
  guardar('cf:resumoVisto', agoraYM);
  // Primeira vez com esta versão: só anota, para não aparecer no meio do mês.
  if (!visto) return;
  const ant = mesQuePassou(h.getFullYear(), h.getMonth() + 1);
  const r = resumoDoMes(D, ant.ano, ant.mes);
  if (r) mostrarResumo(r);
}

function mostrarResumo(r) {
  const nome = MESES[r.mes - 1];
  const sobrou = r.sobrou;
  const comparacao = r.diferenca === null || Math.abs(r.diferenca) < 0.005 ? ''
    : r.diferenca > 0
      ? `<p class="mes-resumo__compara mes-resumo__compara--mais">Gastou <b class="dinheiro">${real(r.diferenca)}</b> a mais que no mês anterior.</p>`
      : `<p class="mes-resumo__compara mes-resumo__compara--menos">Gastou <b class="dinheiro">${real(-r.diferenca)}</b> a menos que no mês anterior.</p>`;
  const linha = (nomeL, valor, classe = '') => `<div class="mes-resumo__linha"><span>${nomeL}</span><b class="dinheiro ${classe}">${valor}</b></div>`;
  mostrarFolha(`
    <div class="mes-resumo">
      <div class="mes-resumo__mes">Como foi ${nome.toLowerCase()}</div>
      <div class="mes-resumo__grande dinheiro ${sobrou < 0 ? 'mes-resumo__grande--falta' : ''}">${sobrou < 0 ? '− ' : ''}${real(Math.abs(sobrou))}</div>
      <div class="mes-resumo__legenda">${sobrou < 0 ? 'gastou mais do que entrou' : 'foi o que sobrou'}</div>
      <div class="mes-resumo__lista">
        ${linha('Entrou', real(r.entrou))}
        ${linha('Gastou', real(r.gastou))}
        ${Math.abs(r.guardou) > 0.005 ? linha(r.guardou > 0 ? 'Guardou' : 'Tirou do cofrinho', real(Math.abs(r.guardou))) : ''}
        ${r.maiorCategoria ? linha(`Onde mais gastou: ${escapar(r.maiorCategoria.nome)}`, real(r.maiorCategoria.valor)) : ''}
      </div>
      ${comparacao}
      <button class="principal" onclick="fecharFolha()">Bora pra ${MESES[r.mes % 12].toLowerCase()}!</button>
    </div>`);
}

/** O popup do saldo em conta, com o reajuste dentro. */
function explicarSaldo() {
  const p = painel();
  let recebido = 0, pago = 0, devPagos = 0;
  for (const r of D.receitas) if (texto(r.status) === 'recebido' && !foraDaConta(r)) recebido += Number(r.valor) || 0;
  for (const d of D.despesas) if (texto(d.status) === 'pago' && !foraDaConta(d)) pago += Number(d.valor) || 0;
  for (const v of D.devedores) if (texto(statusDevedor(v)) === 'pago' && !foraDaConta(v)) devPagos += Number(v.valor) || 0;

  mostrarFolha(`
    <div class="folha__titulo">Saldo em conta</div>
    <p class="explica">
      Esse é o dinheiro que está na sua conta agora, de verdade. Eu chego nele
      somando tudo que você já recebeu e tirando tudo que você já pagou, desde
      sempre, não só desse mês.
    </p>

    <div class="conta">
      ${linhaDaConta('O que você me disse que tinha', D.config.ajusteSaldo, '')}
      ${linhaDaConta('Tudo que já entrou', recebido, '+')}
      ${linhaDaConta('Tudo que te pagaram', devPagos, '+')}
      ${linhaDaConta('Tudo que já saiu', pago, '−')}
      ${linhaDaConta('Saldo em conta', p.saldo, '', true)}
    </div>

    <p class="explica explica--fraco">
      A conta que vence semana que vem não está aqui, porque ela ainda não saiu
      da sua conta. Aqui só entra o que já aconteceu.
    </p>

    <div class="secao-form__nome">Não bateu com o banco?</div>
    <p class="explica">
      Acontece, e não tem problema. Você não precisa apagar nada: me diz quanto
      o banco está mostrando e eu acerto a diferença sozinho. Seus lançamentos
      ficam todos onde estão.
    </p>
    <button class="principal" onclick="abrirReajuste()">Acertar meu saldo</button>
    <div class="rodape-form"><button class="secundario" onclick="fecharFolha()">Fechar</button></div>`);
}

/** O reajuste propriamente dito. */
function abrirReajuste() {
  const p = painel();
  mostrarFolha(`
    <div class="folha__titulo">Vamos acertar o saldo</div>
    <p class="explica">
      Dá uma olhada no banco e me diz quanto você tem na conta agora.
    </p>
    <div class="conta">
      ${linhaDaConta('Eu estou calculando', p.saldo, '')}
    </div>
    <div class="valorao">
      <span class="valorao__moeda">R$</span>
      <input class="valorao__numero dinheiro" id="saldo-real" inputmode="numeric"
             placeholder="0,00" value="" autocomplete="off" oninput="previverReajuste()">
      <div class="valorao__dica" id="reajuste-dica">Eu lanço a diferença sozinho.</div>
    </div>
    <button class="principal" onclick="confirmarReajuste()">Pode acertar</button>
    <div class="rodape-form"><button class="secundario" onclick="explicarSaldo()">Voltar</button></div>`);
  setTimeout(() => $('saldo-real')?.focus(), 480);
}

/**
 * Mostra ao vivo o que vai acontecer. Zero é um valor legítimo aqui 
 * "tenho R$ 0,00 na conta" é uma frase comum, então o campo vazio e o
 * campo com zero têm de ser coisas diferentes.
 */
function previverReajuste() {
  const dica = $('reajuste-dica');
  const escrito = $('saldo-real').value;
  if (escrito === '') {
    dica.textContent = 'Eu lanço a diferença sozinho.';
    dica.style.color = '';
    return;
  }
  const diferenca = pegarValor('saldo-real') - painel().saldo;
  if (Math.abs(diferenca) < 0.005) {
    dica.textContent = 'Já está batendo, não precisa mexer.';
    dica.style.color = '';
    return;
  }
  dica.textContent = (diferenca > 0 ? 'Então eu acrescento ' : 'Então eu desconto ') + real(Math.abs(diferenca)) + '.';
  dica.style.color = diferenca > 0 ? 'var(--verde)' : 'var(--vermelho)';
}

function confirmarReajuste() {
  if ($('saldo-real').value === '') { avisar('Me diz quanto tem na conta'); return; }
  const diferenca = pegarValor('saldo-real') - painel().saldo;
  D.config.ajusteSaldo = (Number(D.config.ajusteSaldo) || 0) + diferenca;
  D.config.atualizadoEm = agora();
  D.config.ajusteSaldoEm = D.config.atualizadoEm;
  fecharFolha();
  mexeuNosDados();
  desenhar();
  avisar(Math.abs(diferenca) < 0.005 ? 'Já estava certinho' : 'Pronto, acertei o saldo');
}

/* ===================================================================
   Tema: claro, escuro ou o que o sistema estiver usando.
   "Sistema" é o padrão, e muda junto se a pessoa trocar o tema do
   aparelho com o app aberto.
   =================================================================== */
const FONTES = {
  charmosa: {
    nome: 'Charmosa', sub: 'Com serifa nos números, a que eu escolhi',
    texto: "'Plus Jakarta Sans', system-ui, sans-serif",
    destaque: "'Fraunces', Georgia, serif",
  },
  editorial: {
    nome: 'Editorial', sub: 'Serifa mais fina, cara de jornal',
    texto: "'Inter Tight', system-ui, sans-serif",
    destaque: "'Newsreader', Georgia, serif",
  },
  limpa: {
    nome: 'Limpa', sub: 'Sem serifa nenhuma, bem direta',
    texto: "'Inter Tight', system-ui, sans-serif",
    destaque: "'Inter Tight', system-ui, sans-serif",
  },
};

function fonteEscolhida() {
  try { return localStorage.getItem('cf:fonte') || 'charmosa'; } catch { return 'charmosa'; }
}

function aplicarFonte(chave) {
  const f = FONTES[chave] || FONTES.charmosa;
  try { localStorage.setItem('cf:fonte', chave); } catch { /* paciência */ }
  document.documentElement.style.setProperty('--fonte', f.texto);
  document.documentElement.style.setProperty('--fonte-destaque', f.destaque);
}

function trocarFonte(chave) {
  aplicarFonte(chave);
  levarAparenciaPraConta();
  // Só troca e redesenha: antes abria a janela velha de Tema e Fonte.
  desenhar();
  avisar('Troquei a fonte pra ' + FONTES[chave].nome.toLowerCase());
}

const TEMAS = {
  sistema: { nome: 'Igual ao aparelho', icone: 'sistema', sub: 'Eu sigo o que você usa no celular' },
  claro:   { nome: 'Claro',            icone: 'sol',     sub: 'Fundo claro, sempre' },
  escuro:  { nome: 'Escuro',           icone: 'lua',     sub: 'Fundo escuro, sempre' },
};

/* ===================================================================
   Preferências que ficam guardadas no aparelho.
   =================================================================== */
function lerGuardado(chave, padrao) {
  try {
    const v = localStorage.getItem(chave);
    return v === null ? padrao : JSON.parse(v);
  } catch { return padrao; }
}
function guardar(chave, valor) {
  try { localStorage.setItem(chave, JSON.stringify(valor)); } catch { /* paciência */ }
}

function temaEscolhido() {
  try { return localStorage.getItem('cf:tema') || 'sistema'; } catch { return 'sistema'; }
}

/** Qual tema está valendo de fato agora, é o que decide o ícone. */
function temaEmUso() {
  const escolha = temaEscolhido();
  if (escolha !== 'sistema') return escolha;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'escuro' : 'claro';
}

const iconeDoTema = () => TEMAS[temaEscolhido()].icone;

function aplicarTema(escolha) {
  try { localStorage.setItem('cf:tema', escolha); } catch { /* sem memória, paciência */ }
  if (escolha === 'sistema') document.documentElement.removeAttribute('data-tema');
  else document.documentElement.dataset.tema = escolha;
}

/**
 * "Quanto vai sobrar" com ou sem o dinheiro dos devedores.
 *
 * Quem te deve nem sempre paga no mês. Desligar mostra o pior caso:
 * quanto sobra se ninguém pagar. Fica guardado no aparelho e a tela
 * inicial avisa ("sem devedores") para o número não enganar depois.
 */
function mudarSemDevedores(sem) {
  estado.semDevedores = sem;
  guardar('cf:semDevedores', sem);
  desenhar();
  explicarSobra();
}

/**
 * O dia em que a fatura fecha, ou 0 se não tiver. Mora na
 * configuração, que viaja entre aparelhos: é do cartão da pessoa, não
 * do celular dela.
 */
function diaDoFechamento() {
  const d = Number(D?.config?.diaFechamento) || 0;
  return d >= 1 && d <= 31 ? d : 0;
}

function mudarFechamento(bruto) {
  const n = parseInt(String(bruto).trim(), 10);
  const dia = Number.isFinite(n) && n >= 1 && n <= 31 ? n : 0;
  D.config.diaFechamento = dia || '';
  D.config.atualizadoEm = agora();
  mexeuNosDados();
  desenhar();
  avisar(dia ? `Fatura fecha dia ${dia}` : 'Tirei o dia de fechamento');
}

/**
 * Lançar sempre detalhado: o "Mais detalhes" do lançamento novo já
 * abre aberto. Mora na configuração da conta, como o fechamento da
 * fatura, então vale em todo aparelho em que a pessoa entrar.
 */
const formularioDetalhado = () => Boolean(D?.config?.formularioDetalhado);

function mudarFormularioDetalhado(ligado) {
  D.config.formularioDetalhado = Boolean(ligado);
  D.config.atualizadoEm = agora();
  mexeuNosDados();
  avisar(ligado ? 'O lançamento vai abrir com tudo' : 'O lançamento vai abrir só com o básico');
}

/** O aviso de quando a regra mexeu na data. */
function avisoDoFechamento(quantos, data) {
  if (!quantos) return '';
  const mes = MESES[Number(data.slice(5, 7)) - 1].toLowerCase();
  return quantos === 1
    ? `A fatura já fechou: lancei em 1º de ${mes}`
    : `${quantos} foram pra fatura de ${mes}, dia 1º`;
}

function trocarTema(escolha) {
  aplicarTema(escolha);
  levarAparenciaPraConta();
  aplicarVisual();   // a cor tem versão clara e escura
  fecharFolha();
  desenhar();
  avisar('Prontinho, tema ' + TEMAS[escolha].nome.toLowerCase());
}

// Com "igual ao sistema", trocar o tema do aparelho troca o do app na
// hora, sem precisar fechar e abrir.
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
  // A cor escolhida tem uma versão clara e outra escura, e ela é
  // pintada direto no documento: sem reaplicar, o app virava escuro
  // com o amarelo do tema claro (apagado, de pouco contraste).
  if (temaEscolhido() === 'sistema') { aplicarCor(); desenhar(); }
});

/* ---------------- listas de lançamentos ---------------- */
/**
 * A busca olha os mesmos campos que o app olha, e são mais do que
 * parece: além da descrição e da categoria, ela acha pela forma de
 * pagamento, pela origem, pela observação, pela situação e pelo valor.
 * Procurar "crédito" ou "pendente" tem que trazer resultado.
 */
function combina(item, campos, busca) {
  if (!busca) return true;
  return campos.some((c) => {
    const v = item[c];
    if (v == null || v === '') return false;
    if (c === 'valor') {
      const n = Number(v) || 0;
      return String(n).includes(busca) ||
             n.toFixed(2).replace('.', ',').includes(busca);
    }
    return texto(v).includes(busca);
  });
}

const CAMPOS_BUSCA = {
  receitas:  ['descricao','categoria','origem','observacao','status','valor'],
  despesas:  ['descricao','categoria','formaPgto','observacao','status','valor'],
  devedores: ['nome','tipo','formaPgto','observacao','valor'],
};

function listaDoMes(qual) {
  const fonte = qual === 'receitas' ? D.receitas : D.despesas;
  const busca = texto(estado.busca);
  return fonte
    .filter((x) => noMes(x.data))
    .filter((x) => combina(x, CAMPOS_BUSCA[qual], busca))
    .filter((x) => {
      if (estado.filtro === 'pendentes') return !['pago','recebido','estornado'].includes(texto(x.status));
      if (estado.filtro === 'fixos') return texto(x.fixa) === 'sim';
      if (estado.filtro === 'estornados') return texto(x.status) === 'estornado';
      return true;
    })
    .filter((x) => qual !== 'despesas'
      || !estado.formasFora.has(String(x.formaPgto || '').trim() || SEM_FORMA))
    .sort((a,b) => (b.data||'').localeCompare(a.data||''));
}

function telaLancamentos(qual, p) {
  const itens = listaDoMes(qual);
  const recebe = qual === 'receitas';
  return cabecalhoCelular(TELAS[qual].nome) + barraMesCelular() + buscaCelular() + `
    <div class="resumo">
      <div class="resumo__metade">
        <div class="rotulo">${recebe?'Já entrou':'Já paguei'}</div>
        <div class="resumo__valor resumo__valor--menta dinheiro">${real(recebe?p.recebido:p.pago)}</div>
      </div>
      <div class="resumo__metade">
        <div class="rotulo">${recebe?'Ainda falta entrar':'Ainda falta pagar'}</div>
        <div class="resumo__valor resumo__valor--ouro dinheiro">${real(recebe?p.faltaReceber:p.faltaPagar)}</div>
      </div>
    </div>
    ${!recebe && mostrarFatura() && (p.fatura || p.faturaPaga) ? `<div class="cartao" style="cursor:default;margin-bottom:10px">
        <span class="pastilha pastilha--ouro">${icone('cartao')}</span>
        <span class="cartao__meio">
          <span class="rotulo">Fatura atual</span>
          <span class="cartao__valor dinheiro">${real(p.faturaAtual)}</span>
          <span class="quebra">
            <span class="quebra__parte"><span class="quebra__nome">Total prevista</span>
              <span class="quebra__valor quebra__valor--ouro dinheiro">${real(p.faturaTotalPrevista)}</span></span>
            <span class="quebra__parte"><span class="quebra__nome">Já paguei</span>
              <span class="quebra__valor quebra__valor--menta dinheiro">${real(p.faturaPaga)}</span></span>
          </span>
        </span>
        ${p.fatura > 0 ? `<button class="botao-pagar" onclick="abrirPagarFatura()">Pagar</button>` : ''}
      </div>` : ''}
    <div id="lista">${linhasDaTela()}</div>`;
}

/**
 * Só as linhas, sem o que vem acima delas.
 *
 * Existe para o campo de busca ficar FORA do pedaço que se refaz a
 * cada tecla. Antes eu trocava o conteúdo inteiro, o campo era
 * destruído junto e o Android fechava o teclado: dava para digitar
 * uma letra por vez, tocando no campo de novo entre elas.
 */
/* ---------------- o filtro ----------------
   Eram três fichas soltas — Todos, Em aberto, Fixos — que já ocupavam
   duas linhas no celular. Pedir mais uma dimensão (a forma de
   pagamento) não cabia ali. Elas viraram um botão só, que abre as
   opções, e o que está valendo aparece numa linha embaixo, com a soma:
   filtrar por crédito é, quase sempre, conferir a fatura.
   ------------------------------------------ */
const SITUACOES = [
  ['todos', 'Todos'], ['pendentes', 'Em aberto'], ['fixos', 'Fixos'], ['estornados', 'Estornados'],
];

/**
 * As formas que existem nas suas despesas, das mais usadas para as
 * menos. Lançamento sem forma também vira uma opção: sem ela, quem
 * desmarcasse tudo menos o Pix ainda veria os sem forma, e ficaria sem
 * entender de onde eles vieram.
 */
const SEM_FORMA = 'Sem forma';
function formasEmUso() {
  const conta = new Map();
  for (const x of D.despesas) {
    const f = String(x.formaPgto || '').trim() || SEM_FORMA;
    conta.set(f, (conta.get(f) || 0) + 1);
  }
  return [...conta.entries()]
    .sort((a, b) => (a[0] === SEM_FORMA) - (b[0] === SEM_FORMA) || b[1] - a[1])
    .map(([f]) => f);
}

/**
 * Como dizer o que o filtro está mostrando, do jeito mais curto: se
 * tirou pouca coisa, diz o que tirou ("Sem crédito"); se ficou pouca,
 * diz o que ficou ("Só Pix e débito").
 */
function rotuloDasFormas() {
  const todas = formasEmUso();
  const fora = todas.filter((f) => estado.formasFora.has(f));
  const dentro = todas.filter((f) => !estado.formasFora.has(f));
  const juntar = (l) => l.length <= 2 ? l.join(' e ') : `${l.slice(0, 2).join(', ')} e mais ${l.length - 2}`;
  if (!dentro.length) return 'Nenhuma forma';
  return fora.length <= dentro.length ? `Sem ${juntar(fora)}` : `Só ${juntar(dentro)}`;
}

function filtrosAtivos() {
  const lista = [];
  if (estado.filtro !== 'todos') lista.push(SITUACOES.find(([k]) => k === estado.filtro)?.[1] || estado.filtro);
  if (estado.tela === 'despesas' && estado.formasFora.size) lista.push(rotuloDasFormas());
  return lista;
}

function resumoDoFiltro(itens) {
  const ativos = filtrosAtivos();
  if (!ativos.length) return '';
  const soma = itens.filter((x) => !estornado(x)).reduce((t, x) => t + (Number(x.valor) || 0), 0);
  return `<div class="filtro-resumo">
    <span><b>${ativos.map(escapar).join(' · ')}</b> — ${itens.length}
      ${itens.length === 1 ? 'lançamento' : 'lançamentos'} ·
      <span style="white-space:nowrap">${real(soma)}</span></span>
    <button class="filtro-resumo__limpar" onclick="limparFiltro()">Limpar</button>
  </div>`;
}

function abrirFiltro() {
  const despesas = estado.tela === 'despesas';
  const ficha = (ativa, rotulo, acao) =>
    `<button class="ficha ${ativa ? 'ativa' : ''}" onclick="${acao}">${escapar(rotulo)}</button>`;
  mostrarFolha(`
    <div class="folha__titulo">Filtrar</div>
    <div class="secao-form__nome">Situação</div>
    <div class="fichas">${SITUACOES.map(([k, nome]) =>
      ficha(estado.filtro === k, nome, `escolherSituacao('${k}')`)).join('')}</div>
    ${despesas ? `
    <div class="secao-form__nome">Forma de pagamento</div>
    <p class="explica explica--fraco" style="margin-top:0">
      Desmarca o que você não quer ver. Pra ver só uma, ${noCelular() ? 'segura em cima dela' : 'clica nela com o botão direito'}.
    </p>
    <div class="marcadores">
      ${formasEmUso().map((f) => `
        <label class="marcador" data-forma="${escapar(f)}">
          <input type="checkbox" ${estado.formasFora.has(f) ? '' : 'checked'}
                 onchange="alternarForma(${JSON.stringify(f).replace(/"/g, '&quot;')}, this.checked)">
          <span>${escapar(f)}</span>
        </label>`).join('')}
    </div>
    ${estado.formasFora.size ? `<button class="secundario" style="width:100%;margin-top:8px"
        onclick="marcarTodasAsFormas()">Marcar todas de novo</button>` : ''}` : ''}
    <button class="principal" onclick="fecharFolha()">Pronto</button>
    <div class="rodape-form">
      <button class="secundario" onclick="limparFiltro(); fecharFolha()">Tirar todos os filtros</button>
    </div>`);
  ligarSoEssa($('folha'));
}

/**
 * "Só essa": botão direito no PC, segurar no celular.
 *
 * No navegador os dois viram o mesmo evento, `contextmenu`. Só que
 * dentro do app Android ele nem sempre chega — o WebView às vezes
 * prefere selecionar texto —, então o segurar também é medido na mão,
 * com um relógio. O que disparar primeiro vale; o outro é ignorado.
 *
 * O cuidado é o clique que vem depois. Ao soltar o dedo, o navegador
 * entrega um clique comum, e ele marcaria ou desmarcaria a caixa logo
 * depois de o "só essa" ter arrumado todas. Por isso, depois de um
 * gesto longo, o próximo clique naquela linha é engolido.
 */
const ESPERA_SEGURAR = 450;

function ligarSoEssa(onde) {
  for (const linha of onde.querySelectorAll('.marcador[data-forma]')) {
    const forma = linha.dataset.forma;
    let relogio = null;
    let disparou = false;

    const disparar = () => {
      if (disparou) return;
      disparou = true;
      try { navigator.vibrate?.(15); } catch { /* sem vibração, tudo bem */ }
      soEssaForma(forma);
    };

    linha.addEventListener('contextmenu', (e) => { e.preventDefault(); disparar(); });
    linha.addEventListener('touchstart', () => {
      disparou = false;
      clearTimeout(relogio);
      relogio = setTimeout(disparar, ESPERA_SEGURAR);
    }, { passive: true });
    const cancelar = () => clearTimeout(relogio);
    linha.addEventListener('touchmove', cancelar, { passive: true });
    linha.addEventListener('touchcancel', cancelar, { passive: true });
    linha.addEventListener('touchend', (e) => {
      cancelar();
      if (disparou) e.preventDefault();      // engole o clique que viria agora
    });
    linha.addEventListener('click', (e) => {
      if (!disparou) return;
      e.preventDefault();
      disparou = false;
    }, true);
  }
}

/**
 * Deixa só essa forma marcada. Se ela já era a única, volta tudo:
 * fazer o gesto de novo é o jeito natural de desfazer.
 */
function soEssaForma(forma) {
  const todas = formasEmUso();
  const jaEraSoEla = todas.every((f) => (f === forma) !== estado.formasFora.has(f));
  estado.formasFora = jaEraSoEla ? new Set() : new Set(todas.filter((f) => f !== forma));
  estado.telaDaForma = estado.tela;
  redesenharLista();
  abrirFiltro();
  avisar(jaEraSoEla ? 'Todas de novo' : `Só ${forma}`);
}

/** Cada toque vale na hora e a folha continua aberta: dá para combinar. */
function escolherSituacao(k) { estado.filtro = k; redesenharLista(); abrirFiltro(); }
function alternarForma(f, aparece) {
  if (aparece) estado.formasFora.delete(f); else estado.formasFora.add(f);
  estado.telaDaForma = estado.tela;
  redesenharLista();
  // Não redesenha a folha a cada clique: o checkbox já mudou sozinho,
  // e refazer a folha piscaria. Só o botão "marcar todas" precisa
  // aparecer ou sumir, e para isso basta reabrir quando ele muda.
  const temBotao = Boolean(document.querySelector('#folha .marcadores + button'));
  if (temBotao !== Boolean(estado.formasFora.size)) abrirFiltro();
}
function marcarTodasAsFormas() { estado.formasFora.clear(); redesenharLista(); abrirFiltro(); }
function limparFiltro() { estado.filtro = 'todos'; estado.formasFora.clear(); redesenharLista(); }

/* ===================================================================
   Lançar vários — uma planilha dentro do app

   O formulário é feito para um lançamento de cada vez, e no fim do
   dia a pessoa tem oito. Aqui é uma tabela: digita, Enter, próximo
   campo; Enter no último, próxima linha. Mouse opcional.

   O teclado:
     Enter / Shift+Enter   próximo / campo anterior
     ↑ ↓                   numa opção (forma, categoria) troca a opção;
                           num campo de texto, sobe e desce de linha
     letra numa opção      pula para a que começa com ela
     Ctrl+Enter            salva tudo
     Ctrl+Backspace        apaga a linha
     Esc                   fecha (o que você digitou fica guardado)

   Nada vira lançamento até "Salvar tudo": dá para revisar antes. E
   a tabela nunca é redesenhada enquanto se digita — a lição da busca:
   redesenhar destrói o campo em foco. Só o que mudou é tocado.
   =================================================================== */
const COLUNAS = ['data', 'nome', 'valor', 'forma', 'categoria', 'obs'];
const CHAVE_RASCUNHO = 'cf:rascunhoVarios';
const varios = { tipo: 'despesas', linhas: [], mostrarErros: false };

const baseDoMes = () => ({ ano: estado.ano, mes: estado.mes + 1 });

function dataPadrao() {
  const h = hoje();
  if (h.getFullYear() === estado.ano && h.getMonth() === estado.mes) return dataCurta(paraISO(h));
  return `01/${String(estado.mes + 1).padStart(2, '0')}`;
}

const formaMaisUsada = () => formasEmUso().find((f) => f !== SEM_FORMA) || 'Cartão de Crédito';

function linhaNova(anterior) {
  return {
    data: anterior?.data || dataPadrao(), nome: '', valor: '',
    forma: varios.tipo === 'despesas' ? (anterior?.forma || formaMaisUsada()) : '',
    categoria: '', obs: '', formaManual: false, categoriaManual: false,
  };
}

const vazia = (l) => problemasDaLinha(l, baseDoMes()).vazia;

function lerRascunho() {
  const r = lerGuardado(CHAVE_RASCUNHO, {});
  return Array.isArray(r[varios.tipo]) ? r[varios.tipo] : [];
}
function guardarRascunho() {
  const r = lerGuardado(CHAVE_RASCUNHO, {});
  r[varios.tipo] = varios.linhas.filter((l) => !vazia(l));
  guardar(CHAVE_RASCUNHO, r);
}

/** Sempre tem uma linha em branco no fim, esperando a próxima. */
function garantirLinhaVazia() {
  const ultima = varios.linhas[varios.linhas.length - 1];
  if (!ultima || !vazia(ultima)) varios.linhas.push(linhaNova(ultima));
}

function abrirVarios() {
  varios.tipo = estado.tela === 'receitas' ? 'receitas' : 'despesas';
  varios.linhas = lerRascunho();
  varios.mostrarErros = false;
  garantirLinhaVazia();
  desenharVarios({ linha: varios.linhas.length - 1, coluna: 'nome' });
}

function trocarTipoDosVarios(tipo) {
  if (tipo === varios.tipo) return;
  guardarRascunho();
  varios.tipo = tipo;
  varios.linhas = lerRascunho();
  garantirLinhaVazia();
  desenharVarios({ linha: varios.linhas.length - 1, coluna: 'nome' });
}

function opcoesDe(coluna) {
  if (coluna === 'forma') {
    const extras = formasEmUso().filter((f) => f !== SEM_FORMA && !LISTAS.formaPgto.includes(f));
    return [...LISTAS.formaPgto, ...extras];
  }
  return ['', ...(varios.tipo === 'receitas' ? LISTAS.categoriaReceita : LISTAS.categoriaDespesa)];
}

/** "→ 01/11" ao lado da data, quando o fechamento vai empurrar. */
function avisoDaLinha(l) {
  if (varios.tipo !== 'despesas' || vazia(l) || l.daFatura) return '';
  const d = lerData(l.data, baseDoMes());
  const nova = d && dataDepoisDoFechamento(d, l.forma, diaDoFechamento());
  return nova ? `→ ${dataCurta(nova)}` : '';
}

function celulaDosVarios(l, i, c) {
  const comum = `data-l="${i}" data-c="${c}" onkeydown="teclaNaPlanilha(event)"`;
  const ehOpcao = c === 'categoria' || (c === 'forma' && varios.tipo === 'despesas');
  let campo;
  if (ehOpcao) {
    campo = `<select class="pl-campo" ${comum} onchange="mudouNaPlanilha(${i}, '${c}', this.value, true)">
      ${opcoesDe(c).map((o) => `<option value="${escapar(o)}" ${o === l[c] ? 'selected' : ''}>${
        escapar(o || '—')}</option>`).join('')}
    </select>`;
  } else {
    const modo = c === 'valor' || c === 'data' ? 'decimal' : 'text';
    const dica = { data: 'dd/mm', nome: 'O que foi', valor: '0,00', forma: 'De quem', obs: 'Observação' }[c] || '';
    campo = `<input class="pl-campo" ${comum} value="${escapar(l[c])}" inputmode="${modo}"
      placeholder="${dica}" autocomplete="off" spellcheck="false"
      oninput="${c === 'valor' ? 'mascararCampo(this); ' : ''}mudouNaPlanilha(${i}, '${c}', this.value)"
      onblur="saiuDoCampo(${i}, '${c}')">`;
  }
  const aviso = c === 'data' ? `<span class="pl-aviso" id="pl-aviso-${i}">${avisoDaLinha(l)}</span>` : '';
  return `<div class="pl-cel pl-cel--${c}">${campo}${aviso}</div>`;
}

function linhaDosVarios(l, i) {
  const p = problemasDaLinha(l, baseDoMes());
  const ruim = varios.mostrarErros && !p.vazia && p.faltando.length;
  return `<div class="pl-linha ${ruim ? 'pl-linha--ruim' : ''}" id="pl-linha-${i}">
    ${COLUNAS.map((c) => celulaDosVarios(l, i, c)).join('')}
    <button class="pl-x" tabindex="-1" title="Apagar a linha (Ctrl+Backspace)"
      onclick="apagarLinhaDaPlanilha(${i})">✕</button>
  </div>`;
}

function rodapeDosVarios() {
  const base = baseDoMes();
  let prontos = 0, soma = 0, faltam = 0;
  for (const l of varios.linhas) {
    const p = problemasDaLinha(l, base);
    if (p.vazia) continue;
    if (p.faltando.length) { faltam++; continue; }
    prontos++; soma += lerValor(l.valor);
  }
  return `${prontos} ${prontos === 1 ? 'pronto' : 'prontos'} · ${real(soma)}${
    faltam ? ` · <span class="pl-faltam">${faltam} pela metade</span>` : ''}`;
}

function desenharVarios(foco) {
  const despesas = varios.tipo === 'despesas';
  mostrarFolha(`
    <div class="pl-topo">
      <div class="folha__titulo" style="margin:0">${despesas ? 'Lançar várias despesas' : 'Lançar várias receitas'}</div>
    </div>
    <p class="pl-teclas computador-so">
      <b>Enter</b> próximo · <b>Shift+Enter</b> volta · <b>↑↓</b> troca a opção ou a linha ·
      <b>Ctrl+Enter</b> salva tudo · <b>Esc</b> fecha sem perder nada
    </p>
    <div class="pl-cabeca computador-so">
      <span>Data</span><span>Nome</span><span>Valor</span>
      <span>${despesas ? 'Forma' : 'Origem'}</span><span>Categoria</span><span>Observação</span><span></span>
    </div>
    <div id="pl-linhas">${varios.linhas.map(linhaDosVarios).join('')}</div>
    <div class="pl-rodape">
      <span id="pl-conta">${rodapeDosVarios()}</span>
      <button class="principal" style="width:auto;margin:0;padding:12px 22px" onclick="salvarVarios()">
        Salvar tudo</button>
    </div>`, { larga: true });
  if (foco) setTimeout(() => focarNaPlanilha(foco.linha, foco.coluna), 60);
}

function focarNaPlanilha(l, c) {
  const el = document.querySelector(`#folha [data-l="${l}"][data-c="${c}"]`);
  if (!el) return false;
  el.focus();
  // Entrar num campo seleciona o que tem nele: digitar já substitui,
  // como numa planilha — a data repetida da linha de cima, por exemplo.
  if (el.tagName === 'INPUT') el.select();
  return true;
}

function mudouNaPlanilha(i, c, valor, manual) {
  const l = varios.linhas[i];
  if (!l) return;
  const eraVazia = vazia(l);
  l[c] = valor;
  if (manual && c === 'forma') l.formaManual = true;
  if (manual && c === 'categoria') l.categoriaManual = true;

  // Começou a escrever na última linha? Já nasce a próxima embaixo.
  if (eraVazia && !vazia(l) && i === varios.linhas.length - 1) {
    const nova = linhaNova(l);
    varios.linhas.push(nova);
    $('pl-linhas')?.insertAdjacentHTML('beforeend', linhaDosVarios(nova, varios.linhas.length - 1));
  }
  const aviso = $(`pl-aviso-${i}`);
  if (aviso) aviso.textContent = avisoDaLinha(l);
  const conta = $('pl-conta');
  if (conta) conta.innerHTML = rodapeDosVarios();
  $(`pl-linha-${i}`)?.classList.remove('pl-linha--ruim');
  guardarRascunho();
}

/**
 * Ao sair do nome, o que dá para adivinhar vem adivinhado: a
 * categoria e a forma que essa pessoa costuma usar com esse nome.
 * Só se ela ainda não tiver escolhido na mão.
 */
function saiuDoCampo(i, c) {
  const l = varios.linhas[i];
  if (!l) return;
  if (c === 'nome' && l.nome.trim()) {
    const lista = varios.tipo === 'receitas' ? D.receitas : D.despesas;
    const trocar = (col, valor) => {
      if (!valor || l[col] === valor) return;
      l[col] = valor;
      const el = document.querySelector(`#folha [data-l="${i}"][data-c="${col}"]`);
      if (el) el.value = valor;
    };
    if (!l.categoriaManual) trocar('categoria', categoriaPeloNome(lista, l.nome));
    if (!l.formaManual && varios.tipo === 'despesas') trocar('forma', formaPeloNome(lista, l.nome));
    const aviso = $(`pl-aviso-${i}`);
    if (aviso) aviso.textContent = avisoDaLinha(l);
    guardarRascunho();
  }
  if (c === 'data') {
    // "28" vira "28/10" na hora: a pessoa vê que foi entendido.
    const d = lerData(l.data, baseDoMes());
    if (d) {
      l.data = dataCurta(d);
      const el = document.querySelector(`#folha [data-l="${i}"][data-c="data"]`);
      if (el) el.value = l.data;
    }
  }
}

function andarNaPlanilha(i, c, passo) {
  let k = COLUNAS.indexOf(c) + passo;
  let l = i;
  if (k >= COLUNAS.length) { l = i + 1; k = COLUNAS.indexOf('nome'); }
  if (k < 0) { l = i - 1; k = COLUNAS.length - 1; }
  if (l < 0) return;
  if (l >= varios.linhas.length) {
    if (vazia(varios.linhas[i])) return;              // da linha em branco não se cria outra
    garantirLinhaVazia();
    $('pl-linhas')?.insertAdjacentHTML('beforeend', linhaDosVarios(varios.linhas[l], l));
  }
  focarNaPlanilha(l, COLUNAS[k]);
}

function teclaNaPlanilha(e) {
  const el = e.target;
  const i = Number(el.dataset.l);
  const c = el.dataset.c;
  const ctrl = e.ctrlKey || e.metaKey;

  if (e.key === 'Enter' && ctrl) { e.preventDefault(); saiuDoCampo(i, c); salvarVarios(); return; }
  if (e.key === 'Enter') { e.preventDefault(); andarNaPlanilha(i, c, e.shiftKey ? -1 : 1); return; }
  if (e.key === 'Escape') { e.preventDefault(); fecharFolha(); return; }
  if (ctrl && (e.key === 'Backspace' || e.key === 'Delete')) { e.preventDefault(); apagarLinhaDaPlanilha(i, c); return; }

  if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
    const passo = e.key === 'ArrowDown' ? 1 : -1;
    e.preventDefault();
    if (el.tagName === 'SELECT') {
      // Feito na mão, e não deixado para o navegador: cada sistema
      // trata seta num menu fechado de um jeito, e no Mac ela abre a
      // lista em vez de trocar.
      const n = el.options.length;
      el.selectedIndex = (el.selectedIndex + passo + n) % n;
      mudouNaPlanilha(i, c, el.value, true);
      return;
    }
    if (varios.linhas[i + passo]) focarNaPlanilha(i + passo, c);
  }
}

function apagarLinhaDaPlanilha(i, coluna = 'nome') {
  varios.linhas.splice(i, 1);
  garantirLinhaVazia();
  guardarRascunho();
  desenharVarios({ linha: Math.min(i, varios.linhas.length - 1), coluna });
}

function salvarVarios() {
  const base = baseDoMes();
  const hojeIso = paraISO(hoje());
  const lista = varios.tipo === 'receitas' ? D.receitas : D.despesas;
  const criados = [];
  const sobram = [];
  const aprendidos = [];
  let movidos = 0, dataMovida = '';

  for (const l of varios.linhas) {
    const p = problemasDaLinha(l, base);
    if (p.vazia) continue;
    if (p.faltando.length) { sobram.push(l); continue; }
    const { item, movido } = linhaParaLancamento(l,
      { tipo: varios.tipo, base, hojeIso, diaFechamento: l.daFatura ? 0 : diaDoFechamento() });
    if (l.titulo) aprendidos.push({ titulo: l.titulo, nome: item.descricao, categoria: item.categoria });
    item.id = novoId(varios.tipo === 'receitas' ? 'r' : 'd', lista.concat(criados));
    criados.push(item);
    if (movido) { movidos++; dataMovida = item.data; }
  }

  if (!criados.length) {
    varios.mostrarErros = true;
    desenharVarios();
    avisar(sobram.length ? 'Falta nome, valor ou data nas linhas marcadas' : 'Nada pra salvar ainda');
    return;
  }

  lista.push(...criados);
  const voltaPraRevisao = conferencia.voltar === 'varios' && conferencia.linhas;
  if (aprendidos.length) aprenderDaConferencia(aprendidos);
  mexeuNosDados(...criados);
  const soma = criados.reduce((t, x) => t + x.valor, 0);
  let recado = `Lancei ${criados.length} · ${real(soma)}`;
  if (movidos) {
    const mes = MESES[Number(dataMovida.slice(5, 7)) - 1].toLowerCase();
    recado += ` — ${movidos} ${movidos === 1 ? 'foi' : 'foram'} pra fatura de ${mes}`;
  }

  varios.linhas = sobram;
  varios.mostrarErros = sobram.length > 0;
  guardarRascunho();
  desenhar();
  if (sobram.length) {
    garantirLinhaVazia();
    desenharVarios({ linha: 0, coluna: 'nome' });
    avisar(`${recado}. ${sobram.length} ${sobram.length === 1 ? 'ficou' : 'ficaram'} pra arrumar`);
  } else if (voltaPraRevisao) {
    desenharConferencia();
    avisar(recado);
  } else {
    fecharFolha();
    avisar(recado);
  }
}

/* ===================================================================
   Marcar pelo teclado

   Ideia do Thiago: pesquisar, e marcar os resultados sem mouse. F1
   ou Ctrl+M liga o modo; cada lançamento da lista ganha um número;
   digitar o número marca ou desmarca. Com algo marcado, Shift+P paga,
   Shift+E estorna, Shift+A apaga (pedindo confirmação). Esc sai.

   Mais de nove na lista pede dois algarismos. Para não obrigar a
   esperar sempre, o número vale na hora quando não tem como ser
   outro: com 15 na lista, "3" marca o 3 na hora (não existe 30), e
   "1" espera um instante para ver se vem "12".

   O ouvinte fica na fase de captura do documento. É o que deixa a
   tecla ser interceptada antes de chegar no campo de busca — senão o
   "3" iria parar escrito lá.
   =================================================================== */
const marcarPeloTeclado = {
  ligado: false, digitos: '', relogio: null,
  numeroParaId: new Map(), idParaNumero: new Map(),
  // Depois de marcar, a próxima palavra começa uma busca nova: quem
  // marcou os "tiktok" e digita "claro" quer achar o Claro, e não
  // procurar "tiktokclaro".
  buscaNovaNaProxima: false,
};

function limparBuscaParaANova() {
  marcarPeloTeclado.buscaNovaNaProxima = false;
  estado.busca = '';
  document.querySelectorAll('.busca input').forEach((i) => { i.value = ''; });
}
const ESPERA_DOIS_DIGITOS = 450;

function faixaDoModoMarcar(itens, recebe) {
  marcarPeloTeclado.numeroParaId = new Map(itens.map((x, i) => [i + 1, x.id]));
  marcarPeloTeclado.idParaNumero = new Map(itens.map((x, i) => [x.id, i + 1]));
  if (!marcarPeloTeclado.ligado) return '';
  return `<div class="modo-marcar">
    <span><b>Modo marcar</b> · digita o número
      <span id="modo-marcar-digitos" class="modo-marcar__digitos">${marcarPeloTeclado.digitos}</span></span>
    <span class="modo-marcar__teclas">
      <kbd>Shift+P</kbd> ${recebe ? 'recebido' : 'pago'}
      ${recebe ? '' : '<kbd>Shift+E</kbd> estorno'}
      <kbd>Shift+A</kbd> apagar <kbd>Esc</kbd> sai</span>
  </div>`;
}

function alternarModoMarcar() {
  if (marcarPeloTeclado.ligado) { sairDoModoMarcar(); return; }
  const itens = listaDoMes(estado.tela);
  if (!itens.length) { avisar('Nada na lista pra marcar'); return; }
  marcarPeloTeclado.ligado = true;
  marcarPeloTeclado.digitos = '';
  // Um resultado só: não faz sentido pedir o número dele.
  if (itens.length === 1) {
    marcarPeloTeclado.buscaNovaNaProxima = true;
    estado.selecao.add(itens[0].id);
    redesenharLista();
    avisar('Marquei o único da lista');
    return;
  }
  redesenharLista();
}

function sairDoModoMarcar() {
  clearTimeout(marcarPeloTeclado.relogio);
  marcarPeloTeclado.ligado = false;
  marcarPeloTeclado.digitos = '';
  redesenharLista();
}

function alternarNumero(n) {
  const id = marcarPeloTeclado.numeroParaId.get(n);
  if (!id) return;
  marcarPeloTeclado.buscaNovaNaProxima = true;
  marcar(id, !estado.selecao.has(id));
}

function digitoNoModo(d) {
  clearTimeout(marcarPeloTeclado.relogio);
  marcarPeloTeclado.digitos += d;
  const total = marcarPeloTeclado.numeroParaId.size;
  const n = Number(marcarPeloTeclado.digitos);
  const existe = n >= 1 && n <= total;
  const podeCrescer = n * 10 <= total && marcarPeloTeclado.digitos.length < 3;
  const mostrar = () => { const el = $('modo-marcar-digitos'); if (el) el.textContent = marcarPeloTeclado.digitos; };

  if (!existe && !podeCrescer) {
    avisar(`Não tem o ${marcarPeloTeclado.digitos} na lista`);
    marcarPeloTeclado.digitos = '';
    mostrar();
    return;
  }
  if (existe && !podeCrescer) {
    marcarPeloTeclado.digitos = '';
    alternarNumero(n);
    return;
  }
  mostrar();
  marcarPeloTeclado.relogio = setTimeout(() => {
    marcarPeloTeclado.digitos = '';
    if (existe) alternarNumero(n); else mostrar();
  }, ESPERA_DOIS_DIGITOS);
}

function estornarSelecionados() {
  const marcados = itensSelecionados().filter((x) => D.despesas.includes(x));
  if (!marcados.length) { avisar('Estorno é só pra despesa'); return; }
  for (const x of marcados) x.status = ESTORNADO;
  estado.selecao.clear();
  mexeuNosDados(...marcados);
  desenhar();
  avisar(marcados.length === 1 ? 'Estornei um' : `Estornei ${marcados.length}`);
}

function pedirParaApagarSelecionados() {
  const marcados = itensSelecionados();
  const soma = marcados.reduce((t, x) => t + (Number(x.valor) || 0), 0);
  mostrarFolha(`
    <div class="folha__titulo">Apagar ${marcados.length === 1 ? 'esse lançamento' : `esses ${marcados.length}`}?</div>
    <p class="explica">Somam <b>${real(soma)}</b>. Não tem desfazer.</p>
    <button class="principal" id="confirmar-apagar" onclick="apagarSelecionadosAgora()">
      Apagar ${marcados.length === 1 ? '' : marcados.length}</button>
    <div class="rodape-form">
      <button class="secundario" onclick="fecharFolha()">Deixa pra lá</button>
    </div>`);
  // O foco no botão faz "A" e depois Enter apagarem — duas teclas
  // de propósito, uma para pedir e outra para confirmar.
  setTimeout(() => $('confirmar-apagar')?.focus(), 60);
}

/**
 * Pagar e estornar redesenham a tela inteira, e o campo de busca nasce
 * de novo — sem o cursor. Devolver o cursor é o que deixa o resto do
 * caminho no teclado: Backspace corrige, letra começa busca nova.
 */
function voltarCursorPraBusca() {
  setTimeout(() => {
    const campo = [...document.querySelectorAll('.busca input')].find((i) => i.offsetParent !== null);
    if (!campo) return;
    campo.focus();
    campo.setSelectionRange(campo.value.length, campo.value.length);
  }, 0);
}

function apagarSelecionadosAgora() {
  const marcados = itensSelecionados();
  for (const x of marcados) {
    const tipo = D.receitas.includes(x) ? 'receitas' : D.despesas.includes(x) ? 'despesas' : '';
    if (!tipo) continue;
    // Fixo apagado na seleção é "só este mês": a série continua.
    const { remover, mexidos } = apagarDaSerie(D, tipo, x, 'so');
    for (const r of remover) apagarDaLista(D[tipo], tipo, r);
    mexeuNosDados(...mexidos);
  }
  estado.selecao.clear();
  fecharFolha();
  mexeuNosDados();
  desenhar();
  voltarCursorPraBusca();
  avisar(marcados.length === 1 ? 'Apaguei' : `Apaguei ${marcados.length}`);
}

document.addEventListener('keydown', (e) => {
  if (!['receitas', 'despesas'].includes(estado.tela)) return;
  if ($('folha').classList.contains('aberta')) return;
  const segura = () => { e.preventDefault(); e.stopImmediatePropagation(); };
  const ctrl = e.ctrlKey || e.metaKey;

  if (e.key === 'F1' || (ctrl && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'm')) {
    segura(); alternarModoMarcar(); return;
  }

  // Fora do modo, depois de ter marcado: a primeira tecla de texto
  // zera a busca antes de entrar. Backspace e setas querem corrigir a
  // busca, não trocar — esses desarmam sem limpar.
  if (!marcarPeloTeclado.ligado && marcarPeloTeclado.buscaNovaNaProxima && !ctrl && !e.altKey) {
    if (['Backspace', 'Delete', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
      marcarPeloTeclado.buscaNovaNaProxima = false;
    } else if (e.key.length === 1 && e.key !== ' ') {
      limparBuscaParaANova();       // a tecla segue e entra no campo já vazio
    }
    return;
  }
  if (!marcarPeloTeclado.ligado || ctrl || e.altKey) return;

  if (e.key === 'Escape') { segura(); sairDoModoMarcar(); return; }
  if (/^[0-9]$/.test(e.key)) { segura(); digitoNoModo(e.key); return; }

  // As ações pedem Shift. Sem ele, "padaria" digitado logo depois de
  // marcar pagaria tudo no "p", e "ebanx" estornaria no "e": a palavra
  // nova começa justamente dentro do modo.
  const k = e.key.toLowerCase();
  if (e.shiftKey && (k === 'p' || k === 'e' || k === 'a')) {
    segura();
    if (!estado.selecao.size) { avisar('Marca algum primeiro'); return; }
    if (k === 'p') marcarTodosComo(estado.tela === 'receitas' ? 'Recebido' : 'Pago');
    else if (k === 'e') estornarSelecionados();
    else { pedirParaApagarSelecionados(); return; }
    voltarCursorPraBusca();
    return;
  }
  // Qualquer outra letra: a pessoa voltou a pesquisar. O modo sai e a
  // tecla segue seu caminho até a busca — vazia, se já tinha marcado.
  if (e.key.length === 1 && e.key !== ' ') {
    if (marcarPeloTeclado.buscaNovaNaProxima) limparBuscaParaANova();
    sairDoModoMarcar();
  }
}, true);

function linhasDaTela() {
  if (estado.tela === 'devedores') return linhasDeDevedores();
  const recebe = estado.tela === 'receitas';
  const itens = listaDoMes(estado.tela);
  return `
    ${(() => { const copiar = fichaDeCopiar(); return copiar ? `<div class="fichas">${copiar}</div>` : ''; })()}
    ${resumoDoFiltro(itens)}
    ${faixaDoModoMarcar(itens, recebe)}
    ${barraDeSelecao(recebe)}
    ${itens.length ? agruparPorDia(itens, (x) => linhaLancamento(x, recebe))
      : vazioOuNadaAchado()}`;
}

/**
 * O nome do dia como a gente fala: "Hoje", "Ontem", ou a semana mais
 * a data. O ano fica de fora porque a lista é sempre de um mês só.
 */
function nomeDoDia(iso) {
  if (!iso) return 'Sem data';
  const hojeIso = paraISO(hoje());
  if (iso === hojeIso) return 'Hoje';
  const h = hoje();
  if (iso === paraISO(new Date(h.getFullYear(), h.getMonth(), h.getDate() - 1))) return 'Ontem';
  const d = paraData(iso);
  if (!d) return bonito(iso);
  const semana = DIAS_DA_SEMANA[d.getDay()].replace(/^./, (c) => c.toUpperCase());
  return `${semana}, ${bonito(iso).slice(0, 5)}`;
}

/**
 * Quebra a lista em blocos por dia, com um título em cada.
 *
 * A lista já vem ordenada por data, então basta notar quando ela
 * muda. O título carrega a data, e por isso ela saiu de dentro de
 * cada linha: repetir "12/10/2026" em cinco linhas seguidas embaixo
 * de um título que diz "Hoje" é ruído.
 */
function agruparPorDia(itens, desenharLinha) {
  let saida = '';
  let diaAtual = null;
  for (const x of itens) {
    if (x.data !== diaAtual) {
      diaAtual = x.data;
      saida += `<div class="dia-titulo">${nomeDoDia(diaAtual)}</div>`;
    }
    saida += desenharLinha(x);
  }
  return saida;
}

/**
 * Lista vazia tem duas causas, e dizer a errada assusta: quem procurou
 * algo e leu "o mês está vazio" acha que perdeu os lançamentos.
 */
function vazioOuNadaAchado() {
  if (estado.busca) return `<div class="vazio">Nada com "${escapar(estado.busca)}" aqui.</div>`;
  if (estado.filtro === 'pendentes') return `<div class="vazio">Nada em aberto. Tudo pago!</div>`;
  if (estado.filtro === 'fixos') return `<div class="vazio">Nenhum lançamento fixo neste mês.</div>`;
  if (estado.filtro === 'estornados') return `<div class="vazio">Nada estornado neste mês.</div>`;
  if (estado.formasFora.size) return `<div class="vazio">Nada com essas formas de pagamento neste mês.</div>`;
  return `<div class="vazio">${MESES[estado.mes]} está vazio por aqui.<br>Bora lançar o primeiro?</div>`;
}

/** Verde quando quitado, azul quando ainda não caiu na fatura, ouro no resto. */
function classeDoSelo(x, bom) {
  if (estornado(x)) return 'selo--estornado';
  if (bom) return 'selo--ok';
  if (texto(x.status) === 'aguardando') return 'selo--aguardando';
  return 'selo--pendente';
}

function linhaLancamento(x, recebe) {
  const s = texto(x.status);
  const bom = recebe ? s === 'recebido' : s === 'pago';
  const marcado = estado.selecao.has(x.id);
  const numero = marcarPeloTeclado.ligado ? marcarPeloTeclado.idParaNumero.get(x.id) : null;
  return `<div class="item item--recuado ${estado.escolhido===x.id?'escolhido':''} ${marcado?'item--marcado':''} ${estornado(x)?'item--estornado':''}"
       onclick="abrir('${x.id}')">
    ${numero ? `<span class="numero-marcar ${marcado ? 'numero-marcar--sim' : ''}">${numero}</span>` : ''}
    <label class="marcar" onclick="event.stopPropagation()" title="Marcar esse">
      <input type="checkbox" ${marcado?'checked':''} onchange="marcar('${x.id}', this.checked)">
    </label>
    <span class="item__linha1">
      <button class="selo selo--clicavel ${classeDoSelo(x, bom)}"
        onclick="event.stopPropagation(); ${estornado(x) ? `abrir('${x.id}')` : `virarStatus('${x.id}')`}"
        title="${noCredito(x) && !recebe
          ? 'Toca pra girar: pago, aguardando, pendente'
          : 'Toca aqui pra marcar como pago'}">${x.status||''}</button>
      <span class="item__valor dinheiro">${real(x.valor)}</span>
    </span>
    <span class="item__nome">${escapar(x.descricao)||'(sem descrição)'}${foraDaConta(x) ? ' <span class="etiqueta-fora">fora do saldo</span>' : ''}</span>
    <span class="item__cat">${escapar(x.categoria)||''}${x.formaPgto?' · '+escapar(x.formaPgto):''}${x.anexo?.id ? ` <span class="item__clipe" title="Tem comprovante">${icone('clipe', 12)}</span>` : ''}</span>
    ${estado.mostrarObs && x.observacao
      ? `<span class="item__obs">${escapar(x.observacao)}</span>` : ''}
  </div>`;
}

/* ===================================================================
   Seleção de várias linhas.
   A soma do que está marcado é o ponto: dá para conferir um bolo de
   lançamentos sem abrir um por um.
   =================================================================== */
function marcar(id, ligado) {
  if (ligado) estado.selecao.add(id); else estado.selecao.delete(id);
  redesenharLista();
}

function limparSelecao() { estado.selecao.clear(); redesenharLista(); }

function itensSelecionados() {
  return [...D.receitas, ...D.despesas, ...D.devedores].filter((x) => estado.selecao.has(x.id));
}

function marcarTodosComo(status) {
  const marcados = itensSelecionados();
  for (const x of marcados) x.status = status;
  const quantos = marcados.length;
  estado.selecao.clear();
  mexeuNosDados(...marcados);
  desenhar();
  avisar(`Marquei ${quantos === 1 ? 'um' : quantos} como ${status.toLowerCase()}`);
}

function barraDeSelecao(recebe) {
  const marcados = itensSelecionados();
  if (!marcados.length) return '';
  const soma = marcados.reduce((t, x) => t + (Number(x.valor) || 0), 0);
  const bom = recebe ? 'Recebido' : 'Pago';
  return `<div class="barra-selecao">
    <span class="barra-selecao__texto">${marcados.length} ${marcados.length===1?'selecionado':'selecionados'} · soma ${real(soma)}</span>
    <span class="barra-selecao__acoes">
      <button class="forte" onclick="marcarTodosComo('${bom}')">Marcar como ${bom.toLowerCase()}</button>
      <button onclick="marcarTodosComo('Pendente')">Voltar pra pendente</button>
      <button onclick="limparSelecao()">Desmarcar tudo</button>
    </span>
  </div>`;
}

/**
 * Tocar no selo alterna entre pendente e quitado, e só isso.
 *
 * Antes ele girava na ordem da lista, e um "Pendente" virava
 * "Aguardando" em vez de "Pago", que é o movimento que a pessoa faz
 * o dia inteiro. Aguardando continua existindo no formulário, onde há
 * espaço para escolher com calma.
 */
/** É uma despesa no crédito? Aí existe um terceiro estado. */
const noCredito = (x) => String(x?.formaPgto || '').toLowerCase().includes('crédito');

/**
 * O giro do crédito: Pendente → Pago → Aguardando → Pendente.
 *
 * "Aguardando" é a compra que ainda não entrou na fatura — ela conta
 * na prevista, mas não na atual. Fora do crédito esse estado não quer
 * dizer nada, então ali o selo continua alternando entre dois.
 *
 * A ordem começa por Pago de propósito: marcar como pago é o que se
 * faz o dia inteiro, e mudar isso quebraria o dedo de quem já está
 * acostumado. Os outros dois passos vêm depois.
 */
const GIRO_CREDITO = { pendente: 'Pago', pago: 'Aguardando', aguardando: 'Pendente' };

function virarStatus(id) {
  const x = achar(id);
  if (!x) return;
  if (noCredito(x) && !D.receitas.includes(x)) {
    x.status = GIRO_CREDITO[texto(x.status)] || 'Pago';
  } else {
    const quitado = D.receitas.includes(x) ? 'Recebido' : 'Pago';
    x.status = texto(x.status) === texto(quitado) ? 'Pendente' : quitado;
  }
  mexeuNosDados(x);
  desenhar();
  avisar(x.descricao ? `${x.descricao}: ${x.status.toLowerCase()}!` : x.status);
}

/**
 * O mesmo para devedores, onde "pago" não é um rótulo e sim a data em
 * que a pessoa pagou.
 */
function virarDevedor(id) {
  const v = D.devedores.find((d) => d.id === id);
  if (!v) return;
  if (texto(statusDevedor(v)) === 'somado') { pagouOAtrasado(v); return; }
  if (texto(statusDevedor(v)) === 'pago') v.pagouEm = '';
  else v.pagouEm = paraISO(hoje());
  mexeuNosDados(v);
  desenhar();
  avisar(`${v.nome}: ${statusDevedor(v).toLowerCase()}!`);
}

/**
 * O atrasado que já tinha ido para o mês seguinte foi pago, afinal.
 * Ele vira pago aqui e sai de dentro do valor do mês novo.
 */
function pagouOAtrasado(v, quando = paraISO(hoje())) {
  const nova = desfazerSoma(D, v);
  v.pagouEm = quando;
  mexeuNosDados(v);
  if (nova) mexeuNosDados(nova);
  desenhar();
  avisar(nova
    ? `${v.nome} pagou o atrasado: o mês seguinte voltou para ${real(nova.valor)}`
    : `${v.nome}: pago!`);
}

/** A linha "devendo desde…" dos devedores que juntam a dívida. */
function linhaDaDivida(v) {
  const mensal = Number(v.valorMensal) || 0;
  const partes = [];
  if (texto(statusDevedor(v)) === 'somado') {
    const nova = D.devedores.find((x) => x.id === v.somadoEm);
    partes.push(nova ? `Não pagou, foi somado em ${bonito(nova.pgtoPrevisto).slice(0,5)}` : 'Não pagou, foi para o mês seguinte');
  } else if (v.devendoDesde) {
    partes.push(`Devendo desde ${bonito(v.devendoDesde)}`);
    if (mensal && Number(v.valor) > mensal) {
      const meses = Math.round(Number(v.valor) / mensal * 10) / 10;
      partes.push(Number.isInteger(meses) ? `${meses} meses de ${real(mensal)}` : `normal ${real(mensal)}`);
    }
  } else if (mensal && Math.abs(mensal - Number(v.valor)) > 0.005) {
    partes.push(`Normal: ${real(mensal)}`);
  }
  return partes.length ? `<span class="item__obs">${partes.join(' · ')}</span>` : '';
}

/* ===================================================================
   Copiar os fixos do mês anterior

   Isto é da planilha: lá existiam três botões, um por aba, que
   traziam de uma vez as contas que se repetem todo mês. A conta de
   quem copiar mora em `dominio.js` e está coberta pelos testes — o
   redesenho da 4.0 levou junto quem chamava, e só a chamada voltou.
   =================================================================== */
const COPIAVEIS = {
  receitas:  { nome: 'as receitas fixas',  um: 'receita fixa',  copiar: copiarFixasReceitas },
  despesas:  { nome: 'as despesas fixas',  um: 'despesa fixa',  copiar: copiarFixasDespesas },
  devedores: { nome: 'os recorrentes',     um: 'recorrente',    copiar: copiarRecorrentesDevedores },
};

/**
 * Quantos fixos ainda FALTAM ser trazidos para o mês que se está vendo.
 *
 * Os três tipos juntos (receitas, despesas e devedores): antes era um
 * botão por tela, e era preciso lembrar de apertar nas três. Para um
 * mês mais à frente conta também os meses do meio, que vêm junto.
 */
function quantosFixosAntes() {
  return trazerFixosAte(structuredClone(D), estado.ano, estado.mes + 1);
}

function fichaDeCopiar() {
  // 7.5: os fixos vêm sozinhos, o botão saiu. Fica para quem estiver
  // com a sincronia ligada e ainda não sincronizou (aí não vêm sozinhos).
  if (podeTrazerSozinho) return '';
  if (!COPIAVEIS[estado.tela]) return '';
  const quantos = quantosFixosAntes();
  if (!quantos) return '';
  return `<button class="ficha" onclick="abrirCopiarFixos()">
    ${icone('copiar',15)} Trazer ${quantos} ${quantos === 1 ? 'fixo' : 'fixos'}</button>`;
}

function abrirCopiarFixos() {
  const quantos = quantosFixosAntes();
  const mes = MESES[estado.mes].toLowerCase();
  if (!quantos) { avisar('Os fixos já estão todos aqui'); return; }
  const temDevedor = recorrentesACopiar(D, estado.ano, estado.mes + 1).length > 0;
  mostrarFolha(`
    <div class="folha__titulo">Trazer os fixos</div>
    <p class="explica">
      Vou repetir aqui em ${mes} <b>${quantos} ${quantos === 1 ? 'conta que se repete' : 'contas que se repetem'}</b>
      todo mês (receitas, despesas e quem te deve), no mesmo dia do mês e como pendente.
    </p>
    ${temDevedor ? resumoDaVirada() : ''}
    <button class="principal" onclick="copiarFixosAgora()">Pode trazer</button>
    <div class="rodape-form"><button class="secundario" onclick="fecharFolha()">Agora não</button></div>`);
}

/** Quem vai vir com valor diferente do mês passado, e por quê. */
function resumoDaVirada() {
  const linhas = recorrentesACopiar(D, estado.ano, estado.mes + 1)
    .map((v) => ({ v, c: contaDaVirada(v) }))
    .filter(({ v, c }) => Math.abs(c.valor - (Number(v.valor) || 0)) > 0.005);
  if (!linhas.length) return '';
  return `<div class="conta">${linhas.map(({ v, c }) => linhaDaConta(
    `${escapar(v.nome)} <i>${c.somou ? `(${real(Number(v.valor))} atrasado + ${real(c.mensal)})` : '(pagou, volta ao normal)'}</i>`,
    c.valor, '')).join('')}</div>`;
}

function copiarFixosAgora() {
  const n = trazerFixosAte(D, estado.ano, estado.mes + 1);
  fecharFolha();
  if (!n) { avisar('Não achei nenhum fixo lá atrás'); return; }
  mexeuNosDados();
  desenhar();
  avisar(n === 1 ? 'Trouxe 1 fixo' : `Trouxe ${n} fixos`);
}

function telaDevedores() {
  const pagos = D.devedores
    .filter((v) => noMes(v.pgtoPrevisto) && texto(statusDevedor(v)) === 'pago')
    .reduce((s, v) => s + (+v.valor || 0), 0);
  return cabecalhoCelular('Devedores') + barraMesCelular() + buscaCelular() + `
    <div class="resumo">
      <div class="resumo__metade"><div class="rotulo">Já me pagaram</div>
        <div class="resumo__valor resumo__valor--menta dinheiro">${real(pagos)}</div></div>
      <div class="resumo__metade"><div class="rotulo">Ainda me devem</div>
        <div class="resumo__valor resumo__valor--ouro dinheiro">${real(devedoresPendentes())}</div></div>
    </div>
    <div id="lista">${linhasDeDevedores()}</div>`;
}

/** Só as linhas de devedores, pelo mesmo motivo do outro. */
function linhasDeDevedores() {
  const busca = texto(estado.busca);
  const itens = D.devedores
    .filter((v) => noMes(v.pgtoPrevisto))
    .filter((v) => combina(v, CAMPOS_BUSCA.devedores, busca))
    .sort((a, b) => (b.pgtoPrevisto || '').localeCompare(a.pgtoPrevisto || ''));
  const barra = `<div class="fichas">${fichaDeCopiar()}</div>` + blocoDevendoDeAntes(busca);
  if (!itens.length) {
    if (busca) return blocoDevendoDeAntes(busca) || `<div class="vazio">Nada com "${escapar(estado.busca)}" aqui.</div>`;
    return barra + `<div class="vazio">Ninguém te devendo em ${MESES[estado.mes].toLowerCase()}.<br>Melhor assim!</div>`;
  }
  // Aqui o dia é a previsão de pagamento, não a data do lançamento —
  // mas separar por dia ajuda igual, e deixa as duas telas com a
  // mesma cara.
  return barra + agruparPorDia(
    itens.map((v) => ({ ...v, data: v.pgtoPrevisto })), (v) => linhaDeDevedor(v));
}

/** Uma linha de devedor. `deMes` é a etiqueta de quem ficou de um mês antes. */
function linhaDeDevedor(v, deMes = '') {
  {
    const st = statusDevedor(v);
    const cls = st === 'Pago' ? 'selo--ok' : (st === 'Atrasado' ? 'selo--atrasado'
      : (st === 'Somado' || st === 'Perdoado' ? 'selo--estornado' : 'selo--pendente'));
    return `<div class="item${st === 'Somado' ? ' item--estornado' : ''}" onclick="abrirDevedor('${v.id}')" role="button" tabindex="0">
      <span class="item__linha1">
        <button class="selo selo--clicavel ${cls}"
          onclick="event.stopPropagation(); virarDevedor('${v.id}')"
          title="${st === 'Somado' ? 'Toca aqui se a pessoa pagou esse atrasado' : 'Toca aqui pra marcar como pago'}">${st}</button>
        <span class="item__valor dinheiro">${real(v.valor)}</span>
      </span>
      <span class="item__nome">${escapar(v.nome)||''}${deMes ? ` <span class="etiqueta-mes">de ${deMes}</span>` : ''}${foraDaConta(v) ? ' <span class="etiqueta-fora">fora do saldo</span>' : ''}</span>
      <span class="item__cat">${escapar(v.tipo)||''}</span>
      ${linhaDaDivida(v)}
      ${estado.mostrarObs && v.observacao
        ? `<span class="item__obs">${escapar(v.observacao)}</span>` : ''}
    </div>`;
  }
}

/* ===================================================================
   Conferir com o banco

   O app gera o mesmo tipo de arquivo que o banco: um extrato em CSV,
   linha por linha, para os dois ficarem lado a lado; e um relatório
   em texto, para ler. Quem decide o que entra é o exportar.js — aqui
   é só escolher o recorte e mandar salvar.
   =================================================================== */
const exportar = { modo: 'conta', de: '', ate: '' };

/** O mês que está na tela, do dia 1º ao último. */
function periodoDoMes(ano, mes) {
  const fim = new Date(ano, mes + 1, 0).getDate();
  const mm = String(mes + 1).padStart(2, '0');
  return { de: `${ano}-${mm}-01`, ate: `${ano}-${mm}-${String(fim).padStart(2, '0')}` };
}

function telaDeConferir() {
  if (!exportar.de) Object.assign(exportar, periodoDoMes(estado.ano, estado.mes));
  const movs = movimentos(D, exportar);
  const anterior = estado.mes === 0
    ? periodoDoMes(estado.ano - 1, 11) : periodoDoMes(estado.ano, estado.mes - 1);
  const deste = periodoDoMes(estado.ano, estado.mes);
  const ficha = (ativa, rotulo, acao) =>
    `<button class="ficha ${ativa ? 'ativa' : ''}" onclick="${acao}">${rotulo}</button>`;

  return `
    <div class="secao-form__nome">Conferir sozinho</div>
    <p class="explica" style="margin-top:6px">
      Anexa o CSV da fatura do Nubank e eu comparo com o app.
    </p>
    <button class="principal" onclick="escolherArquivoDoBanco()">Anexar fatura do banco</button>

    <div class="secao-form__nome" style="margin-top:28px">Ou gerar o arquivo do app</div>
    <p class="explica" style="margin-top:6px">
      Gera um arquivo igual ao que o banco te dá. Dá pra comparar você mesmo, ou
      mandar os dois pra uma IA: o relatório já vai com as instruções pra ela.
    </p>

    <div class="secao-form__nome">O que você vai conferir?</div>
    <div class="marcadores">${Object.entries(MODOS).map(([k, m]) => `
      <label class="marcador marcador--opcao">
        <input type="radio" name="exp-modo" ${exportar.modo === k ? 'checked' : ''}
               onchange="mudarExportar('modo', '${k}')">
        <span><b>${m.nome}</b><br><span class="explica--fraco" style="font-size:12.5px">${m.explica}</span></span>
      </label>`).join('')}
    </div>

    <div class="secao-form__nome">De quando?</div>
    <div class="fichas">
      ${ficha(exportar.de === deste.de && exportar.ate === deste.ate, 'Este mês',
        `mudarExportar('periodo', '${deste.de}|${deste.ate}')`)}
      ${ficha(exportar.de === anterior.de && exportar.ate === anterior.ate, 'Mês passado',
        `mudarExportar('periodo', '${anterior.de}|${anterior.ate}')`)}
    </div>
    <div class="meia">
      <div class="campo">
        <div class="campo__nome">De</div>
        <input type="date" value="${exportar.de}" onchange="mudarExportar('de', this.value)">
      </div>
      <div class="campo">
        <div class="campo__nome">Até</div>
        <input type="date" value="${exportar.ate}" onchange="mudarExportar('ate', this.value)">
      </div>
    </div>
    <p class="explica explica--fraco" style="margin-top:4px">
      Põe as mesmas datas do arquivo do banco. A fatura do Nubank, por
      exemplo, não vai do dia 1º ao 31: vai do fechamento ao fechamento.
    </p>

    <div class="recado">${movs.length
      ? `${movs.length} ${movs.length === 1 ? 'lançamento entra' : 'lançamentos entram'} nesse recorte.`
      : 'Nenhum lançamento nesse recorte.'}</div>

    <button class="principal" style="margin-top:14px" onclick="baixarExtrato()" ${movs.length ? '' : 'disabled'}>
      Baixar o extrato (CSV)
    </button>
    <button class="secundario" style="width:100%;margin-top:10px" onclick="baixarRelatorio()">
      Baixar o relatório
    </button>`;
}

function mudarExportar(campo, valor) {
  if (campo === 'periodo') { const [de, ate] = valor.split('|'); Object.assign(exportar, { de, ate }); }
  else exportar[campo] = valor;
  // Período ao contrário não faz sentido; em vez de reclamar, desvira.
  if (exportar.de && exportar.ate && exportar.de > exportar.ate) {
    [exportar.de, exportar.ate] = [exportar.ate, exportar.de];
  }
  desenhar();
}

async function baixarExtrato() {
  const csv = extratoCsv(movimentos(D, exportar));
  // O BOM no começo é o que faz o Excel e o LibreOffice abrirem os
  // acentos certos em vez de "CartÃ£o de CrÃ©dito".
  const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
  await salvarEAvisar(blob, nomeDoArquivo(exportar.modo, exportar.de, exportar.ate, 'csv'), 'Extrato');
}

async function baixarRelatorio() {
  const txt = relatorioTexto(D, exportar, new Date());
  const blob = new Blob([txt], { type: 'text/plain;charset=utf-8' });
  await salvarEAvisar(blob, nomeDoArquivo(exportar.modo, exportar.de, exportar.ate, 'txt'), 'Relatório');
}

async function salvarEAvisar(blob, nome, oque) {
  try {
    const foi = await salvarArquivo(blob, nome);
    if (!foi) { avisar('Você fechou sem salvar'); return; }
    avisar(noCelular() ? `${oque} pronto, escolhe onde guardar` : `${oque} salvo`);
  } catch (e) {
    avisar(`Não consegui salvar: ${e?.message || e}`);
  }
}

/* ===================================================================
   Planilha de mudanças

   O app exporta tudo com id, a pessoa manda para uma IA junto com o
   arquivo do banco, e a IA devolve um CSV dizendo o que lançar, editar
   ou apagar. Quem lê e confere é o planilha.js; aqui é a página que
   explica o caminho e a revisão, linha por linha, antes de aplicar.
   =================================================================== */
const planilha = { plano: null, arquivo: '' };
const NOME_DO_TIPO = { receitas: 'Receita', despesas: 'Despesa', devedores: 'Devedor' };
const dataInteira = (iso) => /^\d{4}-\d{2}-\d{2}$/.test(iso || '') ? iso.split('-').reverse().join('/') : (iso || '');

function telaDaPlanilha() {
  const passo = (n, titulo, texto, botoes) => `
    <div class="mud-passo">
      <span class="mud-passo__numero">${n}</span>
      <div class="mud-passo__corpo">
        <div class="mud-passo__titulo">${titulo}</div>
        <p class="explica explica--fraco" style="margin:4px 0 10px">${texto}</p>
        ${botoes}
      </div>
    </div>`;
  const caminho = `
    ${passo(1, 'Baixe os seus dados',
      'Um CSV com todas as receitas, despesas e devedores, cada um com o seu id.',
      `<button class="secundario mud-botao" onclick="baixarPlanilhaDeDados()">${icone('desce', 16)} Baixar meus dados</button>`)}
    ${passo(2, 'Mande pra IA',
      'Junto com o arquivo do banco e estas instruções. Elas dizem à IA o formato exato do CSV que ela tem que devolver.',
      `<div class="mud-botoes">
        <button class="secundario mud-botao" onclick="copiarInstrucoesDaPlanilha()">${icone('copiar', 16)} Copiar instruções</button>
        <button class="secundario mud-botao" onclick="baixarInstrucoesDaPlanilha()">${icone('desce', 16)} Baixar instruções</button>
      </div>`)}
    ${passo(3, 'Anexe o CSV que a IA devolver',
      'Eu mostro linha por linha o que entra, o que muda e o que sai. Nada muda antes de você conferir e tocar em Aplicar.',
      `<button class="principal mud-botao" onclick="anexarPlanilha()">${icone('sobe', 16)} Anexar CSV de mudanças</button>`)}`;

  const colunas = `
    <p class="explica" style="margin-top:0">A primeira linha do arquivo tem que ser exatamente:</p>
    <code class="mud-cabecalho">${COLUNAS_PLANILHA.join(',')}</code>
    <dl class="mud-colunas">${EXPLICACAO.map(([c, o]) => `<dt>${c}</dt><dd>${escapar(o)}</dd>`).join('')}</dl>
    <p class="explica explica--fraco">
      Para <b>editar</b>, só as colunas que mudam vêm preenchidas; coluna em branco não mexe, e
      <b>${VAZIO}</b> esvazia o campo. Para <b>apagar</b>, bastam acao, tipo e id.
      Editar e apagar acham o lançamento só pelo id: id errado, a linha é recusada.
    </p>`;

  return [
    painelDoAjuste('Trazer mudanças de um CSV', 'sobe', 'verde', caminho, 'Pra conferir com o banco usando uma IA'),
    painelDoAjuste('O que o CSV precisa ter', 'clipe', 'ouro', colunas),
    painelDoAjuste('Outras formas de conferir', 'check', 'menta', `
      <details class="mud-outras">
        <summary>Conferir a fatura do Nubank sozinho, ou baixar o extrato e o relatório</summary>
        ${telaDeConferir()}
      </details>`),
  ].join('');
}

async function baixarPlanilhaDeDados() {
  const blob = new Blob(['﻿' + exportarPlanilha(D)], { type: 'text/csv;charset=utf-8' });
  await salvarEAvisar(blob, `meus-gastos-dados-${paraISO(hoje())}.csv`, 'Arquivo');
}

async function baixarInstrucoesDaPlanilha() {
  const blob = new Blob([instrucoesDaPlanilha()], { type: 'text/plain;charset=utf-8' });
  await salvarEAvisar(blob, 'meus-gastos-instrucoes-para-ia.txt', 'Instruções');
}

async function copiarInstrucoesDaPlanilha() {
  try {
    await navigator.clipboard.writeText(instrucoesDaPlanilha());
    avisar('Instruções copiadas. É só colar na IA');
  } catch {
    await baixarInstrucoesDaPlanilha();
  }
}

function anexarPlanilha() {
  const campo = document.createElement('input');
  campo.type = 'file';
  // Mesmo motivo do backup: no celular o CSV costuma chegar sem tipo.
  campo.accept = noCelular() ? '' : '.csv,text/csv,text/plain';
  campo.onchange = async () => {
    const arquivo = campo.files?.[0];
    if (!arquivo) return;
    let lido;
    try { lido = lerPlanilha(await arquivo.text()); }
    catch { avisar('Esse arquivo eu não consegui ler'); return; }
    if (lido.erro) { mostrarErroDaPlanilha(lido.erro); return; }
    planilha.arquivo = arquivo.name;
    planilha.plano = planejarPlanilha(D, lido.linhas, { hojeIso: paraISO(hoje()), diaFechamento: diaDoFechamento() });
    if (!planilha.plano.itens.length) { avisar('Nenhuma linha desse arquivo tem ação (novo, editar ou apagar)'); return; }
    desenharPlanilha();
  };
  campo.click();
}

function mostrarErroDaPlanilha(texto) {
  mostrarFolha(`
    <div class="folha__titulo">Esse arquivo não serve</div>
    <p class="explica">${escapar(texto)}</p>
    <div class="rodape-form"><button class="secundario" onclick="fecharFolha()">Fechar</button></div>`);
}

/** Como mostrar o valor de um campo na revisão. */
function valorNaRevisao(campo, v) {
  if (v === '' || v === null || v === undefined) return '(vazio)';
  if (campo === 'valor') return real(v);
  if (['data', 'pgtoPrevisto', 'pagouEm'].includes(campo)) return v === '-' ? 'perdoado' : dataInteira(v);
  return escapar(v);
}

function linhaDaPlanilha(x, i) {
  const r = x.resumo;
  const pode = !x.erros.length;
  const detalhes = [
    ...x.mudancas.map((m) => `<span class="mud-campo">${NOME_DO_CAMPO[m.campo] || m.campo}:
      <s>${valorNaRevisao(m.campo, m.antes)}</s> → <b>${valorNaRevisao(m.campo, m.depois)}</b></span>`),
    ...x.erros.map((e) => `<span class="mud-erro">${escapar(e)}</span>`),
    ...x.avisos.map((a) => `<span class="mud-aviso">${escapar(a)}</span>`),
  ].join('');
  // Na lista de problemas a linha não está no grupo da ação: diz qual era.
  const acao = !pode && x.acao ? { novo: 'Lançar', editar: 'Editar', apagar: 'Apagar' }[x.acao] : '';
  const sub = [acao, NOME_DO_TIPO[x.tipo], r?.data ? dataInteira(r.data) : '', `linha ${x.linha}`].filter(Boolean).join(' · ');
  return `<label class="mud-linha ${pode ? '' : 'mud-linha--erro'} ${x.acao === 'apagar' ? 'mud-linha--apagar' : ''}">
    <input type="checkbox" ${x.incluir ? 'checked' : ''} ${pode ? '' : 'disabled'}
           onchange="marcarLinhaDaPlanilha(${i}, this.checked)">
    <span class="mud-linha__corpo">
      <span class="mud-linha__topo">
        <span class="mud-linha__nome">${r ? escapar(r.nome) || '(sem nome)' : x.id ? `id ${escapar(x.id)}` : `Linha ${x.linha}`}</span>
        ${r ? `<span class="mud-linha__valor">${real(r.valor)}</span>` : ''}
      </span>
      <span class="mud-linha__sub">${sub}</span>
      ${detalhes}
    </span>
  </label>`;
}

const marcadasDaPlanilha = () => planilha.plano.itens.filter((x) => x.incluir && !x.erros.length);

function textoDoBotaoDaPlanilha() {
  const n = marcadasDaPlanilha().length;
  return n ? `Aplicar ${n} ${n === 1 ? 'mudança' : 'mudanças'}` : 'Nada marcado';
}

function desenharPlanilha() {
  const { itens, ignoradas } = planilha.plano;
  const comIndice = itens.map((x, i) => ({ x, i }));
  const grupo = (titulo, lista, classe = '') => lista.length ? `
    <div class="conf-grupo">
      <div class="secao-form__nome ${classe}">${titulo} · ${lista.length}</div>
      ${lista.map(({ x, i }) => linhaDaPlanilha(x, i)).join('')}
    </div>` : '';
  const boas = (acao) => comIndice.filter(({ x }) => x.acao === acao && !x.erros.length);
  const ruins = comIndice.filter(({ x }) => x.erros.length);
  const validas = itens.length - ruins.length;

  mostrarFolha(`
    <div class="folha__titulo">Revisar mudanças</div>
    <p class="explica explica--fraco" style="margin-top:-4px">${escapar(planilha.arquivo)}</p>
    <div class="conf-placar">
      <span class="conf-placar__numero">${validas} de ${itens.length}</span>
      <span class="conf-placar__rotulo">linhas estão certas</span>
    </div>
    <div class="recado ${ruins.length ? 'recado--ruim' : 'recado--bom'}">${ruins.length
      ? `${ruins.length} ${ruins.length === 1 ? 'linha tem problema e não vai entrar' : 'linhas têm problema e não vão entrar'}. O resto você confere abaixo.`
      : 'Todas as linhas estão no formato certo. Confira e desmarque o que não quiser.'}</div>
    ${ignoradas ? `<p class="explica explica--fraco">${ignoradas} ${ignoradas === 1 ? 'linha veio' : 'linhas vieram'} sem ação e ${ignoradas === 1 ? 'foi ignorada' : 'foram ignoradas'}.</p>` : ''}
    ${grupo('Com problema', ruins, 'mud-titulo--erro')}
    ${grupo('Lançar', boas('novo'))}
    ${grupo('Editar', boas('editar'))}
    ${grupo('Apagar', boas('apagar'), 'mud-titulo--erro')}
    <button class="principal conf-botao" id="planilha-aplicar" onclick="aplicarPlanilhaMarcada()"
            ${marcadasDaPlanilha().length ? '' : 'disabled'}>${textoDoBotaoDaPlanilha()}</button>
    <div class="rodape-form">
      <button class="secundario" onclick="fecharFolha()">Deixa pra lá</button>
    </div>`);
}

function marcarLinhaDaPlanilha(i, ligado) {
  const x = planilha.plano?.itens[i];
  if (!x) return;
  x.incluir = ligado;
  const b = document.getElementById('planilha-aplicar');
  if (b) { b.textContent = textoDoBotaoDaPlanilha(); b.disabled = !marcadasDaPlanilha().length; }
}

function aplicarPlanilhaMarcada() {
  const marcadas = marcadasDaPlanilha();
  if (!marcadas.length) return;
  const apagar = marcadas.filter((x) => x.acao === 'apagar').length;
  const editar = marcadas.filter((x) => x.acao === 'editar').length;
  // Só lançar é fácil de desfazer (apaga um por um). Mexer ou apagar o
  // que já existe merece a pergunta e a chance de guardar um backup.
  if (!apagar && !editar) { fazerPlanilha(); return; }
  const partes = [
    editar ? `mudar ${editar} ${editar === 1 ? 'lançamento' : 'lançamentos'}` : '',
    apagar ? `apagar ${apagar}` : '',
  ].filter(Boolean).join(' e ');
  mostrarFolha(`
    <div class="folha__titulo">Antes de aplicar</div>
    <p class="explica">Vou ${partes}. Depois de aplicado, só dá para desfazer à mão ou com um backup.</p>
    <p class="explica explica--fraco">Quer guardar um backup antes? Se algo sair errado, ele traz tudo de volta.</p>
    <button class="principal" onclick="aplicarPlanilhaComBackup()">Guardar backup e aplicar</button>
    <button class="secundario" style="width:100%;margin-top:10px" onclick="fazerPlanilha()">Aplicar sem backup</button>
    <div class="rodape-form"><button class="secundario" onclick="desenharPlanilha()">Voltar</button></div>`);
}

async function aplicarPlanilhaComBackup() {
  if (await baixarBackup()) fazerPlanilha();
}

function fazerPlanilha() {
  const r = aplicarPlanilha(D, planilha.plano.itens);
  planilha.plano = null;
  fecharFolha();
  mexeuNosDados(...r.tocados);
  desenhar();
  const feito = [
    r.novo ? `${r.novo} ${r.novo === 1 ? 'lançado' : 'lançados'}` : '',
    r.editar ? `${r.editar} ${r.editar === 1 ? 'editado' : 'editados'}` : '',
    r.apagar ? `${r.apagar} ${r.apagar === 1 ? 'apagado' : 'apagados'}` : '',
  ].filter(Boolean).join(', ');
  avisar(`Pronto: ${feito}`);
}

/* ===================================================================
   Conferir sozinho: anexar a fatura do banco

   O outro caminho, ao contrário: o banco manda o arquivo, e o app
   compara. Quem casa as linhas é o importar.js; aqui é a revisão.
   Nada muda sem um toque — cada grupo tem o seu botão — e depois de
   cada toque a conferência é refeita, para a contagem andar junto.
   =================================================================== */
const conferencia = { linhas: null, r: null, voltar: null };

function escolherArquivoDoBanco() {
  const campo = document.createElement('input');
  campo.type = 'file';
  // Mesmo motivo do backup: no celular o CSV costuma chegar sem tipo.
  campo.accept = noCelular() ? '' : '.csv,text/csv';
  campo.onchange = async () => {
    const arquivo = campo.files?.[0];
    if (!arquivo) return;
    let lido;
    try { lido = lerArquivoDoBanco(await arquivo.text()); }
    catch { avisar('Esse arquivo eu não consegui ler'); return; }
    if (lido.tipo === 'conta') { avisar('Esse é o extrato da conta. Por enquanto eu confiro só a fatura'); return; }
    if (lido.tipo !== 'fatura') { avisar('Não reconheci esse arquivo. Use o CSV da fatura do Nubank'); return; }
    if (!lido.linhas.some((l) => l.valor > 0)) { avisar('Essa fatura não tem nenhuma compra'); return; }
    conferencia.linhas = lido.linhas;
    desenharConferencia();
  };
  campo.click();
}

function refazerConferencia() {
  conferencia.r = conferirFatura(D, conferencia.linhas, {
    diaFechamento: diaDoFechamento(),
    nomesDoBanco: D.config.nomesDoBanco || {},
  });
  return conferencia.r;
}

const linhaDoBanco = (data, nome, valor, extra = '') => `
  <div class="conf-linha">
    <span class="conf-linha__data">${dataCurta(data)}</span>
    <span class="conf-linha__nome">${escapar(nome)}${extra}</span>
    <span class="conf-linha__valor">${real(valor)}</span>
  </div>`;

function desenharConferencia() {
  const r = refazerConferencia();
  const mes = MESES[r.mes.mes - 1].toLowerCase();
  const somar = (lista) => lista.reduce((t, x) => t + Number(x.valor), 0);
  const totaisBatem = Math.round(r.totalBanco * 100) === Math.round(r.totalApp * 100);
  const nadaAFazer = !r.aguardando.length && !r.faltam.length && !r.diferencas.length && !r.perguntas.length;
  const grupo = (titulo, corpo) => `<div class="conf-grupo"><div class="secao-form__nome">${titulo}</div>${corpo}</div>`;

  const aguardando = r.aguardando.length ? grupo(`Já veio no banco · ${r.aguardando.length}`, `
    <p class="explica explica--fraco">Estão como Aguardando no app.</p>
    ${r.aguardando.map((x) => linhaDoBanco(x.data, x.descricao, x.valor)).join('')}
    <button class="secundario conf-botao" onclick="marcarVindosComoPendente()">Marcar como Pendente</button>`) : '';

  const faltam = r.faltam.length ? grupo(`Falta lançar · ${r.faltam.length} · ${real(somar(r.faltam))}`, `
    ${r.faltam.map((f) => linhaDoBanco(f.banco.data, f.banco.titulo, f.valor,
      `<span class="conf-linha__palpite">vira “${escapar(f.nome)}”${f.categoria ? ` · ${escapar(f.categoria)}` : ''}</span>`)).join('')}
    <button class="principal conf-botao" onclick="lancarOsQueFaltam()">Lançar estes</button>`) : '';

  const diferencas = r.diferencas.length ? grupo(`Diferenças · ${r.diferencas.length}`, `
    ${r.diferencas.map((x, i) => `
      <div class="conf-dif">
        <div class="conf-dif__texto"><b>${escapar(x.item.descricao)}</b><br>
          <span class="explica--fraco">${x.tipo === 'valor'
            ? `No app ${real(x.item.valor)}, no banco ${real(x.para)}`
            : `No app está em ${dataCurta(x.item.data)}, mas é desta fatura`}</span>
        </div>
        <button class="secundario" onclick="corrigirDiferenca(${i})">Corrigir</button>
      </div>`).join('')}
    ${r.diferencas.length > 1 ? `<button class="secundario conf-botao" onclick="corrigirDiferenca('todas')">Corrigir todas</button>` : ''}`) : '';

  const perguntas = r.perguntas.length ? grupo(`Pra você olhar · ${r.perguntas.length}`, r.perguntas.map((p) => p.tipo === 'sobra' ? `
      <div class="conf-dif">
        <div class="conf-dif__texto"><b>${escapar(p.item.descricao)}</b> · ${dataCurta(p.item.data)} · ${real(p.item.valor)}<br>
          <span class="explica--fraco">Está no app, mas não veio na fatura</span>
        </div>
        <button class="secundario" onclick="abrirDaConferencia('${p.item.id}')">Abrir</button>
      </div>` : `
      <div class="conf-dif">
        <div class="conf-dif__texto"><b>${escapar(p.banco.titulo)}</b> · ${dataCurta(p.banco.data)} · ${real(-p.banco.valor)}<br>
          <span class="explica--fraco">O banco devolveu. Se foi estorno, abra o gasto e toque em “Foi estornado”</span>
        </div>
      </div>`).join('')) : '';

  const fechamento = r.fechamento ? grupo('Fechamento', `
    <p class="explica" style="margin-top:4px">
      Esta fatura começou dia ${dataCurta(r.fechamento.abriu)}. No app, a fatura vira
      ${diaDoFechamento() ? `no dia ${diaDoFechamento()}` : 'sem dia marcado'}.
    </p>
    <button class="secundario conf-botao" onclick="mudarFechamentoDaConferencia(${r.fechamento.dia})">Usar dia ${r.fechamento.dia}</button>`) : '';

  const explicados = r.explicados.length ? `
    <details class="conf-explicados">
      <summary>Explicado · ${r.explicados.length}</summary>
      ${r.explicados.map((e) => `<p class="explica explica--fraco">${escapar(e.texto)}${
        e.itens?.length && !e.banco ? `: ${e.itens.map((x) => escapar(x.descricao.trim())).join(', ')}` : ''}</p>`).join('')}
    </details>` : '';

  mostrarFolha(`
    <div class="folha__titulo">Fatura de ${mes}</div>
    <div class="conf-placar">
      <span class="conf-placar__numero">${r.batem} de ${r.quantas}</span>
      <span class="conf-placar__rotulo">batem</span>
    </div>
    <div class="recado ${totaisBatem ? 'recado--bom' : ''}">${totaisBatem
      ? `Os totais batem: ${real(r.totalBanco)}`
      : `No banco ${real(r.totalBanco)} · no app ${real(r.totalApp)}`}</div>
    ${nadaAFazer ? `<p class="explica">Tudo certo com essa fatura.</p>` : ''}
    ${aguardando}${faltam}${diferencas}${perguntas}${fechamento}${explicados}
    <div class="rodape-form">
      <button class="secundario" onclick="fecharFolha()">Fechar</button>
    </div>`);
}

/**
 * Título do banco → nome e categoria, a partir do que já casou. Roda a
 * cada toque na revisão: é aí que a pessoa disse que concorda.
 */
function aprenderDaConferencia(extras = []) {
  const r = conferencia.r;
  D.config.nomesDoBanco = D.config.nomesDoBanco || {};
  const pares = (r?.pares || []).map((p) => ({ titulo: p.banco.titulo, nome: p.item.descricao, categoria: p.item.categoria }));
  const mudou = aprenderNomes(D.config.nomesDoBanco, [...pares, ...extras]);
  if (mudou) D.config.atualizadoEm = agora();
  return mudou > 0;
}

function depoisDeConferir(recado, ...tocados) {
  aprenderDaConferencia();
  mexeuNosDados(...tocados);
  desenhar();
  desenharConferencia();
  avisar(recado);
}

function marcarVindosComoPendente() {
  const itens = conferencia.r.aguardando;
  for (const x of itens) x.status = 'Pendente';
  depoisDeConferir(itens.length === 1 ? 'Virou Pendente' : `${itens.length} viraram Pendente`, ...itens);
}

function corrigirDiferenca(qual) {
  const r = conferencia.r;
  const lista = qual === 'todas' ? r.diferencas : [r.diferencas[qual]];
  for (const x of lista) {
    if (x.tipo === 'valor') x.item.valor = x.para;
    else {
      if (x.para !== x.banco.data) x.item.observacao = notaDaCompra(x.item.observacao, x.banco.data);
      // Um fixo que muda de mês avisa a série, para o mês velho não voltar.
      const tipo = D.receitas.includes(x.item) ? 'receitas' : 'despesas';
      mexeuNosDados(...salvarNaSerie(D, tipo, x.item, { data: x.para }, { modo: 'so' }).mexidos);
    }
  }
  depoisDeConferir(lista.length === 1 ? 'Corrigi' : `Corrigi ${lista.length}`, ...lista.map((x) => x.item));
}

function mudarFechamentoDaConferencia(dia) {
  D.config.diaFechamento = dia;
  D.config.atualizadoEm = agora();
  depoisDeConferir(`Fatura vira no dia ${dia}`);
}

function abrirDaConferencia(id) {
  aprenderDaConferencia();
  abrir(id);
  conferencia.voltar = id;
}

/**
 * Quem abriu um lançamento pela revisão volta para ela depois de
 * salvar, apagar ou estornar. Fechar sem fazer nada não volta: a
 * pessoa desistiu, e a folha some como sempre.
 */
function voltaPraConferencia(id) {
  const volta = conferencia.voltar && conferencia.voltar === id;
  conferencia.voltar = null;
  return volta;
}

/** Os que faltam vão para a planilha do "lançar vários", já preenchidos. */
function lancarOsQueFaltam() {
  const r = conferencia.r;
  aprenderDaConferencia();
  estado.ano = r.mes.ano;
  estado.mes = r.mes.mes - 1;
  varios.tipo = 'despesas';
  varios.mostrarErros = false;
  varios.linhas = [...lerRascunho(), ...r.faltam.map((f) => ({
    data: dataCurta(f.data), nome: f.nome, valor: f.valor.toFixed(2).replace('.', ','),
    forma: f.forma, categoria: f.categoria, obs: f.obs,
    formaManual: true, categoriaManual: Boolean(f.categoria),
    // O banco já disse de que fatura é: a regra do fechamento não mexe.
    daFatura: true, titulo: f.banco.titulo,
  }))];
  garantirLinhaVazia();
  desenharVarios({ linha: 0, coluna: 'nome' });
  conferencia.voltar = 'varios';
}

/**
 * Mudar a meta de investimento.
 *
 * O número existia desde o porte da planilha e aparecia na barra de
 * progresso, mas não havia por onde mexer nele: só restaurando um
 * backup. Quem quisesse guardar mais num mês não tinha o que fazer.
 */
function abrirMeta() {
  const meta = D.config.metaInvestimento || 0;
  const prazo = /^\d{4}-\d{2}$/.test(D.config.metaPrazo || '') ? D.config.metaPrazo : '';
  const opcoes = [['', 'Sem prazo'], [6, '6 meses'], [12, '1 ano'], [24, '2 anos'], ['outra', 'Outra data']];
  mostrarFolha(`
    <div class="meta-tela">
      <div class="meta-tela__anel" id="meta-anel" aria-hidden="true"></div>
      <div class="folha__titulo meta-tela__titulo">Sua meta</div>
      <p class="meta-tela__sub">Um alvo pro seu cofrinho. Não mexe nas suas contas.</p>

      <div class="valorao">
        <span class="valorao__moeda">R$</span>
        <input class="valorao__numero dinheiro" id="meta-valor" inputmode="numeric" placeholder="0,00"
               value="${meta ? meta.toFixed(2).replace('.', ',') : ''}" autocomplete="off" aria-label="Quanto você quer guardar">
        <div class="valorao__dica">Você já tem <b class="dinheiro">${real(Math.max(0, totalInvestido()))}</b> guardados. Deixe vazio pra tirar a meta.</div>
      </div>

      <div class="meta-tela__pergunta">Até quando?</div>
      <div class="meta-prazos" role="group" aria-label="Prazo da meta">
        ${opcoes.map(([v, nome]) => `<button type="button" class="meta-prazo" data-meses="${v}" onclick="escolherPrazoDaMeta(this)">${nome}</button>`).join('')}
      </div>
      <input id="meta-prazo" class="meta-tela__data" type="month" min="${paraISO(hoje()).slice(0, 7)}" value="${prazo}" hidden aria-label="Mês do prazo">

      <div class="meta-conta" id="meta-previa" aria-live="polite"></div>
    </div>
    <button class="principal" onclick="salvarMeta()">Pronto</button>
    <div class="rodape-form">
      <button class="secundario" onclick="fecharFolha()">Deixa pra lá</button>
    </div>`);
  ligarMascaras($('folha'));
  // Marca o botão do prazo que já estava salvo (ou "Outra data", se não for redondo).
  const ym = (n) => { const h = hoje(); const d = new Date(h.getFullYear(), h.getMonth() + n - 1, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
  const botoes = [...document.querySelectorAll('.meta-prazo')];
  const certo = !prazo ? botoes[0] : botoes.find((b) => /^\d+$/.test(b.dataset.meses) && ym(Number(b.dataset.meses)) === prazo) || botoes.at(-1);
  marcarPrazoDaMeta(certo);
  for (const id of ['meta-valor', 'meta-prazo']) {
    $(id)?.addEventListener('input', previaDaMeta);
    $(id)?.addEventListener('change', previaDaMeta);
  }
  previaDaMeta();
}

function marcarPrazoDaMeta(botao) {
  document.querySelectorAll('.meta-prazo').forEach((b) => b.classList.toggle('ativa', b === botao));
  $('meta-prazo').hidden = botao.dataset.meses !== 'outra';
}

/** Os botões de prazo: "6 meses" conta este mês como o primeiro. */
function escolherPrazoDaMeta(botao) {
  marcarPrazoDaMeta(botao);
  const v = botao.dataset.meses, campo = $('meta-prazo');
  if (v === '') campo.value = '';
  else if (v === 'outra') { if (!campo.value) { const h = hoje(); const d = new Date(h.getFullYear(), h.getMonth() + 11, 1); campo.value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; } setTimeout(() => campo.focus(), 50); }
  else { const h = hoje(); const d = new Date(h.getFullYear(), h.getMonth() + Number(v) - 1, 1); campo.value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; }
  previaDaMeta();
}

/** O anel lá de cima: quanto da meta digitada você já tem. */
function anelDaMeta(meta) {
  const tem = Math.max(0, totalInvestido());
  const pct = meta > 0 ? Math.min(100, tem / meta * 100) : 0;
  const volta = 2 * Math.PI * 34;
  return `<svg viewBox="0 0 84 84" width="84" height="84">
      <circle cx="42" cy="42" r="34" fill="none" stroke="var(--ouro-fundo)" stroke-width="8"/>
      <circle cx="42" cy="42" r="34" fill="none" stroke="var(--ouro)" stroke-width="8" stroke-linecap="round"
              stroke-dasharray="${(volta * pct / 100).toFixed(1)} ${volta.toFixed(1)}" transform="rotate(-90 42 42)"/>
    </svg>
    <span class="meta-tela__miolo">${meta > 0 ? `<b>${Math.floor(pct)}%</b>` : icone('porco', 28)}</span>`;
}

/**
 * Enquanto escolhe, mostra quanto vai precisar por mês e compara com
 * o que sobra nesse mês, para o prazo não virar fantasia.
 */
function previaDaMeta() {
  const alvo = $('meta-previa');
  if (!alvo) return;
  const meta = pegarValor('meta-valor');
  if ($('meta-anel')) $('meta-anel').innerHTML = anelDaMeta(meta);
  const prazo = String($('meta-prazo')?.value || '');
  const cartao = (classe, icon, grande, texto) => {
    alvo.className = `meta-conta meta-conta--${classe}`;
    alvo.innerHTML = `<span class="meta-conta__icone">${icone(icon, 20)}</span>
      <div class="meta-conta__corpo">${grande ? `<div class="meta-conta__grande">${grande}</div>` : ''}<div class="meta-conta__texto">${texto}</div></div>`;
  };
  if (!meta) return cartao('neutra', 'porco', '', 'Sem meta, o anel do Investir fica vazio.');
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(prazo)) return cartao('neutra', 'calendario', '', 'Sem prazo, eu sugiro guardar 40% do que sobrar.');
  const h = hoje();
  const agoraYM = `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, '0')}`;
  const falta = meta - guardadoAte(D, `${agoraYM}-01`);
  if (falta <= 0) return cartao('boa', 'check', '', 'Você já tem isso guardado!');
  const [a1, m1] = agoraYM.split('-').map(Number), [a2, m2] = prazo.split('-').map(Number);
  const meses = (a2 - a1) * 12 + (m2 - m1) + 1;
  if (meses < 1) return cartao('aperto', 'alerta', '', 'Essa data já passou. Escolha outra.');
  const porMes = Math.ceil(falta / meses);
  // A sobra do mês de hoje, sem devedores e sem a folga.
  const guardaEstado = { ano: estado.ano, mes: estado.mes };
  estado.ano = h.getFullYear(); estado.mes = h.getMonth();
  const pl = planoAgora();
  estado.ano = guardaEstado.ano; estado.mes = guardaEstado.mes;
  const cabe = pl ? pl.dividir : 0;
  const quando = `${meses === 1 ? 'Só esse mês' : `Por ${meses} meses`}, até ${nomeDoPrazo(prazo)}.`;
  if (porMes > cabe)
    return cartao('aperto', 'alerta', `<span class="dinheiro">${real(porMes)}</span> por mês`,
      `${quando} É mais do que sobra esse mês (<b class="dinheiro">${real(cabe)}</b>). Que tal mais tempo?`);
  return cartao('boa', 'calendario', `<span class="dinheiro">${real(porMes)}</span> por mês`,
    `${quando} Cabe no que sobra esse mês (<b class="dinheiro">${real(cabe)}</b>).`);
}

function salvarMeta() {
  const valor = pegarValor('meta-valor');
  const prazoDigitado = String($('meta-prazo')?.value || '').trim();
  const prazo = valor && /^\d{4}-(0[1-9]|1[0-2])$/.test(prazoDigitado) ? prazoDigitado : '';
  D.config.metaInvestimento = valor;
  D.config.metaPrazo = prazo;
  // A configuração viaja na sincronia pelo seu próprio carimbo: sem
  // renovar, a meta nova perderia para a antiga no outro aparelho.
  D.config.atualizadoEm = agora();
  fecharFolha();
  mexeuNosDados();
  desenhar();
  avisar(valor ? `Meta: ${real(valor)}${prazo ? ` até ${nomeDoPrazo(prazo)}` : ''}` : 'Tirei a meta');
}

function telaInvestir() {
  const meta = D.config.metaInvestimento || 0;
  const total = totalInvestido();
  const fatia = meta ? Math.min(100, total/meta*100) : 0;
  // O total é de sempre, não do mês: a meta é guardar X, ao todo.
  const itens = listaInvestimento();
  const somaDe = (cat) => itens.filter((i) => i.categoria === cat).reduce((s, i) => s + Math.abs(i.valor), 0);
  const aportes = somaDe('Aporte'), retiradas = somaDe('Retirada');
  const rendeu = itens.filter((i) => !['Aporte', 'Retirada'].includes(i.categoria)).reduce((s, i) => s + i.valor, 0);
  // O anel: circunferência de um círculo de raio 52.
  const volta = 2 * Math.PI * 52;
  const porcento = fatia.toLocaleString('pt-BR', { maximumFractionDigits: 1 });

  return cabecalhoCelular('Investir') + `
    <div class="inv-heroi">
      <button class="inv-anel" onclick="abrirMeta()" title="${meta ? 'Mudar a meta' : 'Escolher uma meta'}">
        <svg viewBox="0 0 120 120" width="132" height="132">
          <circle cx="60" cy="60" r="52" class="inv-anel__trilho"/>
          <circle cx="60" cy="60" r="52" class="inv-anel__cheio"
            style="--volta:${volta};--falta:${volta * (1 - fatia / 100)}"/>
        </svg>
        <span class="inv-anel__meio">
          <span class="inv-anel__pct">${meta ? porcento + '%' : '—'}</span>
          <span class="inv-anel__sub">${meta ? (fatia >= 100 ? 'meta batida!' : 'da meta') : 'sem meta'}</span>
        </span>
      </button>
      <div class="inv-heroi__texto">
        <span class="rotulo">Você já guardou</span>
        <span class="cartao__valor dinheiro">${real(total)}</span>
        <span class="inv-heroi__meta">${meta
          ? (fatia >= 100 ? `A meta era ${real(meta)}. Você passou!` : `Faltam <b class="dinheiro">${real(Math.max(0, meta - total))}</b> para ${real(meta)}`)
          : 'Escolha quanto quer juntar e eu acompanho com você.'}</span>
        <button class="ficha inv-heroi__botao" onclick="abrirMeta()">${icone('porco', 15)} ${meta ? 'Mudar a meta' : 'Escolher uma meta'}</button>
      </div>
    </div>

    <div class="inv-numeros">
      <div class="inv-numero"><span class="rotulo">Guardei</span><span class="inv-numero__valor dinheiro" style="color:var(--verde)">${real(aportes)}</span></div>
      <div class="inv-numero"><span class="rotulo">Tirei</span><span class="inv-numero__valor dinheiro" style="color:var(--ouro)">${real(retiradas)}</span></div>
      <div class="inv-numero"><span class="rotulo">Rendeu</span><span class="inv-numero__valor dinheiro" style="color:var(--menta-frente)">${real(rendeu)}</span></div>
    </div>

    <div class="inv-acoes">
      <button class="inv-acao" onclick="operacaoInvestir('aporte')">
        <span class="pastilha pastilha--verde">${icone('desce', 18)}</span><span>Guardar</span></button>
      <button class="inv-acao" onclick="operacaoInvestir('retirada')">
        <span class="pastilha pastilha--ouro">${icone('sobe', 18)}</span><span>Retirar</span></button>
      <button class="inv-acao" onclick="operacaoInvestir('rendimento')">
        <span class="pastilha pastilha--menta">${icone('subindo', 18)}</span><span>Rendeu</span></button>
    </div>

    ${blocoPraRepor()}

    <div class="titulo-secao">Histórico</div>
    ${!itens.length ? `<div class="vazio">Você ainda não guardou nada.<br>Que tal começar hoje?</div>` : (() => {
      // Agrupado por mês, que é como a gente pensa em guardar dinheiro.
      let html = '', mesAtual = '';
      for (const i of itens) {
        const chave = (i.data || '').slice(0, 7);
        if (chave !== mesAtual) {
          mesAtual = chave;
          const [a, m] = chave.split('-').map(Number);
          html += `<div class="dia-titulo">${m ? `${MESES[m - 1]} de ${a}` : 'Sem data'}</div>`;
        }
        const tipo = i.categoria === 'Aporte' ? ['verde', 'desce'] : i.categoria === 'Retirada' ? ['ouro', 'sobe'] : ['menta', 'subindo'];
        html += `<div class="item inv-item" onclick="abrirInvestimento('${i.id}')" role="button" tabindex="0">
          <span class="pastilha pastilha--${tipo[0]}">${icone(tipo[1], 17)}</span>
          <span class="inv-item__meio">
            <span class="item__nome">${escapar(i.descricao) || i.categoria}</span>
            <span class="item__cat">${i.categoria} · ${bonito(i.data).slice(0, 5)}</span>
          </span>
          <span class="item__valor dinheiro" ${i.valor < 0 ? 'style="color:var(--ouro)"' : ''}>${i.valor < 0 ? '−' : '+'}${real(Math.abs(i.valor))}</span>
        </div>`;
      }
      return html;
    })()}`;
}

/* ===================================================================
   Ajustes em seções.

   Era uma página só, rolando sem fim. Agora a primeira tela é uma
   lista de assuntos, e cada um abre a sua. Cada linha já mostra como
   está a coisa, para não obrigar a entrar só pra conferir.
   =================================================================== */
// Eram onze seções na primeira tela, e achar qualquer coisa virava
// caça ao tesouro. Agora são quatro: o que é seu e do dia a dia (Geral),
// a cara do app, o que acontece com os dados, e a versão.
const SECOES_AJUSTES = {
  // A chave continua "geral" para não quebrar quem volta pelo histórico;
  // sobrou só o cartão nela, então é o que ela mostra.
  geral:     { nome: 'Cartão de crédito', icone: 'cartao',   cor: 'ouro' },
  aparencia: { nome: 'Aparência',       icone: 'sol',        cor: 'ouro' },
  dados:     { nome: 'Seus dados',      icone: 'cartao',     cor: 'verde' },
  sobre:     { nome: 'Sobre o app',     icone: 'ajuda',      cor: 'menta' },
};

const SUB_DADOS = {
  'dados/banco':    { nome: 'Sincronizar aparelhos', icone: 'atualizar', cor: 'menta' },
  'dados/backup':   { nome: 'Backup',                icone: 'clipe',     cor: 'ouro' },
  'dados/conferir': { nome: 'Conferir com o banco',  icone: 'check',     cor: 'verde' },
  'dados/apagar':   { nome: 'Apagar tudo',           icone: 'fogo',      cor: 'vermelha' },
};

function resumoDaSecao(chave) {
  const c = conexaoGuardada();
  return {
    geral: diaDoFechamento() ? `A fatura fecha dia ${diaDoFechamento()}` : 'O dia em que a fatura fecha',
    aparencia: `${TEMAS[temaEscolhido()].nome} · ${CORES[visual.cor].nome.toLowerCase()} · ${FUNDOS[visual.fundo].nome.toLowerCase()}`,
    dados: contaLogada() ? 'Na sua conta, sempre sincronizado · backup'
      : c && c.ligado ? 'Sincronizando · backup · conferir' : 'Só neste aparelho · backup · conferir',
    sobre: `Versão ${VERSAO}`,
    'dados/banco': contaLogada() ? 'Sempre ligada, pela sua conta' : c && c.ligado ? 'Ligado' : 'Só neste aparelho',
    'dados/backup': 'Guardar ou trazer de volta',
    'dados/conferir': 'Comparar com a IA e trazer mudanças em CSV',
    'dados/apagar': 'Some com tudo e recomeça',
  }[chave];
}

function listaDeDados() {
  // Com conta, a sincronia é automática e não tem o que escolher:
  // "Sincronizar aparelhos" só aparece para quem usa o app sem conta.
  const itens = Object.entries(SUB_DADOS).filter(([chave]) => !(chave === 'dados/banco' && contaLogada()));
  return `<div class="pilha">
    ${itens.map(([chave, f]) => `
      <button class="cartao" onclick="irNoAjuste('${chave}')">
        <span class="pastilha pastilha--${f.cor}">${icone(f.icone)}</span>
        <span class="cartao__meio">
          <div class="chave__nome">${f.nome}</div>
          <div class="chave__sub">${escapar(resumoDaSecao(chave))}</div>
        </span>
        <span class="cartao__acao">${icone('seta',15)}</span>
      </button>`).join('')}
  </div>`;
}

function irNoAjuste(secao) {
  estado.ajuste = secao;
  history.pushState({ dentro: true }, '');
  desenhar();
  window.scrollTo({ top: 0 });
}

/**
 * Procurar atualização na hora, a pedido.
 *
 * A conferência automática já acontece toda vez que o app abre, mas
 * quem acabou de saber que saiu versão nova não quer fechar e abrir.
 */
async function procurarAtualizacaoAgora() {
  const recado = $('recadoDaVersao');
  if (recado) recado.textContent = 'Olhando...';
  const { procurarAgora } = await import('./atualizacao.js');
  const r = await procurarAgora();
  const frases = {
    baixando: 'Achei versão nova! Estou baixando.',
    tem: 'Saiu versão nova. Dá uma olhada aqui embaixo.',
    pronta: 'Já tenho a versão nova aqui, esperando.',
    emdia: 'Você já está na mais nova.',
    semrede: 'Não consegui perguntar agora. Sem internet?',
  };
  avisar(frases[r] || frases.emdia);
  if (recado) recado.textContent = frases[r] || 'Eu confiro sozinho toda vez que abro';
  // 'tem' e 'pronta' fazem nascer o botão de baixar, que só existe
  // quando há o que baixar.
  if (r === 'tem' || r === 'pronta') desenhar();
}

/**
 * Baixar e instalar no Android, a pedido.
 *
 * Isto não acontece mais sozinho. O app conferia a versão, baixava o
 * APK calado e abria o instalador na abertura seguinte — e não
 * funcionava, porque o Android ainda pede que a pessoa libere
 * "instalar apps desconhecidos" na mão. Agora o app só avisa, e quem
 * decide é quem toca aqui.
 */
async function baixarVersaoNova() {
  avisar('Baixando…');
  const { baixarEInstalar } = await import('./atualizacao.js');
  const r = await baixarEInstalar();
  avisar(r.recado);
}

function telaAjustes() {
  if (estado.ajuste) return secaoDeAjuste(estado.ajuste);
  const escuro = temaEmUso() === 'escuro';
  return cabecalhoCelular('Ajustes') + `
    <div class="aj-perfil">
      <span class="aj-perfil__inicial">${seuNome() === 'você' ? '$' : escapar((seuNome()[0] || '$').toUpperCase())}</span>
      <span class="aj-perfil__meio">
        <span class="aj-perfil__nome">Olá, ${escapar(seuNome())}</span>
        <span class="aj-perfil__sub">Meus Gastos ${VERSAO} · ${contaLogada() ? escapar(contaLogada().email)
          : estaLigada() ? 'sincronizando com o seu banco' : 'dados só neste aparelho'}</span>
      </span>
    </div>

    ${podeInstalar() || ehIphoneNoNavegador() ? `
    <button class="cartao aj-instalar" onclick="instalarPeloAjuste()">
      <span class="pastilha pastilha--menta">${icone('desce')}</span>
      <span class="cartao__meio">
        <div class="chave__nome">Instalar como app</div>
        <div class="chave__sub">${podeInstalar()
          ? 'Abre direto, em tela cheia, com ícone próprio. Funciona até sem internet.'
          : 'No iPhone: toque em Compartilhar e depois em "Adicionar à Tela de Início".'}</div>
      </span>
      ${podeInstalar() ? `<span class="botao-pagar">Instalar</span>` : ''}
    </button>` : ''}

    <div class="aj-rapido">
      <div class="aj-rapido__linha">
        <span class="aj-rapido__nome">Tema</span>
        <div class="aj-temas">
          ${Object.entries(TEMAS).map(([chave, t]) => `
            <button class="aj-tema ${chave === temaEscolhido() ? 'ativa' : ''}" onclick="trocarTema('${chave}')" title="${t.nome}">
              ${icone(t.icone, 16)}<span>${chave === 'sistema' ? 'Automático' : t.nome}</span></button>`).join('')}
        </div>
      </div>
      <div class="aj-rapido__linha">
        <span class="aj-rapido__nome">Cor</span>
        <div class="cores cores--mini">
          ${Object.entries(CORES).map(([chave, c]) => `
            <button class="cor ${chave === visual.cor ? 'cor--ativa' : ''}" onclick="mudarCor('${chave}')"
              title="${c.nome}" style="background:${escuro ? c.escuro : c.claro}">
              ${chave === visual.cor ? `<span style="color:${escuro ? c.sobreEscuro : c.sobreClaro}">${icone('check', 14)}</span>` : ''}
            </button>`).join('')}
        </div>
      </div>
    </div>

    <div class="pilha">
      ${cartaoDaConta()}
      ${cartaoDoDrive()}
      <label class="chave aj-chave">
        <input type="checkbox" ${formularioDetalhado() ? 'checked' : ''}
               onchange="mudarFormularioDetalhado(this.checked)">
        <span class="chave__trilho"><span class="chave__bola"></span></span>
        <span class="chave__texto">
          <div class="chave__nome">Lançar sempre detalhado</div>
          <div class="chave__sub">Abre o lançamento novo com todos os campos, sem precisar tocar em "Mais detalhes"</div>
        </span>
      </label>
      <label class="chave aj-chave">
        <input type="checkbox" ${retratoNoInicio() ? 'checked' : ''}
               onchange="mudarRetratoNoInicio(this.checked)">
        <span class="chave__trilho"><span class="chave__bola"></span></span>
        <span class="chave__texto">
          <div class="chave__nome">Mostrar "Seus gastos" no Início</div>
          <div class="chave__sub">O botão embaixo dos atalhos que abre o resumo do ano e das datas que você escolher</div>
        </span>
      </label>
      <label class="chave aj-chave">
        <input type="checkbox" ${mostrarFatura() ? 'checked' : ''}
               onchange="mudarMostrarFatura(this.checked)">
        <span class="chave__trilho"><span class="chave__bola"></span></span>
        <span class="chave__texto">
          <div class="chave__nome">Mostrar a fatura do cartão</div>
          <div class="chave__sub">O cartão "Fatura atual" no Início e em Despesas. Desligue se você não usa cartão de crédito</div>
        </span>
      </label>
      <button class="cartao" onclick="ir('ajuda')">
        <span class="pastilha pastilha--ouro">${icone('ajuda')}</span>
        <span class="cartao__meio">
          <div class="chave__nome">Ajuda e primeiros passos</div>
          <div class="chave__sub">Tour rápido e respostas para as dúvidas</div>
        </span>
        <span class="cartao__acao">${icone('seta',15)}</span>
      </button>
      ${Object.entries(SECOES_AJUSTES).map(([chave, s]) => `
        <button class="cartao" onclick="irNoAjuste('${chave}')">
          <span class="pastilha pastilha--${s.cor}">${icone(s.icone)}</span>
          <span class="cartao__meio">
            <div class="chave__nome">${s.nome}</div>
            <div class="chave__sub">${escapar(resumoDaSecao(chave))}</div>
          </span>
          <span class="cartao__acao">${icone('seta',15)}</span>
        </button>`).join('')}
    </div>`;
}

async function instalarPeloAjuste() {
  if (!podeInstalar()) return;
  if (await instalarApp()) avisar('Instalado! Procura o ícone na tela de início');
  desenhar();
}
// O botão aparece quando o navegador avisa que dá para instalar.
quandoMudarInstalacao(() => { if (estado.tela === 'ajustes' && !estado.ajuste) desenhar(); });

function voltarDosAjustes() {
  estado.ajuste = null;
  desenhar();
  window.scrollTo({ top: 0 });
}

/* ===================================================================
   Ajuda: primeiros passos + FAQ com busca

   O conteúdo e a busca moram no `ajuda.js`. Aqui é só o desenho. A
   busca troca só a lista de respostas (#ajuda-lista), senão o campo
   seria redesenhado a cada tecla e o teclado do celular fecharia.
   =================================================================== */
const ajuda = { busca: '', grupo: null, abertas: new Set() };

function telaAjuda() {
  return cabecalhoCelular('Ajuda') + `
    <div class="aj-heroi">
      <div class="aj-heroi__titulo">Como posso te ajudar?</div>
      <div class="busca busca--ajuda">${icone('lupa', 18)}
        <input id="busca-ajuda" placeholder="Escreva do seu jeito: “como parcelo”, “saldo errado”…"
               value="${escapar(ajuda.busca)}" autocomplete="off" oninput="procurarNaAjuda(this.value)">
        <button class="busca__limpar" onclick="procurarNaAjuda(''); document.getElementById('busca-ajuda').value=''; document.getElementById('busca-ajuda').focus()"
                aria-label="Limpar" ${ajuda.busca ? '' : 'hidden'}>×</button>
      </div>
      <div class="aj-heroi__sub">${totalDePerguntas()} respostas, das mais simples às mais cabeludas</div>
    </div>

    <button class="cartao aj-tutorial" onclick="abrirPrimeirosPassos()">
      <span class="pastilha pastilha--menta">${icone('ajuda')}</span>
      <span class="cartao__meio">
        <div class="chave__nome">Primeiros passos</div>
        <div class="chave__sub">Um tour de um minuto pelo que importa</div>
      </span>
      <span class="botao-pagar">Começar</span>
    </button>

    <div class="aj-grupos">
      <button class="opcao ${!ajuda.grupo ? 'ativa' : ''}" onclick="escolherGrupoAjuda('')">Tudo</button>
      ${GRUPOS.map((g) => `<button class="opcao ${ajuda.grupo === g.chave ? 'ativa' : ''}"
        onclick="escolherGrupoAjuda('${g.chave}')">${g.nome}</button>`).join('')}
    </div>

    <div id="ajuda-lista">${listaDaAjuda()}</div>`;
}

function listaDaAjuda() {
  const q = ajuda.busca.trim();
  if (q) {
    const achados = procurarAjuda(q);
    if (!achados.length) return `
      <div class="aj-nada">
        <div class="aj-nada__titulo">Não achei nada com “${escapar(q)}”</div>
        <p>Tenta com outras palavras, tipo o nome da tela (<b>despesas</b>, <b>fatura</b>, <b>devedores</b>) ou o que você quer fazer (<b>apagar</b>, <b>parcelar</b>, <b>sincronizar</b>).</p>
      </div>`;
    return `<div class="aj-contagem">${achados.length === 1 ? '1 resposta' : `${achados.length} respostas`}</div>
      <div class="aj-lista">${achados.map((a) => perguntaDaAjuda(a.id, a.item, a.grupo, q)).join('')}</div>`;
  }
  const grupos = ajuda.grupo ? GRUPOS.filter((g) => g.chave === ajuda.grupo) : GRUPOS;
  return grupos.map((g) => `
    <div class="moldura aj-moldura">${icone(g.icone, 15)} ${g.nome}</div>
    <div class="aj-lista">${g.itens.map((it, i) => perguntaDaAjuda(`${g.chave}-${i}`, it, g, '')).join('')}</div>`).join('');
}

function perguntaDaAjuda(id, it, g, q) {
  // Com busca, o primeiro resultado já vem aberto: a pessoa quer a
  // resposta, não mais um toque.
  const aberta = ajuda.abertas.has(id);
  return `<div class="aj-item ${aberta ? 'aberta' : ''}" data-id="${id}">
    <button class="aj-item__p" onclick="abrirPerguntaAjuda('${id}')" aria-expanded="${aberta}">
      <span>${q ? grifar(escapar(it.p), q) : escapar(it.p)}</span>
      ${q ? `<span class="aj-item__grupo">${g.nome}</span>` : ''}
      <span class="aj-item__seta">${icone('seta', 14)}</span>
    </button>
    <div class="aj-item__r"><div><p>${q ? grifar(it.r, q) : it.r}</p></div></div>
  </div>`;
}

function procurarNaAjuda(texto) {
  ajuda.busca = texto;
  ajuda.abertas.clear();
  const primeiro = texto.trim() ? procurarAjuda(texto)[0] : null;
  if (primeiro) ajuda.abertas.add(primeiro.id);
  const lista = $('ajuda-lista');
  if (lista) lista.innerHTML = listaDaAjuda();
  const x = document.querySelector('.busca__limpar');
  if (x) x.hidden = !texto;
}

function escolherGrupoAjuda(chave) {
  ajuda.grupo = chave || null;
  ajuda.busca = '';
  ajuda.abertas.clear();
  desenhar();
}

function abrirPerguntaAjuda(id) {
  const el = document.querySelector(`.aj-item[data-id="${id}"]`);
  if (!el) return;
  const abrir = !ajuda.abertas.has(id);
  abrir ? ajuda.abertas.add(id) : ajuda.abertas.delete(id);
  el.classList.toggle('aberta', abrir);
  el.querySelector('.aj-item__p').setAttribute('aria-expanded', abrir);
}

/* ---------------- primeiros passos (o tour) ---------------- */
let passoDoTour = 0;

function abrirPrimeirosPassos(n = 0) {
  passoDoTour = n;
  if (!lerGuardado('cf:tutorialVisto', false)) {
    guardar('cf:tutorialVisto', true);
    desenhar(); // o convite do Início some por trás da folha
  }
  mostrarFolha(`<div id="tour"></div>`);
  desenharTour();
}

function desenharTour() {
  const caixa = $('tour');
  if (!caixa) return;
  const p = PASSOS[passoDoTour];
  const ultimo = passoDoTour === PASSOS.length - 1;
  caixa.innerHTML = `
    <div class="tour">
      <div class="tour__icone">${icone(p.icone, 34)}</div>
      <div class="tour__conta">${passoDoTour + 1} de ${PASSOS.length}</div>
      <div class="folha__titulo tour__titulo">${p.titulo}</div>
      <p class="explica tour__texto">${p.texto}</p>
      <div class="tour__pontos">${PASSOS.map((_, i) =>
        `<button class="tour__ponto ${i === passoDoTour ? 'ativo' : ''}" onclick="irNoTour(${i})" aria-label="Passo ${i + 1}"></button>`).join('')}</div>
      <button class="principal" onclick="${ultimo ? "fecharFolha(); if (estado.tela !== 'ajuda') ir('ajuda')" : `irNoTour(${passoDoTour + 1})`}">
        ${ultimo ? 'Ver todas as respostas' : 'Próximo'}</button>
      <div class="rodape-form">
        ${passoDoTour > 0 ? `<button class="secundario" onclick="irNoTour(${passoDoTour - 1})">Voltar</button>` : ''}
        <button class="secundario" onclick="fecharFolha(); desenhar()">${ultimo ? 'Fechar' : 'Pular'}</button>
      </div>
    </div>`;
}

function irNoTour(n) {
  passoDoTour = Math.max(0, Math.min(PASSOS.length - 1, n));
  desenharTour();
}

/** Na primeira vez, o Início oferece o tour. Some depois de visto ou dispensado. */
function convitePrimeirosPassos() {
  if (lerGuardado('cf:tutorialVisto', false)) return '';
  return `<div class="convite">
    <span class="pastilha pastilha--menta">${icone('ajuda')}</span>
    <span class="convite__meio">
      <b>Novo por aqui?</b>
      <span>Um tour rápido mostra o que cada número quer dizer.</span>
    </span>
    <button class="botao-pagar" onclick="abrirPrimeirosPassos()">Ver</button>
    <button class="convite__x" onclick="dispensarTour()" aria-label="Dispensar">×</button>
  </div>`;
}

function dispensarTour() {
  guardar('cf:tutorialVisto', true);
  desenhar();
  avisar('Se precisar, o tour fica em Ajuda');
}

const SUB_APARENCIA = {
  'aparencia/tema':  { nome: 'Claro ou escuro', icone: 'sol',    cor: 'tema' },
  'aparencia/cor':   { nome: 'Cor do app',      icone: 'gota',   cor: 'menta' },
  'aparencia/fundo': { nome: 'Fundo',           icone: 'quadro', cor: 'verde' },
  'aparencia/fonte': { nome: 'Fonte',           icone: 'letra',  cor: 'ouro' },
};

function fichaDaSecao(chave) {
  return SECOES_AJUSTES[chave] || SUB_APARENCIA[chave] || SUB_DADOS[chave]
    || SECOES_AJUSTES.geral;
}

function tituloDaSecao(chave) {
  // Uma sub-seção volta para a lista de Aparência, não para a raiz
  // dos Ajustes: pular dois níveis de uma vez desorienta.
  const pai = chave.includes('/') ? chave.split('/')[0] : null;
  const voltar = pai ? `irNoAjuste('${pai}')` : 'voltarDosAjustes()';
  // O botão só aparece no computador: no celular quem volta é o botão
  // do aparelho, e repetir a função na tela é ocupar espaço à toa.
  return `<div class="voltar voltar--sempre">
    <button class="redondo computador-so" onclick="${voltar}" aria-label="Voltar">${icone('volta',20)}</button>
    <div class="voltar__titulo">${fichaDaSecao(chave).nome}</div>
  </div>`;
}

/** Um painel dos Ajustes com título e ícone. */
function painelDoAjuste(titulo, ic, cor, corpo, sub = '') {
  return `<div class="painel painel--grupo">
    <div class="painel__cabeca">
      <span class="pastilha pastilha--${cor}">${icone(ic, 17)}</span>
      <span><span class="painel__titulo">${titulo}</span>${sub ? `<span class="painel__sub">${sub}</span>` : ''}</span>
    </div>
    ${corpo}
  </div>`;
}

function secaoDeAjuste(chave) {
  const partes = {
    // Nome, opções da tela inicial e lembrete saíram (as opções ficam
    // sempre ligadas); daqui só sobrou o dia em que a fatura fecha.
    geral: () => partes.cartao(),

    dados: () => listaDeDados(),
    'dados/banco': () => partes.banco(),
    'dados/backup': () => partes.backup(),
    'dados/conferir': () => partes.conferir(),
    'dados/apagar': () => partes.apagar(),

    aparencia: () => listaDaAparencia(),
    'aparencia/tema': () => parteDoTema(),
    'aparencia/cor': () => parteDaCor(),
    'aparencia/fundo': () => parteDoFundo(),
    'aparencia/fonte': () => parteDaFonte(),



    banco: () => {
      // Com conta, a sincronia não é escolha: está sempre ligada.
      const u = contaLogada();
      if (u) return `
      <div class="cartao" style="cursor:default">
        <span class="pastilha pastilha--verde">${icone('subindo')}</span>
        <span class="cartao__meio">
          <div class="chave__nome">Sempre sincronizado</div>
          <div class="chave__sub">${escapar(u.email)}</div>
        </span>
      </div>
      <div class="recado" id="recadoSincronia">${recadoDaSincronia()}</div>
      <p class="explica">Tudo o que você lança vai para a sua conta na hora, e o que mudou nos outros aparelhos chega sozinho: ao abrir o app, a cada minuto com ele aberto e quando a internet volta.</p>
      <button class="cartao" style="margin-top:10px" onclick="sincronizarPeloBotao()">
        <span class="pastilha pastilha--verde">${icone('atualizar')}</span>
        <span class="cartao__meio">
          <div class="chave__nome">Sincronizar agora</div>
          <div class="chave__sub">Não precisa, mas está aqui se quiser</div>
        </span>
      </button>`;
      const c = conexaoGuardada();
      const ligado = Boolean(c && c.ligado);
      return `
      <div class="cartao" style="cursor:default">
        <span class="pastilha ${ligado?'pastilha--verde':'pastilha--ouro'}">${icone(ligado?'subindo':'cartao')}</span>
        <span class="cartao__meio">
          <div class="chave__nome">${contaLogada() ? 'Pela sua conta' : ligado ? 'Ligado' : 'Só neste aparelho'}</div>
          <div class="chave__sub">${contaLogada() ? escapar(contaLogada().email) : ligado ? escapar(c.url) : 'Seus dados não saem daqui'}</div>
        </span>
      </div>
      ${ligado ? `
      <div class="recado" id="recadoSincronia">${recadoDaSincronia()}</div>
      <button class="cartao" style="margin-top:10px" onclick="sincronizarPeloBotao()">
        <span class="pastilha pastilha--verde">${icone('atualizar')}</span>
        <span class="cartao__meio">
          <div class="chave__nome">Sincronizar agora</div>
          <div class="chave__sub">Sobe o que é daqui e traz o que é de lá</div>
        </span>
      </button>
      <button class="cartao" style="margin-top:10px" onclick="testarBancoDosAjustes()">
        <span class="pastilha pastilha--menta">${icone('check')}</span>
        <span class="cartao__meio">
          <div class="chave__nome">Testar a conexão</div>
          <div class="chave__sub">Só confere se o endereço e o token funcionam</div>
        </span>
      </button>
      <div class="moldura" style="margin-top:18px">Quando um aparelho fica diferente dos outros</div>
      <button class="cartao" style="margin-top:10px" onclick="abrirMandarNoBanco()">
        <span class="pastilha pastilha--verde">${icone('sobe')}</span>
        <span class="cartao__meio">
          <div class="chave__nome">Este aqui é o certo</div>
          <div class="chave__sub">Manda os outros ficarem iguais a este</div>
        </span>
      </button>
      <button class="cartao" style="margin-top:10px" onclick="abrirEspelharBanco()">
        <span class="pastilha pastilha--vermelha">${icone('desce')}</span>
        <span class="cartao__meio">
          <div class="chave__nome">Este aqui é o errado</div>
          <div class="chave__sub">Joga fora o daqui e pega o do banco</div>
        </span>
      </button>` : ''}
      ${contaLogada() ? '' : `<button class="cartao" style="margin-top:10px" onclick="trocarDeBanco()">
        <span class="pastilha pastilha--ouro">${icone('engrenagem')}</span>
        <span class="cartao__meio">
          <div class="chave__nome">${ligado ? 'Trocar de banco' : 'Ligar um banco'}</div>
          <div class="chave__sub">Para usar o app em mais de um aparelho</div>
        </span>
      </button>`}
      <p class="explica explica--fraco">
        O banco é seu e eu não vejo o que tem dentro. Ele serve pra você abrir o
        app no celular e no computador com os mesmos lançamentos.
      </p>`;
    },

    backup: () => `
      <button class="cartao" onclick="baixarBackup()">
        <span class="pastilha pastilha--verde">${icone('desce')}</span>
        <span class="cartao__meio">
          <div class="chave__nome">Guardar um backup</div>
          <div class="chave__sub">Baixa um arquivo com tudo que você lançou</div>
        </span>
      </button>
      <button class="cartao" style="margin-top:10px" onclick="pedirBackupParaRestaurar()">
        <span class="pastilha pastilha--ouro">${icone('sobe')}</span>
        <span class="cartao__meio">
          <div class="chave__nome">Trazer um backup de volta</div>
          <div class="chave__sub">Eu junto com o que já tem aqui, sem apagar nada</div>
        </span>
      </button>
      <p class="explica explica--fraco">
        Vale guardar um de vez em quando, principalmente antes de trocar de celular.
      </p>`,

    conferir: () => telaDaPlanilha(),

    cartao: () => `
      <div class="campo">
        <div class="campo__nome">Minha fatura fecha no dia</div>
        <input id="campo-fechamento" inputmode="numeric" maxlength="2" placeholder="ex.: 28"
               value="${diaDoFechamento() || ''}" onchange="mudarFechamento(this.value)">
      </div>
      <p class="explica">
        Com isso preenchido, o que você lançar <b>no crédito</b> desse dia em diante
        vai sozinho pro <b>dia 1º do mês seguinte</b> — que é a fatura em que ele vai
        cair. O dia de verdade fica guardado na observação.
      </p>
      <p class="explica explica--fraco">
        Vale pra lançamento novo, parcela e o lançar vários. O que já está lançado
        não muda. Deixa em branco pra desligar.
      </p>`,

    sobre: () => `
      <div class="cartao" style="cursor:default">
        <span class="pastilha pastilha--menta">${icone('subindo')}</span>
        <span class="cartao__meio">
          <div class="chave__nome">Versão ${VERSAO}</div>
          <div class="chave__sub" id="recadoDaVersao">${temVersaoNova()
            ? `Saiu a ${escapar(versaoLaFora())}`
            : 'Eu confiro sozinho toda vez que abro'}</div>
        </span>
      </div>
      ${temVersaoNova() && noCelular() ? `
      <button class="cartao" style="margin-top:10px" onclick="baixarVersaoNova()">
        <span class="pastilha pastilha--verde">${icone('atualizar')}</span>
        <span class="cartao__meio">
          <div class="chave__nome">Baixar a ${escapar(versaoLaFora())}</div>
          <div class="chave__sub">Eu trago o arquivo e o Android pergunta se pode instalar</div>
        </span>
      </button>` : ''}
      <button class="cartao" style="margin-top:10px" onclick="procurarAtualizacaoAgora()">
        <span class="pastilha pastilha--ouro">${icone('atualizar')}</span>
        <span class="cartao__meio">
          <div class="chave__nome">Procurar agora</div>
          <div class="chave__sub">Se acabou de sair versão nova e você não quer esperar</div>
        </span>
      </button>
      ${noCelular() ? `<p class="explica explica--fraco">
        No celular eu não instalo nada sozinho: eu só te aviso, e você decide.
        Na primeira vez o Android ainda vai te pedir pra liberar "instalar apps
        desconhecidos" — é uma vez só.
      </p>` : ''}
      <div class="cartao" style="cursor:default;margin-top:10px">
        <span class="pastilha pastilha--ouro">${icone('cartao')}</span>
        <span class="cartao__meio">
          <div class="chave__nome">${D.receitas.length} receitas · ${D.despesas.length} despesas</div>
          <div class="chave__sub">${D.devedores.length} devedores · ${listaInvestimento().length} no investimento</div>
        </span>
      </div>`,

    apagar: () => `
      <p class="explica">
        Aqui é onde tudo some. Não tem desfazer, e eu vou te perguntar três vezes
        antes de fazer.
      </p>
      <button class="cartao" onclick="apagarTudoPasso1()">
        <span class="pastilha pastilha--vermelha">${icone('fogo')}</span>
        <span class="cartao__meio">
          <div class="chave__nome">Apagar tudo e fingir que nada aconteceu</div>
          <div class="chave__sub">Some com tudo e começa do zero</div>
        </span>
      </button>`,
  };
  // Só as chaves que têm entrada na lista viram tela; as peças soltas
  // (voce, inicio, banco...) existem para montar as de cima. Uma chave
  // velha guardada no histórico do navegador cai em Geral.
  const corpo = fichaDaSecao(chave) === SECOES_AJUSTES.geral && chave !== 'geral'
    ? partes.geral : partes[chave];
  let dentro = '';
  try {
    // Todo o conteúdo de uma seção vai dentro de um painel: sem ele,
    // título e botão ficam soltos sobre o papel de parede e somem.
    // Quem já monta os próprios painéis (Geral, a planilha) vai como veio.
    const html = corpo ? corpo() : '';
    // Uma lista de cartões (Aparência, Seus dados) também vai como veio:
    // dentro do painel ela vira cartão cinza dentro de cartão branco.
    const comeco = html.trimStart();
    dentro = !html ? '' : comeco.startsWith('<div class="painel') || comeco.startsWith('<div class="pilha')
      ? html : `<div class="painel">${html}</div>`;
  } catch (e) {
    // Sem isto, um erro aqui deixaria a tela em branco e sem saída.
    console.error('Ajustes:', e);
    dentro = `<div class="vazio">Essa parte deu problema aqui.<br>
      <span style="font-size:12px">${escapar(e.message)}</span></div>`;
  }
  return tituloDaSecao(chave) + dentro;
}


/* ---------------- detalhe (computador) ---------------- */
function achar(id) {
  return D.receitas.find((x)=>x.id===id) || D.despesas.find((x)=>x.id===id) || null;
}

/* ===================================================================
   Os campos são os mesmos do app, nos mesmos grupos: Lançamento,
   Classificação, Repetição e Anotação. Antes eu tinha cortado
   metade deles e a tela ficou capenga.
   =================================================================== */
const LISTAS = {
  statusReceita: ['Recebido', 'Pendente'],
  statusDespesa: ['Pago', 'Pendente', 'Aguardando'],
  categoriaReceita: ['Renda fixa', 'Renda extra', 'Presente', 'Investimento', 'Empréstimo', 'Outros'],
  categoriaDespesa: ['Moradia','Transporte','Alimentação','Saúde','Serviço','Vestuário',
                     'Educação','Lazer','Investimentos','Empréstimo','Outros'],
  formaPgto: ['Dinheiro','Cartão de Crédito','Cartão de Débito','Pix'],
  tipoDevedor: ['Empréstimo','Streaming','Venda','Serviço','Outros'],
  formaDevedor: ['Pix','Dinheiro','Abatido'],
};

const escapar = (t) => String(t == null ? '' : t)
  .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

/**
 * Uma escolha entre opções, em fichas de tocar.
 *
 * Era uma caixa de seleção (dropdown): dois toques e uma lista do
 * sistema para escolher "Alimentação". As fichas mostram tudo de uma
 * vez e escolhem num toque só. O valor mora num campo escondido com o
 * mesmo id que a caixa tinha, então quem lê (`pegar(id)`) não mudou.
 */
function seletor(id, opcoes, atual, vazio) {
  const fora = atual && !opcoes.some((o) => texto(o) === texto(atual)) ? [atual] : [];
  const todas = [...(vazio ? [['', vazio]] : []), ...[...opcoes, ...fora].map((o) => [o, o])];
  const marcada = (v) => (v ? texto(v) === texto(atual) : !atual);
  return `<div class="opcoes">
    <input type="hidden" id="${id}" value="${escapar(atual || '')}">
    ${todas.map(([valor, nome]) => `<button type="button" class="opcao ${marcada(valor) ? 'ativa' : ''}"
      data-valor="${escapar(valor)}" onclick="escolherOpcao(this)">${escapar(nome)}</button>`).join('')}
  </div>`;
}

function escolherOpcao(b) {
  const caixa = b.closest('.opcoes');
  caixa.querySelectorAll('.opcao').forEach((o) => o.classList.toggle('ativa', o === b));
  b.classList.remove('opcao--extra');
  caixa.querySelector('input').value = b.dataset.valor;
  atualizarResumoNovo();
}

function fichasDeStatus(id, opcoes, atual, bom) {
  return `<div class="escolhas" id="${id}">
    ${opcoes.map((o) => `<button ${o===bom?'data-bom':''} class="${texto(o)===texto(atual)?'ativo':''}"
      onclick="escolher(this)">${o}</button>`).join('')}
  </div>`;
}

function simNao(id, atual) {
  const sim = texto(atual) === 'sim';
  return `<div class="duo" id="${id}">
    <button class="${sim?'ativo':''}" onclick="escolher(this)">Sim</button>
    <button class="${sim?'':'ativo'}" onclick="escolher(this)">Não</button>
  </div>`;
}

/** Sim/Não do "fora do saldo". A explicação mora no "?" ao lado da pergunta. */
function campoForaDaConta(id, x) { return simNao(id, x?.foraDaConta); }

/** Cofrinho e pessoa trocando dinheiro, com a conta de lado, sem mexer. */
const DESENHO_FORA = `<svg class="fora__desenho" viewBox="0 0 320 168" role="img"
  aria-label="O dinheiro vai do cofrinho para a pessoa e volta. A sua conta não muda.">
  <g fill="none" stroke="var(--menta)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
    <path d="M104 38 Q160 8 214 36"/><path d="M204 25 L215 37 L199 40"/>
    <path d="M216 78 Q160 106 106 80"/><path d="M116 91 L105 79 L121 76"/>
  </g>
  <g class="fora__moeda"><circle cx="160" cy="23" r="13" fill="var(--menta)"/>
    <text x="160" y="28" text-anchor="middle" font-size="13" font-weight="800" fill="var(--sobre-menta)">R$</text></g>
  <circle cx="62" cy="56" r="36" fill="var(--menta-fundo)"/>
  <g transform="translate(40 34) scale(1.85)" fill="none" stroke="var(--menta-frente)" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
    <path d="M19 5c-1.5 0-2.8 1.4-3 2-3.5-1.5-11-.3-11 5 0 1.8 0 3 2 4.5V20h4v-2h3v2h4v-4c1-.5 1.7-1 2-2h2v-4h-2c0-1-.5-1.5-1-2V5Z"/>
    <path d="M9 9.6h3.5"/><circle cx="15.6" cy="10.6" r=".5" fill="var(--menta-frente)"/></g>
  <circle cx="258" cy="56" r="36" fill="var(--menta-fundo)"/>
  <g fill="var(--menta-frente)"><circle cx="258" cy="46" r="10"/><path d="M239 76c0-11 8-17 19-17s19 6 19 17Z"/></g>
  <g font-size="12" font-weight="700" text-anchor="middle" fill="var(--texto)">
    <text x="62" y="110">Cofrinho</text><text x="258" y="110">Outra pessoa</text></g>
  <rect x="78" y="126" width="164" height="36" rx="18" fill="var(--cartao)" stroke="var(--linha)" stroke-width="1.5" stroke-dasharray="4 4"/>
  <text x="160" y="149" text-anchor="middle" font-size="12.5" font-weight="700" fill="var(--apagado)">Sua conta: não muda</text>
</svg>`;

/**
 * O "?" do fora do saldo. É um <dialog> por cima da folha, e não outra
 * folha: a folha troca o conteúdo, e a pessoa perderia o que digitou.
 */
function explicarForaDoSaldo() {
  document.getElementById('ajuda-fora')?.remove();
  const caso = (sim, nome, sub) => `<li class="fora__caso">
      <span class="fora__selo ${sim ? 'fora__selo--sim' : ''}">${sim ? 'Sim' : 'Não'}</span>
      <span><b>${nome}</b><small>${sub}</small></span></li>`;
  const d = document.createElement('dialog');
  d.id = 'ajuda-fora';
  d.className = 'ajuda-fora';
  d.setAttribute('aria-labelledby', 'ajuda-fora-titulo');
  // Só o X fecha: nada de Esc, toque fora ou voltar do celular, para
  // ninguém sair sem querer e perder o formulário que está embaixo.
  d.setAttribute('closedby', 'none');
  d.addEventListener('cancel', (e) => e.preventDefault());
  d.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') e.preventDefault();
  });
  d.innerHTML = `<div class="ajuda-fora__topo">
    <h2 class="ajuda-fora__titulo" id="ajuda-fora-titulo">Fora do saldo</h2>
    <button type="button" class="ajuda-fora__x" onclick="fecharAjudaFora()" aria-label="Fechar a explicação">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
  </div>
  <div class="ajuda-fora__dentro">
    <p class="ajuda-fora__frase">Pra dinheiro que só passa por você. O app lembra, mas não conta como seu.</p>
    ${DESENHO_FORA}
    <ul class="fora__casos">
      ${caso(true, 'Emprestei do cofrinho', 'Vai voltar pra lá')}
      ${caso(true, 'Guardo dinheiro de alguém', 'Vou devolver')}
      ${caso(false, 'Meu salário, uma venda', 'É meu pra gastar')}
      ${caso(false, 'Emprestei da minha conta', 'Faz falta no meu mês')}
    </ul>
    <p class="fora__dica">${icone('alerta', 16)}<span>Marque <b>nos dois</b>: quando entra e quando sai.</span></p>
  </div>`;
  d.addEventListener('close', () => d.remove());
  document.body.appendChild(d);
  d.showModal();
}
function fecharAjudaFora() { document.getElementById('ajuda-fora')?.close(); }
const pegarForaDaConta = (id) => (texto(pegarEscolha(id)) === 'sim' ? 'Sim' : '');

/** Formulário de receita ou despesa, com todos os campos. */
/**
 * Atalhos de data: hoje, ontem e os dias antes deles pelo nome.
 *
 * Quase todo lançamento é de hoje ou de ontem, e abrir o calendário
 * do sistema para escolher "anteontem" é trabalho demais para uma
 * coisa tão comum. Os dias mais atrás aparecem pelo nome da semana,
 * que é como a gente lembra: "isso eu paguei na quarta".
 */
function fichasDeData(campo, atual) {
  const h = hoje();
  const atalhos = [];
  for (let i = 0; i < 5; i++) {
    const d = new Date(h.getFullYear(), h.getMonth(), h.getDate() - i);
    const iso = paraISO(d);
    const nome = i === 0 ? 'Hoje' : i === 1 ? 'Ontem'
      : DIAS_DA_SEMANA[d.getDay()].replace(/^./, (c) => c.toUpperCase());
    atalhos.push({ iso, nome });
  }
  return `<div class="fichas fichas--data">${atalhos.map((a) => `
    <button type="button" class="ficha ${a.iso === atual ? 'ativa' : ''}"
      onclick="porDataNoCampo('${campo}', '${a.iso}')">${a.nome}</button>`).join('')}</div>`;
}

/** Escreve a data no campo e repinta as fichas, sem refazer a folha. */
function porDataNoCampo(campo, iso) {
  const e = $(campo);
  if (!e) return;
  e.value = iso;
  const caixa = e.closest('.campo');
  const fichas = caixa && caixa.querySelector('.fichas--data');
  if (fichas) fichas.outerHTML = fichasDeData(campo, iso);
  atualizarResumoNovo();
}

function formulario(x, recebe, pre, semValor) {
  const st = recebe ? LISTAS.statusReceita : LISTAS.statusDespesa;
  return `
    <div class="secao-form__nome">Lançamento</div>
    ${semValor ? `<div class="campo">
        <div class="campo__nome">Quando foi?</div>
        <input id="${pre}-data" type="date" value="${x.data||''}">
        ${fichasDeData(pre+'-data', x.data||'')}
      </div>` : `<div class="meia">
      <div class="campo">
        <div class="campo__nome">Quando foi?</div>
        <input id="${pre}-data" type="date" value="${x.data||''}">
      </div>
      <div class="campo">
        <div class="campo__nome">Quanto?</div>
        <input id="${pre}-valor" class="dinheiro" inputmode="decimal"
               value="${(Number(x.valor)||0).toFixed(2).replace('.',',')}">
      </div>
    </div>
    <div class="campo">${fichasDeData(pre+'-data', x.data||'')}</div>`}
    <div class="campo">
      <div class="campo__nome">O que foi?</div>
      <input id="${pre}-desc" value="${escapar(x.descricao)}" placeholder="Mercado, salário, uber…">
    </div>
    <div class="campo">
      <div class="campo__nome">Como está?</div>
      ${fichasDeStatus(pre+'-situacao', st, x.status, recebe ? 'Recebido' : 'Pago')}
    </div>

    <div class="secao-form__nome">Classificação</div>
    <div class="campo">
      <div class="campo__nome">É do tipo…</div>
      ${seletor(pre+'-cat', recebe ? LISTAS.categoriaReceita : LISTAS.categoriaDespesa, x.categoria, 'Nenhuma')}
    </div>
    <div class="campo">
      <div class="campo__nome">${recebe ? 'Veio de quem?' : 'Pagou como?'}</div>
      ${recebe
        ? `<input id="${pre}-origem" value="${escapar(x.origem)}" placeholder="Nome de quem te pagou">`
        : seletor(pre+'-forma', LISTAS.formaPgto, x.formaPgto, 'Nenhuma')}
    </div>

    <div class="secao-form__nome">Repetição</div>
    <div class="campo">
      <div class="campo__nome">Isso se repete todo mês?</div>
      ${simNao(pre+'-fixa', x.parouEm ? 'Não' : x.fixa)}
    </div>
    <div class="campo">
      <div class="campo__nome campo__nome--ajuda">Deixar fora do saldo?
        <button type="button" class="ajudinha" onclick="explicarForaDoSaldo()" aria-label="O que é fora do saldo?">?</button></div>
      ${campoForaDaConta(pre+'-fora', x)}
    </div>

    ${!recebe && pre === 'fol' && texto(x.categoria) === 'investimentos' && !Array.isArray(x.repoe)
      && String(x.data || '') >= REPOR_AUTOMATICO_DESDE && praRepor(D).itens.length ? `
    <div class="secao-form__nome">Cofrinho</div>
    <div class="campo">
      <div class="campo__nome">Isso repõe o cofrinho?</div>
      ${simNao(pre+'-repor', texto(x.repor) === 'não' ? 'Não' : 'Sim')}
      <p class="explica explica--fraco" style="margin:8px 0 0">Se sim, desconta do que você tirou e falta repor.</p>
    </div>` : ''}

    ${recebe && pre === 'fol' && texto(x.categoria) === 'investimento' ? `
    <div class="secao-form__nome">Cofrinho</div>
    <div class="campo">
      <div class="campo__nome">Vai repor esse dinheiro?</div>
      ${simNao(pre+'-repor', x.repor)}
    </div>` : ''}

    ${pre === 'fol' && x.id && achar(x.id) ? `
    <div class="secao-form__nome">Comprovante</div>
    <div class="campo" id="fol-anexo">${blocoDoAnexo(x)}</div>` : ''}

    <div class="secao-form__nome">Anotação</div>
    <div class="campo">
      <div class="campo__nome">Quer anotar mais alguma coisa?</div>
      <textarea id="${pre}-obs" placeholder="Fica só pra você">${escapar(x.observacao)}</textarea>
    </div>`;
}

/**
 * Formulário do lançamento NOVO: o mínimo na frente.
 *
 * Era o formulário inteiro (data, nome, situação, tipo, forma,
 * repetição, anotação) e dava preguiça de preencher. Na frente ficam
 * o valor (que vem de cima), o nome e como pagou; o resto mora em
 * "Mais detalhes", fechado, com um resumo do que vai ser usado.
 *
 * A situação, escondida, precisa acertar sozinha (`situacaoAutomatica`)
 * até a pessoa tocar nela. Depois de tocada, vale o que ela escolheu.
 */
function formularioNovo(x, recebe) {
  const st = recebe ? LISTAS.statusReceita : LISTAS.statusDespesa;
  return `
    <div class="campo">
      <div class="campo__nome">O que foi?</div>
      <input id="novo-desc" value="" placeholder="Mercado, salário, uber…"
        autocomplete="off" autocorrect="off" spellcheck="false"
        oninput="sugerirDescricao('novo')" onblur="esconderSugestoes('novo')">
      <div class="sugestoes" id="novo-sug" role="listbox" aria-label="Lançamentos parecidos"></div>
    </div>
    ${recebe ? '' : `<div class="campo">
      <div class="campo__nome">Pagou como?</div>
      ${seletor('novo-forma', LISTAS.formaPgto, x.formaPgto, '')}
    </div>`}
    <div class="campo">
      <div class="campo__nome">É do tipo…</div>
      ${categoriasRapidas('novo-cat', recebe)}
    </div>
    <div class="campo">
      <div class="campo__nome">Repete?</div>
      <div class="escolhas escolhas--repete" id="novo-repete">
        <button type="button" class="ativo" onclick="escolherRepete(this)">Só dessa vez</button>
        <button type="button" onclick="escolherRepete(this)">Todo mês</button>
        <button type="button" onclick="escolherRepete(this)">Parcelado</button>
      </div>
      <div class="parcelas-novo" id="novo-parcelas" hidden>
        <div class="parcelas-novo__linha">
          <span class="campo__nome" style="margin:0">Em quantas vezes?</span>
          <span class="contador">
            <button type="button" onclick="mudarVezesNovo(-1)" aria-label="Uma vez a menos">−</button>
            <input id="novo-vezes" inputmode="numeric" value="${VEZES.padrao}" aria-label="Quantas vezes"
              oninput="atualizarParcelasNovo()" onblur="this.value = limitarVezesNovo(this.value); atualizarParcelasNovo()">
            <span class="contador__x">x</span>
            <button type="button" onclick="mudarVezesNovo(1)" aria-label="Uma vez a mais">+</button>
          </span>
        </div>
        <div class="duo duo--mini" id="novo-modo">
          <button type="button" class="ativo" onclick="escolher(this)">Digitei o total</button>
          <button type="button" onclick="escolher(this)">Digitei cada parcela</button>
        </div>
        <p class="parcelas-novo__conta" id="novo-conta"></p>
      </div>
    </div>

    <details class="mais-detalhes" ${formularioDetalhado() ? 'open' : ''}>
      <summary>
        <span class="mais-detalhes__nome">Mais detalhes</span>
        <span class="mais-detalhes__resumo" id="novo-resumo"></span>
      </summary>
      <div class="campo">
        <div class="campo__nome">Quando foi?</div>
        <input id="novo-data" type="date" value="${x.data||''}" oninput="atualizarResumoNovo()">
        ${fichasDeData('novo-data', x.data||'')}
      </div>
      <div class="campo">
        <div class="campo__nome">Como está?</div>
        ${fichasDeStatus('novo-situacao', st, '', recebe ? 'Recebido' : 'Pago').replace('class="escolhas"', 'class="escolhas" data-auto="sim"')}
      </div>
      ${recebe ? `<div class="campo">
        <div class="campo__nome">Veio de quem?</div>
        <input id="novo-origem" value="" placeholder="Nome de quem te pagou">
      </div>` : ''}
    <div class="campo">
      <div class="campo__nome campo__nome--ajuda">Deixar fora do saldo?
        <button type="button" class="ajudinha" onclick="explicarForaDoSaldo()" aria-label="O que é fora do saldo?">?</button></div>
      ${campoForaDaConta('novo-fora', x)}
    </div>
      <div class="campo">
        <div class="campo__nome">Quer anotar mais alguma coisa?</div>
        <textarea id="novo-obs" placeholder="Fica só pra você"></textarea>
      </div>
    </details>`;
}

/**
 * A situação que o lançamento novo ganha se a pessoa não escolher.
 *
 * Cartão de crédito fica pendente: só sai da conta quando a fatura é
 * paga. O resto, com data de hoje ou de antes, já aconteceu (pago,
 * recebido). Data no futuro é pendente.
 */
function situacaoAutomatica(recebe) {
  const futura = (pegar('novo-data') || '') > paraISO(hoje());
  if (recebe) return futura ? 'Pendente' : 'Recebido';
  if (texto(pegar('novo-forma')).includes('crédito')) return 'Pendente';
  return futura ? 'Pendente' : 'Pago';
}

/** Acerta a situação automática e reescreve o resumo do "Mais detalhes". */
function atualizarResumoNovo() {
  const caixa = $('novo-situacao');
  const resumo = $('novo-resumo');
  if (!caixa || !resumo) return;
  if (caixa.dataset.auto) {
    const st = situacaoAutomatica(tipoNovo === 'receita');
    caixa.querySelectorAll('button').forEach((b) => b.classList.toggle('ativo', b.textContent.trim() === st));
  }
  const iso = pegar('novo-data');
  const h = hoje();
  const ontem = paraISO(new Date(h.getFullYear(), h.getMonth(), h.getDate() - 1));
  const quando = !iso ? '' : iso === paraISO(h) ? 'Hoje' : iso === ontem ? 'Ontem' : `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
  const partes = [quando, pegarEscolha('novo-situacao'),
    pegarForaDaConta('novo-fora') ? 'Fora do saldo' : ''].filter(Boolean);
  resumo.textContent = partes.join(' · ');
  atualizarParcelasNovo();
}

/**
 * A categoria saiu do "Mais detalhes": é ela que faz a diversão, o
 * "Seus gastos" e o resumo funcionarem. Para não virar um paredão de
 * fichas, aparecem as 5 que a pessoa mais usa (ou as mais comuns, para
 * quem está começando); o resto abre no "Ver todas".
 */
const CATEGORIAS_COMUNS = { despesa: ['Alimentação', 'Transporte', 'Lazer', 'Moradia', 'Saúde'], receita: [] };
function categoriasRapidas(id, recebe) {
  const opcoes = recebe ? LISTAS.categoriaReceita : LISTAS.categoriaDespesa;
  const conta = new Map();
  for (const x of (recebe ? D.receitas : D.despesas) || []) {
    const c = opcoes.find((o) => texto(o) === texto(x.categoria));
    if (c) conta.set(c, (conta.get(c) || 0) + 1);
  }
  const usadas = [...conta].sort((a, b) => b[1] - a[1]).map(([c]) => c);
  const comuns = recebe ? opcoes : CATEGORIAS_COMUNS.despesa.filter((c) => opcoes.includes(c));
  const primeiras = [...new Set([...usadas, ...comuns, ...opcoes])].slice(0, 5);
  if (opcoes.length <= 6) return seletor(id, opcoes, '', '');
  const html = seletor(id, opcoes, '', '');
  // As outras ficam escondidas até tocar em "Ver todas".
  return html
    .replace(/<button type="button" class="opcao ([^"]*)"\s+data-valor="([^"]*)"/g, (m, cls, valor) =>
      primeiras.some((c) => escapar(c) === valor) ? m : `<button type="button" class="opcao opcao--extra ${cls}" data-valor="${valor}"`)
    .replace(/<\/div>\s*$/, `<button type="button" class="opcao opcao--mais" onclick="verTodasAsOpcoes(this)">Ver todas ▾</button></div>`);
}
function verTodasAsOpcoes(b) {
  b.closest('.opcoes').classList.add('opcoes--todas');
  b.remove();
}

/* ---------------- o "Repete?" do lançamento novo ---------------- */
const repeteNovo = () => pegarEscolha('novo-repete').trim();
function escolherRepete(b) {
  escolher(b);
  const caixa = $('novo-parcelas');
  if (caixa) caixa.hidden = repeteNovo() !== 'Parcelado';
  if (!caixa?.hidden) setTimeout(() => caixa.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 30);
  atualizarParcelasNovo();
}
const limitarVezesNovo = (v) => limitarVezes(v);
function mudarVezesNovo(passo) {
  const campo = $('novo-vezes');
  if (!campo) return;
  campo.value = limitarVezes((parseInt(campo.value, 10) || VEZES.padrao) + passo);
  atualizarParcelasNovo();
}
const modoNovo = () => (pegarEscolha('novo-modo').includes('cada') ? 'cada' : 'total');
/** A primeira parcela, já empurrada para a fatura seguinte se o cartão fechou. */
function inicioDasParcelas(recebe) {
  const data = pegar('novo-data');
  const empurrada = recebe ? null : dataDepoisDoFechamento(data, pegar('novo-forma'), diaDoFechamento());
  return { data, empurrada, inicio: empurrada || data };
}
function atualizarParcelasNovo() {
  const conta = $('novo-conta');
  if (!conta || repeteNovo() !== 'Parcelado') return;
  const recebe = tipoNovo === 'receita';
  const valor = pegarValor('valor-novo');
  const vezes = limitarVezes(parseInt(pegar('novo-vezes'), 10) || VEZES.padrao);
  if (!(valor > 0)) { conta.innerHTML = 'Digite o valor lá em cima que eu faço a conta.'; return; }
  const { empurrada, inicio } = inicioDasParcelas(recebe);
  const p = montarParcelas({ valor, vezes, modo: modoNovo(), dataInicial: inicio });
  if (!p.length) { conta.innerHTML = ''; return; }
  const mesAno = (iso) => `${MESES[Number(iso.slice(5, 7)) - 1].slice(0, 3).toLowerCase()}/${iso.slice(0, 4)}`;
  const total = p.reduce((s, x) => s + Math.round(x.valor * 100), 0) / 100;
  const diferente = p[p.length - 1].valor !== p[0].valor;
  conta.innerHTML = `<b><span class="dinheiro">${vezes}x de ${real(p[0].valor)}</span></b>${diferente ? ` <small>(a última, ${real(p[p.length - 1].valor)})</small>` : ''}
    <span class="parcelas-novo__fim">De ${mesAno(p[0].data)} a ${mesAno(p[p.length - 1].data)} · total <span class="dinheiro">${real(total)}</span></span>
    ${empurrada ? `<span class="parcelas-novo__fim">O cartão já fechou: a primeira cai na fatura de ${MESES[Number(empurrada.slice(5, 7)) - 1].toLowerCase()}.</span>` : ''}`;
}

/** Formulário de devedor. */
function formularioDevedor(v, pre) {
  return `
    <div class="secao-form__nome">A dívida</div>
    <div class="campo">
      <div class="campo__nome">Quem te deve?</div>
      <input id="${pre}-nome" value="${escapar(v.nome)}" placeholder="Nome da pessoa">
    </div>
    <div class="meia">
      <div class="campo">
        <div class="campo__nome">Quanto?</div>
        <input id="${pre}-valor" class="dinheiro" value="${(Number(v.valor)||0).toFixed(2).replace('.',',')}">
      </div>
      <div class="campo">
        <div class="campo__nome">Vence quando?</div>
        <input id="${pre}-venc" type="date" value="${v.pgtoPrevisto||''}">
      </div>
    </div>
    <div class="campo">
      <div class="campo__nome">Por causa de quê?</div>
      ${seletor(pre+'-tipo', LISTAS.tipoDevedor, v.tipo, 'Nenhum')}
    </div>

    <div class="secao-form__nome">Quitação</div>
    ${blocoDeQuitacao(v, pre)}
    <div class="campo">
      <div class="campo__nome">Te deve todo mês?</div>
      ${simNao(pre+'-recorrente', v.parouEm ? 'Não' : v.recorrente)}
    </div>
    <div class="campo">
      <div class="campo__nome campo__nome--ajuda">Deixar fora do saldo?
        <button type="button" class="ajudinha" onclick="explicarForaDoSaldo()" aria-label="O que é fora do saldo?">?</button></div>
      ${campoForaDaConta(pre+'-fora', v)}
    </div>

    <div class="secao-form__nome">Anotação</div>
    <div class="campo">
      <div class="campo__nome">Quer anotar mais alguma coisa?</div>
      <textarea id="${pre}-obs">${escapar(v.observacao)}</textarea>
    </div>`;
}

/**
 * Quitação num toque só: Pendente, Pago ou Perdoado.
 *
 * Eram três perguntas soltas (pagou quando, pagou como, perdoou?) e
 * mais o "soma no mês seguinte", que saiu: quem não paga agora aparece
 * em "Ainda devendo de meses antes", sem precisar somar nada.
 * A data do pagamento é a de hoje, ou a que já estava; "como pagou"
 * só aparece quando foi pago.
 */
function blocoDeQuitacao(v, pre) {
  const atual = v.pagouEm === '-' ? 'Perdoado' : v.pagouEm ? 'Pago' : 'Pendente';
  const pagoEm = v.pagouEm && v.pagouEm !== '-' ? v.pagouEm : '';
  return `
    <div class="campo">
      <div class="campo__nome">Como está?</div>
      <div class="opcoes" id="${pre}-quit" data-pago-em="${pagoEm}">
        ${['Pendente', 'Pago', 'Perdoado'].map((o) => `<button type="button"
          class="opcao ${o === atual ? 'ativo ativa' : ''}" onclick="escolherQuitacao(this, '${pre}')">${o}</button>`).join('')}
      </div>
    </div>
    <div class="campo" id="${pre}-quit-como" ${atual === 'Pago' ? '' : 'hidden'}>
      <div class="campo__nome">Pagou como?</div>
      ${seletor(pre+'-comopagou', LISTAS.formaDevedor, v.formaPgto, 'Nenhuma')}
    </div>`;
}

function escolherQuitacao(b, pre) {
  b.parentElement.querySelectorAll('button').forEach((o) => o.classList.remove('ativo', 'ativa'));
  b.classList.add('ativo', 'ativa');
  const como = $(pre + '-quit-como');
  if (como) como.hidden = b.textContent.trim() !== 'Pago';
}

/** O que guardar em pagouEm: '' pendente, '-' perdoado, a data se pago. */
function pagouEmDaQuitacao(pre) {
  const caixa = $(pre + '-quit');
  const escolha = pegarEscolha(pre + '-quit').trim();
  if (escolha === 'Perdoado') return '-';
  if (escolha === 'Pago') return caixa?.dataset.pagoEm || paraISO(hoje());
  return '';
}

function escolher(b) {
  b.parentElement.querySelectorAll('button').forEach((o)=>o.classList.remove('ativo'));
  b.classList.add('ativo');
  // Tocou na situação: daqui pra frente vale a escolha, não a automática.
  delete b.parentElement.dataset.auto;
  atualizarResumoNovo();
}

function abrir(id) {
  estado.escolhido = id;
  const x = achar(id);
  const recebe = D.receitas.includes(x);
  mostrarFolha(`
    <div class="folha__titulo">${x.descricao||'Lançamento'}</div>
    ${!recebe && estornado(x) ? `<div class="perigo"><p>
      Esse foi <b>estornado</b>: o dinheiro voltou, então ele não conta em
      nenhuma soma. Fica aqui só pra você lembrar que aconteceu.
    </p></div>` : ''}
    ${formulario(x, recebe, 'fol')}
    <button class="principal" onclick="salvar('fol')">Pode salvar</button>
    ${recebe ? '' : `<button class="secundario" style="width:100%;margin-top:10px"
        onclick="virarEstorno('${x.id}')">
        ${estornado(x) ? 'Desfazer o estorno' : 'Foi estornado'}</button>`}
    <div class="rodape-form">
      <button class="secundario" onclick="fecharFolha()">Deixa pra lá</button>
      <button class="apagar" onclick="excluir('${x.id}')">Apagar</button>
    </div>`);
}

/**
 * Estorno: a compra aconteceu e o dinheiro voltou.
 *
 * Apagar resolveria a conta, mas apagaria também a lembrança — e é
 * justamente o estorno que se quer conferir depois, na fatura, quando
 * a linha de crédito aparece do lado da cobrança. Então ele fica, com
 * selo próprio, e some das somas (quem decide isso é o calculos.js).
 *
 * Desfazer devolve para "Pendente", que é o estado neutro: quem estava
 * pago antes do estorno marca de novo num toque no selo.
 */
const estornado = (x) => texto(x?.status) === texto(ESTORNADO);

function virarEstorno(id) {
  const x = achar(id);
  if (!x) return;
  const voltou = estornado(x);
  const volta = voltaPraConferencia(id);
  x.status = voltou ? 'Pendente' : ESTORNADO;
  fecharFolha();
  estado.escolhido = null;
  mexeuNosDados(x);
  desenhar();
  if (volta) desenharConferencia();
  avisar(voltou ? 'Voltou a contar' : 'Estornado: não conta mais');
}

function pegar(id) { const e = $(id); return e ? e.value : ''; }
function pegarEscolha(id) { const e = document.querySelector('#' + id + ' .ativo'); return e ? e.textContent : ''; }
function pegarValor(id) { return Number(String(pegar(id)).replace(/\./g,'').replace(',','.')) || 0; }

function salvar(pre) {
  const x = achar(estado.escolhido);
  if (!x) return;
  const recebe = D.receitas.includes(x);
  const novo = {
    data: pegar(pre+'-data'),
    valor: pegarValor(pre+'-valor'),
    descricao: pegar(pre+'-desc'),
    status: pegarEscolha(pre+'-situacao') || x.status,
    categoria: pegar(pre+'-cat'),
    fixa: pegarEscolha(pre+'-fixa'),
    foraDaConta: pegarForaDaConta(pre+'-fora'),
    observacao: pegar(pre+'-obs'),
    ...($(pre+'-repor') ? { repor: texto(pegarEscolha(pre+'-repor')) === 'sim' ? 'Sim' : 'Não' } : {}),
    ...(recebe ? { origem: pegar(pre+'-origem') } : { formaPgto: pegar(pre+'-forma') }),
  };
  const tipo = recebe ? 'receitas' : 'despesas';
  if (perguntarRenomearParcela(tipo, x, novo)) return;
  guardarComSerie(tipo, x, novo);
}

/**
 * Parcela antiga (sem o código da compra) que vai ser editada: as irmãs
 * ganham um código igual antes, para mudar o nome ou a categoria desta
 * não separar ela da compra.
 */
function amarrarCompra(tipo, x) {
  if (x.compra || !parcelaDe(x)) return [];
  const irmas = irmasDaParcela(D[tipo], x);
  if (!irmas.length) return [];
  const compra = novoCodigoDaCompra();
  for (const y of [x, ...irmas]) { y.compra = compra; carimbar(y); }
  return irmas;
}

/** Mudou o nome de uma parcela: só desta, ou de todas da compra? Devolve true se abriu a pergunta. */
let renomeioPendente = null;
function perguntarRenomearParcela(tipo, x, novo) {
  if (segueFixo(tipo, x) || !parcelaDe(x)) return false;
  const amarradas = amarrarCompra(tipo, x);
  if (amarradas.length) mexeuNosDados(...amarradas);
  const nomeNovo = nomeSemParcela(novo.descricao);
  const irmas = irmasDaParcela(D[tipo], x);
  if (!irmas.length || !nomeNovo || nomeNovo === nomeSemParcela(x.descricao)) return false;
  renomeioPendente = { tipo, id: x.id, novo };
  mostrarFolha(`
    <div class="folha__titulo">Mudar o nome da compra?</div>
    <p class="explica">Você trocou o nome de <b>${escapar(nomeSemParcela(x.descricao))}</b> para <b>${escapar(nomeNovo)}</b>. Mudo só nesta parcela ou em todas as ${irmas.length + 1} parcelas da compra?</p>
    <button class="principal" onclick="aplicarRenomeio('todas')">Em todas as parcelas</button>
    <button class="secundario" style="width:100%;margin-top:10px" onclick="aplicarRenomeio('so')">Só nesta</button>
    <div class="rodape-form"><button class="secundario" onclick="fecharFolha()">Deixa pra lá</button></div>`);
  return true;
}

function aplicarRenomeio(modo) {
  const r = renomeioPendente; renomeioPendente = null;
  if (!r) return;
  const x = (D[r.tipo] || []).find((y) => y.id === r.id);
  if (!x) { fecharFolha(); return; }
  if (modo === 'todas') {
    const irmas = irmasDaParcela(D[r.tipo], x);
    r.novo.descricao = renomearParcela(x.descricao, r.novo.descricao);
    for (const y of irmas) { y.descricao = renomearParcela(y.descricao, r.novo.descricao); carimbar(y); }
    mexeuNosDados(...irmas);
    terminarEdicao(r.tipo, x, r.novo, '');
    avisar(`Mudei o nome das ${irmas.length + 1} parcelas`);
  } else terminarEdicao(r.tipo, x, r.novo, '');
}

/**
 * O "salvar" dos três tipos, sabendo de série.
 *
 * Se era fixo e mudou algo que é de todo mês (valor, nome, dia...),
 * pergunta como na agenda: só este mês ou este e os próximos. Se
 * desmarcou "todo mês", os meses seguintes saem.
 */
let edicaoPendente = null;
function guardarComSerie(tipo, x, novo) {
  if (segueFixo(tipo, x) && ehFixo(tipo, novo) && mudouNaSerie(tipo, x, novo)) {
    edicaoPendente = { tipo, id: x.id, novo };
    mostrarFolha(`
      <div class="folha__titulo">Esse se repete todo mês</div>
      <p class="explica">Mudar só em ${mesPorExtenso(x)} ou daqui pra frente também?</p>
      <button class="principal" onclick="aplicarEdicao('so')">Só este mês</button>
      <button class="secundario" style="width:100%;margin-top:10px" onclick="aplicarEdicao('proximos')">Este e os próximos</button>
      <div class="rodape-form"><button class="secundario" onclick="fecharFolha()">Deixa pra lá</button></div>`);
    return;
  }
  terminarEdicao(tipo, x, novo, '');
}

function aplicarEdicao(modo) {
  const e = edicaoPendente; edicaoPendente = null;
  if (!e) return;
  const x = (D[e.tipo] || []).find((y) => y.id === e.id);
  if (x) terminarEdicao(e.tipo, x, e.novo, modo);
}

const mesDeHoje = () => paraISO(hoje()).slice(0, 7);
/** O mês mais adiante que interessa agora: o de hoje ou o que está aberto. */
function mesMaisLonge() {
  const h = hoje();
  const { ano, mes } = doIndice(Math.max(indiceDoMes(h.getFullYear(), h.getMonth() + 1), indiceDoMes(estado.ano, estado.mes + 1)));
  return `${ano}-${String(mes).padStart(2, '0')}`;
}
function terminarEdicao(tipo, x, novo, modo) {
  const volta = voltaPraConferencia(x.id);
  const { remover, mexidos, fez } = salvarNaSerie(D, tipo, x, novo, { modo, ate: mesMaisLonge() });
  for (const id of remover) apagarDaLista(D[tipo], tipo, id);
  const aviso = {
    so: 'Salvei só neste mês',
    proximos: mexidos.length > 1 ? 'Salvei neste e nos próximos meses' : '',
    parou: 'Salvei. Ele parou de se repetir',
    voltou: 'Salvei. Agora ele se repete todo mês',
  }[fez] || 'Pronto, salvei';
  if (tipo === 'devedores' && novo.__pagou !== undefined) {
    const pagouEm = novo.__pagou; delete x.__pagou;
    if (x.somadoEm && pagouEm) { fecharFolha(); estado.escolhido = null; pagouOAtrasado(x, pagouEm); return; }
    x.pagouEm = pagouEm;
  }
  fecharFolha();
  estado.escolhido = null;
  mexeuNosDados(...mexidos);
  desenhar();
  if (volta) desenharConferencia();
  avisar(aviso);
}

/** Tem mês depois deste na série (trazido ou que ainda vai vir)? */

function mesPorExtenso(x) {
  const iso = x.data || x.pgtoPrevisto || '';
  const m = Number(iso.slice(5, 7));
  return m ? MESES[m - 1].toLowerCase() : 'este mês';
}

function salvarDevedor(pre) {
  const v = D.devedores.find((d) => d.id === estado.escolhido);
  if (!v) return;
  const pagouEm = pagouEmDaQuitacao(pre);
  const novo = {
    nome: pegar(pre+'-nome'),
    valor: pegarValor(pre+'-valor'),
    pgtoPrevisto: pegar(pre+'-venc'),
    tipo: pegar(pre+'-tipo'),
    formaPgto: pagouEm && pagouEm !== '-' ? pegar(pre+'-comopagou') : '',
    recorrente: pegarEscolha(pre+'-recorrente'),
    foraDaConta: pegarForaDaConta(pre+'-fora'),
    observacao: pegar(pre+'-obs'),
    // A quitação é de cada mês; terminarEdicao aplica (e trata o
    // atrasado que já foi somado).
    __pagou: pagouEm,
  };
  guardarComSerie('devedores', v, novo);
}

function abrirDevedor(id) {
  estado.escolhido = id;
  const v = D.devedores.find((d) => d.id === id);
  mostrarFolha(`
    <div class="folha__titulo">${escapar(v.nome) || 'Devedor'}</div>
    ${formularioDevedor(v, 'dev')}
    <button class="principal" onclick="salvarDevedor('dev')">Pode salvar</button>
    <div class="rodape-form">
      <button class="secundario" onclick="fecharFolha()">Deixa pra lá</button>
      <button class="apagar" onclick="excluirDevedor('${id}')">Apagar</button>
    </div>`);
}

/**
 * Apagar de verdade: tirar daqui E deixar o bilhete.
 *
 * Tirar da lista não basta quando existe banco. Para o banco, um
 * lançamento que some do arquivo é só um lançamento que este aparelho
 * ainda não conhece — e na sincronia seguinte ele volta, inteirinho.
 * O bilhete é o que diz "este aqui eu apaguei, na hora tal"; é com
 * ele que a exclusão viaja para os outros aparelhos.
 *
 * O redesenho da 4.0 levou junto quem escrevia esse bilhete, e desde
 * então apagar era só esconder. Dava para não perceber até a varredura
 * da 4.8 começar a trazer de volta na mesma hora: o lançamento piscava
 * e voltava.
 */
function apagarDaLista(lista, tipo, id) {
  const i = lista.findIndex((x) => x.id === id);
  if (i < 0) return false;
  lista.splice(i, 1);
  registrarRemocao(D, tipo, id);
  return true;
}

/**
 * Apagar um fixo pergunta como na agenda: só este mês, ou este e os
 * próximos. Devolve true se abriu a pergunta (quem chamou para aí).
 */
function perguntarApagarSerie(tipo, x) {
  if (!segueFixo(tipo, x)) return false;
  mostrarFolha(`
    <div class="folha__titulo">Esse se repete todo mês</div>
    <p class="explica">Apagar só o de ${mesPorExtenso(x)} ou daqui pra frente também?</p>
    <button class="apagar" style="width:100%" onclick="apagarDaSerieAgora('${tipo}','${x.id}','so')">Só este mês</button>
    <button class="apagar" style="width:100%;margin-top:10px" onclick="apagarDaSerieAgora('${tipo}','${x.id}','proximos')">Este e os próximos</button>
    <div class="rodape-form"><button class="secundario" onclick="fecharFolha()">Deixa pra lá</button></div>`);
  return true;
}

function apagarDaSerieAgora(tipo, id, modo) {
  const x = (D[tipo] || []).find((y) => y.id === id);
  if (!x) { fecharFolha(); return; }
  const volta = voltaPraConferencia(id);
  const { remover, mexidos } = apagarDaSerie(D, tipo, x, modo);
  for (const r of remover) apagarDaLista(D[tipo], tipo, r);
  if (tipo === 'devedores') {
    for (const v of D.devedores) if (remover.includes(v.somadoEm)) { v.somadoEm = ''; carimbar(v); mexidos.push(v); }
  }
  fecharFolha();
  estado.escolhido = null;
  mexeuNosDados(...mexidos);
  desenhar();
  if (volta) desenharConferencia();
  avisar(modo === 'so' ? 'Apaguei só este mês'
    : remover.length > 1 ? `Apaguei este e os próximos (${remover.length})` : 'Apaguei. Ele não vem mais nos próximos meses');
}

/** Apaga um que não se repete mais. Se ele vinha de um fixo, o mês não volta. */
function apagarSozinho(tipo, id) {
  const x = (D[tipo] || []).find((y) => y.id === id);
  if (!x) return;
  const { remover, mexidos } = apagarDaSerie(D, tipo, x, 'so');
  for (const r of remover) apagarDaLista(D[tipo], tipo, r);
  mexeuNosDados(...mexidos);
}
function excluirDevedor(id) {
  if (perguntarApagarSerie('devedores', D.devedores.find((v) => v.id === id))) return;
  apagarSozinho('devedores', id);
  // Se este era o mês que tinha recebido um atrasado somado, o
  // atrasado volta a ser cobrado onde estava.
  for (const v of D.devedores) {
    if (v.somadoEm === id) { v.somadoEm = ''; mexeuNosDados(carimbar(v)); }
  }
  fecharFolha(); estado.escolhido = null; mexeuNosDados(); desenhar();
  avisar('Apaguei');
}

/**
 * Apagar uma parcela pergunta: só esta, ou esta e as próximas da mesma
 * compra. Devolve true se abriu a pergunta (quem chamou para aí).
 */
function perguntarApagarParcela(tipo, x) {
  const p = parcelaDe(x);
  if (!p) return false;
  const proximas = proximasParcelas(D[tipo], x);
  // As já pagas (adiantadas) ficam: apagar dinheiro que já saiu só vale apontando uma por uma.
  const pendentes = proximas.filter((y) => !jaPaga(y));
  const pagas = proximas.length - pendentes.length;
  const paga = jaPaga(x);
  if (!pendentes.length && !paga) return false;
  const recebe = tipo === 'receitas';
  const qual = p.n ? `É a <b>${p.n}ª${p.de ? ` de ${p.de}` : ''}</b>.` : 'É uma parcela de uma compra.';
  const avisoPaga = paga ? `<p class="explica explica--alerta"><b>Essa já está ${recebe ? 'recebida' : 'paga'}.</b> Apagar faz o saldo ${recebe ? 'descer' : 'subir'} ${real(x.valor)}, como se esse dinheiro não tivesse ${recebe ? 'entrado' : 'saído'}.</p>` : '';
  const avisoPagas = pendentes.length && pagas ? `<p class="explica">${pagas === 1 ? 'Uma das próximas já está paga e fica' : `${pagas} das próximas já estão pagas e ficam`} (foi adiantada).</p>` : '';
  mostrarFolha(`
    <div class="folha__titulo">Essa é uma parcela</div>
    <p class="explica">${qual}${pendentes.length ? ' Quer apagar só ela ou ela e as próximas também?' : ''}</p>
    ${avisoPaga}${avisoPagas}
    <button class="apagar" style="width:100%" onclick="apagarParcelasAgora('${tipo}','${x.id}','so')">${pendentes.length ? 'Só esta parcela' : 'Apagar mesmo assim'}</button>
    ${pendentes.length ? `<button class="apagar" style="width:100%;margin-top:10px" onclick="apagarParcelasAgora('${tipo}','${x.id}','proximas')">Esta e as próximas (${pendentes.length + 1} parcelas)</button>` : ''}
    <div class="rodape-form"><button class="secundario" onclick="fecharFolha()">Deixa pra lá</button></div>`);
  return true;
}

function apagarParcelasAgora(tipo, id, modo) {
  const x = (D[tipo] || []).find((y) => y.id === id);
  if (!x) { fecharFolha(); return; }
  const proximas = modo === 'proximas' ? proximasParcelas(D[tipo], x) : [];
  const sair = [x, ...proximas.filter((y) => !jaPaga(y))];
  const ficaram = proximas.length - (sair.length - 1);
  const volta = voltaPraConferencia(id);
  for (const y of sair) apagarSozinho(tipo, y.id);
  fecharFolha();
  estado.escolhido = null;
  mexeuNosDados();
  desenhar();
  if (volta) desenharConferencia();
  avisar((sair.length > 1 ? `Apaguei ${sair.length} parcelas` : 'Apaguei só esta parcela')
    + (ficaram ? ` · ${ficaram === 1 ? 'a paga ficou' : `as ${ficaram} pagas ficaram`}` : ''));
}

function excluir(id) {
  const ehReceita = D.receitas.some((x) => x.id === id);
  if (perguntarApagarSerie(ehReceita ? 'receitas' : 'despesas', achar(id))) return;
  if (perguntarApagarParcela(ehReceita ? 'receitas' : 'despesas', achar(id))) return;
  const volta = voltaPraConferencia(id);
  apagarSozinho(ehReceita ? 'receitas' : 'despesas', id);
  fecharFolha();
  estado.escolhido = null;
  mexeuNosDados();
  desenhar();
  if (volta) desenharConferencia();
  avisar('Apaguei');
}

/* ---------------- novo lançamento ---------------- */
let tipoNovo = 'receita';

/**
 * O botão de adicionar não é o mesmo em toda tela.
 *
 * Em Despesas ele só lança despesa; em Receitas, só receita. Em
 * Investimento ele abre as três operações que existem lá, como no app
 * original. Assim ninguém lança uma receita sem querer estando na
 * tela de despesas.
 */
function abrirNovo() {
  if (estado.tela === 'devedores') return abrirNovoDevedor();
  if (estado.tela === 'investir') return abrirMenuInvestir();
  if (estado.tela === 'despesas') tipoNovo = 'despesa';
  else if (estado.tela === 'receitas') tipoNovo = 'receita';
  else tipoNovo = 'despesa';
  desenharNovo();
  setTimeout(() => $('valor-novo')?.focus(), 480);
}

function trocarTipoNovo(t) {
  tipoNovo = t;
  desenharNovo();
}

function desenharNovo() {
  const recebe = tipoNovo === 'receita';
  // Fora de Receitas e Despesas a pessoa escolhe entre entrada e
  // saída: nessas duas, a tela já disse o que é. (No computador o
  // botão de adicionar aparece em todas as telas.)
  const podeEscolherTipo = !['receitas','despesas'].includes(estado.tela);
  const vazio = { data: `${estado.ano}-${String(estado.mes+1).padStart(2,'0')}-${String(hoje().getDate()).padStart(2,'0')}`, fixa: 'Não' };
  mostrarFolha(`
    <div class="folha__titulo">${podeEscolherTipo ? 'O que aconteceu?' : (recebe ? 'Entrou dinheiro' : 'Saiu dinheiro')}</div>
    ${podeEscolherTipo ? `<div class="duo" style="margin-bottom:4px">
      <button class="${recebe?'ativo':''}" onclick="trocarTipoNovo('receita')">Entrou dinheiro</button>
      <button class="${recebe?'':'ativo'}" onclick="trocarTipoNovo('despesa')">Saiu dinheiro</button>
    </div>` : ''}
    <div class="valorao">
      <span class="valorao__moeda">R$</span>
      <input class="valorao__numero dinheiro" id="valor-novo" inputmode="numeric"
             placeholder="0,00" value="" autocomplete="off">
      <div class="valorao__dica">vai digitando, eu começo pelos centavos</div>
    </div>
    ${formularioNovo(vazio, recebe)}
    <button class="principal" onclick="gravarNovo()">Pode salvar</button>
    <div class="rodape-form">
      <button class="secundario" onclick="fecharFolha()">Deixa pra lá</button>
    </div>`);
  $('valor-novo')?.addEventListener('input', atualizarParcelasNovo);
  atualizarResumoNovo();
}

/**
 * Autocompletar do "O que foi?".
 *
 * Quase tudo que se lança já foi lançado antes: o Tiktok, o Spotify, o
 * salário. Então, a partir da segunda letra, o app procura nos
 * lançamentos do mesmo tipo (despesa em despesa, receita em receita) e
 * mostra até três parecidos. Um toque copia o nome, o tipo, como pagou
 * (ou de quem veio) e o valor, se o valor ainda estiver vazio.
 *
 * As sugestões são uma fileira de fichas logo abaixo do campo, e não
 * uma lista que desce por cima do formulário: no celular, com o teclado
 * aberto, uma lista assim tampava a tela inteira. A fileira tem uma
 * linha só e rola para o lado. O campo também desliga a sugestão do
 * próprio navegador (autocomplete="off"), senão apareciam duas listas.
 */
let sugestoesAtuais = [];

const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
// "Mercado Livre (2/3)" e "Mercado Livre (3/3)" são o mesmo lançamento.
const semParcela = (s) => String(s || '').replace(/\s*\(\d+\/\d+\)\s*$/, '').trim();

function sugerirDescricao(pre) {
  const campo = $(pre + '-desc');
  const caixa = $(pre + '-sug');
  if (!campo || !caixa) return;
  const busca = semAcento(campo.value);
  if (busca.length < 2) { esconderSugestoes(pre, true); return; }
  const lista = tipoNovo === 'receita' ? D.receitas : D.despesas;
  // Um por nome: o mais recente, que é o jeito como a pessoa lança hoje.
  const porNome = new Map();
  for (const x of lista) {
    const nome = semParcela(x.descricao);
    const chave = semAcento(nome);
    if (!chave || chave === '(sem descricao)' || !chave.includes(busca)) continue;
    const ja = porNome.get(chave);
    if (!ja) porNome.set(chave, { nome, x, vezes: 1, comeca: chave.startsWith(busca) });
    else { ja.vezes++; if ((x.data || '') > (ja.x.data || '')) { ja.x = x; ja.nome = nome; } }
  }
  sugestoesAtuais = [...porNome.values()]
    // Só some quando o campo já está escrito igualzinho: "mae" ainda
    // sugere "Mãe", que traz o tipo e a forma junto.
    .filter((s) => s.nome !== campo.value.trim())
    .sort((a, b) => (b.comeca - a.comeca) || (b.vezes - a.vezes))
    .slice(0, 3);
  if (!sugestoesAtuais.length) { esconderSugestoes(pre, true); return; }
  caixa.innerHTML = sugestoesAtuais.map((s, i) => {
    const detalhe = s.x.categoria || (tipoNovo === 'receita' ? s.x.origem : s.x.formaPgto) || '';
    return `<button type="button" class="ficha" role="option"
      onpointerdown="event.preventDefault()" onclick="usarSugestao('${pre}', ${i})">
      ${escapar(s.nome)}${detalhe ? `<small>${escapar(detalhe)}</small>` : ''}</button>`;
  }).join('');
}

/** Some com as fichas. Ao sair do campo, espera o toque numa ficha terminar. */
function esconderSugestoes(pre, agora) {
  const limpar = () => { const c = $(pre + '-sug'); if (c) c.innerHTML = ''; };
  if (agora) limpar(); else setTimeout(limpar, 150);
}

/** Marca uma opção de um seletor pelo valor, como se a pessoa tivesse tocado nela. */
function marcarNoSeletor(id, valor) {
  const input = $(id);
  const caixa = input && input.closest('.opcoes');
  if (!caixa || !valor) return;
  const botao = [...caixa.querySelectorAll('.opcao')].find((b) => texto(b.dataset.valor) === texto(valor));
  if (botao) escolherOpcao(botao);
}

function usarSugestao(pre, i) {
  const s = sugestoesAtuais[i];
  if (!s) return;
  const x = s.x;
  $(pre + '-desc').value = s.nome;
  marcarNoSeletor(pre + '-cat', x.categoria);
  if (tipoNovo === 'receita') { const o = $(pre + '-origem'); if (o && !o.value) o.value = x.origem || ''; }
  else marcarNoSeletor(pre + '-forma', x.formaPgto);
  const valor = $('valor-novo');
  if (valor && !pegarValor('valor-novo') && Number(x.valor)) {
    valor.value = Number(x.valor).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  esconderSugestoes(pre, true);
  atualizarResumoNovo();
}

function gravarNovo() {
  const recebe = tipoNovo === 'receita';
  if (repeteNovo() === 'Parcelado') return gravarNovoParcelado(recebe);
  const item = {
    id: novoId(recebe ? 'r' : 'd', recebe ? D.receitas : D.despesas),
    data: pegar('novo-data'),
    valor: pegarValor('valor-novo'),
    descricao: pegar('novo-desc') || '(sem descrição)',
    status: pegarEscolha('novo-situacao') || situacaoAutomatica(recebe),
    categoria: pegar('novo-cat'),
    fixa: repeteNovo() === 'Todo mês' ? 'Sim' : 'Não',
    foraDaConta: pegarForaDaConta('novo-fora'),
    observacao: pegar('novo-obs'),
  };
  let movido = false;
  if (recebe) { item.origem = pegar('novo-origem'); D.receitas.push(item); }
  else {
    item.formaPgto = pegar('novo-forma');
    movido = aplicarFechamento(item, diaDoFechamento());
    D.despesas.push(item);
  }
  completarSerie(D, recebe ? 'receitas' : 'despesas', item, mesDeHoje());
  const [a, m] = item.data.split('-').map(Number);
  estado.ano = a; estado.mes = m - 1;
  fecharFolha();
  mexeuNosDados(item);
  desenhar();
  avisar(movido ? avisoDoFechamento(1, item.data) : (recebe ? 'Anotei essa entrada' : 'Anotei esse gasto'));
}

/**
 * "Repete? Parcelado": uma parcela em cada mês, com "(1/12)" no nome.
 * A primeira ganha a situação do formulário (paga, se foi hoje no Pix);
 * as outras ficam pendentes. No crédito, se o cartão já fechou, todas
 * andam um mês junto com a primeira (era a regra do antigo "Parcelar").
 */
function gravarNovoParcelado(recebe) {
  const valor = pegarValor('valor-novo');
  if (!(valor > 0)) { avisar('Falta o valor'); $('valor-novo')?.focus(); return; }
  const vezes = limitarVezes(parseInt(pegar('novo-vezes'), 10) || VEZES.padrao);
  const { data, empurrada, inicio } = inicioDasParcelas(recebe);
  const parcelas = montarParcelas({ valor, vezes, modo: modoNovo(), dataInicial: inicio });
  if (!parcelas.length) { avisar('Falta a data'); return; }
  const lista = recebe ? D.receitas : D.despesas;
  const situacao = pegarEscolha('novo-situacao') || situacaoAutomatica(recebe);
  const obs = empurrada ? notaDaCompra(pegar('novo-obs'), data) : pegar('novo-obs');
  const criadas = [];
  const compra = novoCodigoDaCompra();
  for (const p of parcelas) {
    const item = {
      id: novoId(recebe ? 'r' : 'd', lista),
      compra,
      data: p.data,
      valor: p.valor,
      descricao: nomeDaParcela(pegar('novo-desc'), p.n, p.de),
      status: p.n === 1 && !empurrada ? situacao : 'Pendente',
      categoria: pegar('novo-cat'),
      fixa: 'Não',
      foraDaConta: pegarForaDaConta('novo-fora'),
      observacao: obs,
      ...(recebe ? { origem: pegar('novo-origem') } : { formaPgto: pegar('novo-forma') }),
    };
    lista.push(item);
    criadas.push(item);
  }
  const [a, m] = parcelas[0].data.split('-').map(Number);
  estado.ano = a; estado.mes = m - 1;
  fecharFolha();
  mexeuNosDados(...criadas);
  desenhar();
  avisar(empurrada
    ? `As ${vezes} parcelas começam na fatura de ${MESES[m - 1].toLowerCase()}`
    : `Lancei ${vezes}x de ${real(parcelas[0].valor)}`);
}

function abrirNovoDevedor() {
  estado.escolhido = null;
  const vazio = { pgtoPrevisto: `${estado.ano}-${String(estado.mes+1).padStart(2,'0')}-${String(hoje().getDate()).padStart(2,'0')}`, recorrente: 'Não' };
  mostrarFolha(`
    <div class="folha__titulo">Quem ficou te devendo?</div>
    ${formularioDevedor(vazio, 'novodev')}
    <button class="principal" onclick="gravarNovoDevedor()">Pode salvar</button>
    <div class="rodape-form"><button class="secundario" onclick="fecharFolha()">Deixa pra lá</button></div>`);
}

function gravarNovoDevedor() {
  D.devedores.push({
    id: novoId('v', D.devedores),
    nome: pegar('novodev-nome') || '(sem nome)',
    valor: pegarValor('novodev-valor'),
    pgtoPrevisto: pegar('novodev-venc'),
    tipo: pegar('novodev-tipo'),
    formaPgto: pagouEmDaQuitacao('novodev') && pagouEmDaQuitacao('novodev') !== '-' ? pegar('novodev-comopagou') : '',
    recorrente: pegarEscolha('novodev-recorrente'),
    foraDaConta: pegarForaDaConta('novodev-fora'),
    observacao: pegar('novodev-obs'),
    pagouEm: pagouEmDaQuitacao('novodev'),
  });
  completarSerie(D, 'devedores', D.devedores.at(-1), mesDeHoje());
  fecharFolha(); mexeuNosDados(); desenhar(); avisar('Anotei quem te deve');
}

/* ===================================================================
   Investimento: três operações, como no app original.

   Elas não são lançamentos soltos, cada uma cai onde tem que cair:
     Aporte    vira uma DESPESA de categoria "Investimentos"
     Retirada  vira uma RECEITA de categoria "Investimento", origem "Retirada"
     Rendimento é o único que mora na própria aba, porque esse dinheiro
                não passa pela conta.
   =================================================================== */
function abrirMenuInvestir() {
  mostrarFolha(`
    <div class="folha__titulo">O que rolou?</div>
    <div class="pilha" style="margin-bottom:8px">
      <button class="cartao" onclick="operacaoInvestir('aporte')">
        <span class="pastilha pastilha--menta">${icone('desce')}</span>
        <span class="cartao__meio">
          <span class="chave__nome">Guardei um dinheiro</span>
          <span class="chave__sub">Sai da sua conta e vai pro investimento</span>
        </span>
      </button>
      <button class="cartao" onclick="operacaoInvestir('retirada')">
        <span class="pastilha pastilha--ouro">${icone('sobe')}</span>
        <span class="cartao__meio">
          <span class="chave__nome">Peguei de volta</span>
          <span class="chave__sub">Sai do investimento e cai na sua conta</span>
        </span>
      </button>
      <button class="cartao" onclick="operacaoInvestir('rendimento')">
        <span class="pastilha pastilha--verde">${icone('subindo')}</span>
        <span class="cartao__meio">
          <span class="chave__nome">Rendeu</span>
          <span class="chave__sub">O que o dinheiro fez sozinho, sem você mexer</span>
        </span>
      </button>
    </div>`);
}

/* ---------------- repor o que saiu do cofrinho ---------------- */

/** O bloco do Investir: cada retirada que falta voltar, com a barrinha. */
function blocoPraRepor() {
  const p = praRepor(D);
  if (!p.abertos.length) return '';
  const pct = p.total ? Math.round(p.reposto / p.total * 100) : 0;
  return `<section class="repor">
    <div class="repor__topo">
      <span><span class="rotulo">Pra repor</span>
        <span class="repor__valor dinheiro">${real(p.falta)}</span></span>
      ${p.abertos.length > 1 ? `<button class="ficha" onclick="reporRetiradas()">Repor tudo</button>` : ''}
    </div>
    <div class="repor__barra" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"
      aria-label="Quanto já voltou"><i style="width:${pct}%"></i></div>
    <p class="repor__frase">${p.reposto > 0
      ? `Já voltaram <b class="dinheiro">${real(p.reposto)}</b>. Continua assim!`
      : 'Saiu do cofrinho e ainda não voltou. Vale repor aos poucos.'}</p>
    ${p.abertos.map((i) => `<div class="repor__item">
      <button class="repor__nome" onclick="abrirInvestimento('rt:${i.id}')">
        <b>${escapar(nomeDaRetirada(i.descricao))}</b>
        <small>${bonito(i.data).slice(0, 5)} · ${i.reposto > 0
          ? `faltam ${real(i.falta)} de ${real(i.valor)}` : real(i.valor)}</small>
      </button>
      <button class="ficha" onclick="reporRetiradas('${i.id}')">Repor</button>
    </div>`).join('')}
  </section>`;
}

/** Abre o "guardar" já com o valor; sem id, repõe tudo que falta. */
function reporRetiradas(id) {
  const { abertos } = praRepor(D);
  const alvo = id ? abertos.filter((i) => i.id === id) : abertos;
  if (!alvo.length) { avisar('Esse já voltou pro cofrinho'); return; }
  operacaoInvestir('aporte', {
    repoe: alvo.map((i) => i.id),
    valor: alvo.reduce((t, i) => t + Math.round(i.falta * 100), 0) / 100,
    descricao: alvo.length === 1 ? `Repor: ${nomeDaRetirada(alvo[0].descricao)}` : 'Repor o cofrinho',
  });
}

/** Lembrete no Início, só no mês de hoje e só se couber com folga. */
function conviteDeRepor(p) {
  const h = hoje();
  if (estado.ano !== h.getFullYear() || estado.mes !== h.getMonth()) return '';
  if (lerGuardado('cf:reporDepois', '') > paraISO(h)) return '';
  const i = sugestaoDeRepor(D, { folga: Math.min(p.sobraSemDevedores, p.sobra), saldo: p.saldo });
  if (!i) return '';
  return `<div class="convite">
    <span class="pastilha pastilha--verde">${icone('porco')}</span>
    <span class="convite__meio">
      <b>Que tal repor ${real(i.falta)}?</b>
      <span>${escapar(nomeDaRetirada(i.descricao))}, do cofrinho. Cabe no seu mês.</span>
    </span>
    <button class="botao-pagar" onclick="reporRetiradas('${i.id}')">Repor</button>
    <button class="convite__x" onclick="deixarReporPraDepois()" aria-label="Lembrar daqui a uma semana">×</button>
  </div>`;
}
function deixarReporPraDepois() {
  const h = hoje();
  guardar('cf:reporDepois', paraISO(new Date(h.getFullYear(), h.getMonth(), h.getDate() + 7)));
  desenhar();
  avisar('Beleza, lembro daqui a uma semana');
}

/** Enquanto digita a retirada: como fica a meta depois. */
function mostrarEfeitoDaRetirada() {
  const caixa = $('inv-efeito');
  if (!caixa) return;
  const meta = D.config.metaInvestimento || 0;
  const valor = pegarValor('valor-novo');
  const falta = meta - (totalInvestido() - valor);
  caixa.textContent = !valor ? 'Eu lanço em Receitas pra você, já como recebido.'
    : meta && falta > 0 ? `Depois disso, faltam ${real(falta)} pra sua meta de ${real(meta)}.`
    : `Depois disso, ficam ${real(Math.max(0, totalInvestido() - valor))} guardados.`;
}

/**
 * O "Pra repor" descendo: o número conta de `de` até `para` e a
 * barrinha enche junto. Se zerou, vira a comemoração.
 */
function mostrarReposicaoDescendo(de, para, abateu) {
  if (para <= 0) { comemorarReposicao(); return; }
  const p = praRepor(D);
  const pctDe = p.total ? Math.max(0, Math.round((p.reposto - abateu) / p.total * 100)) : 0;
  const pctPara = p.total ? Math.round(p.reposto / p.total * 100) : 0;
  document.querySelectorAll('.aviso').forEach((v) => v.remove());
  mostrarFolha(`<div class="repor-desce">
    <span class="repor-festa__porco">${icone('porco', 40)}</span>
    <div class="rotulo">Pra repor</div>
    <div class="repor-desce__valor dinheiro" id="repor-contador">${real(de)}</div>
    <div class="repor-desce__menos dinheiro">− ${real(abateu)}</div>
    <div class="repor__barra"><i id="repor-enche" style="width:${pctDe}%"></i></div>
    <p class="explica">Voltou pro cofrinho. Faltam <b class="dinheiro">${real(para)}</b>.</p>
    <button class="principal" onclick="fecharFolha()">Boa!</button>
  </div>`);
  const caixa = $('repor-contador');
  const parado = matchMedia('(prefers-reduced-motion: reduce)').matches;
  requestAnimationFrame(() => { const b = $('repor-enche'); if (b) b.style.width = pctPara + '%'; });
  if (parado) { caixa.textContent = real(para); return; }
  const inicio = performance.now(), dura = 1100;
  const passo = (t) => {
    if (!caixa.isConnected) return;
    const k = Math.min(1, (t - inicio) / dura);
    const suave = 1 - Math.pow(1 - k, 3);
    caixa.textContent = real(Math.round((de - (de - para) * suave) * 100) / 100);
    if (k < 1) requestAnimationFrame(passo);
  };
  setTimeout(() => requestAnimationFrame(passo), 250);
}

/** Zerou: a comemoração. */
function comemorarReposicao() {
  mostrarFolha(`<div class="repor-festa">
    <span class="repor-festa__porco">${icone('porco', 44)}</span>
    <div class="folha__titulo">Voltou tudo pro cofrinho!</div>
    <p class="explica">Você repôs o que tinha tirado. Agora são <b class="dinheiro">${real(totalInvestido())}</b> guardados.</p>
    <button class="principal" onclick="fecharFolha()">Boa!</button>
  </div>`);
}

let reposicaoAberta = null;
function operacaoInvestir(qual, repor = null) {
  reposicaoAberta = repor;
  const hojeIso = paraISO(hoje());
  const titulos = { aporte: 'Guardar um dinheiro', retirada: 'Pegar de volta', rendimento: 'O que rendeu' };
  const dicas = {
    aporte: 'Eu lanço em Despesas pra você, já como pago.',
    retirada: 'Eu lanço em Receitas pra você, já como recebido.',
    rendimento: 'Esse fica só aqui, porque o dinheiro nem passou pela sua conta.',
  };
  mostrarFolha(`
    <div class="folha__titulo">${titulos[qual]}</div>
    <div class="valorao">
      <span class="valorao__moeda">R$</span>
      <input class="valorao__numero dinheiro" id="valor-novo" inputmode="numeric"
             placeholder="0,00" value="${repor ? repor.valor.toFixed(2).replace('.', ',') : ''}" autocomplete="off"
             ${qual === 'retirada' ? 'oninput="mostrarEfeitoDaRetirada()"' : ''}>
      <div class="valorao__dica" id="${qual === 'retirada' ? 'inv-efeito' : 'inv-dica'}">${repor ? 'Pode repor só uma parte, se quiser.' : dicas[qual]}</div>
    </div>
    <div class="campo">
      <div class="campo__nome">Quando foi?</div>
      <input id="inv-data" type="date" value="${hojeIso}">
    </div>
    <div class="campo">
      <div class="campo__nome">Descrição</div>
      <input id="inv-desc" value="${repor ? escapar(repor.descricao) : qual === 'rendimento' ? 'Rendimento' : ''}"
             placeholder="${qual === 'aporte' ? 'ex: Reserva' : 'ex: Nuvem'}">
    </div>
    ${qual !== 'rendimento' ? `<div class="campo">
      <div class="campo__nome">${qual === 'aporte' ? 'Pagou como?' : 'Recebeu como?'}</div>
      ${seletor('inv-forma', LISTAS.formaPgto, 'Pix')}
    </div>` : ''}
    ${qual === 'retirada' ? `<div class="campo">
      <div class="campo__nome">Vai repor depois?</div>
      ${simNao('inv-repor', 'Sim')}
      <p class="explica explica--fraco" style="margin:8px 0 0">Se sim, eu te lembro com carinho no Investir.</p>
    </div>` : ''}
    <button class="principal" onclick="gravarInvestir('${qual}')">Pode salvar</button>
    <div class="rodape-form"><button class="secundario" onclick="fecharFolha()">Deixa pra lá</button></div>`);
  setTimeout(() => $('valor-novo')?.focus(), 480);
}

function gravarInvestir(qual) {
  const valor = pegarValor('valor-novo');
  if (valor <= 0) { avisar('Falta me dizer quanto'); return; }
  const data = pegar('inv-data');
  const descricao = pegar('inv-desc') || titulosPadrao(qual);

  // A trava do app: não dá para retirar mais do que existe guardado.
  if (qual === 'retirada' && valor > totalInvestido()) {
    avisar('Opa, você só tem ' + real(totalInvestido()) + ' guardado');
    return;
  }

  let criado;
  if (qual === 'aporte') {
    criado = { id: 'd-'+Math.random().toString(36).slice(2,10), data, valor, descricao,
      status: 'Pago', categoria: 'Investimentos', formaPgto: pegar('inv-forma'), fixa: 'Não',
      ...(reposicaoAberta ? { repoe: reposicaoAberta.repoe, repoeEm: Date.now() } : {}) };
    D.despesas.push(criado);
    // Nada é gravado na aba de investimento: ela lê a despesa acima.
    if (!reposicaoAberta) avisar('Guardei! Saiu da conta como despesa');
  } else if (qual === 'retirada') {
    criado = { id: 'r-'+Math.random().toString(36).slice(2,10), data, valor, descricao,
      status: 'Recebido', categoria: 'Investimento', origem: 'Retirada', fixa: 'Não',
      repor: texto(pegarEscolha('inv-repor')) === 'sim' ? 'Sim' : 'Não' };
    D.receitas.push(criado);
    avisar('Tirei do investimento e caiu na conta');
  } else {
    criado = { id: 'i-'+Math.random().toString(36).slice(2,10), data, valor, descricao, categoria: 'Rendimento' };
    D.investimento.push(criado);
    avisar('Anotei o que rendeu');
  }
  reposicaoAberta = null;
  fecharFolha();
  mexeuNosDados(criado);
  desenhar();
}

const titulosPadrao = (qual) =>
  qual === 'aporte' ? 'Aporte' : (qual === 'retirada' ? 'Retirada' : 'Rendimento');

/**
 * Abrir um lançamento do investimento.
 *
 * Aporte e retirada não moram aqui: eles são a despesa e a receita
 * que os originaram. Então editar ou apagar mexe no lançamento de
 * verdade, na aba dele. O rendimento é o único que é daqui mesmo.
 */
function abrirInvestimento(id) {
  const tipo = id.slice(0, 2);      // ap: / rt: / rd:
  const idReal = id.slice(3);

  if (tipo !== 'rd') {
    const x = achar(idReal);
    if (!x) return;
    const naDespesa = D.despesas.includes(x);
    mostrarFolha(`
      <div class="folha__titulo">${escapar(x.descricao) || (naDespesa ? 'Aporte' : 'Retirada')}</div>
      <p class="explica explica--fraco">
        Esse lançamento mora em ${naDespesa ? 'Despesas' : 'Receitas'}. O que você mudar aqui
        muda lá também.
      </p>
      ${formulario(x, !naDespesa, 'fol')}
      <button class="principal" onclick="salvar('fol')">Pode salvar</button>
      <div class="rodape-form">
        <button class="secundario" onclick="fecharFolha()">Deixa pra lá</button>
        <button class="apagar" onclick="excluir('${idReal}')">Apagar</button>
      </div>`);
    estado.escolhido = idReal;
    return;
  }

  const r = D.investimento.find((i) => i.id === idReal);
  if (!r) return;
  mostrarFolha(`
    <div class="folha__titulo">${escapar(r.descricao) || 'Rendimento'}</div>
    <p class="explica explica--fraco">
      Esse dinheiro não passou pela sua conta, então ele fica só aqui.
    </p>
    <div class="meia">
      <div class="campo">
        <div class="campo__nome">Quando foi?</div>
        <input id="rd-data" type="date" value="${r.data||''}">
      </div>
      <div class="campo">
        <div class="campo__nome">Quanto?</div>
        <input id="rd-valor" class="dinheiro" inputmode="numeric"
               value="${(Number(r.valor)||0).toFixed(2).replace('.',',')}">
      </div>
    </div>
    <div class="campo">
      <div class="campo__nome">O que foi?</div>
      <input id="rd-desc" value="${escapar(r.descricao)}">
    </div>
    <button class="principal" onclick="salvarRendimento('${idReal}')">Pode salvar</button>
    <div class="rodape-form">
      <button class="secundario" onclick="fecharFolha()">Deixa pra lá</button>
      <button class="apagar" onclick="apagarRendimento('${idReal}')">Apagar</button>
    </div>`);
}

function salvarRendimento(id) {
  const r = D.investimento.find((i) => i.id === id);
  if (!r) return;
  r.data = pegar('rd-data');
  r.valor = pegarValor('rd-valor');
  r.descricao = pegar('rd-desc');
  fecharFolha(); mexeuNosDados(); desenhar(); avisar('Pronto, salvei');
}

function apagarRendimento(id) {
  apagarDaLista(D.investimento, 'investimento', id);
  fecharFolha(); mexeuNosDados(); desenhar(); avisar('Apaguei');
}

/* ===================================================================
   Pagar a fatura

   Pagar a fatura do cartão é marcar como pagas as compras de crédito
   do mês — não é lançar uma despesa nova: as compras já são despesas,
   e lançar o pagamento contaria tudo duas vezes. Antes isso era tocar
   no selo de uma por uma. Aqui elas aparecem juntas, já marcadas, com
   o total para bater com o valor do banco.
   =================================================================== */
const pagarFatura = { fora: new Set() };

const abertasNoCartao = () => D.despesas
  .filter((d) => noMes(d.data) && noCredito(d) && ['pendente', 'aguardando'].includes(texto(d.status)))
  .sort((a, b) => (a.data || '').localeCompare(b.data || ''));

function abrirPagarFatura() {
  pagarFatura.fora = new Set();
  desenharPagarFatura();
}

function totalAPagarNaFatura() {
  return abertasNoCartao().filter((d) => !pagarFatura.fora.has(d.id))
    .reduce((s, d) => s + (Number(d.valor) || 0), 0);
}

function desenharPagarFatura() {
  const itens = abertasNoCartao();
  const mes = MESES[estado.mes].toLowerCase();
  if (!itens.length) {
    mostrarFolha(`
      <div class="folha__titulo">Pagar a fatura</div>
      <div class="vazio" style="padding:30px 10px">Nada em aberto no cartão em ${mes}.<br>Fatura paga!</div>
      <button class="principal" onclick="fecharFolha()">Que bom</button>`);
    return;
  }
  const quantos = itens.filter((d) => !pagarFatura.fora.has(d.id)).length;
  mostrarFolha(`
    <div class="folha__titulo">Pagar a fatura de ${mes}</div>
    <p class="explica">
      Essas são as compras no crédito que ainda estão em aberto. Desmarca
      o que não veio nessa fatura e confere se o total bate com o do banco.
    </p>
    <div class="fatura-total">
      <span class="rotulo">Total a pagar</span>
      <span class="fatura-total__valor dinheiro" id="fatura-total">${real(totalAPagarNaFatura())}</span>
    </div>
    <div class="marcadores fatura-lista">
      ${itens.map((d) => `
        <label class="marcador fatura-linha">
          <input type="checkbox" ${pagarFatura.fora.has(d.id) ? '' : 'checked'}
                 onchange="marcarNaFatura('${d.id}', this.checked)">
          <span class="fatura-linha__data">${bonito(d.data).slice(0,5)}</span>
          <span class="fatura-linha__nome">${escapar(d.descricao) || '(sem descrição)'}
            ${texto(d.status) === 'aguardando' ? '<span class="selo selo--aguardando">Aguardando</span>' : ''}</span>
          <span class="fatura-linha__valor dinheiro">${real(Number(d.valor) || 0)}</span>
        </label>`).join('')}
    </div>
    <button class="principal" id="fatura-botao" onclick="confirmarPagarFatura()" ${quantos ? '' : 'disabled'}>
      Paguei a fatura · ${real(totalAPagarNaFatura())}</button>
    <div class="rodape-form"><button class="secundario" onclick="fecharFolha()">Agora não</button></div>`);
}

/** Só o total e o botão mudam: redesenhar a folha jogaria a rolagem lá pra cima. */
function marcarNaFatura(id, dentro) {
  if (dentro) pagarFatura.fora.delete(id); else pagarFatura.fora.add(id);
  const total = real(totalAPagarNaFatura());
  const algum = abertasNoCartao().some((d) => !pagarFatura.fora.has(d.id));
  $('fatura-total').textContent = total;
  $('fatura-botao').textContent = `Paguei a fatura · ${total}`;
  $('fatura-botao').disabled = !algum;
}

function confirmarPagarFatura() {
  const pagas = abertasNoCartao().filter((d) => !pagarFatura.fora.has(d.id));
  if (!pagas.length) return;
  const total = pagas.reduce((s, d) => s + (Number(d.valor) || 0), 0);
  for (const d of pagas) d.status = 'Pago';
  fecharFolha();
  mexeuNosDados(...pagas);
  desenhar();
  avisar(`Fatura paga: ${pagas.length} ${pagas.length === 1 ? 'compra' : 'compras'}, ${real(total)}`);
}

/**
 * Máscara de dinheiro, a mesma do `ligarMascaraValor` do app: o campo
 * guarda só algarismos e se reescreve enchendo dos centavos para a
 * esquerda. Digitar 1234 mostra 12,34.
 *
 * Antes o número grande era um texto que escutava o teclado da página
 * inteira. No celular passava, mas no computador o foco ficava
 * escapando: com o cursor dentro de um campo, o valor parava de
 * responder. Campo de verdade resolve, dá para clicar, usar Tab e
 * digitar como em qualquer outro.
 */
/**
 * A conta da máscara, separada de quem a usa: o formulário e a
 * planilha do "lançar vários" enchem o valor do mesmo jeito, e por
 * isso a regra mora num lugar só. Sem algarismo nenhum devolve vazio,
 * e não "0,00" — campo vazio é campo que ninguém preencheu ainda.
 */
function valorPelosCentavos(bruto) {
  const digitos = String(bruto ?? '').replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(-12);
  if (!digitos) return '';
  return (parseInt(digitos, 10) / 100)
    .toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** Aplica a máscara num campo e deixa o cursor no fim, onde ela escreve. */
function mascararCampo(input) {
  input.value = valorPelosCentavos(input.value);
  input.setSelectionRange(input.value.length, input.value.length);
}

function ligarMascaraValor(input) {
  if (!input || input.dataset.mascara) return;
  input.dataset.mascara = 'sim';
  const aplicar = () => mascararCampo(input);
  input.addEventListener('input', aplicar);
  input.addEventListener('focus', () => {
    // Ao focar, o cursor vai para o fim: é ali que a máscara escreve.
    setTimeout(() => input.setSelectionRange(input.value.length, input.value.length), 0);
  });
}

/** Liga a máscara em todo campo de dinheiro de um pedaço da tela. */
function ligarMascaras(onde) {
  (onde || document).querySelectorAll('input.dinheiro').forEach(ligarMascaraValor);
}

/* ===================================================================
   A tela de entrada.

   O app não cobra nada e não tem anúncio, então não existe servidor
   pago esperando por ninguém: cada pessoa liga o seu próprio banco,
   que é de graça no Turso. A tela conta isso na lata em vez de fingir
   que existe uma conta nossa.
   =================================================================== */
/**
 * Quem responde se o banco está ligado é o próprio módulo de
 * sincronia: é ele que guarda endereço e token, e é ele que sobe e
 * baixa. Esta tela só pergunta e escreve lá.
 *
 * O "só neste aparelho" é uma escolha explícita, guardada à parte,
 * para a tela de conexão não voltar a aparecer toda abertura para
 * quem já disse que não quer banco nenhum.
 */
/* ---------------- a sincronia na tela ----------------
   A regra aqui é uma só: nada de falha calada. A sincronia já ficou
   quatro versões quebrada porque o erro ia para o console, e console
   ninguém abre no celular. Agora todo resultado vira texto na seção
   Banco, e o que o botão dispara vira também um aviso na tela.
   ------------------------------------------------------------------ */
function recadoDaSincronia() {
  const e = estadoDaSincronia();
  if (!e.ligada) return 'Desligada: seus dados ficam só aqui.';
  if (e.rodando) return 'Sincronizando…';
  if (e.recado) return escapar(e.recado);
  return e.em ? `Última vez ${contarTempo(e.em)}.` : 'Ainda não sincronizou nenhuma vez.';
}

function pintarRecadoDaSincronia() {
  const alvo = $('recadoSincronia');
  if (!alvo) return;
  const e = estadoDaSincronia();
  alvo.textContent = '';
  alvo.innerHTML = recadoDaSincronia();
  alvo.classList.toggle('recado--bom', e.tom === 'bom');
  alvo.classList.toggle('recado--ruim', e.tom === 'ruim');
}
quandoSincroniaMudar(pintarRecadoDaSincronia);

async function sincronizarPeloBotao() {
  avisar('Sincronizando…');
  const r = await sincronizarAgora();
  avisar(r.recado || (r.ok ? 'Pronto' : 'Não rolou'));
}

async function testarBancoDosAjustes() {
  const { url, token } = lerConfiguracao();
  avisar('Conferindo…');
  const r = await testarConexao(url, token);
  avisar(r.ok ? 'Conexão certa, pode sincronizar' : `Não deu: ${r.erro}`);
}

/**
 * O aviso de puxar-para-sincronizar. Quem mede o dedo é o
 * sincroniaApp; aqui só se desenha o que ele manda.
 */
function pastilhaDoPuxao() {
  let el = $('puxao');
  if (!el) {
    el = document.createElement('div');
    el.id = 'puxao';
    el.className = 'puxao';
    document.body.appendChild(el);
  }
  return el;
}

let sumirPuxao = null;

/**
 * O aviso que desce do alto enquanto o dedo puxa.
 *
 * Ele sumia no instante em que o dedo saía, e a sincronia seguia em
 * silêncio: puxar a tela parecia não fazer nada. Agora a pastilha
 * fica — ela passa a "Sincronizando…" quando a rodada começa e mostra
 * o resultado antes de sumir. Quem puxou vê que puxou.
 */
export function mostrarPuxao(distancia, pronto, texto) {
  const el = pastilhaDoPuxao();
  clearTimeout(sumirPuxao);
  if (!distancia) {
    // Soltar não apaga nada se a sincronia já assumiu a pastilha.
    if (estadoDaSincronia().rodando) return;
    el.classList.remove('puxao--visivel');
    return;
  }
  el.classList.add('puxao--visivel');
  el.style.setProperty('--puxada', `${distancia}px`);
  el.textContent = texto || (pronto ? 'Solta que eu atualizo' : 'Puxa mais um pouco');
}

/** A mesma pastilha, agora contando como foi a sincronia. */
function pintarPuxaoDaSincronia(e) {
  const el = $('puxao');
  // Sem pastilha na tela, a sincronia é de fundo: não vale aparecer
  // do nada no meio do uso.
  if (!el || (!el.classList.contains('puxao--visivel') && !e.rodando)) return;
  clearTimeout(sumirPuxao);
  el.classList.add('puxao--visivel');
  el.style.setProperty('--puxada', '78px');
  if (e.rodando) { el.textContent = 'Sincronizando…'; return; }
  el.textContent = e.recado || 'Pronto';
  sumirPuxao = setTimeout(() => el.classList.remove('puxao--visivel'), 2200);
}
quandoSincroniaMudar(pintarPuxaoDaSincronia);

/**
 * "Deixar igual ao banco": o conserto para quando um aparelho
 * divergiu dos outros e não volta mais sozinho.
 *
 * A sincronia de todo dia é uma união — ela traz o que falta e nunca
 * tira o que sobra, para um lançamento apagado por engano poder
 * voltar do outro aparelho. O preço é que um aparelho com coisa que
 * nunca esteve no banco fica diferente para sempre.
 *
 * Aqui o banco manda, e o que está só aqui some. Por isso tem tela de
 * aviso, backup oferecido antes e o número na cara.
 */
/**
 * "Este aqui é o certo": o aparelho que está com os números bons
 * passa a mandar, e os outros se ajustam na sincronia seguinte.
 *
 * É o lado que resolve o caso difícil. O botão irmão — trazer tudo do
 * banco — não serve quando é o BANCO que está errado, e o banco fica
 * errado rapidinho: o aparelho divergente sobe o que tem assim que
 * abre.
 */
function abrirMandarNoBanco() {
  const q = quantoTemGuardado();
  mostrarFolha(`
    <div class="folha__titulo">Este aparelho é o certo</div>
    <p class="explica">
      Eu mando o banco ficar igual a este aparelho. O que existir no banco e
      não existir aqui vai ser apagado — nos outros aparelhos também, na
      próxima vez que eles sincronizarem.
    </p>
    <div class="contagem">
      <span><b>${q.receitas}</b> receitas</span>
      <span><b>${q.despesas}</b> despesas</span>
      <span><b>${q.devedores}</b> devedores</span>
      <span><b>${q.investimento}</b> no investimento</span>
    </div>
    <div class="perigo">
      <p>
        Confere se os números acima são mesmo os certos. Se tiver lançamento que
        só existe no outro aparelho e você quer manter, ele some.
      </p>
    </div>
    <button class="secundario" style="width:100%" onclick="baixarBackup()">
      Guardar um backup antes
    </button>
    <button class="principal" style="margin-top:10px" onclick="mandarNoBancoAgora()">
      Sim, este é o certo
    </button>
    <div class="rodape-form">
      <button class="secundario" onclick="fecharFolha()">Deixa pra lá</button>
    </div>`);
}

async function mandarNoBancoAgora() {
  fecharFolha();
  avisar('Mandando…');
  const r = await mandarNoBanco();
  desenhar();
  avisar(r.recado);
}

function abrirEspelharBanco() {
  const q = quantoTemGuardado();
  mostrarFolha(`
    <div class="folha__titulo">Deixar igual ao banco</div>
    <p class="explica">
      Serve quando este aparelho está mostrando números diferentes dos outros e
      não acerta sozinho. Eu apago tudo que está aqui e ponho no lugar
      exatamente o que o banco tem.
    </p>
    <div class="contagem">
      <span><b>${q.receitas}</b> receitas</span>
      <span><b>${q.despesas}</b> despesas</span>
      <span><b>${q.devedores}</b> devedores</span>
      <span><b>${q.investimento}</b> no investimento</span>
    </div>
    <div class="perigo">
      <p>
        O que existir <b>só neste aparelho</b> vai embora e não volta. Se o que
        está certo é o daqui, não use isto: sincronize normal e faça isto no
        OUTRO aparelho.
      </p>
    </div>
    <button class="secundario" style="width:100%" onclick="baixarBackup()">
      Guardar um backup antes
    </button>
    <button class="principal" style="margin-top:10px" onclick="espelharBancoAgora()">
      Pode trocar pelo que está no banco
    </button>
    <div class="rodape-form">
      <button class="secundario" onclick="fecharFolha()">Deixa pra lá</button>
    </div>`);
}

async function espelharBancoAgora() {
  fecharFolha();
  avisar('Trazendo tudo do banco…');
  const r = await trazerTudoDoBanco();
  desenhar();
  avisar(r.recado);
}

function conexaoGuardada() {
  if (estaLigada()) {
    const c = lerConfiguracao();
    return { ligado: true, url: c.url };
  }
  return lerGuardado('cf:soAqui', false) ? { local: true } : null;
}

function mostrarEntrada() {
  const e = $('entrada');
  e.hidden = false;
  e.innerHTML = `
    <div class="entrada__meio">
      <div class="entrada__marca">$</div>
      <div class="entrada__titulo">Oi! Vamos ligar o seu banco?</div>
      <p class="entrada__conversa">
        Esse app é de graça e não tem anúncio, então eu não tenho onde guardar
        o seu dinheiro. <b>Você monta o seu próprio banco</b>, que também é de
        graça, e ele fica só seu. Eu nem consigo ver o que tem dentro.
      </p>

      <div class="entrada__passo">
        <span class="entrada__numero">1</span>
        <p>Entra no <b>turso.tech</b> e cria uma conta. Leva um minuto e não pede cartão.</p>
      </div>
      <div class="entrada__passo">
        <span class="entrada__numero">2</span>
        <p>Cria um banco novo. Pode dar o nome que quiser.</p>
      </div>
      <div class="entrada__passo">
        <span class="entrada__numero">3</span>
        <p>Copia o <b>endereço</b> e o <b>token</b> que aparecem lá e cola aqui embaixo.</p>
      </div>

      <div class="campo" style="margin-top:18px">
        <div class="campo__nome">Como eu te chamo?</div>
        <input id="con-nome" placeholder="Seu nome" value="${escapar(seuNome())}" maxlength="24" autocomplete="off">
      </div>
      <div class="campo">
        <div class="campo__nome">Endereço do banco</div>
        <input id="con-url" placeholder="https://meu-banco.turso.io" autocomplete="off">
      </div>
      <div class="campo">
        <div class="campo__nome">Token</div>
        <input id="con-token" placeholder="cola aqui o token" autocomplete="off">
      </div>
      <button class="principal" id="con-botao" onclick="conectar()">Ligar meu banco</button>
      <div class="recado" id="con-recado" hidden></div>

      <div class="entrada__ou">ou</div>
      ${estaLigada() ? `
      <button class="secundario" style="width:100%" onclick="voltarSemTrocar()">
        Voltar sem trocar de banco
      </button>
      <p class="entrada__conversa" style="margin-top:14px;font-size:13px">
        O banco que você já tem continua ligado até o novo ser conferido.
      </p>` : `
      <button class="secundario" style="width:100%" onclick="usarSoNesteAparelho()">
        Deixa pra depois, quero usar só aqui
      </button>
      <p class="entrada__conversa" style="margin-top:14px;font-size:13px">
        Usando só aqui, seus dados ficam neste aparelho. Dá para ligar o banco
        depois, nos ajustes, sem perder nada.
      </p>`}
    </div>`;
}

function esconderEntrada() { $('entrada').hidden = true; }

/** `libsql://` é o mesmo endereço em `https://`. O painel do Turso
 *  mostra o primeiro, e ninguém precisa saber disso. */
function normalizarEndereco(url) {
  let t = String(url || '').trim().replace(/\/+$/, '');
  if (t.startsWith('libsql://')) t = 'https://' + t.slice('libsql://'.length);
  if (t && !/^https?:\/\//.test(t)) t = 'https://' + t;
  return t;
}

// Não desliga nada ao abrir: o banco atual continua valendo até o novo
// ser conferido em conferirEligar(). Antes o clique já apagava a
// conexão, e quem só queria olhar ficava sem sincronia.
function trocarDeBanco() {
  mostrarEntrada();
}

function voltarSemTrocar() {
  esconderEntrada();
  desenhar();
}

/**
 * O recado embaixo do botão "Ligar meu banco". Fica na própria tela, e
 * não num aviso que some em segundo e meio: quem está colando endereço
 * e token precisa ler com calma o que deu errado.
 */
function recadoDaEntrada(texto, tom = '') {
  const r = $('con-recado');
  if (!r) return;
  r.hidden = !texto;
  r.textContent = texto || '';
  r.classList.toggle('recado--bom', tom === 'bom');
  r.classList.toggle('recado--ruim', tom === 'ruim');
}

function conectar() {
  const nome = pegar('con-nome').trim();
  if (nome) guardar('cf:nome', nome.slice(0, 24));
  const url = pegar('con-url').trim();
  const token = pegar('con-token').trim();
  if (!url) { recadoDaEntrada('Falta colar o endereço do banco.', 'ruim'); $('con-url')?.focus(); return; }
  if (!token) { recadoDaEntrada('Falta colar o token.', 'ruim'); $('con-token')?.focus(); return; }
  conferirEligar(normalizarEndereco(url), token);
}

/**
 * Antes era só gravar e seguir. Um token errado passava batido e a
 * pessoa só descobria dias depois, quando o outro aparelho não via
 * nada — foi exatamente o tipo de silêncio que quebrou a sincronia.
 *
 * E depois de conferir, sincroniza na hora. Antes a pessoa ligava o
 * banco, caía numa pergunta sobre backup e depois tinha de ir caçar o
 * "Sincronizar agora" nos Ajustes para ver os lançamentos chegarem.
 */
async function conferirEligar(url, token) {
  const botao = $('con-botao');
  if (botao) { botao.disabled = true; botao.textContent = 'Conferindo…'; }
  recadoDaEntrada('Conferindo o endereço e o token com o Turso…');

  const r = await testarConexao(url, token);
  if (!r.ok) {
    if (botao) { botao.disabled = false; botao.textContent = 'Ligar meu banco'; }
    recadoDaEntrada(r.erro, 'ruim');
    return;
  }
  gravarConfiguracao({ url, token, marca: '', em: '' });
  guardar('cf:soAqui', false);
  primeiraSincronia();
}

const totalDeLancamentos = () =>
  D.receitas.length + D.despesas.length + D.devedores.length + D.investimento.length;

/**
 * A primeira sincronia, mostrada passo a passo na tela de entrada.
 * Ela é uma UNIÃO: traz o que está no banco e manda o que está aqui.
 * Nada é apagado, de nenhum dos lados — por isso não há pergunta a
 * fazer antes, só o resultado a mostrar depois.
 */
async function primeiraSincronia() {
  const e = $('entrada');
  e.hidden = false;
  e.innerHTML = `
    <div class="entrada__meio">
      <div class="entrada__marca">$</div>
      <div class="entrada__titulo">${contaLogada() ? 'Conta conectada!' : 'Banco ligado!'}</div>
      <p class="entrada__conversa">
        Agora estou juntando o que está ${contaLogada() ? 'na sua conta' : 'no banco'} com o que está aqui.
        Nada é apagado, nem lá nem aqui.
      </p>
      <div class="progresso" style="margin-top:18px"><div class="progresso__cheio" style="width:60%"></div></div>
      <p class="entrada__conversa" style="margin-top:10px;font-size:13px">Sincronizando…</p>
    </div>`;

  const antes = totalDeLancamentos();
  const r = await sincronizarAgora();
  const depois = totalDeLancamentos();

  if (!r.ok) {
    e.innerHTML = `
      <div class="entrada__meio">
        <div class="entrada__marca">$</div>
        <div class="entrada__titulo">Banco ligado, mas a sincronia falhou</div>
        <div class="recado recado--ruim">${escapar(r.recado || 'Não sei dizer o motivo.')}</div>
        <button class="principal" style="margin-top:16px" onclick="primeiraSincronia()">Tentar de novo</button>
        <div class="rodape-form" style="margin-top:12px">
          <button class="secundario" onclick="abrirAppDepoisDeLigar()">Abrir o app mesmo assim</button>
        </div>
        <p class="entrada__conversa" style="margin-top:14px;font-size:13px">
          Abrindo assim, eu tento de novo sozinho daqui a pouco. Dá para
          acompanhar em Ajustes → Seus dados → Sincronizar aparelhos.
        </p>
      </div>`;
    return;
  }

  const chegaram = Math.max(0, depois - antes);

  // Com conta: se ela já tem lançamentos, não há o que perguntar, abre
  // direto. O backup só faz sentido na primeira vez, com a conta vazia,
  // e aí ele é o caminho principal, não um "só se precisar".
  if (contaLogada()) {
    if (depois > 0) {
      abrirAppDepoisDeLigar();
      avisar(chegaram > 0 ? `Pronto! Chegaram ${chegaram} lançamento${chegaram > 1 ? 's' : ''} da sua conta` : 'Pronto! Tudo em dia com a sua conta');
      return;
    }
    e.innerHTML = `
      <div class="entrada__meio">
        <div class="entrada__marca">$</div>
        <div class="entrada__titulo">Bem-vindo, ${escapar(seuNome())}!</div>
        <p class="entrada__conversa">
          Sua conta ainda está vazia. Se você usava o app antes e guardou um
          backup, traga ele agora: tudo vai para a conta e aparece em
          qualquer aparelho.
        </p>
        <button class="principal" style="margin-top:8px" onclick="escolherArquivoDeBackup()">Trazer meu backup</button>
        <div class="rodape-form" style="margin-top:10px">
          <button class="secundario" onclick="abrirAppDepoisDeLigar()">Começar do zero</button>
        </div>
        <p class="entrada__conversa" style="margin-top:10px;font-size:13px">
          Dá para trazer um backup depois também, em Ajustes → Seus dados → Backup.
        </p>
      </div>`;
    return;
  }

  const resumo = depois === 0
    ? 'Seu banco está vazio e este aparelho também. É só começar a lançar: o que você puser aqui vai para o banco sozinho.'
    : chegaram > 0
      ? `Chegaram ${chegaram} lançamentos do banco. Agora este aparelho tem ${depois} no total.`
      : `Este aparelho tem ${depois} lançamentos, e o banco agora tem os mesmos.`;

  e.innerHTML = `
    <div class="entrada__meio">
      <div class="entrada__marca">$</div>
      <div class="entrada__titulo">Tudo certo, ${escapar(seuNome())}!</div>
      <div class="recado recado--bom">${escapar(resumo)}</div>
      <p class="entrada__conversa" style="margin-top:14px">
        Daqui para frente eu sincronizo sozinho: ao abrir, ao salvar e de
        minuto em minuto enquanto o app está na tela.
      </p>
      <button class="principal" style="margin-top:8px" onclick="abrirAppDepoisDeLigar()">Abrir o app</button>
      <div class="entrada__ou">só se precisar</div>
      <button class="secundario" style="width:100%" onclick="escolherArquivoDeBackup()">
        Juntar um arquivo de backup
      </button>
      <p class="entrada__conversa" style="margin-top:10px;font-size:13px">
        Para quem usava o app sem banco e guardou um backup. Os lançamentos
        do arquivo são somados aos que já estão aqui; nada é apagado.
      </p>
    </div>`;
}

/* ===================================================================
   Conta (login pelo Supabase)

   A conta é o jeito do site: cada pessoa entra com e-mail e senha, e
   os lançamentos dela vão para o banco do app, separados dos de todo
   mundo pelas regras do supabase/esquema.sql. Ela é obrigatória em
   todo lugar (site, computador, celular): os dados moram na conta.
   Sem o projeto configurado (contaConfig.js), nada disto aparece.
   =================================================================== */
let saindoDaConta = false;

function mostrarConta(modo = 'entrar', { email = '', deAjustes = false } = {}) {
  const e = $('entrada');
  e.hidden = false;
  const emailGuardado = email || lerGuardado('cf:ultimoEmail', '');
  const campoEmail = `<div class="campo">
      <div class="campo__nome">E-mail</div>
      <input id="conta-email" type="email" inputmode="email" autocomplete="email" placeholder="voce@email.com"
             value="${escapar(emailGuardado)}" required>
    </div>`;
  // Sem "usar sem conta": os dados moram na conta, então sem entrar
  // não há o que mostrar. Voltar só existe para quem já está dentro.
  const voltar = contaLogada()
    ? `<div class="entrada__ou">ou</div>
       <button type="button" class="secundario conta__largo" onclick="esconderEntrada(); desenhar()">Voltar</button>`
    : '';
  const telas = {
    entrar: `
      <div class="entrada__titulo">Entrar na sua conta</div>
      <p class="entrada__conversa">Seus lançamentos ficam guardados na conta e aparecem em qualquer aparelho em que você entrar.</p>
      <form onsubmit="event.preventDefault(); entrarNaConta()">
        ${campoEmail}
        <div class="campo">
          <div class="campo__nome">Senha</div>
          <input id="conta-senha" type="password" autocomplete="current-password" placeholder="Sua senha" required>
        </div>
        <button class="principal" id="conta-botao">Entrar</button>
      </form>
      <div class="recado" id="con-recado" hidden></div>
      <div class="conta__links">
        <button type="button" class="conta__link" onclick="mostrarConta('criar', { email: valorDe('conta-email'), deAjustes: ${deAjustes} })">Criar uma conta</button>
        <button type="button" class="conta__link" onclick="mostrarConta('esqueci', { email: valorDe('conta-email'), deAjustes: ${deAjustes} })">Esqueci a senha</button>
      </div>
      ${voltar}`,
    criar: `
      <div class="entrada__titulo">Criar sua conta</div>
      <p class="entrada__conversa">É de graça. Ninguém além de você vê o que você lança.</p>
      <form onsubmit="event.preventDefault(); criarMinhaConta()">
        <div class="campo">
          <div class="campo__nome">Como eu te chamo?</div>
          <input id="conta-nome" autocomplete="given-name" placeholder="Seu nome" maxlength="24"
                 value="${seuNome() === 'você' ? '' : escapar(seuNome())}">
        </div>
        ${campoEmail}
        <div class="campo">
          <div class="campo__nome">Senha</div>
          <input id="conta-senha" type="password" autocomplete="new-password" placeholder="Pelo menos 6 caracteres" minlength="6" required>
        </div>
        <button class="principal" id="conta-botao">Criar conta</button>
      </form>
      <div class="recado" id="con-recado" hidden></div>
      <div class="conta__links">
        <button type="button" class="conta__link" onclick="mostrarConta('entrar', { email: valorDe('conta-email'), deAjustes: ${deAjustes} })">Já tenho conta</button>
      </div>
      ${voltar}`,
    confirmar: `
      <div class="entrada__titulo">Confere o seu e-mail</div>
      <div class="recado recado--bom">Mandei um link para <b>${escapar(email)}</b>. Clica nele para ativar a conta e você já entra direto.</div>
      <p class="entrada__conversa" style="margin-top:14px">Não chegou em alguns minutos? Olha o spam ou a aba Promoções.</p>
      <button class="principal" onclick="mostrarConta('entrar', { email: '${escapar(email)}', deAjustes: ${deAjustes} })">Já confirmei, quero entrar</button>`,
    esqueci: `
      <div class="entrada__titulo">Esqueceu a senha?</div>
      <p class="entrada__conversa">Sem problema. Eu mando um link para você criar uma senha nova.</p>
      <form onsubmit="event.preventDefault(); pedirSenhaNova()">
        ${campoEmail}
        <button class="principal" id="conta-botao">Mandar o link</button>
      </form>
      <div class="recado" id="con-recado" hidden></div>
      <div class="conta__links">
        <button type="button" class="conta__link" onclick="mostrarConta('entrar', { email: valorDe('conta-email'), deAjustes: ${deAjustes} })">Lembrei, quero entrar</button>
      </div>`,
    novaSenha: `
      <div class="entrada__titulo">Crie uma senha nova</div>
      <form onsubmit="event.preventDefault(); salvarSenhaNova()">
        <div class="campo">
          <div class="campo__nome">Senha nova</div>
          <input id="conta-senha" type="password" autocomplete="new-password" placeholder="Pelo menos 6 caracteres" minlength="6" required>
        </div>
        <button class="principal" id="conta-botao">Salvar a senha</button>
      </form>
      <div class="recado" id="con-recado" hidden></div>`,
  };
  e.innerHTML = `<div class="entrada__meio conta-tela">
    <div class="entrada__marca">$</div>
    ${telas[modo] || telas.entrar}
    <p class="entrada__conversa conta__miudo conta__privacidade">
      Só você vê o que lança. <a href="privacidade.html" target="_blank" rel="noopener">Como cuidamos dos seus dados</a>
    </p>
  </div>`;
  const primeiro = e.querySelector(modo === 'novaSenha' || emailGuardado ? '#conta-senha, #conta-email' : '#conta-email, #conta-nome');
  if (primeiro && !noCelular()) setTimeout(() => (emailGuardado && $('conta-senha') ? $('conta-senha') : primeiro).focus(), 50);
}

const valorDe = (id) => ($(id)?.value || '').trim();

/** Trava o botão enquanto a internet responde, para não mandar duas vezes. */
async function comBotaoOcupado(texto, fn) {
  const b = $('conta-botao');
  const antes = b?.textContent;
  if (b) { b.disabled = true; b.textContent = texto; }
  recadoDaEntrada('');
  try { await fn(); }
  catch (e) { recadoDaEntrada(e?.message || String(e), 'ruim'); }
  finally { if (b && b.isConnected) { b.disabled = false; b.textContent = antes; } }
}

function entrarNaConta() {
  const email = valorDe('conta-email'), senha = $('conta-senha')?.value || '';
  if (!email || !senha) { recadoDaEntrada('Preenche o e-mail e a senha.', 'ruim'); return; }
  return comBotaoOcupado('Entrando…', async () => {
    await entrar(email, senha);
    guardar('cf:ultimoEmail', email);
    depoisDeEntrar();
  });
}

function criarMinhaConta() {
  const nome = valorDe('conta-nome'), email = valorDe('conta-email'), senha = $('conta-senha')?.value || '';
  if (!email || senha.length < 6) { recadoDaEntrada('Preenche o e-mail e uma senha de pelo menos 6 caracteres.', 'ruim'); return; }
  return comBotaoOcupado('Criando…', async () => {
    if (nome) guardar('cf:nome', nome.slice(0, 24));
    guardar('cf:ultimoEmail', email);
    const r = await criarConta(email, senha);
    if (r.entrou) depoisDeEntrar();
    else mostrarConta('confirmar', { email });
  });
}

function pedirSenhaNova() {
  const email = valorDe('conta-email');
  if (!email) { recadoDaEntrada('Qual é o seu e-mail?', 'ruim'); return; }
  return comBotaoOcupado('Mandando…', async () => {
    await esqueciSenha(email);
    recadoDaEntrada('Se esse e-mail tiver conta, o link já está a caminho. Olha o spam também.', 'bom');
  });
}

function salvarSenhaNova() {
  const senha = $('conta-senha')?.value || '';
  if (senha.length < 6) { recadoDaEntrada('A senha precisa de pelo menos 6 caracteres.', 'ruim'); return; }
  return comBotaoOcupado('Salvando…', async () => {
    await trocarSenha(senha);
    avisar('Senha nova salva!');
    depoisDeEntrar();
  });
}

/**
 * Logo depois de entrar. Se este aparelho tem lançamentos que não são
 * desta conta (de quem usava sem conta, ou de outra pessoa), pergunta
 * antes de juntar: misturar o dinheiro de duas pessoas não tem volta.
 */
function depoisDeEntrar() {
  const u = contaLogada();
  if (!u) return;
  const dono = lerGuardado('cf:donoDosDados', '');
  const quantos = totalDeLancamentos();
  if (quantos > 0 && dono !== u.id) {
    $('entrada').hidden = false;
    $('entrada').innerHTML = `<div class="entrada__meio conta-tela">
      <div class="entrada__marca">$</div>
      <div class="entrada__titulo">Achei ${quantos} lançamento${quantos === 1 ? '' : 's'} neste aparelho</div>
      <p class="entrada__conversa">
        Eles ainda não estão na conta <b>${escapar(u.email)}</b>. Se são seus, junto com
        a conta. Se são de outra pessoa (aparelho emprestado, por exemplo), deixo
        só os da conta aqui.
      </p>
      <button class="principal" onclick="juntarComAConta()">São meus, junta com a conta</button>
      <div class="rodape-form" style="margin-top:10px">
        <button class="secundario" onclick="ficarSoComAConta()">Não são meus, fica só a conta</button>
      </div>
      <p class="entrada__conversa conta__miudo">
        "Fica só a conta" tira os lançamentos deste aparelho.
        <button type="button" class="conta__link" onclick="baixarBackup()">Guardar um backup antes</button>
      </p>
    </div>`;
    return;
  }
  juntarComAConta();
}

function juntarComAConta() {
  guardar('cf:donoDosDados', contaLogada()?.id || '');
  primeiraSincronia();
}

function ficarSoComAConta() {
  limparDadosDesteAparelho();
  juntarComAConta();
}

/** Tira daqui os lançamentos (a conta e o Turso continuam intactos). */
function limparDadosDesteAparelho() {
  for (const lista of ['receitas', 'despesas', 'devedores', 'investimento', 'logAcesso']) D[lista].length = 0;
  D.removidos = [];
  // Tudo da config é da conta (saldo, meta, aparência...): sai junto.
  // Vazia ela não sobe (ver sincronia.js), então não estraga a conta.
  D.config = {};
  D.salvoEm = '';
  D.sincroniaIniciada = false;
  estado.escolhido = null;
  estado.selecao.clear();
  mexeuNosDados();
}

/** O cartão da conta nos Ajustes. */
function cartaoDaConta() {
  if (!contasDisponiveis()) return '';
  const u = contaLogada();
  return `<button class="cartao" onclick="abrirConta()">
    <span class="pastilha ${u ? 'pastilha--verde' : 'pastilha--menta'}">${icone('gente')}</span>
    <span class="cartao__meio">
      <div class="chave__nome">${u ? 'Sua conta' : 'Entrar ou criar conta'}</div>
      <div class="chave__sub">${u ? escapar(u.email) : 'Para ver seus lançamentos em qualquer aparelho'}</div>
    </span>
    <span class="cartao__acao">${icone('seta', 15)}</span>
  </button>${u ? `
  <button class="cartao" onclick="pedirParaSair()">
    <span class="pastilha pastilha--vermelha">${icone('sair')}</span>
    <span class="cartao__meio">
      <div class="chave__nome">Sair da conta</div>
      <div class="chave__sub">Seus lançamentos continuam guardados nela</div>
    </span>
  </button>` : ''}`;
}

/** Sair é um só: os dados ficam na conta e este aparelho fica limpo. */
const opcoesDeSair = () => `
    <p class="explica">Seus lançamentos ficam guardados na conta, e este aparelho fica limpo. Para ver tudo de novo, é só entrar.</p>
    <button class="principal" onclick="sairDaConta()">Sair</button>
    <div class="rodape-form">
      <button class="secundario" onclick="fecharFolha()">Continuar na conta</button>
    </div>`;

function pedirParaSair() {
  if (!contaLogada()) return;
  mostrarFolha(`<div class="folha__titulo">Sair da conta?</div>${opcoesDeSair()}`);
}

function abrirConta() {
  const u = contaLogada();
  if (!u) { mostrarConta('entrar', { deAjustes: true }); return; }
  const s = estadoDaSincronia();
  mostrarFolha(`
    <div class="folha__titulo">Sua conta</div>
    <div class="conta">
      ${linhaDeTexto('E-mail', escapar(u.email))}
      ${linhaDeTexto('Sincronia', s.em ? `em dia, ${contarTempo(s.em)}` : 'ainda não sincronizou')}
    </div>
    <button class="cartao" style="margin-top:12px" onclick="mandarLinkDeSenha()">
      <span class="pastilha pastilha--ouro">${icone('engrenagem')}</span>
      <span class="cartao__meio"><div class="chave__nome">Trocar a senha</div>
        <div class="chave__sub">Mando um link para o seu e-mail</div></span>
    </button>
    <div class="secao-form__nome" style="margin-top:20px">Sair da conta</div>${opcoesDeSair()}`);
}

const linhaDeTexto = (nome, valor) => `<div class="conta__linha">
  <span class="conta__nome">${nome}</span><span class="conta__valor">${valor}</span></div>`;

async function mandarLinkDeSenha() {
  const u = contaLogada();
  if (!u) return;
  try { await esqueciSenha(u.email); avisar('Mandei o link para o seu e-mail'); }
  catch (e) { avisar(e.message); }
}

/**
 * Sai da conta e limpa este aparelho. Logado, os dados moram na conta;
 * o que fica aqui é só uma cópia para abrir rápido e funcionar sem
 * internet, e ela vai embora junto com a sessão.
 *
 * Antes, uma última subida: o que foi lançado agora há pouco ainda pode
 * estar só aqui. Se ela falhar, nada é apagado sem a pessoa decidir.
 */
async function sairDaConta({ mesmoSemSalvar = false } = {}) {
  fecharFolha();
  if (!mesmoSemSalvar) {
    avisar('Guardando o que falta na conta…');
    const r = await sincronizarAgora({ silenciosa: true });
    if (!r.ok) {
      mostrarFolha(`<div class="folha__titulo">Não consegui guardar tudo na conta</div>
        <p class="explica">Parece que a internet caiu. O que você lançou por último neste aparelho ainda não chegou na conta, e sair agora apagaria isso.</p>
        <button class="principal" onclick="sairDaConta()">Tentar de novo</button>
        <div class="rodape-form">
          <button class="secundario" onclick="sairDaConta({ mesmoSemSalvar: true })">Sair mesmo assim</button>
        </div>
        <p class="explica explica--fraco">Saindo mesmo assim, só se perde o que ainda não subiu. O resto está seguro na conta.</p>`);
      return;
    }
  }
  saindoDaConta = true;
  // A marca da última sincronia sai junto (enquanto ainda sei de que
  // conta ela é): sem ela, entrar de novo baixa a conta inteira.
  limparConfiguracao();
  await sair();
  saindoDaConta = false;
  limparDadosDesteAparelho();
  await voltarAparenciaPadrao();
  guardar('cf:donoDosDados', '');
  desenhar();
  mostrarConta('entrar');
  avisar('Saiu da conta');
}

// Sessão que acabou sozinha (token de renovação recusado): pede para
// entrar de novo em vez de cair, calado, para o "só neste aparelho".
quandoContaMudar(() => {
  if (saindoDaConta) return;
  if (!contaLogada() && contasDisponiveis()) {
    mostrarConta('entrar');
    recadoDaEntrada('Sua sessão expirou. Entra de novo, por favor.', 'ruim');
  }
});

/**
 * Na abertura: a volta dos links do e-mail, ou a tela de entrar no
 * site. Devolve true quando assumiu a tela (e aí a sincronia da
 * abertura espera).
 */
export async function cuidarDaConta() {
  if (!contasDisponiveis()) return false;
  let volta = null;
  try { volta = await lerVoltaDoEmail(); }
  catch (e) { volta = { erro: e?.message || String(e) }; }
  if (volta === 'novaSenha') { mostrarConta('novaSenha'); return true; }
  if (volta === 'confirmou') { avisar('E-mail confirmado!'); depoisDeEntrar(); return true; }
  if (volta?.erro) { mostrarConta('entrar'); recadoDaEntrada(volta.erro, 'ruim'); return true; }
  // Sem conta não se usa: no site, no app do computador e no celular.
  // Quem tinha dados só aqui (de antes das contas) entra e escolhe
  // juntar com a conta, e eles sobem.
  if (!contaLogada()) { mostrarConta('entrar'); return true; }
  return false;
}

function usarSoNesteAparelho() {
  const nome = pegar('con-nome').trim();
  if (nome) guardar('cf:nome', nome.slice(0, 24));
  guardar('cf:soAqui', true);
  esconderEntrada();
  desenhar();
  avisar('Beleza, fica só aqui então');
}

function escolherArquivoDeBackup() {
  const campo = document.createElement('input');
  campo.type = 'file';
  // No celular o filtro atrapalha: um .json que veio do Drive ou do
  // WhatsApp costuma chegar anunciado como application/octet-stream,
  // e aí ele aparece apagado na lista, impossível de escolher.
  campo.accept = noCelular() ? '' : 'application/json,.json';
  campo.onchange = async () => {
    const arquivo = campo.files?.[0];
    if (!arquivo) return;
    try {
      const lido = JSON.parse(await arquivo.text());
      const novos = restaurarBackup(lido);
      esconderEntrada();
      mexeuNosDados();
      desenhar();
      avisar(novos ? `Trouxe ${novos} lançamento${novos > 1 ? 's' : ''}${contaLogada() ? ', já indo para a sua conta' : ''}`
        : 'Os lançamentos já estavam aqui; atualizei o saldo e os ajustes');
    } catch {
      avisar('Esse arquivo eu não consegui ler');
    }
  };
  campo.click();
}

// Era "Começar do zero" — e soava como apagar o banco. Não apaga nada:
// só fecha a tela de entrada e mostra o app.
function abrirAppDepoisDeLigar() {
  esconderEntrada();
  desenhar();
}

/* ===================================================================
   Backup: guardar e restaurar
   =================================================================== */
/**
 * Guardar um backup, nos três lugares onde o app roda.
 *
 * Antes isto era um link de download inventado aqui, e no Android um
 * link de download não faz nada: o botão existia, não dava erro e não
 * salvava nada. Quem sabe fazer isso direito é o `arquivos.js` — ele
 * abre a caixa de diálogo no computador e a folha de compartilhar no
 * celular, que é como um arquivo sai de um app no Android.
 *
 * Devolve se deu certo, porque tem quem precise saber: o backup antes
 * de apagar tudo não pode mentir.
 */
async function baixarBackup() {
  const conteudo = JSON.stringify({
    versao: 1,
    salvoEm: new Date().toISOString(),
    config: D.config,
    receitas: D.receitas, despesas: D.despesas,
    devedores: D.devedores, investimento: D.investimento,
    logAcesso: D.logAcesso,
  }, null, 1);
  const nome = `meus-gastos-${new Date().toISOString().slice(0,10)}.json`;
  try {
    const foi = await salvarArquivo(
      new Blob([conteudo], { type: 'application/json' }), nome);
    if (!foi) { avisar('Você fechou sem salvar'); return false; }
    avisar(noCelular() ? 'Pronto, escolhe onde guardar' : 'Backup guardado');
    return true;
  } catch (e) {
    avisar(`Não consegui guardar: ${e?.message || e}`);
    return false;
  }
}

/**
 * Restaurar junta em vez de substituir: quem tem lançamento dos dois
 * lados não pode perder nenhum. O id decide quem é quem.
 */
/**
 * Junta um backup ao que já existe. Devolve quantos lançamentos entraram.
 *
 * Cada item que entra ganha carimbo novo: a sincronia só sobe o que é
 * mais novo que a última vez que ela rodou, e o backup traz carimbos
 * antigos. Sem isso o backup aparecia aqui mas nunca chegava na conta,
 * e na próxima abertura a conta (vazia) mandava em tudo.
 */
function restaurarBackup(lido) {
  let novos = 0;
  const voltaram = new Set();
  for (const lista of ['receitas', 'despesas', 'devedores', 'investimento']) {
    const daqui = new Set(D[lista].map((x) => x.id));
    for (const item of lido[lista] || []) {
      if (item?.id && !daqui.has(item.id)) {
        D[lista].push(carimbar({ ...item }));
        daqui.add(item.id);
        voltaram.add(item.id);
        novos++;
      }
    }
  }
  // Se algum deles tinha sido apagado antes, a marca de apagado o
  // sumiria de novo na sincronia. Quem restaura quer ele de volta.
  if (voltaram.size && Array.isArray(D.removidos)) {
    D.removidos = D.removidos.filter((m) => !voltaram.has(m.id));
  }
  // A configuração do backup (ajuste do saldo, meta, dia da fatura...)
  // vem inteira, menos o mês que estava aberto na tela. E ganha carimbo
  // novo sempre, mesmo se já estiver igual aqui: igual aqui não quer
  // dizer igual na conta. Foi assim que o saldo em conta ficou de fora
  // da conta numa segunda restauração.
  const { anoSelecionado, mesSelecionado, atualizadoEm, ...daConfig } = lido.config || {};
  if (Object.keys(daConfig).length) {
    Object.assign(D.config, daConfig);
    carimbar(D.config);
  }
  D.logAcesso = [...new Set([...(D.logAcesso || []), ...(lido.logAcesso || [])])].sort();
  return novos;
}

function pedirBackupParaRestaurar() {
  const campo = document.createElement('input');
  campo.type = 'file';
  // No celular o filtro atrapalha: um .json que veio do Drive ou do
  // WhatsApp costuma chegar anunciado como application/octet-stream,
  // e aí ele aparece apagado na lista, impossível de escolher.
  campo.accept = noCelular() ? '' : 'application/json,.json';
  campo.onchange = async () => {
    const arquivo = campo.files?.[0];
    if (!arquivo) return;
    try {
      const novos = restaurarBackup(JSON.parse(await arquivo.text()));
      mexeuNosDados();
      desenhar();
      avisar(novos ? `Trouxe ${novos} lançamento${novos>1?'s':''} de volta` : 'Os lançamentos já estavam aqui; atualizei o saldo e os ajustes');
    } catch {
      avisar('Esse arquivo eu não consegui ler');
    }
  };
  campo.click();
}

/* ===================================================================
   Apagar tudo.

   Três telas de propósito. Apagar dado de dinheiro é daquelas coisas
   que a pessoa faz com raiva e se arrepende na semana seguinte, então
   o caminho é longo por dentro e leve por fora: a primeira mostra o
   tamanho do estrago, a segunda oferece o backup, e a terceira pede
   que ela escreva a palavra, porque quem escreve pensa.
   =================================================================== */
let backupFeitoAgora = false;

function quantoTemGuardado() {
  return {
    receitas: D.receitas.length,
    despesas: D.despesas.length,
    devedores: D.devedores.length,
    investimento: listaInvestimento().length,
    dias: (D.logAcesso || []).length,
  };
}

function passo(n, texto, feito) {
  return `<div class="passo ${feito ? 'passo--feito' : ''}">
    <span class="passo__bolinha">${feito ? '✓' : n}</span><span>${texto}</span>
  </div>`;
}

/** Primeira tela: o tamanho do estrago. */
function apagarTudoPasso1() {
  backupFeitoAgora = false;
  const q = quantoTemGuardado();
  mostrarFolha(`
    <div class="folha__titulo">Apagar tudo e fingir que nada aconteceu</div>
    <p class="explica">
      Tudo bem, acontece. Mas antes de eu sair apagando, deixa eu te mostrar o
      que vai embora.
    </p>
    <div class="contagem">
      <span><b>${q.receitas}</b> receitas</span>
      <span><b>${q.despesas}</b> despesas</span>
      <span><b>${q.devedores}</b> devedores</span>
      <span><b>${q.investimento}</b> no investimento</span>
    </div>
    <div class="perigo">
      <p>Isso não tem desfazer. Depois que eu apagar, nem eu consigo trazer de volta.${contaLogada()
        ? ' Some <b>da sua conta</b> e de todos os aparelhos em que você entrou.' : ''}</p>
    </div>
    <div class="passos">
      ${passo(1, 'Você vê o que vai perder', true)}
      ${passo(2, 'Eu te ofereço um backup')}
      ${passo(3, 'Você escreve que tem certeza')}
    </div>
    <button class="principal" onclick="apagarTudoPasso2()">Entendi, pode seguir</button>
    <div class="rodape-form">
      <button class="secundario" onclick="fecharFolha()">Deixa pra lá</button>
    </div>`);
}

/** Segunda tela: o backup, que é o que salva a pessoa de si mesma. */
function apagarTudoPasso2() {
  const q = quantoTemGuardado();
  mostrarFolha(`
    <div class="folha__titulo">Leva um backup, vai</div>
    <p class="explica">
      É um arquivo só, fica no seu aparelho, e não custa nada. Se você mudar de
      ideia depois, é só me devolver ele e eu trago esses
      ${q.receitas + q.despesas + q.devedores} lançamentos de volta.
    </p>
    <button class="principal" onclick="baixarBackupAntesDeApagar()">
      Quero o backup
    </button>
    <div class="passos" style="margin-top:16px">
      ${passo(1, 'Você vê o que vai perder', true)}
      ${passo(2, 'Eu te ofereço um backup', backupFeitoAgora)}
      ${passo(3, 'Você escreve que tem certeza')}
    </div>
    <div class="rodape-form">
      <button class="secundario" onclick="apagarTudoPasso3()">
        ${backupFeitoAgora ? 'Pronto, pode seguir' : 'Não quero, pode seguir'}
      </button>
      <button class="apagar" onclick="fecharFolha()">Desisti</button>
    </div>`);
}

/**
 * Este é o único lugar onde o resultado do backup muda alguma coisa:
 * ele destrava o caminho para apagar tudo. Antes marcava "guardado"
 * sem esperar nem conferir — e no Android, onde o backup não
 * funcionava, isso virava permissão para apagar a vida inteira com
 * uma cópia que nunca existiu.
 */
async function baixarBackupAntesDeApagar() {
  const foi = await baixarBackup();
  if (!foi) return;
  backupFeitoAgora = true;
  apagarTudoPasso2();
}

/** Terceira tela: escrever a palavra. Quem escreve, pensa. */
function apagarTudoPasso3() {
  mostrarFolha(`
    <div class="folha__titulo">Última chance</div>
    <p class="explica">
      Escreve <b>apagar tudo</b> aí embaixo e eu faço. Não é para complicar sua
      vida, é para ninguém apagar tudo sem querer com o celular no bolso.
    </p>
    ${backupFeitoAgora ? '' : `<div class="perigo">
      <p>Você não quis o backup. Então é isso mesmo: some e não volta.</p>
    </div>`}
    <div class="campo">
      <div class="campo__nome">Escreve aqui</div>
      <input id="palavra-magica" placeholder="apagar tudo" autocomplete="off"
             oninput="conferirPalavra()">
    </div>
    <button class="botao-perigo" id="botao-apagar" disabled onclick="apagarTudoMesmo()">
      Apagar tudo
    </button>
    <div class="passos" style="margin-top:16px">
      ${passo(1, 'Você vê o que vai perder', true)}
      ${passo(2, 'Eu te ofereço um backup', backupFeitoAgora)}
      ${passo(3, 'Você escreve que tem certeza')}
    </div>
    <div class="rodape-form">
      <button class="secundario" onclick="fecharFolha()">Mudei de ideia</button>
    </div>`);
  setTimeout(() => $('palavra-magica')?.focus(), 480);
}

function conferirPalavra() {
  const certo = texto(pegar('palavra-magica')) === 'apagar tudo';
  $('botao-apagar').disabled = !certo;
}

function apagarTudoMesmo() {
  // Com conta, apagar tem de valer lá também. Sem a marca de apagado,
  // a sincronia via a conta cheia e o aparelho vazio, e trazia tudo de
  // volta como "resgatado". Com ela, cada aparelho apaga ao sincronizar.
  if (contaLogada()) {
    for (const tipo of ['receitas', 'despesas', 'devedores', 'investimento']) {
      for (const item of D[tipo]) if (item?.id) registrarRemocao(D, tipo, item.id);
      D[tipo].length = 0;
    }
    D.logAcesso.length = 0;
    D.config.ajusteSaldo = 0;
    D.config.ajusteSaldoEm = agora();
    carimbar(D.config);
    estado.escolhido = null;
    estado.selecao.clear();
    fecharFolha();
    mexeuNosDados();
    desenhar();
    avisar('Pronto, apaguei tudo, aqui e na conta. Recomeço é bom.');
    return;
  }
  D.receitas.length = 0;
  D.despesas.length = 0;
  D.devedores.length = 0;
  D.investimento.length = 0;
  D.logAcesso.length = 0;
  D.config.ajusteSaldo = 0;
  delete D.config.ajusteSaldoEm;
  limparConfiguracao();
  guardar('cf:soAqui', false);
  estado.escolhido = null;
  estado.selecao.clear();
  fecharFolha();
  mexeuNosDados();
  desenhar();
  mostrarEntrada();
  avisar('Pronto, limpei tudo. Recomeço é bom.');
}

/* ===================================================================
   Seu nome.
   =================================================================== */

// O app é usado por outras pessoas: ninguém abre pela primeira vez
// sendo chamado pelo nome de outro.
function seuNome() { return lerGuardado('cf:nome', 'você'); }
function mudarNome(novo) {
  const limpo = String(novo || '').trim().slice(0, 24);
  guardar('cf:nome', limpo || 'você');
  desenhar();
}


/* ===================================================================
   Personalização: cor, fundo, desfoque e transparência.

   O ponto delicado é que a pessoa pode botar qualquer foto de fundo,
   e aí não dá para adivinhar se o texto tem que ser claro ou escuro.
   Por isso a escolha do tema continua na mão dela, e existe um véu
   entre a foto e o conteúdo que ela regula.
   =================================================================== */
const CORES = {
  amarelo: { nome: 'Amarelo',  claro:'#F5C518', sobreClaro:'#161200', fundoClaro:'#FBEFBF', frenteClara:'#6B5200', fracaClara:'#FDF6DC',
                                escuro:'#FFD34E', sobreEscuro:'#231A00', fundoEscuro:'#4A3B00', frenteEscura:'#FFE08A', fracaEscura:'#2A2100' },
  verde:   { nome: 'Verde',    claro:'#00785C', sobreClaro:'#FFFFFF', fundoClaro:'#C5EFDD', frenteClara:'#00553F', fracaClara:'#DCF3E9',
                                escuro:'#7EEBC4', sobreEscuro:'#04120D', fundoEscuro:'#12564A', frenteEscura:'#9BF7D4', fracaEscura:'#0E3B31' },
  azul:    { nome: 'Azul',     claro:'#0B63C5', sobreClaro:'#FFFFFF', fundoClaro:'#D3E4FF', frenteClara:'#00429A', fracaClara:'#E6EFFF',
                                escuro:'#A6C8FF', sobreEscuro:'#002F66', fundoEscuro:'#004787', frenteEscura:'#D3E4FF', fracaEscura:'#082E52' },
  roxo:    { nome: 'Roxo',     claro:'#6B4EA8', sobreClaro:'#FFFFFF', fundoClaro:'#E9DDFF', frenteClara:'#4A2E86', fracaClara:'#F2EAFF',
                                escuro:'#CFBCFF', sobreEscuro:'#2A1757', fundoEscuro:'#523A8C', frenteEscura:'#E9DDFF', fracaEscura:'#31215C' },
  rosa:    { nome: 'Rosa',     claro:'#B1256B', sobreClaro:'#FFFFFF', fundoClaro:'#FFD9E6', frenteClara:'#8A0F50', fracaClara:'#FFE8F0',
                                escuro:'#FFB0CD', sobreEscuro:'#54082F', fundoEscuro:'#7C1747', frenteEscura:'#FFD9E6', fracaEscura:'#43102A' },
  laranja: { nome: 'Laranja',  claro:'#9C4310', sobreClaro:'#FFFFFF', fundoClaro:'#FFDBC8', frenteClara:'#7A3100', fracaClara:'#FFEDE3',
                                escuro:'#FFB694', sobreEscuro:'#5A1C00', fundoEscuro:'#7D330A', frenteEscura:'#FFDBC8', fracaEscura:'#401B06' },
  cinza:   { nome: 'Cinza',    claro:'#4A5560', sobreClaro:'#FFFFFF', fundoClaro:'#DCE3EA', frenteClara:'#313B45', fracaClara:'#EBF0F4',
                                escuro:'#BFC9D4', sobreEscuro:'#22292F', fundoEscuro:'#3C4753', frenteEscura:'#DCE3EA', fracaEscura:'#252C33' },
};

const FUNDOS = {
  nenhum:       { nome: 'Liso',          tipo:'nenhum' },
  quadriculado: { nome: 'Quadriculado',  tipo:'padrao' },
  pontilhado:   { nome: 'Pontilhado',    tipo:'padrao' },
  degrade:      { nome: 'Degradê',       tipo:'padrao' },
  ondas:        { nome: 'Ondas',         tipo:'padrao' },
  bolhas:       { nome: 'Bolhas subindo', tipo:'animado' },
  aurora:       { nome: 'Aurora',        tipo:'animado' },
  foto:         { nome: 'Sua foto',      tipo:'arquivo' },
  gif:          { nome: 'Seu GIF',       tipo:'arquivo' },
  video:        { nome: 'Seu vídeo',     tipo:'arquivo' },
};

/* Os três últimos são a mesma coisa por dentro: um arquivo que a
   pessoa escolheu. O que muda é o que o app aceita e como desenha. */
const ACEITA = { foto: 'image/*', gif: 'image/gif', video: 'video/*' };
const TEM_ARQUIVO = ['foto', 'gif', 'video'];

const visual = {
  cor: 'amarelo',
  fundo: 'nenhum',
  desfoque: 8,
  opacidade: 86,
  brilho: 100,   // vale para foto, gif e vídeo
  foto: '',
  midia: null,   // { tipo, nome, tamanho } do arquivo guardado
};

function lerVisual() {
  Object.assign(visual, lerGuardado('cf:visual', {}));
}
function guardarVisual() { guardar('cf:visual', visual); }

/* ---------- a aparência vai com a conta ----------
   Cor, tema, fonte, fundo e os ajustes dele ficam em D.config.aparencia,
   que sincroniza como o resto da config. O ARQUIVO do fundo (foto, GIF,
   vídeo) é grande demais pra conta: esse vai pelo Google Drive. */
const PADRAO_VISUAL = { cor: 'amarelo', fundo: 'nenhum', desfoque: 8, opacidade: 86, brilho: 100 };

/* Foto, GIF e vídeo são de cada aparelho (7.16): a conta só leva os
   fundos desenhados pelo app. Com um arquivo aqui, a conta guarda o
   último fundo desenhado que valia, e ninguém sobrescreve o arquivo. */
function fundoPraConta() {
  if (!TEM_ARQUIVO.includes(visual.fundo)) return visual.fundo;
  const daConta = D?.config?.aparencia?.fundo;
  return daConta && !TEM_ARQUIVO.includes(daConta) ? daConta : 'nenhum';
}

function aparenciaDaqui() {
  return { cor: visual.cor, fundo: fundoPraConta(), desfoque: visual.desfoque,
    opacidade: visual.opacidade, brilho: visual.brilho,
    tema: temaEscolhido(), fonte: fonteEscolhida() };
}
const mesmaAparencia = (a, b) => ['cor', 'fundo', 'desfoque', 'opacidade', 'brilho', 'tema', 'fonte']
  .every((k) => a?.[k] === b?.[k]);

/** Chamar só quando a PESSOA muda algo, nunca ao aplicar o que veio da conta. */
function levarAparenciaPraConta() {
  if (!D) return;
  const agoraAqui = aparenciaDaqui();
  if (mesmaAparencia(agoraAqui, D.config?.aparencia)) return;
  D.config = D.config || {};
  D.config.aparencia = agoraAqui;
  D.config.atualizadoEm = agora();
  mexeuNosDados();
}

/** O que veio da conta passa a valer aqui. Devolve se mudou algo. */
function aplicarAparenciaDaConta() {
  const a = D?.config?.aparencia;
  if (!a) {
    // Conta ainda sem aparência: a deste aparelho vira a da conta
    // (só depois da primeira sincronia, pra não passar na frente de outro).
    if (D?.sincroniaIniciada && contaLogada()
        && !mesmaAparencia(aparenciaDaqui(), { ...PADRAO_VISUAL, tema: 'sistema', fonte: 'charmosa' })) {
      levarAparenciaPraConta();
    }
    return false;
  }
  if (mesmaAparencia(a, aparenciaDaqui())) return false;
  if (CORES[a.cor]) visual.cor = a.cor;
  for (const k of ['desfoque', 'opacidade', 'brilho']) if (Number.isFinite(a[k])) visual[k] = a[k];
  // Fundo desenhado vem da conta, a não ser que este aparelho tenha o
  // seu próprio arquivo: esse fica.
  if (FUNDOS[a.fundo] && !TEM_ARQUIVO.includes(a.fundo) && !TEM_ARQUIVO.includes(visual.fundo)) {
    visual.fundo = a.fundo;
  }
  if (TEMAS[a.tema]) aplicarTema(a.tema);
  if (FONTES[a.fonte]) aplicarFonte(a.fonte);
  guardarVisual();
  aplicarVisual();
  return true;
}

/** Ao sair da conta: volta tudo ao jeito de fábrica. */
async function voltarAparenciaPadrao() {
  try { await apagarMidia(); } catch { /* paciência */ }
  Object.assign(visual, PADRAO_VISUAL, { foto: '', midia: null });
  guardarVisual();
  aplicarTema('sistema');
  aplicarFonte('charmosa');
  aplicarVisual();
}

/** Pinta a cor escolhida por cima das variáveis do tema. */
function aplicarCor() {
  const c = CORES[visual.cor] || CORES.amarelo;
  const escuro = temaEmUso() === 'escuro';
  const r = document.documentElement.style;
  r.setProperty('--menta',        escuro ? c.escuro : c.claro);
  r.setProperty('--sobre-menta',  escuro ? c.sobreEscuro : c.sobreClaro);
  r.setProperty('--menta-fundo',  escuro ? c.fundoEscuro : c.fundoClaro);
  r.setProperty('--menta-frente', escuro ? c.frenteEscura : c.frenteClara);
  r.setProperty('--menta-fraca',  escuro ? c.fracaEscura : c.fracaClara);
  r.setProperty('--risco', escuro ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.07)');
}

/** Monta a camada de fundo e regula véu, desfoque e transparência. */
function aplicarFundo() {
  const papel = $('papel');
  const temFundo = visual.fundo !== 'nenhum';
  papel.className = 'papel' + (temFundo ? ' papel--' + visual.fundo : '');
  papel.style.display = temFundo ? '' : 'none';
  papel.innerHTML = '';
  papel.style.backgroundImage = '';

  if (TEM_ARQUIVO.includes(visual.fundo)) {
    // O arquivo mora no IndexedDB, então a leitura é assíncrona: o
    // fundo entra um instante depois do resto, e tudo bem.
    lerMidia().then((m) => {
      if (!m || !TEM_ARQUIVO.includes(visual.fundo)) return;
      if (m.tipo === 'video') {
        const v = document.createElement('video');
        v.src = m.url;
        v.autoplay = true; v.loop = true; v.playsInline = true;
        v.muted = true;            // vídeo de fundo com som seria um pesadelo
        v.setAttribute('muted', '');
        v.className = 'papel__video';
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
          v.autoplay = false; v.pause();
        }
        // Nem todo aparelho decodifica todo vídeo. Um arquivo só de
        // áudio, ou num formato que o aparelho não abre, carregaria
        // em silêncio e deixaria a tela preta sem explicação.
        v.addEventListener('error', () => reclamarDoVideo('Esse vídeo eu não consigo abrir aqui'));
        v.addEventListener('loadeddata', () => {
          if (!v.videoWidth) reclamarDoVideo('Esse arquivo não tem imagem, só som');
        });
        papel.appendChild(v);
      } else {
        papel.style.backgroundImage = `url(${m.url})`;
      }
    });
  }
  if (visual.fundo === 'bolhas') {
    for (let i = 0; i < 14; i++) {
      const b = document.createElement('span');
      const tam = 18 + Math.random() * 50;
      b.style.cssText = `left:${Math.random()*100}%;width:${tam}px;height:${tam}px;` +
        `animation-duration:${16 + Math.random()*18}s;animation-delay:-${Math.random()*20}s`;
      papel.appendChild(b);
    }
  }
  if (visual.fundo === 'aurora') {
    for (let i = 0; i < 3; i++) {
      const b = document.createElement('span');
      const tam = 260 + i * 90;
      b.style.cssText = `left:${[5, 45, 70][i]}%;top:${[10, 45, 5][i]}%;width:${tam}px;height:${tam}px;` +
        `animation-duration:${18 + i*7}s;animation-delay:-${i*4}s;opacity:${.5 - i*.1}`;
      papel.appendChild(b);
    }
  }

  // Vidro (cartão translúcido e borrado) só com foto, GIF ou vídeo. Nos
  // fundos desenhados o cartão é sólido e o desenho aparece em volta:
  // linha fina vista através de vidro borrado ficava suja e falhada,
  // principalmente no tema claro.
  const vidro = TEM_ARQUIVO.includes(visual.fundo);
  document.body.classList.toggle('com-fundo', temFundo);
  document.body.classList.toggle('fundo-arquivo', vidro);
  const r = document.documentElement.style;
  r.setProperty('--desfoque', vidro ? visual.desfoque + 'px' : '0px');
  r.setProperty('--opacidade', vidro ? visual.opacidade + '%' : '100%');
  // O modal usa um vidro mais forte e fecha mais a transparência: ele
  // cobre a tela inteira e é onde a pessoa lê e digita.
  r.setProperty('--desfoque-modal', vidro ? Math.max(visual.desfoque, 14) + 'px' : '0px');
  r.setProperty('--opacidade-modal', vidro ? Math.min(100, visual.opacidade + 12) + '%' : '100%');
  // O véu escurece a foto e nada mais. Antes ele vinha amarrado à
  // transparência dos cartões, e mexer num mexia no outro sem motivo.
  $('veu').style.opacity = TEM_ARQUIVO.includes(visual.fundo) ? (100 - visual.brilho) / 100 : 0;
}

/**
 * Quando o vídeo não serve, voltamos para o fundo liso e dizemos por
 * quê. Deixar a tela preta sem explicação seria pior.
 */
let jaReclamou = false;
function reclamarDoVideo(motivo) {
  if (jaReclamou) return;
  jaReclamou = true;
  avisar(motivo);
  visual.fundo = 'nenhum';
  guardarVisual();
  aplicarFundo();
  setTimeout(() => { jaReclamou = false; }, 3000);
}

function aplicarVisual() { aplicarCor(); aplicarFundo(); }

function mudarCor(chave) { visual.cor = chave; guardarVisual(); levarAparenciaPraConta(); aplicarVisual(); desenhar(); avisar('Cor trocada!'); }
function mudarFundo(chave) {
  if (TEM_ARQUIVO.includes(chave) && !visual.midia) { escolherArquivoDeFundo(chave); return; }
  visual.fundo = chave; guardarVisual(); levarAparenciaPraConta(); aplicarVisual(); desenhar();
}
function mudarDesfoque(v) { visual.desfoque = Number(v); guardarVisual(); levarAparenciaPraConta(); aplicarFundo(); desenhar(); }
function mudarOpacidade(v) { visual.opacidade = Number(v); guardarVisual(); levarAparenciaPraConta(); aplicarFundo(); desenhar(); }
function mudarBrilho(v) { visual.brilho = Number(v); guardarVisual(); levarAparenciaPraConta(); aplicarFundo(); desenhar(); }

/**
 * Escolher o arquivo de fundo: foto, GIF ou vídeo.
 *
 * O arquivo vai para o IndexedDB, não para o localStorage: um vídeo
 * de poucos segundos já estoura o limite de lá, e virar texto ainda
 * infla o tamanho em um terço.
 */
function escolherArquivoDeFundo(qual) {
  const campo = document.createElement('input');
  campo.type = 'file';
  campo.accept = ACEITA[qual] || 'image/*';
  campo.onchange = async () => {
    const arquivo = campo.files?.[0];
    if (!arquivo) return;
    if (arquivo.size > 120 * 1024 * 1024) {
      avisar('Esse aí é grande demais, tenta um menor');
      return;
    }
    try {
      visual.midia = await guardarMidia(arquivo);
      visual.fundo = visual.midia.tipo === 'video' ? 'video'
                   : (arquivo.type === 'image/gif' ? 'gif' : 'foto');
      visual.foto = '';
      guardarVisual(); levarAparenciaPraConta(); aplicarVisual(); desenhar();
      avisar('Ficou bonito!');
      // Com o Drive ligado e o acesso valendo, já leva pros outros
      // aparelhos. Sem acesso, a tela de Fundo mostra "Enviar pro Drive".
    } catch (e) {
      avisar('Não consegui guardar esse arquivo');
      console.warn(e);
    }
  };
  campo.click();
}

async function tirarFoto() {
  // Tirar aqui tira de todos: sem isto o outro aparelho traria de volta.
  if (fundoDrive()) {
    const id = fundoDrive().id;
    guardarDriveCfg('fundoDrive', null);
    if (temAcesso()) jogarNaLixeira(id).catch(() => {});
  }
  await apagarMidia();
  visual.midia = null;
  visual.foto = '';
  visual.fundo = 'nenhum';
  guardarVisual(); levarAparenciaPraConta(); aplicarVisual(); desenhar();
  avisar('Tirei o fundo');
}

/* ===================================================================
   Aparência, em quatro assuntos.

   Era uma tela só, longa demais, com um parágrafo de explicação no
   meio que ninguém lia. Agora cada assunto tem a sua tela, e o texto
   que explicava as coisas virou um "?" ao lado do título, quem
   precisa, toca; quem não precisa, não tropeça nele.
   =================================================================== */

function resumoDaAparencia(chave) {
  return {
    'aparencia/tema':  TEMAS[temaEscolhido()].nome,
    'aparencia/cor':   CORES[visual.cor].nome,
    'aparencia/fundo': FUNDOS[visual.fundo].nome,
    'aparencia/fonte': FONTES[fonteEscolhida()].nome,
  }[chave];
}

function listaDaAparencia() {
  return `<div class="pilha">
    ${Object.entries(SUB_APARENCIA).map(([chave, f]) => `
      <button class="cartao" onclick="irNoAjuste('${chave}')">
        <span class="pastilha pastilha--${f.cor}">${icone(f.icone)}</span>
        <span class="cartao__meio">
          <div class="chave__nome">${f.nome}</div>
          <div class="chave__sub">${escapar(resumoDaAparencia(chave))}</div>
        </span>
        <span class="cartao__acao">${icone('seta',15)}</span>
      </button>`).join('')}
  </div>`;
}

/** Um título com um "?" que abre a explicação daquele assunto. */
function tituloComAjuda(texto, assunto) {
  return `<div class="titulo-ajuda">
    <span class="secao-form__nome" style="margin:0">${texto}</span>
    <button class="ajuda-botao" onclick="explicarAjuste('${assunto}')" aria-label="O que é isso?">
      ${icone('ajuda', 15)}
    </button>
  </div>`;
}

const EXPLICACOES = {
  fundo: {
    titulo: 'O fundo',
    texto: `Os primeiros são desenhados pelo app e ficam bem em qualquer tema.
      Os três últimos são seus: foto, GIF ou vídeo, e ficam só neste aparelho
      (os desenhados vão com a sua conta). Escolhendo um seu, aparecem
      os controles de brilho, vidro e transparência para você deixar o texto
      legível por cima dele.`,
  },
  tema: {
    titulo: 'Claro ou escuro',
    texto: `Escuro cansa menos os olhos à noite; claro se lê melhor no sol.
      Deixando em "igual ao aparelho", eu mudo junto quando o seu celular muda.`,
  },
  cor: {
    titulo: 'A cor do app',
    texto: `É a cor dos botões, dos ícones e dos destaques. Cada uma tem uma
      versão para o tema claro e outra para o escuro, então trocar de tema não
      estraga a cor que você escolheu.`,
  },
  transparencia: {
    titulo: 'Transparência e efeito vidro',
    texto: `<b>Transparência</b> é o quanto o fundo aparece através dos cartões.
      Quanto mais transparente, mais você vê o fundo, e mais difícil fica ler
      os números.<br><br>
      <b>Efeito vidro</b> deixa o fundo borrado onde ele atravessa. É o que
      permite ver o fundo sem perder a leitura: o desenho continua ali, mas sem
      concorrer com os números.<br><br>
      Se as letras sumirem, diminua a transparência ou aumente o vidro. E se o
      seu fundo for muito claro, troque o tema para claro, eu não tenho como
      adivinhar a foto que você escolheu.`,
  },
  brilho: {
    titulo: 'Brilho do fundo',
    texto: `Escurece a sua foto, GIF ou vídeo sem mexer nos cartões. É o jeito
      mais rápido de fazer um fundo claro demais parar de brigar com o texto.`,
  },
  fonte: {
    titulo: 'A fonte',
    texto: `A primeira muda só os números e os títulos, deixando o resto numa
      letra calma de ler. As outras duas mudam tudo. Os valores continuam
      alinhados em coluna em qualquer uma, para o dinheiro não dançar.`,
  },
};

function explicarAjuste(assunto) {
  const e = EXPLICACOES[assunto];
  if (!e) return;
  mostrarFolha(`
    <div class="folha__titulo">${e.titulo}</div>
    <p class="explica">${e.texto}</p>
    <button class="principal" onclick="fecharFolha()">Entendi!</button>`);
}

function parteDoTema() {
  return `
    ${tituloComAjuda('Como o app se veste', 'tema')}
    <div class="pilha">
      ${Object.entries(TEMAS).map(([chave, t]) => `
        <button class="cartao ${chave===temaEscolhido()?'item--marcado':''}" onclick="trocarTema('${chave}')">
          <span class="pastilha ${chave===temaEscolhido()?'pastilha--menta':'pastilha--ouro'}">${icone(t.icone)}</span>
          <span class="cartao__meio">
            <div class="chave__nome">${t.nome}</div>
            <div class="chave__sub">${t.sub}</div>
          </span>
          ${chave===temaEscolhido() ? `<span class="cartao__acao">${icone('check',16)}</span>` : ''}
        </button>`).join('')}
    </div>`;
}

function parteDaCor() {
  return `
    ${tituloComAjuda('Escolha uma', 'cor')}
    <div class="cores">
      ${Object.entries(CORES).map(([chave, c]) => `
        <button class="cor ${chave===visual.cor?'cor--ativa':''}" onclick="mudarCor('${chave}')"
          title="${c.nome}" style="background:${temaEmUso()==='escuro'?c.escuro:c.claro}">
          ${chave===visual.cor ? `<span style="color:${temaEmUso()==='escuro'?c.sobreEscuro:c.sobreClaro}">${icone('check',18)}</span>` : ''}
        </button>`).join('')}
    </div>
    <p class="explica explica--fraco">${CORES[visual.cor].nome} agora.</p>`;
}

function parteDaFonte() {
  return `
    ${tituloComAjuda('Escolha uma', 'fonte')}
    <div class="pilha">
      ${Object.entries(FONTES).map(([chave, f]) => `
        <button class="cartao ${chave===fonteEscolhida()?'item--marcado':''}" onclick="trocarFonte('${chave}')">
          <span class="cartao__meio">
            <span class="chave__nome" style="font-family:${f.destaque}">${f.nome} · R$ 1.234,56</span>
            <span class="chave__sub">${f.sub}</span>
          </span>
          ${chave===fonteEscolhida() ? `<span class="cartao__acao">${icone('check',16)}</span>` : ''}
        </button>`).join('')}
    </div>`;
}

function parteDoFundo() {
  const temFundo = visual.fundo !== 'nenhum';
  return `
    ${tituloComAjuda('Escolha um', 'fundo')}
    <div class="fundos">
      ${Object.entries(FUNDOS).map(([chave, f]) => `
        <button class="fundo ${chave===visual.fundo?'fundo--ativo':''}" onclick="mudarFundo('${chave}')">
          <span class="fundo__amostra">${amostraDeFundo(chave)}</span>
          <span class="fundo__nome">${f.nome}</span>
        </button>`).join('')}
    </div>
    ${visual.midia ? `<div class="rodape-form" style="margin-top:0">
      <button class="secundario" onclick="escolherArquivoDeFundo('${visual.fundo}')">Trocar</button>
      <button class="apagar" onclick="tirarFoto()">Tirar</button>
    </div>
    <p class="explica explica--fraco" style="margin-top:6px">
      ${escapar(visual.midia.nome || 'arquivo')} · ${emTamanho(visual.midia.tamanho)}
      ${visual.fundo === 'video' ? ' · sem som, como todo fundo deve ser' : ''}
    </p>` : ''}
    ${linhaDoFundoNoDrive()}

    ${temFundo ? `
      ${tituloComAjuda('Como vai ficar', 'transparencia')}
      ${previaDoFundo()}

      ${TEM_ARQUIVO.includes(visual.fundo) ? `
        ${tituloComAjuda('Brilho do fundo', 'brilho')}
        <div class="medidas">
          ${BRILHOS.map((b) => `
            <button class="medida ${b.valor===visual.brilho?'medida--ativa':''}"
              onclick="mudarBrilho(${b.valor})">${b.nome}</button>`).join('')}
        </div>

      <div class="secao-form__nome">Efeito vidro nos cartões</div>
      <div class="medidas">
        ${DESFOQUES.map((d) => `
          <button class="medida ${d.valor===visual.desfoque?'medida--ativa':''}"
            onclick="mudarDesfoque(${d.valor})">${d.nome}</button>`).join('')}
      </div>

      <div class="secao-form__nome">Transparência dos cartões</div>
      <div class="medidas">
        ${OPACIDADES.map((o) => `
          <button class="medida ${o.valor===visual.opacidade?'medida--ativa':''}"
            onclick="mudarOpacidade(${o.valor})">${o.nome}</button>`).join('')}
      </div>` : ''}` : ''}`;
}

/**
 * Preenche os lugares que mostram o arquivo de fundo (a prévia e a
 * miniatura) assim que ele é lido do IndexedDB. Não dá para fazer
 * isso na montagem do HTML porque a leitura é assíncrona.
 */
async function preencherAmostrasDeArquivo() {
  if (!TEM_ARQUIVO.includes(visual.fundo)) return;
  const m = await lerMidia();
  if (!m) return;
  for (const onde of document.querySelectorAll('.amostra-arquivo, .previa__papel--arquivo')) {
    onde.innerHTML = '';
    if (m.tipo === 'video') {
      const v = document.createElement('video');
      v.src = m.url; v.autoplay = true; v.loop = true; v.muted = true;
      v.playsInline = true; v.setAttribute('muted', '');
      v.className = 'papel__video';
      onde.appendChild(v);
    } else {
      onde.style.backgroundImage = `url(${m.url})`;
      onde.style.backgroundSize = 'cover';
      onde.style.backgroundPosition = 'center';
    }
  }
}

/* Valores prontos em vez de barrinha: é mais fácil acertar e mais
   fácil repetir. Os nomes dizem o efeito, o número fica escondido. */
const DESFOQUES = [
  { nome: 'Nenhum', valor: 0 },
  { nome: 'Leve',   valor: 4 },
  { nome: 'Médio',  valor: 10 },
  { nome: 'Forte',  valor: 18 },
  { nome: 'Vidro',  valor: 28 },
];
const OPACIDADES = [
  { nome: 'Sólido',          valor: 100 },
  { nome: 'Quase sólido',    valor: 88 },
  { nome: 'Translúcido',     valor: 72 },
  { nome: 'Bem clarinho',    valor: 55 },
  { nome: 'Quase invisível', valor: 38 },
];
const BRILHOS = [
  { nome: 'Normal',        valor: 100 },
  { nome: 'Um pouco',      valor: 80 },
  { nome: 'Na metade',     valor: 60 },
  { nome: 'Bem escuro',    valor: 40 },
  { nome: 'Quase apagado', valor: 22 },
];

/**
 * A prévia: o fundo escolhido com quatro elementos de mentira por
 * cima. É o único jeito de decidir vidro e transparência sem sair da
 * tela para conferir.
 */
function previaDoFundo() {
  const ehArquivo = TEM_ARQUIVO.includes(visual.fundo) && visual.midia;
  const veu = ehArquivo ? (100 - visual.brilho) / 100 : 0;
  return `<div class="previa">
    <span class="previa__papel ${ehArquivo ? 'previa__papel--arquivo' : 'papel--' + visual.fundo}">
      ${visual.fundo === 'aurora'
        ? '<span style="position:absolute;left:5%;top:-20%;width:170px;height:170px;border-radius:50%;background:radial-gradient(circle,color-mix(in srgb,var(--menta) 55%,transparent) 0%,transparent 70%)"></span>'
        : ''}
      ${visual.fundo === 'bolhas'
        ? '<span style="position:absolute;left:15%;bottom:8px;width:26px;height:26px;border-radius:50%;background:color-mix(in srgb,var(--menta) 35%,transparent)"></span>' +
          '<span style="position:absolute;left:70%;bottom:40px;width:16px;height:16px;border-radius:50%;background:color-mix(in srgb,var(--menta) 28%,transparent)"></span>'
        : ''}
    </span>
    <span class="previa__veu" style="opacity:${veu}"></span>

    <div class="previa__cartao">
      <span class="pastilha pastilha--menta">${icone('cartao', 17)}</span>
      <span>
        <div class="previa__rotulo">Saldo em conta</div>
        <div class="previa__valor dinheiro">R$ 1.250,00</div>
      </span>
    </div>
    <div class="previa__cartao">
      <span class="pastilha pastilha--vermelha">${icone('desce', 17)}</span>
      <span>
        <div class="previa__nome">Mercado</div>
        <div class="previa__sub">12/03 · Cartão de Crédito</div>
      </span>
      <span class="previa__dir dinheiro">R$ 80,00</span>
    </div>
    <div class="previa__cartao">
      <span class="pastilha pastilha--verde">${icone('sobe', 17)}</span>
      <span>
        <div class="previa__nome">Salário</div>
        <div class="previa__sub">05/03 · Renda fixa</div>
      </span>
      <span class="previa__dir dinheiro">R$ 2.000,00</span>
    </div>
  </div>`;
}

/** Uma miniatura de cada fundo, desenhada com o próprio CSS dele. */
function amostraDeFundo(chave) {
  if (chave === 'nenhum') return '';
  if (TEM_ARQUIVO.includes(chave)) {
    const escolhido = visual.midia && visual.fundo === chave;
    const rotulo = { foto: 'Escolher', gif: 'Escolher GIF', video: 'Escolher vídeo' }[chave];
    if (!escolhido) {
      return `<span style="position:absolute;inset:0;display:grid;place-items:center;gap:4px;
            align-content:center;color:var(--menta-frente);background:var(--menta-fundo)">
           ${icone(chave === 'video' ? 'filme' : 'mais', 26)}
           <span style="font-size:11px;font-weight:700">${rotulo}</span>
         </span>`;
    }
    return `<span class="amostra-arquivo" data-tipo="${chave}"></span>
       <span style="position:absolute;inset:0;background:#000;opacity:${(100-visual.brilho)/100}"></span>`;
  }
  const bolinhas = chave === 'bolhas'
    ? '<span style="position:absolute;left:20%;bottom:10px;width:20px;height:20px;border-radius:50%;background:color-mix(in srgb,var(--menta) 40%,transparent)"></span>' +
      '<span style="position:absolute;left:60%;bottom:36px;width:13px;height:13px;border-radius:50%;background:color-mix(in srgb,var(--menta) 30%,transparent)"></span>'
    : '';
  const auroras = chave === 'aurora'
    ? '<span style="position:absolute;left:-10%;top:-30%;width:90px;height:90px;border-radius:50%;background:radial-gradient(circle,color-mix(in srgb,var(--menta) 60%,transparent) 0%,transparent 70%)"></span>'
    : '';
  return `<span class="papel--${chave}" style="position:absolute;inset:0;z-index:0"></span>${bolinhas}${auroras}`;
}

/* ---------------- folha e avisos ---------------- */
function mostrarFolha(html, { larga = false } = {}) {
  if (!$('folha').classList.contains('aberta')) history.pushState({ dentro: true }, '');
  $('folha').classList.toggle('folha--larga', larga);
  $('folha').innerHTML = `<div class="folha__puxador"></div>` + html;
  $('cortina').classList.add('aberta');
  $('folha').classList.add('aberta');
  ligarMascaras($('folha'));
}
function fecharFolha() {
  // Tirar o foco de dentro da folha antes de fechar: senão o cursor
  // continua num campo escondido e, entre outras coisas, digitar
  // deixa de mandar para a busca.
  if ($('folha').contains(document.activeElement)) document.activeElement.blur();
  conferencia.voltar = null;
  $('cortina').classList.remove('aberta');
  $('folha').classList.remove('aberta');
}

function avisar(texto) {
  const b = document.createElement('div');
  // Um aviso por vez: o novo substitui o anterior em vez de empilhar.
  document.querySelectorAll('.aviso').forEach((v) => v.remove());
  // O visual mora no CSS (.aviso): contraste invertido, escuro no tema
  // claro e claro no escuro, para não sumir em cima de fundo nenhum.
  b.className = 'aviso';
  b.setAttribute('role', 'status');
  b.innerHTML = `<span class="aviso__marca">${icone('check', 14)}</span><span></span>`;
  b.lastChild.textContent = texto;
  document.body.appendChild(b);
  requestAnimationFrame(() => requestAnimationFrame(() => b.classList.add('aviso--vem')));
  setTimeout(() => { b.classList.remove('aviso--vem'); setTimeout(() => b.remove(), 300); }, 2400);
}

/**
 * Digitar uma letra em qualquer lugar da lista já manda para a busca.
 * Quem tem 554 lançamentos não quer caçar o campo com o ponteiro.
 */
document.addEventListener('keydown', (e) => {
  if (!['receitas','despesas','devedores'].includes(estado.tela)) return;
  if ($('folha').classList.contains('aberta')) return;
  if (e.ctrlKey || e.altKey || e.metaKey) return;
  const ativo = document.activeElement;
  const escrevendoDeVerdade = ['INPUT','SELECT','TEXTAREA'].includes(ativo?.tagName)
    && !$('folha').contains(ativo) && !$('entrada').contains(ativo);
  if (escrevendoDeVerdade) return;
  if (e.key.length !== 1 || e.key === ' ') return;
  const campo = document.querySelector('.barra__interno .busca input')
             || document.querySelector('#conteudo .busca input');
  if (!campo) return;
  campo.focus();
  // A tecla que disparou entra sozinha, senão a primeira letra se perde.
  estado.busca = e.key;
  campo.value = e.key;
  redesenharLista();
  (document.querySelector('.barra__interno .busca input')
   || document.querySelector('#conteudo .busca input'))?.focus();
  e.preventDefault();
});

/**
 * Redesenhar quando a janela muda de largura, e só.
 *
 * No Android o teclado que sobe conta como "resize": a altura encolhe.
 * Como isso refazia a tela inteira, o campo de busca era destruído no
 * instante em que ele ganhava o foco, e o teclado abria e fechava na
 * cara do usuário. A largura, essa sim, muda quando ele vira o
 * aparelho ou arrasta a janela no computador — aí redesenhar faz
 * sentido. Mesmo assim, não no meio de uma digitação.
 */
let larguraAnterior = window.innerWidth;
window.addEventListener('resize', () => {
  if (window.innerWidth === larguraAnterior) return;
  larguraAnterior = window.innerWidth;
  const ativo = document.activeElement;
  if (['INPUT','SELECT','TEXTAREA'].includes(ativo?.tagName)) return;
  desenhar();
});

// Uma entrada de reserva no histórico: é ela que o primeiro "voltar"
// consome, deixando o app decidir o que fazer.
// Quem inicia tudo isso é o app.js, pelo iniciarTela().

/* ===================================================================
   O HTML chama estas por nome.
   Este arquivo é um módulo, então nada aqui é global por padrão. As
   telas são montadas como texto, com `onclick="ir('receitas')"` e
   afins, e para isso funcionar as funções precisam estar ao alcance
   do HTML. É o preço de desenhar com texto em vez de montar elemento
   por elemento, e vale: o arquivo fica legível.
   =================================================================== */
Object.assign(window, {
  guardarDoPlano, escolherPrazoDaMeta, mudarRetratoNoInicio, mudarMostrarFatura,
  escolherRepete, mudarVezesNovo, limitarVezesNovo, atualizarParcelasNovo, verTodasAsOpcoes,
  // Estas não vêm de onclick: o botão flutuante é ligado por código, e
  // as outras servem para conferir o app de fora enquanto ele cresce.
  abrirNovo, abrirMenuInvestir, abrirNovoDevedor, desenhar, redesenharLista, apagarParcelasAgora, aplicarRenomeio,
  listaInvestimento, painel,
  temaEscolhido, fonteEscolhida, aplicarVisual, restaurarBackup,
  estado, visual, guardarVisual, preencherAmostrasDeArquivo,
  conexaoGuardada, mostrarEntrada, esconderEntrada, normalizarEndereco,
  explicarAjuste, listaDaAparencia,
  procurarAtualizacaoAgora, baixarVersaoNova,
  abrirCopiarFixos, copiarFixosAgora, mudarSemDevedores, aplicarEdicao, apagarDaSerieAgora, explicarForaDoSaldo, fecharAjudaFora,
  reporRetiradas, deixarReporPraDepois, mostrarEfeitoDaRetirada,
  abrirPagarFatura, marcarNaFatura, confirmarPagarFatura, escolherOpcao, instalarPeloAjuste, sincronizarPeloBotao, testarBancoDosAjustes,
  abrirEspelharBanco, espelharBancoAgora, abrirMandarNoBanco, mandarNoBancoAgora,
  porDataNoCampo, abrirMeta, salvarMeta, virarEstorno,
  sugerirDescricao, esconderSugestoes, usarSugestao, atualizarResumoNovo, mudarFormularioDetalhado, alternarValores,
  escolherQuitacao, abrirDrive, conectarDrive, desconectarDrive, prepararDrive, anexar, tirarAnexo, enviarFundoAgora, trazerFundoAgora,
  mostrarConta, valorDe, entrarNaConta, criarMinhaConta, pedirSenhaNova, salvarSenhaNova,
  juntarComAConta, ficarSoComAConta, abrirConta, pedirParaSair, mandarLinkDeSenha, sairDaConta,
  procurarNaAjuda, escolherGrupoAjuda, abrirPerguntaAjuda, abrirPrimeirosPassos, irNoTour, dispensarTour,
  abrirFiltro, escolherSituacao, alternarForma, marcarTodasAsFormas, limparFiltro,
  mudarExportar, baixarExtrato, baixarRelatorio, mudarFechamento,
  escolherArquivoDoBanco, marcarVindosComoPendente, corrigirDiferenca, mudarFechamentoDaConferencia,
  abrirDaConferencia, lancarOsQueFaltam,
  baixarPlanilhaDeDados, baixarInstrucoesDaPlanilha, copiarInstrucoesDaPlanilha, anexarPlanilha,
  marcarLinhaDaPlanilha, aplicarPlanilhaMarcada, aplicarPlanilhaComBackup, fazerPlanilha, desenharPlanilha,
  abrirVarios, trocarTipoDosVarios, mudouNaPlanilha, saiuDoCampo, teclaNaPlanilha,
  apagarLinhaDaPlanilha, salvarVarios, mascararCampo, apagarSelecionadosAgora,
  abrir, abrirDevedor, abrirInvestimento, abrirReajuste, apagarRendimento,
  apagarTudoMesmo, apagarTudoPasso1, apagarTudoPasso2, apagarTudoPasso3, avisar, baixarBackup,
  baixarBackupAntesDeApagar, abrirAppDepoisDeLigar, primeiraSincronia, voltarSemTrocar, conectar, conferirPalavra, confirmarReajuste, escolher,
  escolherArquivoDeBackup, escolherArquivoDeFundo, trocarDeBanco, excluir, excluirDevedor, explicarSaldo, explicarSobra,
  fecharFolha, gravarInvestir, gravarNovo, gravarNovoDevedor, ir,
  irNoAjuste, limparSelecao, marcar, marcarTodosComo, mostrarEntrada, mudarBrilho,
  mudarCor, mudarDesfoque, mudarFundo, mudarMes,
  mudarNome, mudarOpacidade, operacaoInvestir, pedirBackupParaRestaurar, previverReajuste,
  salvar, salvarDevedor, salvarRendimento, tirarFoto, trocarFonte, trocarTema,
  trocarTipoNovo, usarSoNesteAparelho, virarDevedor, virarStatus, voltarDosAjustes, voltarParaHoje,
});

/* ===================================================================
   Google Drive: comprovantes e fundo.

   Cada pessoa conecta o Drive DELA (permissão "drive.file": o app só
   vê o que ele mesmo criou). O que fica na conta do Meus Gastos é só
   o endereço dos arquivos (D.config.drive, D.config.fundoDrive e o
   x.anexo de cada lançamento), então qualquer aparelho com a mesma
   conta acha os mesmos arquivos.

   O acesso do Google vale ~1 hora e só renova com um toque. Por isso
   as ações que precisam dele nascem sempre de um botão, e quando o
   acesso venceu o primeiro toque renova e o segundo faz.
   =================================================================== */

const driveCfg = () => D?.config?.drive || null;
const driveConectado = () => Boolean(driveCfg()?.pasta);
let pastasConferidas = false;

function guardarDriveCfg(chave, valor) {
  D.config = D.config || {};
  if (valor == null) delete D.config[chave]; else D.config[chave] = valor;
  D.config.atualizadoEm = agora();
  mexeuNosDados();
}

/** Renova o acesso se precisar. Chamar direto de um toque. */
async function acessoAoDrive() {
  if (temAcesso()) return true;
  await pedirAcesso({ email: driveCfg()?.email });
  return false;   // renovou agora: o próximo toque faz a ação
}

async function pastasDoDrive() {
  if (pastasConferidas) return driveCfg();
  const p = await garantirPastas(driveCfg() || {});
  const antes = driveCfg() || {};
  if (p.pasta !== antes.pasta || p.comprovantes !== antes.comprovantes || p.fundo !== antes.fundo) {
    guardarDriveCfg('drive', { ...antes, ...p });
  }
  pastasConferidas = true;
  return driveCfg();
}

function cartaoDoDrive() {
  const c = driveCfg();
  return `<button class="cartao" onclick="abrirDrive()" onpointerenter="prepararDrive()" ontouchstart="prepararDrive()">
    <span class="pastilha ${c ? 'pastilha--verde' : 'pastilha--menta'}">${icone('nuvem')}</span>
    <span class="cartao__meio">
      <div class="chave__nome">Google Drive</div>
      <div class="chave__sub">${c ? escapar(c.email || 'Conectado') + ' · comprovantes e fundo'
        : 'Guarde comprovantes e o fundo no seu Drive'}</div>
    </span>
    <span class="cartao__acao">${icone('seta', 15)}</span>
  </button>`;
}

function abrirDrive() {
  prepararDrive();
  const c = driveCfg();
  if (!c) {
    mostrarFolha(`
      <div class="folha__titulo">Google Drive</div>
      <p class="explica">Conecte o <b>seu</b> Google Drive para anexar comprovantes nos lançamentos
        e levar o fundo (foto, GIF ou vídeo) para todos os seus aparelhos.</p>
      <div class="conta">
        ${linhaDeTexto('Onde fica', 'Uma pasta "Meus Gastos" no seu Drive')}
        ${linhaDeTexto('O que o app vê', 'Só os arquivos que ele criou')}
        ${linhaDeTexto('Espaço', 'O do seu Drive (15 GB grátis)')}
      </div>
      <button class="principal" style="margin-top:14px" onclick="conectarDrive()">Conectar Google Drive</button>
      <div class="rodape-form"><button class="secundario" onclick="fecharFolha()">Agora não</button></div>`);
    return;
  }
  mostrarFolha(`
    <div class="folha__titulo">Google Drive</div>
    <div class="conta">
      ${linhaDeTexto('Conta', escapar(c.email || '—'))}
      ${linhaDeTexto('Pasta', 'Meus Gastos')}
      ${linhaDeTexto('Acesso agora', temAcesso() ? 'Ligado' : 'Renova no próximo toque')}
    </div>
    <a class="cartao" style="margin-top:12px;text-decoration:none;color:inherit"
       href="https://drive.google.com/drive/folders/${encodeURIComponent(c.pasta)}" target="_blank" rel="noopener">
      <span class="pastilha pastilha--verde">${icone('nuvem')}</span>
      <span class="cartao__meio"><div class="chave__nome">Abrir a pasta no Drive</div>
        <div class="chave__sub">Seus comprovantes e o fundo ficam lá</div></span>
      <span class="cartao__acao">${icone('seta', 15)}</span>
    </a>
    <button class="cartao" style="margin-top:10px" onclick="desconectarDrive()">
      <span class="pastilha pastilha--vermelha">${icone('sair')}</span>
      <span class="cartao__meio"><div class="chave__nome">Desconectar</div>
        <div class="chave__sub">Os arquivos continuam no seu Drive</div></span>
    </button>
    <div class="rodape-form"><button class="secundario" onclick="fecharFolha()">Fechar</button></div>`);
}

async function conectarDrive() {
  try {
    await pedirAcesso({ primeira: true });
    avisar('Conectando…');
    const quem = await quemEsta();
    pastasConferidas = false;
    const p = await garantirPastas(driveCfg() || {});
    guardarDriveCfg('drive', { ...p, email: quem.email, desde: paraISO(hoje()) });
    pastasConferidas = true;
    fecharFolha();
    desenhar();
    avisar('Drive conectado! Criei a pasta Meus Gastos');
    trazerFundoSeFaltar();
  } catch (e) {
    avisar(e.message || 'Não deu pra conectar o Drive');
    console.warn('Drive:', e);
  }
}

function desconectarDrive() {
  soltarAcesso();
  pastasConferidas = false;
  guardarDriveCfg('drive', null);
  fecharFolha();
  desenhar();
  avisar('Drive desconectado. Os arquivos continuam lá');
}

/* ---------- comprovante do lançamento ---------- */

function blocoDoAnexo(x) {
  const a = x.anexo;
  if (a?.id) return `
    <div class="anexo">
      <span class="pastilha pastilha--verde">${icone('clipe')}</span>
      <span class="anexo__meio"><div class="chave__nome">${escapar(a.nome || 'Comprovante')}</div>
        <div class="chave__sub">${emTamanho(a.tamanho)}${a.tamanho ? ' · ' : ''}no seu Drive</div></span>
    </div>
    <div class="fichas" style="margin-top:8px">
      <a class="ficha" href="${linkDoDrive(a.id)}" target="_blank" rel="noopener">Ver</a>
      ${driveConectado() ? `<button class="ficha" onclick="anexar('${x.id}')">Trocar</button>` : ''}
      <button class="ficha" onclick="tirarAnexo('${x.id}')">Tirar</button>
    </div>`;
  if (!driveConectado()) return `
    <p class="explica explica--fraco" style="margin:0">Para anexar, conecte o Google Drive.</p>
    <button class="secundario" style="width:100%;margin-top:8px" onclick="conectarDrive()">Conectar Google Drive</button>`;
  return `<button class="secundario" style="width:100%" onclick="anexar('${x.id}')">
    ${temAcesso() ? 'Anexar comprovante (foto ou PDF)' : 'Anexar comprovante'}</button>`;
}

function redesenharAnexo(x, texto) {
  const caixa = $('fol-anexo');
  if (!caixa) return;
  caixa.innerHTML = texto ? `<p class="explica" style="margin:0">${texto}</p>` : blocoDoAnexo(x);
}

async function anexar(id) {
  const x = achar(id);
  if (!x) return;
  try {
    if (!(await acessoAoDrive())) {
      // A janelinha do Google gastou o toque; o seletor de arquivo
      // precisa de outro.
      $('fol-anexo') && ($('fol-anexo').innerHTML = `<button class="principal" style="width:100%"
        onclick="anexar('${x.id}')">Escolher o arquivo</button>`);
      return;
    }
  } catch (e) { avisar(e.message); return; }
  const campo = document.createElement('input');
  campo.type = 'file';
  campo.accept = 'image/*,application/pdf';
  campo.onchange = async () => {
    const arquivo = campo.files?.[0];
    if (!arquivo) return;
    if (arquivo.size > 25 * 1024 * 1024) { avisar('Arquivo grande demais (até 25 MB)'); return; }
    redesenharAnexo(x, 'Enviando pro Drive…');
    try {
      const p = await pastasDoDrive();
      const ext = (arquivo.name.match(/\.[a-z0-9]{2,5}$/i) || [''])[0];
      const nome = `${x.data || ''} ${(x.descricao || 'comprovante').replace(/[\\/:*?"<>|]/g, '')}`.trim() + ext;
      const novo = await enviarArquivo(arquivo, p.comprovantes, nome);
      const antigo = x.anexo?.id;
      x.anexo = novo;
      mexeuNosDados(x);
      redesenharAnexo(x);
      redesenharLista?.();
      avisar('Comprovante guardado no seu Drive');
      if (antigo && antigo !== novo.id) jogarNaLixeira(antigo).catch(() => {});
    } catch (e) {
      redesenharAnexo(x);
      avisar(e.message || 'Não consegui enviar');
      console.warn('Drive:', e);
    }
  };
  campo.click();
}

async function tirarAnexo(id) {
  const x = achar(id);
  if (!x?.anexo) return;
  const antigo = x.anexo.id;
  // Acesso vencido: renova agora, no toque, para o arquivo ir para a
  // lixeira também. Se a pessoa não quiser, sai só do lançamento.
  if (!temAcesso() && driveConectado()) {
    try { await pedirAcesso({ email: driveCfg()?.email }); } catch { /* segue sem o Drive */ }
  }
  if (x.anexo?.id !== antigo) return;   // trocaram enquanto a janelinha estava aberta
  delete x.anexo;
  mexeuNosDados(x);
  redesenharAnexo(x);
  redesenharLista?.();
  // Só diz que foi para a lixeira depois que o Drive confirmar.
  try {
    if (!temAcesso()) throw new Error('sem acesso');
    await jogarNaLixeira(antigo);
    avisar('Tirei. O arquivo foi pra lixeira do Drive');
  } catch (e) {
    avisar('Tirei do lançamento. O arquivo continua no Drive');
    console.warn('Drive:', e);
  }
}

/* ---------- fundo pelo Drive ---------- */

const fundoDrive = () => D?.config?.fundoDrive || null;
const fundoFaltando = () => Boolean(fundoDrive()?.id && fundoDrive().id !== visual.midia?.driveId);

async function mandarFundoProDrive(arquivo) {
  const p = await pastasDoDrive();
  const f = await enviarArquivo(arquivo, p.fundo, 'fundo - ' + (arquivo.name || 'arquivo'));
  const antigo = fundoDrive()?.id;
  guardarDriveCfg('fundoDrive', { id: f.id, nome: arquivo.name || f.nome, tamanho: f.tamanho,
    tipo: f.tipo, fundo: visual.fundo });
  if (visual.midia) { visual.midia.driveId = f.id; guardarVisual(); }
  if (antigo && antigo !== f.id) jogarNaLixeira(antigo).catch(() => {});
}

/** Botão "Enviar pro Drive" da tela de Fundo. */
async function enviarFundoAgora() {
  try {
    if (!(await acessoAoDrive())) { desenhar(); avisar('Pronto, toca de novo pra enviar'); return; }
    const arquivo = await lerArquivoDaMidia();
    if (!arquivo) { avisar('Não achei o arquivo do fundo aqui'); return; }
    avisar('Enviando o fundo pro Drive…');
    await mandarFundoProDrive(new File([arquivo], visual.midia?.nome || 'fundo', { type: arquivo.type }));
    desenhar();
    avisar('Fundo no Drive: vai aparecer nos outros aparelhos');
  } catch (e) { avisar(e.message || 'Não consegui enviar'); console.warn('Drive:', e); }
}

async function baixarFundoDoDrive() {
  const f = fundoDrive();
  const blob = await baixarArquivo(f.id);
  const arquivo = new File([blob], f.nome || 'fundo', { type: blob.type || f.tipo });
  visual.midia = { ...(await guardarMidia(arquivo)), driveId: f.id };
  visual.fundo = TEM_ARQUIVO.includes(f.fundo) ? f.fundo : (visual.midia.tipo === 'video' ? 'video' : 'foto');
  visual.foto = '';
  guardarVisual(); aplicarVisual(); desenhar();
}

/** Botão "Trazer o fundo do Drive". */
async function trazerFundoAgora() {
  try {
    if (!(await acessoAoDrive())) { desenhar(); avisar('Pronto, toca de novo pra trazer'); return; }
    avisar('Trazendo o fundo do Drive…');
    await baixarFundoDoDrive();
    avisar('Ficou bonito!');
  } catch (e) { avisar(e.sumiu ? 'O fundo não está mais no Drive' : (e.message || 'Não deu')); }
}

/** Desligado na 7.16: foto, GIF e vídeo de fundo ficam em cada aparelho. */
function trazerFundoSeFaltar() {
  return;
  // eslint-disable-next-line no-unreachable
  if (!fundoFaltando() || !temAcesso()) return;
  baixarFundoDoDrive().catch((e) => console.warn('Fundo do Drive:', e?.message || e));
}

function linhaDoFundoNoDrive() {
  // 7.16: sem Drive no fundo. Só avisa que o arquivo é deste aparelho.
  return TEM_ARQUIVO.includes(visual.fundo) ? `<p class="explica explica--fraco" style="margin-top:10px">
      Foto, GIF e vídeo ficam só neste aparelho. A cor e os fundos desenhados vão com a sua conta.</p>` : '';
  // eslint-disable-next-line no-unreachable
  if (fundoFaltando()) return `<button class="cartao" style="margin-top:10px" onclick="trazerFundoAgora()">
      <span class="pastilha pastilha--verde">${icone('nuvem')}</span>
      <span class="cartao__meio"><div class="chave__nome">Trazer o fundo do Drive</div>
        <div class="chave__sub">${escapar(fundoDrive().nome || 'Seu fundo')} · escolhido em outro aparelho</div></span>
    </button>`;
  if (!driveConectado() || !visual.midia || !TEM_ARQUIVO.includes(visual.fundo)) return '';
  if (visual.midia.driveId) return `<p class="explica explica--fraco" style="margin-top:10px">
      Este fundo está no seu Drive e aparece nos seus outros aparelhos.</p>`;
  return `<button class="cartao" style="margin-top:10px" onclick="enviarFundoAgora()">
      <span class="pastilha pastilha--verde">${icone('nuvem')}</span>
      <span class="cartao__meio"><div class="chave__nome">Enviar pro Drive</div>
        <div class="chave__sub">Para aparecer nos seus outros aparelhos</div></span>
    </button>`;
}

/* ---------- devedores que ficaram para trás ---------- */

/** Quem não pagou (nem foi somado adiante) em meses antes do que está na tela. */
function devendoDeAntes() {
  const inicio = `${estado.ano}-${String(estado.mes + 1).padStart(2, '0')}-01`;
  return D.devedores
    .filter((v) => (v.pgtoPrevisto || '') && v.pgtoPrevisto < inicio)
    .filter((v) => aindaVaiPagar(v))
    .sort((a, b) => (a.pgtoPrevisto || '').localeCompare(b.pgtoPrevisto || ''));
}

function mesCurto(iso) {
  const m = Number(String(iso).slice(5, 7)) - 1;
  const a = Number(String(iso).slice(0, 4));
  return MESES[m].slice(0, 3).toLowerCase() + (a !== estado.ano ? '/' + String(a).slice(2) : '');
}

function blocoDevendoDeAntes(busca) {
  const lista = devendoDeAntes().filter((v) => combina(v, CAMPOS_BUSCA.devedores, busca));
  if (!lista.length) return '';
  const total = lista.reduce((s, v) => s + (+v.valor || 0), 0);
  return `<div class="antes">
    <div class="antes__cabeca"><span>Ainda devendo de meses antes</span>
      <span class="dinheiro">${real(total)}</span></div>
    ${lista.map((v) => linhaDeDevedor(v, mesCurto(v.pgtoPrevisto))).join('')}
  </div>`;
}

/* ===================================================================
   Entrada do módulo.
   =================================================================== */

/** Liga a tela a um arquivo de dados já normalizado. */
export function iniciarTela(dados) {
  D = dados;
  ligarRetrato({
    dados: () => D, real, icone, escapar,
    escondido: () => estado.esconderValores,
    abrirMes: (ano, mes) => { estado.ano = ano; estado.mes = mes - 1; ir('despesas'); },
  });
  anotarReposicaoVista();
  lerVisual();
  aplicarTema(temaEscolhido());
  aplicarFonte(fonteEscolhida());
  aplicarVisual();
  aplicarAparenciaDaConta();
  estado.semDevedores = lerGuardado('cf:semDevedores', false);
  estado.esconderValores = lerGuardado('cf:esconderValores', false);
  estado.ano = hoje().getFullYear();
  estado.mes = hoje().getMonth();
  history.replaceState({ raiz: true }, '');
  history.pushState({ dentro: true }, '');
  ligarVoltarDoAndroid();
  $('fab').onclick = abrirNovo;
  $('cortina').onclick = fecharFolha;
  desenhar();
  trazerFundoSeFaltar();
  setTimeout(talvezMostrarResumo, 1500);
}

/** Redesenha de fora, depois de uma sincronia por exemplo. */
export function redesenharTudo(dados) {
  if (dados) D = dados;
  if (dados && limparCopiasRepetidas(D)) mexeuNosDados();
  anotarReposicaoVista();
  aplicarAparenciaDaConta();
  desenhar();
  if (retratoAberto()) atualizarRetrato();
  trazerFundoSeFaltar();
  setTimeout(talvezMostrarResumo, 600);
}

export { mostrarEntrada, esconderEntrada, conexaoGuardada, avisar };
