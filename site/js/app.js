// =========================================================
// Meus Gastos — a abertura do app.
//
// Este arquivo não desenha nada e não calcula nada. Ele só coloca as
// peças no lugar e nessa ordem:
//
//   abertura → ler o arquivo → registrar o acesso do dia →
//   entregar os dados para a tela → sincronizar → procurar versão nova
//
// Quem desenha é `tela.js`. Quem faz conta é `calculos.js`. Quem grava é `armazenamento.js`. Essa divisão é de
// propósito: o desenho mudou inteiro e nenhum daqueles precisou ser
// tocado.
// =========================================================

import { armazenamento } from './armazenamento.js';
import { limparAvisosAntigos } from './lembretes.js';
import { hoje, paraISO } from './util.js';
import { cuidarDaAtualizacao } from './atualizacao.js';
import { estaLigada } from './sincronia.js';
import {
  configurarSincronia, sincronizarAgora, agendarSincronia,
  ligarGestosDeSincronia, marcarMudancaLocal,
} from './sincroniaApp.js';
import { normalizar } from './armazenamento.js';
import {
  iniciarTela, redesenharTudo, quandoMexer, avisar, mostrarPuxao, cuidarDaConta,
} from './tela.js';
import { abrirAbertura, passo, fecharAbertura, falharAbertura } from './abertura.js';
import { prepararPwa } from './pwa.js';

// O site pode ser instalado como app; nos apps nativos isto não faz nada.
prepararPwa();

let dados = null;

/**
 * Chamado pela tela sempre que alguma coisa muda. Grava de imediato e
 * marca uma sincronia para daqui a pouco, para não subir a cada tecla.
 */
function aoMexer(novos) {
  dados = novos;
  marcarMudancaLocal();
  armazenamento.salvar(dados).catch((e) => armazenamento.relatarFalha(e));
  agendarSincronia();
}

/**
 * O que fazer com o que voltou do banco.
 *
 * Passar pelo `normalizar` é o que faz o depois-da-sincronia ser igual
 * ao depois-de-reabrir: sem isso o objeto recém-juntado entra cru e
 * alguns números ficam num estado que só a abertura limparia.
 */
async function aplicarDadosDaSincronia(juntos) {
  dados = normalizar(juntos);
  await armazenamento.salvar(dados);
  redesenharTudo(dados);
}

/** Anota o dia de hoje no histórico de acessos. Devolve se mudou. */
function registrarAcessoDeHoje(d) {
  if (!Array.isArray(d.logAcesso)) d.logAcesso = [];
  const dia = paraISO(hoje());
  if (d.logAcesso.includes(dia)) return false;
  d.logAcesso.push(dia);
  d.logAcesso.sort();
  return true;
}

/** Primeira carga: tenta a semente que vem junto com o pacote. */
async function tentarSementeInicial() {
  const intocado =
    dados.receitas.length === 0 && dados.despesas.length === 0 &&
    dados.devedores.length === 0 && dados.investimento.length === 0 &&
    dados.logAcesso.length === 0;
  if (!intocado || armazenamento.configurado) return;
  try {
    const resp = await fetch('../dados/controle-financeiro.json', { cache: 'no-store' });
    if (!resp.ok) return;
    dados = normalizar(await resp.json());
  } catch { /* sem semente, começa vazio mesmo */ }
}

async function iniciar() {
  abrirAbertura();

  passo('lendo', 22);
  await armazenamento.iniciar();
  dados = await armazenamento.carregar();
  await tentarSementeInicial();

  const acessoNovo = registrarAcessoDeHoje(dados);

  passo('juntando', 55);
  configurarSincronia({
    pegarDados: () => dados,
    aplicarDados: aplicarDadosDaSincronia,
  });
  quandoMexer(aoMexer);
  iniciarTela(dados);
  ligarGestosDeSincronia({
    aoPuxar: (distancia, pronto, texto) => mostrarPuxao(distancia, pronto, texto),
    aoSoltar: () => mostrarPuxao(0, false),
  });

  // Uma falha de gravação não pode morrer no console: no celular o
  // armazenamento do app é o único lugar onde os dados existem.
  armazenamento.aoFalharSalvar = (e) =>
    avisar(e?.message || 'Não consegui salvar a última alteração.');

  if (acessoNovo) {
    armazenamento.salvar(dados).catch((e) => armazenamento.relatarFalha(e));
  }

  limparAvisosAntigos();

  passo('atualizando', 82);
  fecharAbertura();

  // Estes dois ficam para depois da abertura de propósito: são coisas
  // de rede, e ninguém deve esperar a internet para ver o saldo.
  // No site, a conta vem primeiro: a tela de entrar (ou a volta do link
  // do e-mail) assume, e ela mesma chama a sincronia depois.
  const contaAssumiu = await cuidarDaConta();
  if (!contaAssumiu && estaLigada()) sincronizarAgora({ silenciosa: true });
  cuidarDaAtualizacao();
}

iniciar().catch((e) => {
  console.error(e);
  falharAbertura('Deu ruim ao abrir: ' + (e?.message || e));
});
