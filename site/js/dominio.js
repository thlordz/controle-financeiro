// =========================================================
// Regras de negócio das quatro listas.
// Porte de Receita_Módulo, Despesas_Módulo, Devedores_Módulo
// e Investimento_Módulo.
// =========================================================

import { paraData, paraISO, texto, MESES } from './util.js';
import { statusDevedor, intervaloDoMes } from './calculos.js';

// ---------------------------------------------------------
// Listas de opções (validação de dados da planilha)
// ---------------------------------------------------------

export const STATUS_RECEITA = ['Recebido', 'Pendente'];
export const STATUS_DESPESA = ['Pago', 'Pendente', 'Aguardando'];

/**
 * O estado de quem voltou. Não entra na lista acima de propósito: ele
 * não é uma escolha do dia a dia, é um botão próprio no lançamento.
 */
export const ESTORNADO = 'Estornado';

export const CATEGORIAS_RECEITA =
  ['Renda fixa', 'Renda extra', 'Presente', 'Investimento', 'Empréstimo', 'Outros'];

export const CATEGORIAS_DESPESA =
  ['Moradia', 'Transporte', 'Alimentação', 'Saúde', 'Serviço', 'Vestuário',
   'Educação', 'Lazer', 'Investimentos', 'Empréstimo', 'Outros'];

export const FORMAS_PGTO =
  ['Dinheiro', 'Cartão de Crédito', 'Cartão de Débito', 'Pix'];

export const TIPOS_DEVEDOR = ['Empréstimo', 'Streaming', 'Venda', 'Serviço', 'Outros'];
export const FORMAS_DEVEDOR = ['Pix', 'Dinheiro', 'Abatido'];

export const SIM_NAO = ['Sim', 'Não'];

// Categorias oferecidas no lançamento de parcelas — ArrayCategorias() do VBA,
// que é mais enxuta que a lista completa de validação da planilha.
export const CATEGORIAS_PARCELA_RECEITA = ['Renda fixa', 'Renda extra', 'Presente', 'Outros'];
export const CATEGORIAS_PARCELA_DESPESA = CATEGORIAS_DESPESA;

// ---------------------------------------------------------
// Utilidades
// ---------------------------------------------------------

/** Gera um id que ainda não existe na lista. */
/**
 * Identificador de um lançamento novo.
 *
 * Era sequencial (`d1`, `d2`, … pelo tamanho da lista), o que só
 * funciona enquanto UM lugar cria lançamentos. Com o mesmo arquivo em
 * dois aparelhos, os dois criariam `d540` para gastos diferentes e a
 * junção trataria como o mesmo lançamento — um apagaria o outro em
 * silêncio. Agora o id carrega o momento e um sorteio, então dois
 * aparelhos nunca colidem.
 *
 * Os ids antigos continuam válidos: nada é renumerado.
 */
export function novoId(prefixo, lista = []) {
  const usados = new Set(lista.map((x) => x.id));
  let id;
  do {
    const momento = Date.now().toString(36);
    const sorteio = Math.random().toString(36).slice(2, 8);
    id = `${prefixo}-${momento}-${sorteio}`;
  } while (usados.has(id));
  return id;
}

/** Momento atual em ISO, a unidade de tempo da sincronização. */
// O maior carimbo que este aparelho já viu — o próprio ou um que
// desceu do banco. Serve de piso para os carimbos novos.
let maiorCarimbo = 0;

/**
 * Registra um carimbo visto, venha de onde vier.
 *
 * Chamado ao ler os dados e ao baixar do banco. É o que ensina a este
 * aparelho o "agora" do resto do mundo.
 */
export function anotarCarimbo(iso) {
  const t = Date.parse(iso || '');
  if (Number.isFinite(t) && t > maiorCarimbo) maiorCarimbo = t;
}

/**
 * O instante de agora — nunca anterior ao que já foi visto.
 *
 * O relógio do aparelho é a única régua que temos para decidir qual
 * alteração é a mais nova, e ele pode estar errado. Num celular com a
 * data atrasada, toda alteração nasceria "velha": o banco recusa a
 * subida (só aceita carimbo maior que o guardado) e, na descida, a
 * versão antiga vence a nova. Na prática a pessoa muda o saldo, e
 * dias depois ele volta sozinho ao valor anterior.
 *
 * Avançar um milissegundo além do maior carimbo conhecido resolve
 * isso sem depender do relógio estar certo: o que foi editado por
 * último aqui é, para o banco, o mais novo.
 */
export function agora() {
  const t = Math.max(Date.now(), maiorCarimbo + 1);
  maiorCarimbo = t;
  return new Date(t).toISOString();
}

/**
 * Carimba o lançamento como alterado agora. É esse carimbo que diz,
 * na junção, qual das duas versões é a mais nova.
 */
export function carimbar(item) {
  item.atualizadoEm = agora();
  return item;
}

/** Guarda que um lançamento foi apagado, para ele não voltar do outro aparelho. */
export function registrarRemocao(dados, tipo, id) {
  if (!Array.isArray(dados.removidos)) dados.removidos = [];
  dados.removidos = dados.removidos.filter((r) => !(r.tipo === tipo && r.id === id));
  dados.removidos.push({ tipo, id, em: agora() });
}

/** Dias que uma marca de exclusão é guardada antes de virar peso morto. */
export const DIAS_GUARDA_REMOCAO = 180;

/**
 * Poda marcas de exclusão antigas. Sem isso a lista cresceria para
 * sempre — inclusive no aparelho de quem nunca sincroniza, para quem
 * ela não serve para nada.
 */
export function podarRemovidos(dados) {
  if (!Array.isArray(dados.removidos)) { dados.removidos = []; return; }
  const limite = Date.now() - DIAS_GUARDA_REMOCAO * 86400000;
  dados.removidos = dados.removidos.filter((r) => {
    const em = Date.parse(r?.em || '');
    return Number.isFinite(em) && em >= limite;
  });
}

/** Cria um lançamento já carimbado e o guarda na lista. */
export function criarRegistro(dados, tipo, campos) {
  const item = carimbar({ ...campos, id: novoId(PREFIXO[tipo], dados[tipo]) });
  dados[tipo].push(item);
  return item;
}

/** Aplica mudanças num lançamento existente, recarimbando. */
export function atualizarRegistro(item, campos) {
  Object.assign(item, campos);
  return carimbar(item);
}

/** Apaga um lançamento e deixa a marca da exclusão. */
export function removerRegistro(dados, tipo, id) {
  dados[tipo] = dados[tipo].filter((x) => x.id !== id);
  registrarRemocao(dados, tipo, id);
}

/** Prefixo de id de cada lista. */
export const PREFIXO = {
  receitas: 'r', despesas: 'd', devedores: 'v', investimento: 'i'
};

/** Último dia do mês (equivale a Day(DateSerial(ano, mes + 1, 0))). */
export function ultimoDiaDoMes(ano, mes) {
  return new Date(ano, mes, 0).getDate();
}

/**
 * Mesma data em outro mês, sem estourar o fim do mês.
 * Porte de ProximoMes() do Despesas_Módulo.
 */
export function proximoMes(dataBase, mesesAFrente) {
  let mes = dataBase.getMonth() + 1 + mesesAFrente;
  const ano = dataBase.getFullYear() + Math.floor((mes - 1) / 12);
  mes = ((mes - 1) % 12) + 1;
  const dia = Math.min(dataBase.getDate(), ultimoDiaDoMes(ano, mes));
  return new Date(ano, mes - 1, dia);
}

/** Mesmo dia, no mês/ano indicados, limitado ao último dia do mês. */
function mesmaDiaNoMes(isoOrigem, ano, mes) {
  const d = paraData(isoOrigem);
  if (!d) return null;
  const dia = Math.min(d.getDate(), ultimoDiaDoMes(ano, mes));
  return paraISO(new Date(ano, mes - 1, dia));
}

/**
 * Data da cópia de um fixo. O do dia 31 vira 28 em fevereiro, mas
 * guarda o 31 em `diaFixo`, para março não ficar no dia 28.
 */
function dataDaCopia(item, campo, ano, mes) {
  const iso = String(item[campo] || '');
  const dia = Math.max(Number(item.diaFixo) || 0, Number(iso.slice(8, 10)));
  const data = dia ? mesmaDiaNoMes(`2000-01-${String(dia).padStart(2, '0')}`, ano, mes) : null;
  return { [campo]: data, diaFixo: data && Number(data.slice(8, 10)) < dia ? dia : undefined };
}

/** A data ISO cai dentro do mês/ano indicados? */
export function noMes(iso, ano, mes) {
  const d = paraData(iso);
  return Boolean(d) && d.getFullYear() === ano && d.getMonth() + 1 === mes;
}

/** Mês/ano imediatamente anterior. */
export function mesAnterior(ano, mes) {
  return mes === 1 ? { ano: ano - 1, mes: 12 } : { ano, mes: mes - 1 };
}

// ---------------------------------------------------------
// Totais dos cabeçalhos
//
// Na planilha eles usam SUBTOTAL(103, ...), ou seja, somam só as
// linhas visíveis — por isso aqui recebem a lista já filtrada.
// ---------------------------------------------------------

const soma = (lista, teste) =>
  lista.reduce((t, x) => (teste(x) ? t + (Number(x.valor) || 0) : t), 0);

export function totaisReceitas(lista) {
  return {
    pendente: soma(lista, (r) => texto(r.status) === 'pendente'),
    recebido: soma(lista, (r) => texto(r.status) === 'recebido')
  };
}

export function totaisDespesas(lista) {
  return {
    pendente: soma(lista, (d) => ['pendente', 'aguardando'].includes(texto(d.status))),
    pago: soma(lista, (d) => texto(d.status) === 'pago')
  };
}

export function totaisDevedores(lista) {
  return {
    pendente: soma(lista, (v) => ['pendente', 'atrasado'].includes(texto(statusDevedor(v)))),
    recebido: soma(lista, (v) => texto(statusDevedor(v)) === 'pago')
  };
}

// ---------------------------------------------------------
// Copiar lançamentos do mês anterior
// ---------------------------------------------------------

/**
 * Dos fixos do mês anterior, quais ainda NÃO vieram para este mês.
 *
 * Antes a regra era "existe um igualzinho: mesmo dia, mesmo valor,
 * mesmo nome". Só que a cópia é feita justamente para ser mexida: a
 * conta de luz muda de valor, o vencimento muda de dia. Bastava
 * editar a cópia para o app achar que ela não tinha vindo e oferecer
 * trazer de novo, e quem aceitasse ficava com a conta em dobro.
 *
 * Agora cada cópia leva `veioDe`, o id de quem ela copiou, e é por
 * ele que se reconhece, edite-se o que for. Para os lançamentos de
 * antes disso, que não têm `veioDe`, vale o nome: um "Aluguel" no mês
 * já é o aluguel, com o valor e o dia que tiver. A conta é um por um:
 * dois "Pix Mãe" fixos lá atrás e um só aqui, falta um.
 *
 * `parouEm` ("2027-01") é a marca de quem deixou de se repetir: é
 * posta quando a pessoa apaga a cópia do mês (ver `pararDeRepetir`).
 */
function aindaNaoVieram(lista, origens, campoData, ano, mes, chave) {
  const alvoMes = `${ano}-${String(mes).padStart(2, '0')}`;
  const vivas = origens.filter((o) => !(o.parouEm && o.parouEm <= alvoMes)
    && !(Array.isArray(o.pulou) && o.pulou.includes(alvoMes)));
  const noAlvo = lista.filter((x) => noMes(x[campoData], ano, mes));
  const usados = new Set();
  const casou = new Set();
  // Primeiro quem tem o recibo de cópia: esse é certeza.
  for (const o of vivas) {
    const par = noAlvo.find((x) => !usados.has(x) && x.veioDe === o.id);
    if (par) { usados.add(par); casou.add(o); }
  }
  // Depois os antigos, pelo nome. Um lançamento que veio de outro
  // lugar (outro `veioDe`) não serve de par.
  const ids = new Set(origens.map((o) => o.id));
  for (const o of vivas) {
    if (casou.has(o)) continue;
    const par = noAlvo.find((x) => !usados.has(x) && x !== o
      && !(x.veioDe && ids.has(x.veioDe)) && !x.avulso
      && texto(x[chave]) === texto(o[chave]));
    if (par) { usados.add(par); casou.add(o); }
  }
  return vivas.filter((o) => !casou.has(o));
}

/**
 * Apagar a cópia de um fixo é dizer que ele parou de se repetir.
 *
 * Sem isto, apagar não adiantava: o original do mês anterior
 * continuava fixo e o botão oferecia trazer de novo. Marca o original
 * com `parouEm` = este mês. Devolve o original marcado (ou null).
 */
export function pararDeRepetir(dados, tipo, item) {
  const campo = tipo === 'devedores' ? 'pgtoPrevisto' : 'data';
  const chave = tipo === 'devedores' ? 'nome' : 'descricao';
  const ehFixo = tipo === 'devedores' ? (x) => texto(x.recorrente) === 'sim' : (x) => texto(x.fixa) === 'sim';
  const iso = item?.[campo];
  if (!iso || !ehFixo(item)) return null;
  const [ano, mes] = iso.split('-').map(Number);
  const ant = mesAnterior(ano, mes);
  const lista = dados[tipo] || [];
  const origem = lista.find((x) => x.id === item.veioDe)
    || lista.find((x) => x !== item && ehFixo(x) && noMes(x[campo], ant.ano, ant.mes)
         && texto(x[chave]) === texto(item[chave]));
  if (!origem || !ehFixo(origem)) return null;
  origem.parouEm = iso.slice(0, 7);
  carimbar(origem);
  return origem;
}

/**
 * Porte de Receita_CopiarFixasMesAnterior().
 * Copia as receitas marcadas como fixas do mês anterior, sempre
 * como "Pendente". Devolve quantas foram criadas.
 */
export function copiarFixasReceitas(dados, ano, mes) {
  const origem = fixasReceitasACopiar(dados, ano, mes);

  for (const r of origem) {
    const { parouEm, pulou, avulso, anexo, comprovante, repor, ...semMarca } = r;
    dados.receitas.push(carimbar({
      ...semMarca,
      veioDe: r.id,
      id: idDaCopia(dados, 'receitas', r, ano, mes, 'r'),
      ...dataDaCopia(r, 'data', ano, mes),
      status: 'Pendente'
    }));
  }
  return origem.length;
}

/** As que viriam, se o botão fosse apertado agora. */
export function fixasReceitasACopiar(dados, ano, mes) {
  const anterior = mesAnterior(ano, mes);
  const lista = dados.receitas || [];
  const origens = origensDoMes(lista, 'receitas', ano, mes);
  return aindaNaoVieram(lista, origens, 'data', ano, mes, 'descricao');
}

/**
 * Porte de Despesa_CopiarFixasMesAnterior().
 * Copia só valor, descrição, categoria e forma de pagamento — o VBA
 * deliberadamente não leva comprovante nem observação.
 */
export function copiarFixasDespesas(dados, ano, mes) {
  const origem = fixasDespesasACopiar(dados, ano, mes);

  for (const d of origem) {
    dados.despesas.push(carimbar({
      id: idDaCopia(dados, 'despesas', d, ano, mes, 'd'),
      veioDe: d.id,
      ...dataDaCopia(d, 'data', ano, mes),
      status: 'Pendente',
      valor: d.valor,
      descricao: d.descricao,
      categoria: d.categoria,
      formaPgto: d.formaPgto,
      comprovante: '',
      fixa: 'Sim',
      observacao: '',
      ...(d.foraDaConta ? { foraDaConta: d.foraDaConta } : {})
    }));
  }
  return origem.length;
}

/** As que viriam, se o botão fosse apertado agora. */
export function fixasDespesasACopiar(dados, ano, mes) {
  const anterior = mesAnterior(ano, mes);
  const lista = dados.despesas || [];
  const origens = origensDoMes(lista, 'despesas', ano, mes);
  return aindaNaoVieram(lista, origens, 'data', ano, mes, 'descricao');
}

/**
 * Porte de Devedores_CopiarRecorrentesMesAnterior().
 * Copia a linha inteira, move o vencimento e zera pagamento,
 * forma e comprovante — o status se recalcula sozinho.
 */
export function copiarRecorrentesDevedores(dados, ano, mes) {
  const origem = recorrentesACopiar(dados, ano, mes);

  for (const v of origem) {
    const conta = contaDaVirada(v);
    const { parouEm, pulou, avulso, anexo, ...semMarca } = v;
    const nova = carimbar({
      ...semMarca,
      veioDe: v.id,
      id: idDaCopia(dados, 'devedores', v, ano, mes, 'v'),
      ...dataDaCopia(v, 'pgtoPrevisto', ano, mes),
      valor: conta.valor,
      valorMensal: conta.mensal,
      devendoDesde: conta.desde,
      pagouEm: '',
      formaPgto: '',
      comprovante: '',
      somadoEm: ''
    });
    dados.devedores.push(nova);
    // A dívida antiga foi para dentro da nova: ela fica na lista, para
    // o histórico, mas deixa de contar como dinheiro a receber.
    if (conta.somou) { v.somadoEm = nova.id; carimbar(v); }
  }
  return origem.length;
}

/**
 * Quem junta a dívida quando não paga.
 *
 * É o caso de quem te deve todo mês e às vezes não paga: em vez de o
 * mês novo vir com o mesmo valor de sempre (e o atrasado ficar
 * esquecido lá atrás), ele vem com o atrasado somado.
 */
// Desligado na 7.4: quem não paga aparece em "Ainda devendo de meses
// antes", então somar no mês seguinte contaria a mesma dívida duas
// vezes. O que já tinha sido somado antes continua funcionando
// (status "Somado" e o "pagou o atrasado").
export const juntaQuandoNaoPaga = () => false;

/** Ainda está devendo esse lançamento (não pagou, não perdoou, não foi somado)? */
export function aindaDeve(v) {
  return ['pendente', 'atrasado'].includes(texto(statusDevedor(v)));
}

/**
 * Como o devedor vem no mês seguinte.
 *
 *   mensal  o valor de sempre: o que a pessoa anotou, ou, se não anotou,
 *           o valor do primeiro mês, que vira a referência dali em diante
 *   valor   o de sempre, mais o que ficou sem pagar, se ela junta
 *   desde   desde quando está devendo sem parar — some quando paga
 */
export function contaDaVirada(v) {
  const mensal = Number(v.valorMensal) || Number(v.valor) || 0;
  const somou = juntaQuandoNaoPaga(v) && aindaDeve(v);
  return {
    somou,
    mensal,
    valor: somou ? Math.round((mensal + (Number(v.valor) || 0)) * 100) / 100 : mensal,
    desde: somou ? (v.devendoDesde || v.pgtoPrevisto) : ''
  };
}

/**
 * A pessoa pagou o atrasado depois que ele já tinha sido somado.
 *
 * Acontece: o mês vira, você traz os recorrentes, e no dia 3 chega o
 * Pix do mês passado. Marcar o antigo como pago tira o valor dele de
 * dentro do novo, para o mesmo dinheiro não ser cobrado duas vezes.
 * Devolve o lançamento novo que foi mexido, ou null.
 */
export function desfazerSoma(dados, v) {
  if (!v?.somadoEm) return null;
  const nova = (dados.devedores || []).find((x) => x.id === v.somadoEm);
  v.somadoEm = '';
  carimbar(v);
  if (!nova || !aindaDeve(nova)) return null;
  const mensal = Number(nova.valorMensal) || 0;
  const resto = Math.round(((Number(nova.valor) || 0) - (Number(v.valor) || 0)) * 100) / 100;
  nova.valor = Math.max(resto, mensal);
  if (nova.valor <= mensal) nova.devendoDesde = '';
  carimbar(nova);
  return nova;
}

/** Os que viriam, se o botão fosse apertado agora. */
export function recorrentesACopiar(dados, ano, mes) {
  const anterior = mesAnterior(ano, mes);
  const lista = dados.devedores || [];
  const origens = origensDoMes(lista, 'devedores', ano, mes).filter((v) => !v.somadoEm);
  return aindaNaoVieram(lista, origens, 'pgtoPrevisto', ano, mes, 'nome');
}

// ---------------------------------------------------------
// Séries de fixos, como evento repetido de agenda.
//
// Marcou "todo mês", ele aparece nos meses seguintes (a tela traz
// sozinha ao abrir o mês). Cada cópia leva `veioDe` = quem ela copiou,
// e é essa corrente que liga a série:
//
//   editar  só este        → o mês seguinte nasce antes com os valores
//                            de antes, e só este muda
//           este e próximos → muda este e todos os que vêm depois
//   apagar  só este        → o seguinte nasce antes (se não existir),
//                            passa a "vir de" quem vinha antes, e o
//                            de antes ganha `pulou` = este mês
//           este e próximos → some este e os seguintes, e o de antes
//                            ganha `parouEm` = este mês
// ---------------------------------------------------------

/**
 * O id da cópia de um fixo é o do primeiro da série mais o mês
 * ("d-abc~2027-03"). Assim, se o celular e o computador trouxerem o
 * mesmo mês cada um por si, sai o mesmo id e a sincronia fica com um
 * só, em vez de duas contas iguais.
 */
function idDaCopia(dados, tipo, origem, ano, mes, prefixo) {
  const lista = dados[tipo] || [];
  const raiz = String(origem.id || '').split('~')[0];
  if (!raiz) return novoId(prefixo, lista);
  const base = `${raiz}~${ano}-${String(mes).padStart(2, '0')}`;
  // Um id que já foi apagado não volta: a marca de exclusão venceria.
  // O próximo da fila (".2", ".3") é o mesmo nos dois aparelhos.
  const usados = new Set(lista.map((x) => x.id));
  for (const r of dados.removidos || []) if (r?.tipo === tipo) usados.add(r.id);
  for (let n = 1; ; n++) {
    const id = n === 1 ? base : `${base}.${n}`;
    if (!usados.has(id)) return id;
  }
}

const CAMPO_DATA = { receitas: 'data', despesas: 'data', devedores: 'pgtoPrevisto' };
const CHAVE_NOME = { receitas: 'descricao', despesas: 'descricao', devedores: 'nome' };

export function ehFixo(tipo, x) {
  return tipo === 'devedores' ? texto(x?.recorrente) === 'sim' : texto(x?.fixa) === 'sim';
}

/**
 * Ainda se repete daqui pra frente? Quem teve os próximos apagados
 * continua escrito "Sim", mas a série acabou nele (`parouEm`).
 */
export function segueFixo(tipo, x) {
  return ehFixo(tipo, x) && !x.parouEm;
}
const CAMPO_FIXO = { receitas: 'fixa', despesas: 'fixa', devedores: 'recorrente' };

/** Este item não passa para o mês `ym`: a série parou antes, ou pulou ele. */
const naoVaiPara = (x, ym) => Boolean(x.parouEm && x.parouEm <= ym)
  || (Array.isArray(x.pulou) && x.pulou.includes(ym));

const mesDe = (iso) => String(iso || '').slice(0, 7);
function somarMes(ym, n) {
  let [a, m] = ym.split('-').map(Number);
  m += n;
  while (m > 12) { m -= 12; a++; }
  while (m < 1) { m += 12; a--; }
  return `${a}-${String(m).padStart(2, '0')}`;
}

/**
 * Quem pode ser copiado para o mês (ano, mes): os fixos do mês anterior
 * e, voltando até um ano, quem pulou de propósito todos os meses do
 * meio (o "apagar só este" deixa um buraco e a corrente pula por cima).
 */
function origensDoMes(lista, tipo, ano, mes) {
  const campo = CAMPO_DATA[tipo];
  const alvo = `${ano}-${String(mes).padStart(2, '0')}`;
  const saida = [];
  for (let k = 1; k <= 12; k++) {
    const ym = somarMes(alvo, -k);
    const meio = Array.from({ length: k - 1 }, (_, i) => somarMes(alvo, -(i + 1)));
    for (const x of lista) {
      if (!ehFixo(tipo, x) || mesDe(x[campo]) !== ym) continue;
      if (meio.every((mm) => Array.isArray(x.pulou) && x.pulou.includes(mm))) saida.push(x);
    }
  }
  return saida;
}

/** De quem esta cópia veio (o anterior da série), ou null. */
export function origemDe(dados, tipo, item) {
  const lista = dados[tipo] || [];
  const porId = item?.veioDe && lista.find((x) => x.id === item.veioDe);
  if (porId) return porId;
  if (!item || item.avulso) return null;
  // Lançamentos de antes do `veioDe`: o do mês anterior com o mesmo nome,
  // se ele já não tiver outra cópia.
  const campo = CAMPO_DATA[tipo], chave = CHAVE_NOME[tipo];
  const mes = mesDe(item[campo]);
  const ant = somarMes(mes, -1);
  return lista.find((x) => x !== item && ehFixo(tipo, x) && mesDe(x[campo]) === ant
    && !naoVaiPara(x, mes) && texto(x[chave]) === texto(item[chave])
    && !lista.some((y) => y !== item && y.veioDe === x.id)) || null;
}

/** Os que vêm depois deste na série, em ordem. */
export function seguintesDe(dados, tipo, item) {
  const lista = dados[tipo] || [];
  const campo = CAMPO_DATA[tipo], chave = CHAVE_NOME[tipo];
  const ids = new Set(lista.map((x) => x.id));
  const saida = [];
  const vistos = new Set([item.id]);
  let atual = item;
  for (let i = 0; i < 600; i++) {
    let prox = lista.find((x) => x.veioDe === atual.id && !vistos.has(x.id));
    if (!prox) {
      // Lançamentos de antes do `veioDe`: o do mês seguinte com o mesmo nome.
      const seg = somarMes(mesDe(atual[campo]), 1);
      if (naoVaiPara(atual, seg)) break;
      prox = lista.find((x) => !vistos.has(x.id) && ehFixo(tipo, x) && mesDe(x[campo]) === seg
        && !(x.veioDe && ids.has(x.veioDe)) && !x.avulso && texto(x[chave]) === texto(atual[chave]));
    }
    if (!prox) break;
    saida.push(prox);
    vistos.add(prox.id);
    atual = prox;
  }
  return saida;
}

/** Faz uma cópia de `item` no mês (ano, mes), do mesmo jeito que o mês novo faz. */
function copiarUm(dados, tipo, item, ano, mes) {
  const campo = CAMPO_DATA[tipo];
  const { parouEm, pulou, avulso, anexo, comprovante, repor, repoe, repoeEm, ...base } = item;
  const nova = tipo === 'despesas'
    ? { id: idDaCopia(dados, 'despesas', item, ano, mes, 'd'), veioDe: item.id, ...dataDaCopia(item, 'data', ano, mes),
        status: 'Pendente', valor: item.valor, descricao: item.descricao, categoria: item.categoria,
        formaPgto: item.formaPgto, comprovante: '', fixa: 'Sim', observacao: '',
        ...(item.foraDaConta ? { foraDaConta: item.foraDaConta } : {}) }
    : tipo === 'receitas'
      ? { ...base, veioDe: item.id, id: idDaCopia(dados, 'receitas', item, ano, mes, 'r'), ...dataDaCopia(item, 'data', ano, mes), status: 'Pendente' }
      : { ...base, veioDe: item.id, id: idDaCopia(dados, 'devedores', item, ano, mes, 'v'),
          ...dataDaCopia(item, 'pgtoPrevisto', ano, mes),
          valor: Number(item.valorMensal) || item.valor, pagouEm: '', formaPgto: '', somadoEm: '' };
  if (!nova[campo]) return null;
  dados[tipo].push(carimbar(nova));
  return nova;
}

/** Garante que exista a cópia do mês seguinte. Devolve ela (ou null se a série para aqui). */
export function garantirSeguinte(dados, tipo, item) {
  if (!ehFixo(tipo, item)) return null;
  const campo = CAMPO_DATA[tipo], chave = CHAVE_NOME[tipo];
  const seg = seguintesDe(dados, tipo, item)[0];
  if (seg) return seg;
  // O primeiro mês que não foi apagado de propósito.
  let alvo = somarMes(mesDe(item[campo]), 1);
  while (Array.isArray(item.pulou) && item.pulou.includes(alvo)) alvo = somarMes(alvo, 1);
  if (item.parouEm && item.parouEm <= alvo) return null;
  // Já tem um lançado à mão com o mesmo nome: é o deste mês.
  if ((dados[tipo] || []).some((x) => x !== item && !x.veioDe && !x.avulso && !ehFixo(tipo, x)
    && mesDe(x[campo]) === alvo && texto(x[chave]) === texto(item[chave]))) return null;
  const [a, m] = alvo.split('-').map(Number);
  return copiarUm(dados, tipo, item, a, m);
}

/**
 * Traz a série deste item até o mês `ate` ("2027-03"). Serve para quem
 * marca "todo mês" num mês que já passou: os do meio também aparecem.
 */
export function completarSerie(dados, tipo, item, ate) {
  const campo = CAMPO_DATA[tipo];
  const novos = [];
  let atual = item;
  while (mesDe(atual[campo]) < ate) {
    const antes = dados[tipo].length;
    const seg = garantirSeguinte(dados, tipo, atual);
    if (!seg || mesDe(seg[campo]) <= mesDe(atual[campo])) break;
    if (dados[tipo].length > antes) novos.push(seg);
    atual = seg;
  }
  return novos;
}

/**
 * Prende o item pelos ids a quem vem antes e depois. Os antigos se
 * reconheciam só pelo nome: sem isto, trocar o nome de um mês soltava
 * ele da série, e o mês ganhava uma cópia repetida.
 */
function amarrar(dados, tipo, item) {
  const mexidos = [];
  const origem = origemDe(dados, tipo, item);
  if (origem && item.veioDe !== origem.id) { item.veioDe = origem.id; carimbar(item); mexidos.push(item); }
  if (ehFixo(tipo, item)) {
    const seg = seguintesDe(dados, tipo, item)[0];
    if (seg && seg.veioDe !== item.id) { seg.veioDe = item.id; carimbar(seg); mexidos.push(seg); }
  }
  return { origem, mexidos };
}

/**
 * O item saiu do mês `ym` (apagado ou mudado de mês). Avisa quem vinha
 * antes, para o mês não ser trazido de novo.
 *   acabou = true   a série termina antes de `ym`
 *   acabou = false  só pula `ym`, e herda o que o item já pulava
 */
function avisarOrigem(tipo, origem, item, ym, acabou) {
  if (!origem || !ehFixo(tipo, origem)) return [];
  if (acabou) {
    if (!origem.parouEm || origem.parouEm > ym) origem.parouEm = ym;
  } else {
    origem.pulou = [...new Set([...(origem.pulou || []), ym, ...(Array.isArray(item.pulou) ? item.pulou : [])])].sort();
    if (item.parouEm && (!origem.parouEm || origem.parouEm > item.parouEm)) origem.parouEm = item.parouEm;
  }
  carimbar(origem);
  return [origem];
}

/** Anda `meses` com a data do item; `dia` novo, se mudou. Respeita o fim do mês. */
function moverData(item, campo, meses, dia) {
  const [a, m] = somarMes(mesDe(item[campo]), meses).split('-').map(Number);
  Object.assign(item, dataDaCopia(dia ? { [campo]: `2000-01-${dia}` } : item, campo, a, m));
}
const distancia = (de, para) => {
  const n = (ym) => { const [a, m] = ym.split('-').map(Number); return a * 12 + m; };
  return n(para) - n(de);
};

/** Os campos que uma edição em série leva adiante (status e anotação são de cada mês). */
const CAMPOS_SERIE = {
  receitas: ['valor', 'descricao', 'categoria', 'origem', 'foraDaConta'],
  despesas: ['valor', 'descricao', 'categoria', 'formaPgto', 'foraDaConta'],
  devedores: ['valor', 'nome', 'tipo', 'foraDaConta'],
};

/** Mudou algo que é da série (e não só deste mês)? */
export function mudouNaSerie(tipo, antes, depois) {
  const campo = CAMPO_DATA[tipo];
  if (CAMPOS_SERIE[tipo].some((c) => c in depois && String(depois[c] ?? '') !== String(antes[c] ?? ''))) return true;
  return campo in depois && String(depois[campo] || '') !== String(antes[campo] || '');
}

/**
 * Aplica uma edição a um fixo. `mudancas` tem os campos novos.
 * modo 'so': só este (o seguinte nasce antes, com os valores de antes).
 * modo 'proximos': este e todos os que vêm depois.
 * Devolve os lançamentos mexidos.
 */
export function editarSerie(dados, tipo, item, mudancas, modo) {
  const campo = CAMPO_DATA[tipo];
  const { origem, mexidos } = amarrar(dados, tipo, item);
  mexidos.push(item);
  const antes = String(item[campo] || '');
  const depois = campo in mudancas && mudancas[campo] ? String(mudancas[campo]) : antes;
  const meses = antes && depois ? distancia(mesDe(antes), mesDe(depois)) : 0;

  if (modo === 'so') {
    const seg = garantirSeguinte(dados, tipo, item);
    if (seg) mexidos.push(seg);
    if (meses) {
      // Foi para outro mês sozinho: sai da série, que segue sem ele.
      soltar(tipo, origem, seg, mexidos);
      mexidos.push(...avisarOrigem(tipo, origem, item, mesDe(antes), false));
    }
    if (depois !== antes) delete item.diaFixo;
    Object.assign(item, mudancas);
    if (meses) virarAvulso(tipo, item);
    carimbar(item);
    return [...new Set(mexidos)];
  }

  const seguintes = seguintesDe(dados, tipo, item);
  const dia = depois.slice(8, 10) !== antes.slice(8, 10) ? depois.slice(8, 10) : '';
  if (meses) {
    // A série inteira anda junto, e a parte de antes termina aqui.
    mexidos.push(...avisarOrigem(tipo, origem, item, mesDe(antes), true));
    delete item.veioDe;
    for (const x of [item, ...seguintes]) {
      if (x.parouEm) x.parouEm = somarMes(x.parouEm, meses);
      if (Array.isArray(x.pulou)) x.pulou = x.pulou.map((ym) => somarMes(ym, meses));
    }
  }
  if (depois !== antes) delete item.diaFixo;
  Object.assign(item, mudancas);
  carimbar(item);
  for (const s of seguintes) {
    for (const c of CAMPOS_SERIE[tipo]) if (c in mudancas) s[c] = mudancas[c];
    if (tipo === 'devedores' && 'valor' in mudancas) s.valorMensal = '';
    if ((dia || meses) && s[campo]) moverData(s, campo, meses, dia);
    carimbar(s);
    mexidos.push(s);
  }
  if (tipo === 'devedores' && 'valor' in mudancas) item.valorMensal = '';
  return [...new Set(mexidos)];
}

/** O seguinte passa a vir de quem vinha antes do item. */
function soltar(tipo, origem, seg, mexidos) {
  if (!seg) return;
  if (origem) seg.veioDe = origem.id; else delete seg.veioDe;
  carimbar(seg);
  mexidos.push(seg);
}
function virarAvulso(tipo, item) {
  item[CAMPO_FIXO[tipo]] = 'Não';
  item.avulso = 'Sim';
  delete item.veioDe; delete item.parouEm; delete item.pulou;
}

/**
 * Salva uma edição, seja qual for a situação do lançamento. Devolve
 * { remover: [ids], mexidos: [itens], fez }.
 *
 *   modo 'so' | 'proximos'  resposta da pergunta, para quem se repete
 *   ate                     até que mês trazer, se ele voltou a repetir
 */
export function salvarNaSerie(dados, tipo, item, novo, { modo = '', ate = '' } = {}) {
  const campo = CAMPO_DATA[tipo], fixo = CAMPO_FIXO[tipo];
  const era = segueFixo(tipo, item);
  const continua = fixo in novo ? ehFixo(tipo, novo) : era;

  if (era && continua && modo) return { remover: [], mexidos: editarSerie(dados, tipo, item, novo, modo), fez: modo };

  const { origem, mexidos } = amarrar(dados, tipo, item);
  mexidos.push(item);
  let remover = [], fez = '';
  if (era && !continua) {
    remover = seguintesDe(dados, tipo, item).map((s) => s.id);
    if (remover.length) fez = 'parou';
  }
  const mesVelho = mesDe(item[campo]);
  if (novo[campo] && novo[campo] !== item[campo]) delete item.diaFixo;
  const mudouDeMes = novo[campo] && mesDe(novo[campo]) !== mesVelho;
  if (mudouDeMes && !(era && continua)) {
    // Era a última da série (ou deixou de ser fixa) e foi para outro mês.
    mexidos.push(...avisarOrigem(tipo, origem, item, mesVelho, true));
    Object.assign(item, novo);
    if (continua) delete item.veioDe; else virarAvulso(tipo, item);
  } else Object.assign(item, novo);
  if (!era && continua) {
    // Voltou a repetir: esquece onde tinha parado e o que tinha pulado.
    delete item.parouEm; delete item.pulou; delete item.avulso;
    if (tipo === 'devedores') item.valorMensal = '';
    if (ate) mexidos.push(...completarSerie(dados, tipo, item, ate));
    fez = 'voltou';
  }
  carimbar(item);
  return { remover, mexidos: [...new Set(mexidos)], fez };
}

/**
 * Apaga um fixo. Devolve { remover: [ids], mexidos: [itens] }: quem
 * chama tira os ids da lista (com o bilhete de remoção) e salva os
 * mexidos.
 */
export function apagarDaSerie(dados, tipo, item, modo) {
  const mes = mesDe(item[CAMPO_DATA[tipo]]);
  const tinhaLigacao = Boolean(item.veioDe);
  const { origem, mexidos } = amarrar(dados, tipo, item);
  if (!ehFixo(tipo, item)) {
    // Desligado: a série já tinha acabado nele, então termina antes. Um
    // lançado à mão que ocupava o lugar do fixo só deixa o mês vazio.
    mexidos.push(...avisarOrigem(tipo, origem, item, mes, tinhaLigacao));
    return { remover: [item.id], mexidos: mexidos.filter((x) => x !== item) };
  }
  if (modo === 'proximos') {
    const sair = [item.id, ...seguintesDe(dados, tipo, item).map((s) => s.id)];
    mexidos.push(...avisarOrigem(tipo, origem, item, mes, true));
    return { remover: sair, mexidos: [...new Set(mexidos)].filter((x) => !sair.includes(x.id)) };
  }
  // Só este: a série continua no mês seguinte, pulando este.
  soltar(tipo, origem, garantirSeguinte(dados, tipo, item), mexidos);
  mexidos.push(...avisarOrigem(tipo, origem, item, mes, false));
  return { remover: [item.id], mexidos: [...new Set(mexidos)].filter((x) => x !== item) };
}

/**
 * Depois de juntar com outro aparelho: se um mês ficou com a cópia
 * automática ("~") e também com outra cópia do mesmo fixo (feita pelo
 * botão antigo, com id sorteado), a automática sai. Devolve quantas.
 */
export function limparCopiasRepetidas(dados) {
  let n = 0;
  for (const tipo of ['receitas', 'despesas', 'devedores']) {
    const campo = CAMPO_DATA[tipo];
    const lista = dados[tipo] || [];
    const grupos = new Map();
    for (const x of lista) {
      if (!x.veioDe) continue;
      const chave = `${x.veioDe}|${mesDe(x[campo])}`;
      if (!grupos.has(chave)) grupos.set(chave, []);
      grupos.get(chave).push(x);
    }
    const sair = new Set();
    for (const g of grupos.values()) {
      if (g.length < 2) continue;
      const manuais = g.filter((x) => !String(x.id).includes('~'));
      if (!manuais.length) continue;
      for (const x of g) if (String(x.id).includes('~')) sair.add(x.id);
    }
    // Um aparelho apagou a série e o outro já tinha aberto meses mais
    // adiante: a cópia que "veio de" uma apagada sai também. Se a pessoa
    // já mexeu nela, ela fica, mas para de se repetir.
    const apagados = new Set([...sair, ...(dados.removidos || []).filter((r) => r?.tipo === tipo).map((r) => r.id)]);
    const vivos = new Set(lista.filter((x) => !sair.has(x.id)).map((x) => x.id));
    for (let mudou = true; mudou;) {
      mudou = false;
      for (const x of lista) {
        if (sair.has(x.id) || !String(x.id).includes('~') || !x.veioDe) continue;
        if (vivos.has(x.veioDe) || !apagados.has(x.veioDe) || !segueFixo(tipo, x)) continue;
        const intocada = tipo === 'devedores' ? !x.pagouEm : ['pendente', 'aguardando'].includes(texto(x.status));
        if (intocada && !x.anexo && !x.observacao) { sair.add(x.id); apagados.add(x.id); vivos.delete(x.id); mudou = true; }
        else {
          x.parouEm = somarMes(mesDe(x[campo]), 1); carimbar(x); n++;
        }
      }
    }
    if (!sair.size) continue;
    dados[tipo] = lista.filter((x) => !sair.has(x.id));
    for (const id of sair) registrarRemocao(dados, tipo, id);
    n += sair.size;
  }
  return n;
}

/** Desmarcou "todo mês": a série para aqui, os seguintes saem. */
export function pararSerieAqui(dados, tipo, item) {
  return seguintesDe(dados, tipo, item).map((s) => s.id);
}

// ---------------------------------------------------------
// Parcelas — porte de Despesa_AdicionarParcelas()
// ---------------------------------------------------------

/**
 * Cria N parcelas mensais em Despesas ou Receitas.
 * `spec`: { destino, descricao, categoria, formaOuOrigem, dataInicial,
 *           quantidade, valorParcela, observacao }
 */
export function adicionarParcelas(dados, spec) {
  const emDespesas = spec.destino === 'despesas';
  const lista = emDespesas ? dados.despesas : dados.receitas;
  const dtInicial = paraData(spec.dataInicial);
  const criadas = [];

  for (let i = 1; i <= spec.quantidade; i++) {
    let obs = `Parcela (${i}/${spec.quantidade})`;
    if (spec.observacao?.trim()) obs += ` - ${spec.observacao.trim()}`;

    const base = {
      id: novoId(emDespesas ? 'd' : 'r', lista.concat(criadas)),
      data: paraISO(proximoMes(dtInicial, i - 1)),
      status: 'Pendente',
      valor: spec.valorParcela,
      descricao: spec.descricao,
      categoria: spec.categoria,
      comprovante: '',
      observacao: obs
    };

    criadas.push(carimbar(emDespesas
      ? { ...base, formaPgto: spec.formaOuOrigem, fixa: '' }
      : { ...base, origem: spec.formaOuOrigem, fixa: '' }));
  }

  lista.push(...criadas);
  return criadas.length;
}

// ---------------------------------------------------------
// Investimento
//
// A lista não é digitada: é reconstruída a partir de Despesas
// (categoria "Investimentos", já pagas) e Receitas (categoria
// "Investimento", já recebidas). Só os rendimentos moram aqui.
// Porte de Investimento_AtualizarListaEGrafico().
// ---------------------------------------------------------

export function listaInvestimento(dados) {
  const itens = [];

  for (const d of dados.despesas) {
    if (texto(d.categoria) === 'investimentos' && texto(d.status) === 'pago') {
      itens.push({
        id: `ap:${d.id}`,
        data: d.data,
        valor: Number(d.valor) || 0,
        descricao: d.descricao,
        categoria: 'Aporte',
        origemAba: 'despesas',
        origemId: d.id
      });
    }
  }

  for (const r of dados.receitas) {
    if (texto(r.categoria) === 'investimento' && texto(r.status) === 'recebido') {
      itens.push({
        id: `rt:${r.id}`,
        data: r.data,
        valor: -(Number(r.valor) || 0),
        descricao: r.descricao,
        categoria: 'Retirada',
        origemAba: 'receitas',
        origemId: r.id
      });
    }
  }

  // Rendimentos são lançados direto na aba Investimento.
  for (const i of dados.investimento) {
    if (texto(i.categoria) !== 'rendimento') continue;
    itens.push({
      id: i.id,
      data: i.data,
      valor: Number(i.valor) || 0,
      descricao: i.descricao,
      categoria: 'Rendimento',
      origemAba: '',
      origemId: ''
    });
  }

  itens.sort((a, b) => String(a.data).localeCompare(String(b.data)));
  return itens;
}

/** Quanto já foi guardado — porte da fórmula de Investimento!D2. */
export function totalInvestido(dados) {
  return listaInvestimento(dados).reduce((t, i) => t + i.valor, 0);
}

/**
 * Porte de ValidarSaldoInvestimento(): uma retirada não pode
 * deixar o saldo investido negativo.
 * Devolve o saldo que sobraria, ou null se a operação não mexe
 * no investimento.
 */
export function saldoInvestidoSimulado(dados, receitaAlterada) {
  if (texto(receitaAlterada.categoria) !== 'investimento') return null;
  if (texto(receitaAlterada.status) !== 'recebido') return null;

  const outras = dados.receitas.filter((r) => r.id !== receitaAlterada.id);
  const copia = { ...dados, receitas: [...outras, receitaAlterada] };
  return totalInvestido(copia);
}

/** Simulador de investimento — porte de CalcularInvestimento(). */
export function simularInvestimento(valorMensal, meses, valorGuardado) {
  const totalProjetado = (Number(valorMensal) || 0) * (Number(meses) || 0);
  return { totalProjetado, totalFinal: totalProjetado + valorGuardado };
}

/** Meses restantes até o fim do ano — porte de btnAteFimAno_Click(). */
export function mesesAteFimDoAno(referencia = new Date()) {
  return 12 - (referencia.getMonth() + 1);
}

// ---------------------------------------------------------
// Busca — porte de frmBuscaLancamentos
// ---------------------------------------------------------

/** Remove acentos, como RemoverAcentos() do VBA. */
export function semAcento(t) {
  return String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

export { MESES, statusDevedor, intervaloDoMes };

// ---------------------------------------------------------
// Repor o que saiu do cofrinho
//
// A retirada marcada com `repor: 'Sim'` pede o dinheiro de volta. O
// aporte que devolve leva `repoe` = os ids das retiradas que ele cobre.
// Quanto já voltou não é guardado: é sempre somado a partir dos
// aportes, então editar ou apagar um deles acerta a conta sozinho.
// ---------------------------------------------------------

const centavos = (n) => Math.round((Number(n) || 0) * 100);

/** { itens, abertos, falta, total, reposto }, com os mais antigos primeiro. */
/**
 * Desde quando um aporte comum (lançado em Despesas, sem passar pelo
 * botão "Repor") também abate o que falta repor. Os de antes ficam de
 * fora de propósito: muitos eram dinheiro guardado para outra pessoa,
 * e contá-los agora daria o cofrinho por reposto sem ter sido.
 */
export const REPOR_AUTOMATICO_DESDE = '2026-12-22';

/** Esse aporte comum conta para repor? (O "Não" no formulário tira.) */
export function aporteRepoe(d) {
  return !Array.isArray(d?.repoe) && texto(d?.categoria) === 'investimentos'
    && texto(d?.status) === 'pago' && texto(d?.repor) !== 'não'
    && String(d?.data || '') >= REPOR_AUTOMATICO_DESDE && centavos(d?.valor) > 0;
}

export function praRepor(dados) {
  const itens = (dados.receitas || [])
    .filter((r) => texto(r.repor) === 'sim' && texto(r.categoria) === 'investimento'
      && texto(r.status) === 'recebido' && centavos(r.valor) > 0)
    .sort((a, b) => String(a.data).localeCompare(String(b.data)) || String(a.id).localeCompare(String(b.id)))
    .map((r) => ({ id: r.id, data: r.data, descricao: r.descricao || '', valor: centavos(r.valor), reposto: 0 }));
  const porId = new Map(itens.map((i) => [i.id, i]));

  const aportes = (dados.despesas || [])
    .filter((d) => Array.isArray(d.repoe) && texto(d.categoria) === 'investimentos' && texto(d.status) === 'pago')
    // Na ordem em que foram feitos: cada um cobriu o que faltava naquela
    // hora. A data não serve, porque pode empatar ou ser mudada depois.
    .sort((a, b) => (a.repoeEm || 0) - (b.repoeEm || 0) || String(a.data).localeCompare(String(b.data)));
  for (const d of aportes) {
    let resta = centavos(d.valor);
    for (const id of d.repoe) {
      const i = porId.get(id);
      if (!i || resta <= 0) continue;
      const usa = Math.min(resta, i.valor - i.reposto);
      i.reposto += usa;
      resta -= usa;
    }
  }

  // Depois os aportes comuns, na ordem das datas: cada um cobre a
  // retirada mais antiga que ainda falta, mas só as que já tinham
  // acontecido. Vêm por último porque os do botão miram uma retirada
  // certa; assim nenhum real dos dois se perde.
  const comuns = (dados.despesas || []).filter(aporteRepoe)
    .sort((a, b) => String(a.data).localeCompare(String(b.data)) || String(a.id).localeCompare(String(b.id)));
  for (const d of comuns) {
    let resta = centavos(d.valor);
    for (const i of itens) {
      if (resta <= 0 || String(i.data) > String(d.data)) break;
      const usa = Math.min(resta, i.valor - i.reposto);
      i.reposto += usa;
      resta -= usa;
    }
  }

  const pronto = itens.map((i) => ({ ...i, valor: i.valor / 100, reposto: i.reposto / 100, falta: (i.valor - i.reposto) / 100 }));
  const abertos = pronto.filter((i) => i.falta > 0);
  // A barrinha conta desde a retirada aberta mais antiga: o que já foi
  // resolvido há tempos não a deixa sempre quase cheia.
  const rodada = abertos.length ? pronto.filter((i) => String(i.data) >= String(abertos[0].data)) : [];
  const soma = (l, c) => l.reduce((t, i) => t + centavos(i[c]), 0) / 100;
  return { itens: pronto, abertos, falta: soma(abertos, 'falta'), total: soma(rodada, 'valor'), reposto: soma(rodada, 'reposto'),
    jaVoltou: soma(pronto, 'reposto') };
}

/**
 * Qual retirada dá para sugerir agora, sem apertar o mês.
 *
 * `folga` é o que sobra mesmo se nenhum devedor pagar; só vale até um
 * quinto dela, e precisa já estar na conta. Escolhe a maior que cabe.
 */
export function sugestaoDeRepor(dados, { folga, saldo }) {
  const teto = Math.min((Number(folga) || 0) * 0.2, Number(saldo) || 0);
  return praRepor(dados).abertos.filter((i) => i.falta <= teto)
    .sort((a, b) => b.falta - a.falta)[0] || null;
}

/** "Cofrinho: Dinheiro da Steam" vira "Steam": é o que a pessoa lembra. */
export function nomeDaRetirada(descricao) {
  const curto = String(descricao || '').trim()
    .replace(/^cofrinho\s*[:–-]?\s*/i, '').replace(/^dinheiro\s+d[aeo]s?\s+/i, '').trim();
  return curto ? curto[0].toUpperCase() + curto.slice(1) : 'Retirada';
}
