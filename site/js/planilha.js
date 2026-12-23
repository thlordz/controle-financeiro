// =========================================================
// A planilha de mudanças — a parte que não depende de tela.
//
// O caminho é este: o app exporta todos os lançamentos num CSV, cada
// um com o seu id; a pessoa manda esse arquivo e o do banco para uma
// IA, junto com as instruções daqui; a IA devolve um CSV no mesmo
// formato, só com o que precisa mudar, e a pessoa anexa no app.
//
// Cada linha diz o que fazer numa coluna "acao": novo, editar ou
// apagar. Editar e apagar acham o lançamento SÓ pelo id, nunca por
// parecença: se a IA errar o id, a linha é recusada, em vez de mexer
// no lançamento errado.
//
// Aqui nada muda os dados até `aplicarPlanilha`. `planejarPlanilha`
// só lê, confere e diz o que vai acontecer — é o que a tela mostra
// para a pessoa revisar antes.
// =========================================================

import { statusDevedor } from './calculos.js';
import {
  novoId, registrarRemocao, PREFIXO,
  STATUS_RECEITA, STATUS_DESPESA, ESTORNADO,
  CATEGORIAS_RECEITA, CATEGORIAS_DESPESA, FORMAS_PGTO, TIPOS_DEVEDOR, FORMAS_DEVEDOR,
} from './dominio.js';
import { lerData, dataDepoisDoFechamento, notaDaCompra } from './varios.js';
import { regrasParaCasar } from './exportar.js';

/** As colunas, nesta ordem. É o cabeçalho do arquivo. */
export const COLUNAS = ['acao', 'tipo', 'id', 'data', 'descricao', 'valor', 'status',
  'categoria', 'forma', 'origem', 'fixa', 'observacao', 'pagou_em'];

/** Para esvaziar um campo ao editar (célula vazia quer dizer "não mexe"). */
export const VAZIO = '[vazio]';

const lista = (l) => l.join(', ');

/** O que vai em cada coluna. A tela mostra isto, e as instruções da IA também. */
export const EXPLICACAO = [
  ['acao', 'novo, editar ou apagar. Em branco, a linha é ignorada (assim dá para devolver o arquivo inteiro).'],
  ['tipo', 'receita, despesa ou devedor.'],
  ['id', 'Para editar e apagar: o id exato do arquivo exportado. Em novo, deixe em branco.'],
  ['data', 'AAAA-MM-DD (ou DD/MM/AAAA). Receita e despesa: o dia do lançamento. Devedor: o dia combinado para pagar.'],
  ['descricao', 'O nome do lançamento. Devedor: o nome de quem deve.'],
  ['valor', 'Sempre positivo, em reais: 1234,56 ou 1234.56. Quem diz se entra ou sai é o tipo.'],
  ['status', `Receita: ${lista(STATUS_RECEITA)}. Despesa: ${lista(STATUS_DESPESA)} ou ${ESTORNADO}. Devedor: em branco (o app calcula pelo pagou_em).`],
  ['categoria', `Receita: ${lista(CATEGORIAS_RECEITA)}. Despesa: ${lista(CATEGORIAS_DESPESA)}. Devedor (o tipo da dívida): ${lista(TIPOS_DEVEDOR)}.`],
  ['forma', `Despesa: ${lista(FORMAS_PGTO)}. Devedor (como pagou): ${lista(FORMAS_DEVEDOR)}. Receita: em branco.`],
  ['origem', 'Só receita: de quem veio o dinheiro.'],
  ['fixa', 'Sim ou Não. Receita e despesa: se repete todo mês. Devedor: se é recorrente.'],
  ['observacao', 'Texto livre.'],
  ['pagou_em', 'Só devedor: o dia em que pagou (AAAA-MM-DD). Em branco, ainda não pagou; um traço (-) quer dizer perdoado.'],
];

/* ---------------- os tipos ---------------- */

// Coluna do arquivo → campo do lançamento, para cada tipo.
const CAMPOS = {
  receitas: { data: 'data', descricao: 'descricao', valor: 'valor', status: 'status',
    categoria: 'categoria', origem: 'origem', fixa: 'fixa', observacao: 'observacao' },
  despesas: { data: 'data', descricao: 'descricao', valor: 'valor', status: 'status',
    categoria: 'categoria', forma: 'formaPgto', fixa: 'fixa', observacao: 'observacao' },
  devedores: { data: 'pgtoPrevisto', descricao: 'nome', valor: 'valor', categoria: 'tipo',
    forma: 'formaPgto', fixa: 'recorrente', observacao: 'observacao', pagou_em: 'pagouEm' },
};

/** Como cada campo se chama na revisão. */
export const NOME_DO_CAMPO = {
  data: 'data', pgtoPrevisto: 'vencimento', descricao: 'descrição', nome: 'nome', valor: 'valor',
  status: 'status', categoria: 'categoria', tipo: 'tipo', origem: 'origem', formaPgto: 'forma',
  fixa: 'fixa', recorrente: 'recorrente', observacao: 'observação', pagouEm: 'pagou em',
};

const TIPO_SINGULAR = { receitas: 'receita', despesas: 'despesa', devedores: 'devedor' };

const semAcento = (s) => String(s ?? '').normalize('NFKD').replace(/[̀-ͯ]/g, '');
const chave = (s) => semAcento(s).trim().toLowerCase();

function qualAcao(bruto) {
  const t = chave(bruto);
  if (!t || ['manter', 'nada', 'ignorar', '-'].includes(t)) return '';
  if (['novo', 'nova', 'adicionar', 'incluir', 'lancar', 'criar', 'inserir'].includes(t)) return 'novo';
  if (['editar', 'alterar', 'corrigir', 'atualizar', 'mudar'].includes(t)) return 'editar';
  if (['apagar', 'excluir', 'remover', 'deletar'].includes(t)) return 'apagar';
  return null;
}

function qualTipo(bruto) {
  const t = chave(bruto);
  if (['receita', 'receitas', 'entrada'].includes(t)) return 'receitas';
  if (['despesa', 'despesas', 'saida', 'gasto'].includes(t)) return 'despesas';
  if (['devedor', 'devedores'].includes(t)) return 'devedores';
  return null;
}

/** O item da lista que é igual ao escrito, sem ligar para maiúscula e acento. */
const daLista = (opcoes, bruto) => opcoes.find((o) => chave(o) === chave(bruto)) || null;

/* ---------------- ler o arquivo ---------------- */

/**
 * CSV inteiro, com aspas e quebra de linha dentro de aspas. O
 * separador é vírgula ou ponto e vírgula (o Excel em português salva
 * com ponto e vírgula) — quem decide é o cabeçalho.
 */
export function lerCsv(conteudo) {
  const t = String(conteudo ?? '').replace(/^﻿/, '');
  const primeira = t.split(/\r?\n/, 1)[0] || '';
  const sep = (primeira.match(/;/g) || []).length > (primeira.match(/,/g) || []).length ? ';' : ',';
  const linhas = [];
  let campo = '', linha = [], aspas = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (aspas) {
      if (c === '"' && t[i + 1] === '"') { campo += '"'; i++; }
      else if (c === '"') aspas = false;
      else campo += c;
    } else if (c === '"') aspas = true;
    else if (c === sep) { linha.push(campo); campo = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++;
      linha.push(campo); linhas.push(linha); linha = []; campo = '';
    } else campo += c;
  }
  if (campo !== '' || linha.length) { linha.push(campo); linhas.push(linha); }
  return linhas.filter((l) => l.some((c) => c.trim() !== ''));
}

// Nomes que uma IA ou uma planilha costumam dar para as mesmas colunas.
const APELIDOS = {
  acao: 'acao', operacao: 'acao', comando: 'acao',
  tipo: 'tipo', id: 'id',
  data: 'data', vencimento: 'data',
  descricao: 'descricao', nome: 'descricao',
  valor: 'valor', status: 'status', situacao: 'status',
  categoria: 'categoria',
  forma: 'forma', formapgto: 'forma', forma_de_pagamento: 'forma', formadepagamento: 'forma', forma_pagamento: 'forma',
  origem: 'origem', fixa: 'fixa', recorrente: 'fixa',
  observacao: 'observacao', obs: 'observacao',
  pagou_em: 'pagou_em', pagouem: 'pagou_em', data_pagamento: 'pagou_em',
};

/** As linhas do arquivo já como objetos, com o número da linha no arquivo. */
export function lerPlanilha(conteudo) {
  const linhas = lerCsv(conteudo);
  if (!linhas.length) return { erro: 'O arquivo está vazio.' };
  const cabeca = linhas[0].map((c) => APELIDOS[chave(c).replace(/\s+/g, '_')] || null);
  if (!cabeca.includes('acao') || !cabeca.includes('tipo')) {
    return { erro: 'Não achei as colunas "acao" e "tipo" no cabeçalho. A primeira linha precisa ser: ' + COLUNAS.join(',') };
  }
  const saida = [];
  linhas.slice(1).forEach((l, i) => {
    const o = { linha: i + 2 };
    cabeca.forEach((k, j) => { if (k && o[k] === undefined) o[k] = String(l[j] ?? '').trim(); });
    saida.push(o);
  });
  return { linhas: saida };
}

/* ---------------- conferir ---------------- */

/** Valor positivo, em centavos certos; aceita "1.234,56", "1234.56", "-80". */
function lerValorDaPlanilha(bruto) {
  let t = String(bruto ?? '').replace(/r\$|\s/gi, '');
  if (!t) return null;
  const negativo = t.startsWith('-');
  t = t.replace(/^[-+]/, '');
  if (t.includes(',') && t.includes('.')) {
    t = t.lastIndexOf(',') > t.lastIndexOf('.') ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '');
  } else if (t.includes(',')) t = t.replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const n = Math.round(Number(t) * 100) / 100;
  return n > 0 ? { n, negativo } : null;
}

const igual = (a, b) => String(a ?? '').trim() === String(b ?? '').trim();
const centavos = (n) => Math.round(Number(n) * 100);

/**
 * Lê uma célula para o campo do lançamento. Devolve { valor } ou
 * { erro }, e às vezes um aviso (aceitei, mas confira).
 */
function lerCampo(tipo, coluna, bruto, base) {
  const t = String(bruto ?? '').trim();
  if (t === VAZIO) {
    if (['data', 'valor', 'descricao'].includes(coluna)) return { erro: `A coluna ${coluna} não pode ficar vazia.` };
    return { valor: '' };
  }
  switch (coluna) {
    case 'data': case 'pagou_em': {
      if (coluna === 'pagou_em' && t === '-') return { valor: '-' };
      const d = lerData(t, base);
      return d ? { valor: d } : { erro: `Data que não entendi em ${coluna}: "${t}". Use AAAA-MM-DD.` };
    }
    case 'valor': {
      const v = lerValorDaPlanilha(t);
      if (!v) return { erro: `Valor que não entendi: "${t}".` };
      return { valor: v.n, aviso: v.negativo ? 'O valor veio negativo; usei positivo (quem diz se entra ou sai é o tipo).' : '' };
    }
    case 'status': {
      if (tipo === 'devedores') return { valor: null };
      const opcoes = tipo === 'receitas' ? STATUS_RECEITA : [...STATUS_DESPESA, ESTORNADO];
      const s = daLista(opcoes, t);
      return s ? { valor: s } : { erro: `Status "${t}" não existe para ${TIPO_SINGULAR[tipo]}. Use: ${lista(opcoes)}.` };
    }
    case 'fixa': {
      const s = daLista(['Sim', 'Não'], t);
      return s ? { valor: s } : { erro: `Na coluna fixa vai Sim ou Não, veio "${t}".` };
    }
    case 'categoria': {
      const opcoes = { receitas: CATEGORIAS_RECEITA, despesas: CATEGORIAS_DESPESA, devedores: TIPOS_DEVEDOR }[tipo];
      const s = daLista(opcoes, t);
      return s ? { valor: s } : { valor: t, aviso: `A categoria "${t}" não é uma das do app.` };
    }
    case 'forma': {
      if (tipo === 'receitas') return { valor: null };
      const opcoes = tipo === 'despesas' ? FORMAS_PGTO : FORMAS_DEVEDOR;
      const s = daLista(opcoes, t);
      return s ? { valor: s } : { valor: t, aviso: `A forma "${t}" não é uma das do app.` };
    }
    default:
      return { valor: t };
  }
}

/** Lê as colunas preenchidas da linha. Célula vazia é "não mexe". */
function camposDaLinha(tipo, l, base) {
  const campos = {}, erros = [], avisos = [];
  for (const [coluna, campo] of Object.entries(CAMPOS[tipo])) {
    if (!String(l[coluna] ?? '').trim()) continue;
    const r = lerCampo(tipo, coluna, l[coluna], base);
    if (r.erro) erros.push(r.erro);
    else if (r.valor !== null) campos[campo] = r.valor;
    if (r.aviso) avisos.push(r.aviso);
  }
  return { campos, erros, avisos };
}

/** O que mostrar da linha: nome, data e valor. */
function resumo(tipo, x) {
  return tipo === 'devedores'
    ? { nome: x.nome || '', data: x.pgtoPrevisto || '', valor: Number(x.valor) || 0 }
    : { nome: x.descricao || '', data: x.data || '', valor: Number(x.valor) || 0 };
}

/**
 * Confere cada linha contra os dados e diz o que vai acontecer.
 *
 * Devolve uma lista de itens, um por linha com ação, cada um com
 * `erros` (não pode entrar), `avisos` (pode, mas confira) e `incluir`
 * (se vai entrar, já com o palpite do app: o que parece repetido ou
 * não muda nada começa desmarcado).
 */
export function planejarPlanilha(dados, linhas, opcoes = {}) {
  const hojeIso = opcoes.hojeIso || new Date().toISOString().slice(0, 10);
  const base = { ano: Number(hojeIso.slice(0, 4)), mes: Number(hojeIso.slice(5, 7)) };
  const itens = [];
  let ignoradas = 0;
  const idsVistos = new Set();

  for (const l of linhas) {
    const acao = qualAcao(l.acao);
    if (acao === '') { ignoradas++; continue; }
    const tipo = qualTipo(l.tipo);
    const item = { linha: l.linha, acao, tipo, id: l.id || '', erros: [], avisos: [], mudancas: [], incluir: true };
    itens.push(item);
    if (acao === null) { item.erros.push(`Ação "${l.acao}" não existe. Use novo, editar ou apagar.`); continue; }
    if (!tipo) { item.erros.push(`Tipo "${l.tipo}" não existe. Use receita, despesa ou devedor.`); continue; }
    const listaDoTipo = dados[tipo] || [];

    if (acao === 'novo') {
      const { campos, erros, avisos } = camposDaLinha(tipo, l, base);
      item.erros.push(...erros); item.avisos.push(...avisos);
      if (l.id) item.avisos.push('Em novo o id é ignorado: o app cria um.');
      const r = resumo(tipo, campos);
      if (!r.nome) item.erros.push(tipo === 'devedores' ? 'Falta o nome de quem deve (coluna descricao).' : 'Falta a descrição.');
      if (!campos.valor) item.erros.push('Falta o valor.');
      if (!(tipo === 'devedores' ? campos.pgtoPrevisto : campos.data)) item.erros.push('Falta a data.');
      const novo = tipo === 'devedores'
        ? { nome: '', valor: 0, pgtoPrevisto: '', tipo: '', formaPgto: '', recorrente: 'Não', observacao: '', pagouEm: '', ...campos }
        : { data: '', valor: 0, descricao: '', status: 'Pendente', categoria: '', fixa: 'Não', observacao: '',
            ...(tipo === 'receitas' ? { origem: '' } : { formaPgto: '' }), ...campos };
      // A mesma regra do formulário: compra no crédito depois do
      // fechamento vai para o dia 1º do mês seguinte.
      if (tipo === 'despesas' && !item.erros.length) {
        const nova = dataDepoisDoFechamento(novo.data, novo.formaPgto, opcoes.diaFechamento);
        if (nova) {
          item.avisos.push(`A fatura já tinha fechado: vai para ${nova.split('-').reverse().join('/')}, e o dia da compra fica na observação.`);
          novo.observacao = notaDaCompra(novo.observacao, novo.data);
          novo.data = nova;
        }
      }
      item.novo = novo;
      item.resumo = resumo(tipo, novo);
      // Repetido? Mesmo dia, mesmo valor, mesmo nome. Fica desmarcado.
      const repetido = !item.erros.length && listaDoTipo.find((x) => {
        const rx = resumo(tipo, x);
        return rx.data === item.resumo.data && centavos(rx.valor) === centavos(item.resumo.valor) && chave(rx.nome) === chave(item.resumo.nome);
      });
      if (repetido) { item.avisos.push('Parece que já existe um igual no app (mesmo dia, valor e nome).'); item.incluir = false; }
      continue;
    }

    // Editar e apagar: só pelo id.
    if (!l.id) { item.erros.push('Falta o id. Para editar ou apagar, copie o id do arquivo exportado.'); continue; }
    if (idsVistos.has(`${tipo}|${l.id}`)) { item.erros.push('Esse id já apareceu numa linha de cima.'); continue; }
    idsVistos.add(`${tipo}|${l.id}`);
    const alvo = listaDoTipo.find((x) => x.id === l.id);
    if (!alvo) {
      const outro = Object.keys(CAMPOS).find((t) => t !== tipo && (dados[t] || []).some((x) => x.id === l.id));
      item.erros.push(outro
        ? `O id ${l.id} é de uma ${TIPO_SINGULAR[outro]}, não de ${TIPO_SINGULAR[tipo]}.`
        : `Não achei nenhum lançamento com o id ${l.id}.`);
      continue;
    }
    item.alvo = alvo;
    item.resumo = resumo(tipo, alvo);

    if (acao === 'editar') {
      const { campos, erros, avisos } = camposDaLinha(tipo, l, base);
      item.erros.push(...erros); item.avisos.push(...avisos);
      for (const [campo, valor] of Object.entries(campos)) {
        const antes = alvo[campo];
        const mesmo = campo === 'valor' ? centavos(antes) === centavos(valor) : igual(antes, valor);
        if (!mesmo) item.mudancas.push({ campo, antes: antes ?? '', depois: valor });
      }
      if (!item.erros.length && !item.mudancas.length) {
        item.avisos.push('Nada muda: o que veio já é igual ao que está no app.');
        item.incluir = false;
      }
    }
  }
  for (const x of itens) if (x.erros.length) x.incluir = false;
  return { itens, ignoradas };
}

/* ---------------- aplicar ---------------- */

/**
 * Faz o que está marcado. Devolve as contas e os lançamentos tocados,
 * para quem chamou carimbar e mandar sincronizar.
 */
export function aplicarPlanilha(dados, itens) {
  const tocados = [];
  const conta = { novo: 0, editar: 0, apagar: 0 };
  for (const x of itens) {
    if (!x.incluir || x.erros.length) continue;
    const listaDoTipo = dados[x.tipo];
    if (x.acao === 'novo') {
      const item = { ...x.novo, id: novoId(PREFIXO[x.tipo], listaDoTipo) };
      listaDoTipo.push(item);
      tocados.push(item);
    } else if (x.acao === 'editar') {
      for (const m of x.mudancas) x.alvo[m.campo] = m.depois;
      tocados.push(x.alvo);
    } else if (x.acao === 'apagar') {
      const i = listaDoTipo.findIndex((y) => y.id === x.alvo.id);
      if (i < 0) continue;
      listaDoTipo.splice(i, 1);
      registrarRemocao(dados, x.tipo, x.alvo.id);
    }
    conta[x.acao]++;
  }
  return { ...conta, tocados };
}

/* ---------------- exportar ---------------- */

const aspas = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`;
const valorCsv = (n) => (Number(n) || 0).toFixed(2).replace('.', ',');

/**
 * Todos os lançamentos, no formato que a planilha de mudanças lê de
 * volta. A coluna "acao" vai vazia: quem for mexer preenche.
 */
export function exportarPlanilha(dados) {
  const saida = [COLUNAS.join(',')];
  const linha = (o) => saida.push(COLUNAS.map((c) => c === 'valor' ? aspas(valorCsv(o.valor)) : aspas(o[c] ?? '')).join(','));
  const porData = (campo) => (a, b) => String(a[campo] || '').localeCompare(String(b[campo] || ''));
  for (const x of [...(dados.receitas || [])].sort(porData('data'))) {
    linha({ tipo: 'receita', id: x.id, data: x.data, descricao: x.descricao, valor: x.valor, status: x.status,
      categoria: x.categoria, origem: x.origem, fixa: x.fixa, observacao: x.observacao });
  }
  for (const x of [...(dados.despesas || [])].sort(porData('data'))) {
    linha({ tipo: 'despesa', id: x.id, data: x.data, descricao: x.descricao, valor: x.valor, status: x.status,
      categoria: x.categoria, forma: x.formaPgto, fixa: x.fixa, observacao: x.observacao });
  }
  for (const v of [...(dados.devedores || [])].sort(porData('pgtoPrevisto'))) {
    linha({ tipo: 'devedor', id: v.id, data: v.pgtoPrevisto, descricao: v.nome, valor: v.valor, status: statusDevedor(v),
      categoria: v.tipo, forma: v.formaPgto, fixa: v.recorrente, observacao: v.observacao, pagou_em: v.pagouEm });
  }
  return saida.join('\n') + '\n';
}

/* ---------------- as instruções para a IA ---------------- */

export function instrucoesDaPlanilha() {
  return [
    'INSTRUÇÕES PARA A IA — PLANILHA DE MUDANÇAS DO APP MEUS GASTOS',
    '',
    'Você vai receber dois arquivos (ou mais):',
    '  1. meus-gastos-dados-....csv: todos os lançamentos do app, cada um com o seu id.',
    '  2. O arquivo do banco (fatura do cartão e/ou extrato da conta).',
    '',
    'O OBJETIVO',
    '  Comparar os dois e devolver UM arquivo CSV com as mudanças que fazem o app bater com',
    '  o banco. A pessoa anexa esse CSV no app, revisa linha por linha e só então aplica.',
    '',
    'O FORMATO DO CSV QUE VOCÊ VAI DEVOLVER',
    `  Primeira linha, exatamente: ${COLUNAS.join(',')}`,
    '  Separador vírgula. Ponha entre aspas todo campo que tiver vírgula (ex.: "80,00").',
    '  Codificação UTF-8. Uma linha por mudança.',
    '',
    'O QUE VAI EM CADA COLUNA',
    ...EXPLICACAO.map(([c, o]) => `  ${c.padEnd(11)} ${o}`),
    '',
    'AS TRÊS AÇÕES',
    '  novo     Está no banco e não está no app. Preencha tipo, data, descricao, valor e o',
    '           que souber (status, categoria, forma). Deixe o id em branco.',
    '  editar   Está nos dois, mas diferente. Copie o id EXATO do arquivo do app e preencha',
    '           só as colunas que mudam; coluna em branco não mexe. Para esvaziar um campo,',
    `           escreva ${VAZIO}.`,
    '  apagar   Está no app e não está no banco (por exemplo, lançado duas vezes). Basta',
    '           acao, tipo e id. Só apague se tiver certeza; na dúvida, não inclua a linha',
    '           e pergunte à pessoa.',
    '',
    '  O id é a única forma de achar o lançamento: um id errado faz o app recusar a linha.',
    '  Nunca invente um id.',
    '',
    'EXEMPLO',
    `  ${COLUNAS.join(',')}`,
    '  novo,despesa,,2026-11-12,Farmácia,"32,90",Pago,Saúde,Pix,,Não,,',
    '  editar,despesa,d-mfx3k2-a8c1qz,,,"85,00",,,,,,,',
    '  editar,receita,r-mfx1a0-77pq3d,,,,Recebido,,,,,,',
    '  apagar,despesa,d-mfx2b9-k1m0aa,,,,,,,,,,',
    '  editar,devedor,v-mfx0c4-zz19ab,,,,,,Pix,,,,2026-11-10',
    '',
    'COMO COMPARAR',
    ...regrasParaCasar('tudo'),
    'O QUE RESPONDER',
    '  1. O CSV, num bloco de código, pronto para salvar como .csv.',
    '  2. Depois dele, uma lista curta em português explicando cada linha (por que lançar,',
    '     editar ou apagar), e o que ficou de fora por precisar perguntar à pessoa.',
    '  3. Quanto o saldo do app muda se ela aplicar tudo.',
    '',
  ].join('\n');
}
