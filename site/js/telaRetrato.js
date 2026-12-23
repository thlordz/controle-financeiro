// =========================================================
// A tela cheia do "Seus gastos".
//
// Abre por cima do app (não é uma aba nova) a partir do botão que
// fica embaixo dos atalhos do Início, e some com o voltar, o X ou o
// Esc. As contas moram em retrato.js; aqui é só desenho.
//
// O que a tela usa do resto do app chega por ligarRetrato(), para
// este arquivo não depender das entranhas da tela.js.
// =========================================================

import { retratoDoPeriodo, datasDoPeriodo, PERIODOS } from './retrato.js';
import { hoje, paraISO } from './util.js';

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const CURTO = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const DIAS = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
// Cores das fatias: as do app, que já têm versão clara e escura.
const CORES = ['var(--ouro)', 'var(--verde)', 'var(--vermelho)', 'var(--azul-frente)', 'var(--rt-roxo)', 'var(--apagado)'];
const FATIAS = 5; // as 5 maiores; o resto vira "Outras"

let app = null;
const st = { periodo: 'ano', de: '', ate: '', mes: null, categoria: null, voltarFoco: null };

/** Recebe o que a tela usa do app: dados(), real(n), icone(nome, t), escapar(s), abrirMes(ano, mes). */
export function ligarRetrato(dependencias) {
  app = dependencias;
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && retratoAberto()) fecharRetrato(); });
}

export const retratoAberto = () => !!document.getElementById('retrato')?.classList.contains('aberto');

/**
 * Roda depois do próximo quadro, pra animação de entrada acontecer.
 * Se o navegador pausar os quadros (tela apagando, app no fundo, economia de bateria),
 * roda mesmo assim em pouco tempo: nada pode ficar esperando invisível.
 */
function depoisDoQuadro(fn) {
  let feito = false;
  const uma = () => { if (!feito) { feito = true; fn(); } };
  requestAnimationFrame(() => requestAnimationFrame(uma));
  setTimeout(uma, 250);
}

const semMovimento = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (id) => document.getElementById(id);
const dataCurta = (iso) => { const [a, m, d] = iso.split('-').map(Number); return `${d} ${CURTO[m - 1]}${a !== new Date().getFullYear() ? ` de ${a}` : ''}`; };
const nomePeriodo = (r) => `${dataCurta(r.de)} até ${dataCurta(r.ate)}`;
const pct = (n) => `${Math.round(n * 100)}%`;

export function abrirRetrato() {
  if (!app) return;
  let el = $('retrato');
  if (!el) {
    el = document.createElement('div');
    el.id = 'retrato';
    el.className = 'retrato';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', 'Seus gastos');
    document.body.appendChild(el);
  }
  st.voltarFoco = document.activeElement;
  if (!st.de) Object.assign(st, datasDoPeriodo(st.periodo, paraISO(hoje())));
  history.pushState({ dentro: true }, '');
  desenharRetrato();
  document.body.classList.add('com-retrato');
  depoisDoQuadro(() => { el.classList.add('aberto'); animar(); });
  setTimeout(() => $('retrato-fechar')?.focus({ preventScroll: true }), 50);
}

export function fecharRetrato() {
  const el = $('retrato');
  if (!el) return;
  el.classList.remove('aberto');
  document.body.classList.remove('com-retrato');
  st.voltarFoco?.focus?.({ preventScroll: true });
}

/* ---------------- o que a pessoa mexe ---------------- */

function escolherPeriodoRetrato(chave) {
  const eraDatas = st.periodo === 'datas';
  st.periodo = chave;
  if (chave === 'datas') {
    // Começa no mês de hoje até hoje; a pessoa ajusta nos campos.
    const h = paraISO(hoje());
    if (!eraDatas) { st.de = h.slice(0, 8) + '01'; st.ate = h; }
  } else Object.assign(st, datasDoPeriodo(chave, paraISO(hoje())));
  st.mes = null; st.categoria = null;
  desenharRetrato(); animar();
}

function mudarDataRetrato(qual, valor) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return;
  st[qual] = valor;
  st.mes = null; st.categoria = null;
  desenharRetrato(); animar();
}

function escolherMesRetrato(i) {
  st.mes = i;
  document.querySelectorAll('.rt-coluna').forEach((b, j) => {
    b.classList.toggle('rt-coluna--ativa', j === i);
    b.setAttribute('aria-pressed', String(j === i));
  });
  const r = retratoAtual();
  const caixa = $('rt-mes');
  if (caixa) { caixa.outerHTML = detalheDoMes(r, i); }
}

function abrirCategoriaRetrato(i) {
  const r = retratoAtual();
  if (r.vazio || !$('rt-pizza') || !$('rt-legenda')) return;
  st.categoria = st.categoria === i ? null : i;
  $('rt-pizza').outerHTML = pizza(r);
  $('rt-legenda').outerHTML = legenda(r);
  // A pizza nova já nasce no lugar: sem a animação de entrada de novo.
  document.querySelectorAll('#rt-pizza .rt-fatia').forEach((f) => f.classList.add('cresceu'));
}

function verMesRetrato(ano, mes) {
  fecharRetrato();
  app.abrirMes(ano, mes);
}

/**
 * Redesenha quando os dados mudam com a tela aberta (sincronia, outra aba).
 * Sem animação de entrada: tudo já nasce visível e no mesmo lugar da rolagem.
 */
export function atualizarRetrato() {
  const el = $('retrato');
  if (!el) return;
  const rolagem = el.scrollTop;
  desenharRetrato();
  el.querySelectorAll('.rt-coluna, .rt-fatia, .rt-cat__trilho, .rt-surge').forEach((x) => x.classList.add('cresceu'));
  el.scrollTop = rolagem;
}

/* ---------------- desenho ---------------- */

let cache = null;
function retratoAtual() {
  const chave = `${st.de}|${st.ate}`;
  if (!cache || cache.chave !== chave || cache.dados !== app.dados()) cache = { chave, dados: app.dados(), r: retratoDoPeriodo(app.dados(), st.de, st.ate) };
  return cache.r;
}

export function desenharRetrato() {
  const el = $('retrato');
  if (!el) return;
  cache = null;
  const r = retratoAtual();
  if (!r.vazio && st.mes === null) {
    // Começa no último mês que teve movimento.
    let i = r.meses.length - 1;
    while (i > 0 && !r.meses[i].tem) i--;
    st.mes = i;
  }
  const { icone } = app;
  el.innerHTML = `
    <div class="rt-topo">
      <button class="rt-fechar" id="retrato-fechar" onclick="fecharRetrato()" aria-label="Fechar">${icone('volta', 20)}</button>
      <h1 class="rt-titulo">Seus gastos</h1>
      <span class="rt-topo__vazio"></span>
    </div>
    <div class="rt-corpo">
      <div class="rt-periodos" role="group" aria-label="Período">
        ${PERIODOS.map((p) => `<button class="rt-chip${st.periodo === p.chave ? ' rt-chip--ativo' : ''}" aria-pressed="${st.periodo === p.chave}"
          onclick="escolherPeriodoRetrato('${p.chave}')">${p.chave === 'datas' ? icone('calendario', 14) + ' ' : ''}${p.nome}</button>`).join('')}
      </div>
      ${st.periodo === 'datas' ? `
      <div class="rt-datas">
        <label>De<input type="date" value="${st.de}" max="${st.ate}" onchange="mudarDataRetrato('de', this.value)"></label>
        <label>Até<input type="date" value="${st.ate}" min="${st.de}" onchange="mudarDataRetrato('ate', this.value)"></label>
      </div>` : ''}
      ${r.vazio ? vazio(r) : conteudo(r)}
    </div>`;
}

function vazio(r) {
  return `
    <div class="rt-vazio rt-surge">
      ${arteVazia()}
      <h2>Nada lançado nesse período</h2>
      <p>De ${dataCurta(r.de || paraISO(hoje()))} até ${dataCurta(r.ate || paraISO(hoje()))} não tem nenhum gasto nem receita. Tente outro período.</p>
    </div>`;
}

function conteudo(r) {
  const { real } = app;
  const sobrou = r.sobrou;
  return `
    <section class="rt-heroi rt-surge">
      ${sobrou >= 0 ? artePorquinho() : arteCarteira()}
      <div class="rt-heroi__rotulo">${sobrou >= 0 ? 'Sobrou' : 'Gastou a mais do que entrou'}</div>
      <div class="rt-heroi__valor dinheiro${sobrou < 0 ? ' rt-heroi__valor--falta' : ''}" data-contar="${Math.abs(sobrou)}">${real(Math.abs(sobrou))}</div>
      <div class="rt-heroi__periodo">${nomePeriodo(r)}</div>
    </section>

    <section class="rt-quatro">
      ${numero('Entrou', r.entrou, 'verde', 'sobe', 1)}
      ${numero('Gastou', r.gastou, 'vermelha', 'desce', 2)}
      ${numero(r.guardou >= 0 ? 'Guardou' : 'Tirou do cofrinho', Math.abs(r.guardou), 'ouro', 'porco', 3)}
      ${numero('Gasto por mês', r.mediaPorMes, 'menta', 'calendario', 4, `média de ${r.mesesComMovimento} ${r.mesesComMovimento === 1 ? 'mês' : 'meses'}`)}
    </section>

    <section class="rt-secao rt-surge" style="--atraso:5">
      <h2 class="rt-secao__titulo">Mês a mês</h2>
      <div class="rt-legenda-barras"><span class="rt-ponto rt-ponto--entrou"></span>Entrou <span class="rt-ponto rt-ponto--gastou"></span>Gastou</div>
      ${grafico(r)}
      ${detalheDoMes(r, st.mes)}
    </section>

    <section class="rt-secao rt-surge" style="--atraso:6">
      <h2 class="rt-secao__titulo">Pra onde foi o dinheiro</h2>
      ${r.categorias.length ? `<div class="rt-pizza-e-lista">${pizza(r)}${legenda(r)}</div>`
        : '<p class="rt-fraco">Nenhum gasto nesse período, só entradas.</p>'}
    </section>

    <section class="rt-secao rt-surge" style="--atraso:7">
      <h2 class="rt-secao__titulo">Curiosidades</h2>
      <div class="rt-curiosidades">${curiosidades(r)}</div>
    </section>

    <p class="rt-rodape">Cofrinho, empréstimos e estornos não entram nos gastos. O que ainda vai vencer dentro do período já conta, igual no Início.</p>`;
}

function numero(nome, valor, cor, ic, i, sub = '') {
  return `<div class="rt-numero rt-surge" style="--atraso:${i}">
    <span class="pastilha pastilha--quadrada pastilha--${cor}">${app.icone(ic, 18)}</span>
    <span class="rt-numero__nome">${nome}</span>
    <span class="rt-numero__valor dinheiro" data-contar="${valor}">${app.real(valor)}</span>
    ${sub ? `<span class="rt-numero__sub">${sub}</span>` : ''}
  </div>`;
}

function grafico(r) {
  const maior = Math.max(1, ...r.meses.map((k) => Math.max(k.entrou, k.gastou)));
  const anos = new Set(r.meses.map((k) => k.ano)).size > 1;
  const altura = (v) => `${Math.max(v > 0 ? 3 : 0, v / maior * 100).toFixed(1)}%`;
  return `<div class="rt-grafico${r.meses.length > 12 ? ' rt-grafico--rola' : ''}" role="group" aria-label="Entrou e gastou em cada mês">
    ${r.meses.map((k, i) => `
      <button class="rt-coluna${i === st.mes ? ' rt-coluna--ativa' : ''}${k.tem ? '' : ' rt-coluna--vazia'}" aria-pressed="${i === st.mes}"
        onclick="escolherMesRetrato(${i})" aria-label="${MESES[k.mes - 1]} de ${k.ano}" style="--i:${i}">
        <span class="rt-barras">
          <span class="rt-barra rt-barra--entrou" style="height:${altura(k.entrou)}"></span>
          <span class="rt-barra rt-barra--gastou" style="height:${altura(k.gastou)}"></span>
        </span>
        <span class="rt-coluna__nome">${CURTO[k.mes - 1]}${anos ? `<small>${String(k.ano).slice(2)}</small>` : ''}</span>
      </button>`).join('')}
  </div>`;
}

function detalheDoMes(r, i) {
  const k = r.meses[i];
  if (!k) return '<div id="rt-mes"></div>';
  const { real } = app;
  const sobrou = k.entrou - k.gastou;
  return `<div class="rt-mes" id="rt-mes">
    <div class="rt-mes__nome">${MESES[k.mes - 1]} de ${k.ano}</div>
    ${k.tem ? `
    <div class="rt-mes__linhas">
      <div><span>Entrou</span><b class="dinheiro rt-verde">${real(k.entrou)}</b></div>
      <div><span>Gastou</span><b class="dinheiro rt-vermelho">${real(k.gastou)}</b></div>
      <div><span>${sobrou >= 0 ? 'Sobrou' : 'Faltou'}</span><b class="dinheiro">${real(Math.abs(sobrou))}</b></div>
      ${Math.abs(k.guardou) > 0.005 ? `<div><span>${k.guardou > 0 ? 'Guardou' : 'Tirou do cofrinho'}</span><b class="dinheiro">${real(Math.abs(k.guardou))}</b></div>` : ''}
    </div>
    <button class="rt-mes__botao" onclick="verMesRetrato(${k.ano}, ${k.mes})">Ver os gastos de ${MESES[k.mes - 1].toLowerCase()} ${app.icone('seta', 15)}</button>`
    : '<p class="rt-fraco">Nada lançado nesse mês.</p>'}
  </div>`;
}

/** As 5 maiores categorias e "Outras" juntando o resto. */
function fatias(r) {
  const cats = r.categorias || [];
  const lista = cats.slice(0, FATIAS).map((c, i) => ({ ...c, cor: CORES[i], indice: i }));
  const resto = cats.slice(FATIAS);
  if (resto.length) {
    const valor = resto.reduce((s, c) => s + c.valor, 0);
    lista.push({ nome: resto.length === 1 ? resto[0].nome : `Outras (${resto.length})`, valor, parte: resto.reduce((s, c) => s + c.parte, 0),
      qtd: resto.reduce((s, c) => s + c.qtd, 0), maiores: resto.flatMap((c) => c.maiores).sort((a, b) => b.valor - a.valor).slice(0, 5),
      cor: CORES[FATIAS], indice: FATIAS });
  }
  return lista;
}

function pizza(r) {
  const raio = 46, volta = 2 * Math.PI * raio;
  let feito = 0;
  const partes = fatias(r).map((f) => {
    const tamanho = f.parte * volta;
    // Um respiro entre as fatias, menos quando é uma só.
    const traco = Math.max(0, tamanho - (r.categorias.length > 1 ? 1.5 : 0));
    const s = `<circle class="rt-fatia${st.categoria !== null && st.categoria !== f.indice ? ' rt-fatia--apagada' : ''}" r="${raio}" cx="60" cy="60"
      stroke="${f.cor}" stroke-dasharray="${traco.toFixed(2)} ${volta.toFixed(2)}" stroke-dashoffset="${(-feito).toFixed(2)}"
      style="--traco:${traco.toFixed(2)};--i:${f.indice}"></circle>`;
    feito += tamanho;
    return s;
  }).join('');
  const escolhida = st.categoria !== null ? fatias(r)[st.categoria] || null : null;
  return `<div class="rt-pizza" id="rt-pizza">
    <svg viewBox="0 0 120 120" aria-hidden="true"><circle r="${raio}" cx="60" cy="60" class="rt-pizza__fundo"></circle><g transform="rotate(-90 60 60)">${partes}</g></svg>
    <div class="rt-pizza__meio">
      <span class="rt-pizza__valor dinheiro">${app.real(escolhida ? escolhida.valor : r.gastou)}</span>
      <span class="rt-pizza__nome">${escolhida ? app.escapar(escolhida.nome) : 'gastos'}</span>
    </div>
  </div>`;
}

function legenda(r) {
  const { real, escapar } = app;
  return `<div class="rt-lista" id="rt-legenda">
    ${fatias(r).map((f) => {
      const aberta = st.categoria === f.indice;
      return `<div class="rt-cat${aberta ? ' rt-cat--aberta' : ''}">
        <button class="rt-cat__linha" onclick="abrirCategoriaRetrato(${f.indice})" aria-expanded="${aberta}">
          <span class="rt-cat__cor" style="background:${f.cor}"></span>
          <span class="rt-cat__nome">${escapar(f.nome)}</span>
          <span class="rt-cat__pct">${pct(f.parte)}</span>
          <span class="rt-cat__valor dinheiro">${real(f.valor)}</span>
        </button>
        <div class="rt-cat__trilho"><span style="width:${(f.parte * 100).toFixed(1)}%;background:${f.cor}"></span></div>
        ${aberta ? `<div class="rt-cat__itens">
          <div class="rt-cat__titulo">${f.qtd} ${f.qtd === 1 ? 'gasto' : 'gastos'} · os maiores:</div>
          ${f.maiores.map((x) => `<div class="rt-item"><span class="rt-item__nome">${escapar(x.descricao)}<small>${dataCurta(x.data)}</small></span><b class="dinheiro">${real(x.valor)}</b></div>`).join('')}
        </div>` : ''}
      </div>`;
    }).join('')}
  </div>`;
}

function curiosidades(r) {
  const { real, escapar, icone } = app;
  const cartao = (cor, ic, nome, valor, sub, i) => `<div class="rt-curio rt-surge" style="--atraso:${8 + i}">
    <span class="pastilha pastilha--quadrada pastilha--${cor}">${icone(ic, 18)}</span>
    <span class="rt-curio__nome">${nome}</span>
    <span class="rt-curio__valor">${valor}</span>
    ${sub ? `<span class="rt-curio__sub">${sub}</span>` : ''}
  </div>`;
  const lista = [];
  if (r.maiorGasto) lista.push(['vermelha', 'fogo', 'Maior gasto', `<span class="dinheiro">${real(r.maiorGasto.valor)}</span>`, `${escapar(r.maiorGasto.descricao)} · ${dataCurta(r.maiorGasto.data)}`]);
  if (r.mesMaisCaro) lista.push(['ouro', 'subindo', 'Mês mais caro', MESES[r.mesMaisCaro.mes - 1], `<span class="dinheiro">${real(r.mesMaisCaro.gastou)}</span> em gastos`]);
  if (r.mesMaisBarato) lista.push(['verde', 'sol', 'Mês mais tranquilo', MESES[r.mesMaisBarato.mes - 1], `<span class="dinheiro">${real(r.mesMaisBarato.gastou)}</span> em gastos`]);
  if (r.diaDaSemana !== null) lista.push(['menta', 'calendario', 'Dia que mais gasta', DIAS[r.diaDaSemana], 'somando o período todo']);
  if (r.diversao > 0) lista.push(['azul', 'filme', 'Lazer e lanches', `<span class="dinheiro">${real(r.diversao)}</span>`, `${pct(r.gastou > 0 ? r.diversao / r.gastou : 0)} do que gastou`]);
  lista.push(['menta', 'parcela', 'Gastos lançados', String(r.lancamentos), r.lancamentos ? `uns <span class="dinheiro">${real(r.gastou / r.lancamentos)}</span> cada, em média` : '']);
  if (r.anterior) {
    const d = r.anterior.diferencaPorMes;
    lista.push([d > 0 ? 'ouro' : 'verde', d > 0 ? 'subindo' : 'caindo', 'Comparando com antes',
      Math.abs(d) < 0.005 ? 'Igualzinho' : `<span class="dinheiro">${real(Math.abs(d))}</span> ${d > 0 ? 'a mais' : 'a menos'} por mês`,
      `do que de ${dataCurta(r.anterior.de)} até ${dataCurta(r.anterior.ate)} (média de <span class="dinheiro">${real(r.anterior.mediaPorMes)}</span>)`]);
  }
  return lista.map((c, i) => cartao(...c, i)).join('');
}

/* ---------------- animações ---------------- */

function animar() {
  const el = $('retrato');
  if (!el) return;
  const parado = semMovimento() || app.escondido();
  // As barras e as fatias crescem depois do primeiro quadro.
  depoisDoQuadro(() => {
    el.querySelectorAll('.rt-coluna, .rt-fatia, .rt-cat__trilho, .rt-surge').forEach((x) => x.classList.add('cresceu'));
  });
  if (parado) return;
  // Os números contam do zero até o valor.
  el.querySelectorAll('[data-contar]').forEach((n) => {
    const alvo = Number(n.dataset.contar) || 0;
    const inicio = performance.now(), dura = 900;
    const passo = (t) => {
      const p = Math.min(1, (t - inicio) / dura);
      const e = 1 - Math.pow(1 - p, 3);
      n.textContent = app.real(alvo * e);
      if (p < 1 && n.isConnected) requestAnimationFrame(passo);
      else n.textContent = app.real(alvo);
    };
    requestAnimationFrame(passo);
  });
}

/* ---------------- ilustrações ---------------- */

function artePorquinho() {
  return `<svg class="rt-arte" viewBox="0 0 200 130" aria-hidden="true">
    <ellipse cx="100" cy="118" rx="58" ry="7" class="rt-arte__sombra"/>
    <g class="rt-arte__moedas">
      <g class="rt-moeda" style="--m:0"><circle cx="100" cy="20" r="10"/><path d="M96 20h8M100 16v8"/></g>
      <g class="rt-moeda" style="--m:1"><circle cx="100" cy="20" r="10"/><path d="M96 20h8M100 16v8"/></g>
      <g class="rt-moeda" style="--m:2"><circle cx="100" cy="20" r="10"/><path d="M96 20h8M100 16v8"/></g>
    </g>
    <g class="rt-porco">
      <path d="M58 86c-6 0-9 5-9 9" class="rt-porco__rabo"/>
      <rect x="70" y="96" width="13" height="18" rx="5" class="rt-porco__pe"/>
      <rect x="117" y="96" width="13" height="18" rx="5" class="rt-porco__pe"/>
      <ellipse cx="100" cy="78" rx="46" ry="34" class="rt-porco__corpo"/>
      <path d="M78 50 84 34 96 47Z" class="rt-porco__orelha"/>
      <ellipse cx="146" cy="80" rx="11" ry="13" class="rt-porco__focinho"/>
      <circle cx="143" cy="76" r="2" class="rt-porco__furo"/><circle cx="143" cy="84" r="2" class="rt-porco__furo"/>
      <circle cx="124" cy="66" r="3.4" class="rt-porco__olho"/>
      <rect x="88" y="45" width="24" height="5" rx="2.5" class="rt-porco__fenda"/>
      <path d="M72 70c4-6 12-9 20-8" class="rt-porco__brilho"/>
    </g>
    <g class="rt-brilhos">
      <path d="M40 40l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" style="--b:0"/>
      <path d="M165 30l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" style="--b:1"/>
      <path d="M170 100l2 4 4 2-4 2-2 4-2-4-4-2 4-2z" style="--b:2"/>
    </g>
  </svg>`;
}

function arteCarteira() {
  return `<svg class="rt-arte" viewBox="0 0 200 130" aria-hidden="true">
    <ellipse cx="100" cy="118" rx="58" ry="7" class="rt-arte__sombra"/>
    <g class="rt-arte__moedas rt-arte__moedas--saindo">
      <g class="rt-moeda" style="--m:0"><circle cx="112" cy="46" r="9"/><path d="M108 46h8"/></g>
      <g class="rt-moeda" style="--m:1"><circle cx="112" cy="46" r="9"/><path d="M108 46h8"/></g>
    </g>
    <g class="rt-carteira">
      <rect x="52" y="52" width="96" height="62" rx="12" class="rt-carteira__corpo"/>
      <path d="M52 66h96" class="rt-carteira__linha"/>
      <rect x="118" y="74" width="34" height="22" rx="8" class="rt-carteira__fecho"/>
      <circle cx="131" cy="85" r="3.5" class="rt-carteira__botao"/>
    </g>
  </svg>`;
}

function arteVazia() {
  return `<svg class="rt-arte rt-arte--vazia" viewBox="0 0 200 130" aria-hidden="true">
    <ellipse cx="100" cy="118" rx="52" ry="6" class="rt-arte__sombra"/>
    <g class="rt-calendario">
      <rect x="58" y="28" width="84" height="84" rx="12" class="rt-calendario__folha"/>
      <path d="M58 52h84" class="rt-calendario__linha"/>
      <path d="M80 20v16M120 20v16" class="rt-calendario__argola"/>
      <path d="M76 70h12M96 70h12M116 70h8M76 88h12M96 88h12" class="rt-calendario__dias"/>
    </g>
    <g class="rt-lupa"><circle cx="138" cy="86" r="16"/><path d="M150 98l12 12"/></g>
  </svg>`;
}

Object.assign(window, { abrirRetrato, fecharRetrato, escolherPeriodoRetrato, mudarDataRetrato, escolherMesRetrato, abrirCategoriaRetrato, verMesRetrato });
