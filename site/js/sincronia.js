// =========================================================
// Sincronia entre aparelhos.
//
// O arquivo local continua sendo a verdade. Isto aqui é um acessório:
// se falhar, for desligado ou o serviço sumir, o app não sente nada.
//
// Como funciona, em quatro passos:
//   1. baixa do banco o que mudou desde a última visita deste aparelho
//   2. junta com o que existe aqui (juntar.js decide os empates)
//   3. sobe o que mudou aqui desde a última visita
//   4. só então guarda a nova marca de "última visita"
//
// O passo 4 é a rede de segurança: se a subida falhar, a marca não
// avança e a próxima sincronia tenta de novo. Não existe fila
// separada para corromper — a marca de tempo É a fila.
// =========================================================

import { juntar, carimboDoSaldo } from './juntar.js';
import { novoId, PREFIXO, agora, anotarCarimbo } from './dominio.js';
import { contaLogada } from './conta.js';

const LISTAS = ['receitas', 'despesas', 'devedores', 'investimento'];

/** Uma tabela só: acrescentar campo num lançamento não pede migração. */
const ESQUEMA = [
  `CREATE TABLE IF NOT EXISTS registros (
     tipo TEXT NOT NULL,
     id TEXT NOT NULL,
     conteudo TEXT,
     atualizado_em TEXT,
     removido INTEGER NOT NULL DEFAULT 0,
     PRIMARY KEY (tipo, id)
   )`,
  `CREATE INDEX IF NOT EXISTS idx_registros_atualizado
     ON registros (atualizado_em)`
];

/** O comprovante fica no aparelho: nunca sobe. */
function semComprovante(item) {
  const { comprovante, ...resto } = item;
  return resto;
}

function quando(v) {
  const t = Date.parse(v || '');
  return Number.isFinite(t) ? t : 0;
}

export async function garantirTabela(cliente) {
  await cliente.executar(ESQUEMA);
}

/**
 * Traz do banco tudo que mudou depois de `desde` e monta um objeto de
 * dados no mesmo formato do arquivo local.
 */
export async function baixar(cliente, desde) {
  const [r] = await cliente.executar({
    sql: `SELECT tipo, id, conteudo, atualizado_em, removido
            FROM registros WHERE atualizado_em > ? ORDER BY atualizado_em`,
    args: [desde || '']
  });

  const remoto = {
    receitas: [], despesas: [], devedores: [], investimento: [],
    removidos: [], logAcesso: [], config: {}
  };
  let maisNovo = desde || '';
  let saldo = null;

  for (const linha of r?.linhas || []) {
    if (linha.atualizado_em > maisNovo) maisNovo = linha.atualizado_em;
    // O carimbo do banco é o "agora" do resto do mundo: anotando, uma
    // edição feita aqui depois disto nasce mais nova que ele, mesmo
    // que o relógio deste aparelho esteja atrasado.
    anotarCarimbo(linha.atualizado_em);

    if (linha.removido) {
      remoto.removidos.push({ tipo: linha.tipo, id: linha.id, em: linha.atualizado_em });
      continue;
    }

    let conteudo = null;
    try { conteudo = JSON.parse(linha.conteudo || 'null'); } catch { conteudo = null; }
    if (!conteudo) continue;

    if (LISTAS.includes(linha.tipo)) {
      remoto[linha.tipo].push(conteudo);
    } else if (linha.tipo === 'estado' && linha.id === 'config') {
      remoto.config = conteudo;
    } else if (linha.tipo === 'estado' && linha.id === 'frequencia') {
      remoto.logAcesso = conteudo.logAcesso || [];
    } else if (linha.tipo === 'estado' && linha.id === 'saldo') {
      saldo = { ajusteSaldo: conteudo.ajusteSaldo, ajusteSaldoEm: linha.atualizado_em };
    }
  }

  // A linha própria do saldo manda no que veio dentro da config, que
  // uma versão antiga do app pode ter zerado.
  if (saldo) remoto.config = { ...remoto.config, ...saldo };

  return { remoto, maisNovo };
}

/**
 * A rede de segurança: o que está no banco e não está aqui?
 *
 * A marca de última visita é um corte no tempo — "me dá o que mudou
 * depois disto" — e ela tinha um buraco que custou caro. O carimbo
 * que viaja com o lançamento é a hora em que ELE foi editado, não a
 * hora em que chegou ao banco. Um gasto lançado no celular dia 29 e
 * subido dia 30 entra no banco carimbado com o dia 29; se o
 * computador já tinha passado por ali no dia 30, aquele corte deixa o
 * gasto para trás **para sempre**. Foi exatamente isso que sumiu com
 * cinco lançamentos: quatro despesas e um devedor.
 *
 * Em vez de reescrever a regra do corte, que é o que decide quem
 * vence um empate, esta função pergunta uma coisa simples e barata
 * depois de cada rodada: a lista de ids que o banco tem. Se aparecer
 * algum que não existe aqui, ele é buscado. São poucos bytes por
 * sincronia, e o buraco deixa de existir — inclusive os que já foram
 * abertos antes desta versão.
 */
export async function conferirSobras(cliente, dados) {
  // Não basta perguntar QUAIS lançamentos o banco tem: é preciso
  // perguntar de quando é cada um. Com o app aberto em duas abas, a
  // marca de última visita é uma só para as duas; a aba parada herdava
  // a marca da outra, nunca baixava o que a outra editou e ainda
  // gravava a cópia velha por cima. O mesmo acontece com uma edição
  // feita sem internet que chega ao banco com carimbo antigo.
  const [r] = await cliente.executar(
    'SELECT tipo, id, atualizado_em, removido FROM registros');

  const la = new Map();
  for (const linha of r?.linhas || []) la.set(`${linha.tipo}|${linha.id}`, linha);

  const marcasDaqui = new Map();
  for (const m of dados.removidos || []) {
    const chave = `${m.tipo}|${m.id}`;
    if (quando(m.em) >= quando(marcasDaqui.get(chave)?.em)) marcasDaqui.set(chave, m);
  }

  const remoto = {
    receitas: [], despesas: [], devedores: [], investimento: [],
    removidos: [], logAcesso: [], config: {}
  };
  const buscar = [];
  const subir = [];
  let achados = 0;

  for (const tipo of LISTAS) {
    const daqui = new Map((dados[tipo] || []).map((x) => [x?.id, x]));

    for (const linha of la.values()) {
      if (linha.tipo !== tipo) continue;
      const meu = daqui.get(linha.id);
      const deLa = quando(linha.atualizado_em);
      if (linha.removido) {
        if (meu && deLa >= quando(meu.atualizadoEm)) {
          remoto.removidos.push({ tipo, id: linha.id, em: linha.atualizado_em });
          achados++;
        }
        continue;
      }
      // O que foi apagado aqui não volta pela porta dos fundos: se a
      // exclusão ainda não chegou lá, é ela que sobe.
      const marca = marcasDaqui.get(`${tipo}|${linha.id}`);
      if (!meu && marca) {
        if (quando(marca.em) > deLa) subir.push(comandoDeGravar(tipo, linha.id, null, marca.em, 1));
        continue;
      }
      if (!meu || deLa > quando(meu.atualizadoEm)) buscar.push(linha);
    }

    // E o contrário: o que está mais novo aqui (ou só existe aqui) e
    // ficou atrás da marca nunca subiria.
    for (const [id, item] of daqui) {
      if (!id || !item.atualizadoEm) continue;
      const linha = la.get(`${tipo}|${id}`);
      if (linha && quando(linha.atualizado_em) >= quando(item.atualizadoEm)) continue;
      subir.push(comandoDeGravar(tipo, id, semComprovante(item), item.atualizadoEm));
    }
  }

  // O saldo inicial também passa pela conferência, nos dois sentidos.
  const saldoDaqui = carimboDoSaldo(dados.config);
  const saldoDeLa = la.get('estado|saldo');
  if (saldoDeLa && quando(saldoDeLa.atualizado_em) > quando(saldoDaqui)) {
    buscar.push(saldoDeLa);
  } else if (saldoDaqui && quando(saldoDaqui) > quando(saldoDeLa?.atualizado_em)) {
    subir.push(comandoDeGravar('estado', 'saldo',
      { ajusteSaldo: Number(dados.config.ajusteSaldo) || 0 }, saldoDaqui));
  }

  // Busca o conteúdo só dos que faltam, em blocos, para o pedido não
  // virar um texto gigante quando o buraco for grande.
  const meus = new Map(LISTAS.flatMap((t) => (dados[t] || []).map((x) => [`${t}|${x?.id}`, x])));
  for (let i = 0; i < buscar.length; i += 100) {
    const bloco = buscar.slice(i, i + 100);
    const [resposta] = await cliente.executar({
      sql: `SELECT tipo, id, conteudo, atualizado_em FROM registros
              WHERE removido = 0 AND (${bloco.map(() => '(tipo = ? AND id = ?)').join(' OR ')})`,
      args: bloco.flatMap((l) => [l.tipo, l.id])
    });
    for (const linha of resposta?.linhas || []) {
      anotarCarimbo(linha.atualizado_em);
      let conteudo = null;
      try { conteudo = JSON.parse(linha.conteudo || 'null'); } catch { conteudo = null; }
      if (conteudo && linha.tipo === 'estado' && linha.id === 'saldo') {
        remoto.config = { ajusteSaldo: conteudo.ajusteSaldo, ajusteSaldoEm: linha.atualizado_em };
        achados++;
        continue;
      }
      if (!conteudo || !LISTAS.includes(linha.tipo)) continue;
      // Aporte e retirada são recalculados a partir de Despesas e
      // Receitas, e o arquivo local os descarta ao abrir. Trazer de
      // volta faria esta conferência achar o mesmo "buraco" para
      // sempre, a cada sincronia.
      if (linha.tipo === 'investimento'
          && String(conteudo.categoria || '').trim().toLowerCase() !== 'rendimento') continue;
      // Pelo mesmo motivo, só conta o que vai mesmo vencer a junção.
      const meu = meus.get(`${linha.tipo}|${linha.id}`);
      if (meu && quando(conteudo.atualizadoEm) <= quando(meu.atualizadoEm)) continue;
      remoto[linha.tipo].push(conteudo);
      achados++;
    }
  }

  return achados || subir.length ? { remoto, achados, subir } : null;
}

/** Uma gravação no banco, que só vale se for mais nova que a de lá. */
function comandoDeGravar(tipo, id, conteudo, em, removido = 0) {
  return {
    sql: `INSERT INTO registros (tipo, id, conteudo, atualizado_em, removido)
          VALUES (?, ?, ?, ?, ?)
          ON CONFLICT (tipo, id) DO UPDATE SET
            conteudo = excluded.conteudo,
            atualizado_em = excluded.atualizado_em,
            removido = excluded.removido
          WHERE excluded.atualizado_em > registros.atualizado_em`,
    args: [tipo, id, conteudo === null ? null : JSON.stringify(conteudo), em, removido]
  };
}

/** Monta as instruções de subida do que mudou aqui depois de `desde`. */
export function comandosDeSubida(dados, desde) {
  const corte = quando(desde);
  const comandos = [];
  const gravar = (...a) => comandos.push(comandoDeGravar(...a));

  for (const tipo of LISTAS) {
    for (const item of dados[tipo] || []) {
      // Sem carimbo, o lançamento é antigo e nunca subiu: vai com o
      // carimbo do arquivo. Deixar de fora foi o que segurou 671
      // lançamentos na primeira sincronia de verdade.
      const em = item.atualizadoEm || dados.salvoEm || new Date().toISOString();
      if (!item.atualizadoEm || quando(em) > corte) {
        gravar(tipo, item.id, semComprovante({ ...item, atualizadoEm: em }), em);
      }
    }
  }

  for (const marca of dados.removidos || []) {
    if (quando(marca.em) > corte) gravar(marca.tipo, marca.id, null, marca.em, 1);
  }

  // O carimbo tem de ir DENTRO do conteúdo, não só na linha: quem
  // baixa compara `config.atualizadoEm`, e sem ele a configuração que
  // chega perde para a local mesmo estando certa — foi o que segurou
  // o saldo em conta no aparelho novo.
  //
  // Config vazia não sobe nunca. Um aparelho que acabou de sair da
  // conta fica sem config; se ela subisse com o carimbo do arquivo,
  // chegaria lá como "a mais nova" e apagaria o ajuste de saldo de
  // todos os aparelhos. Foi o que aconteceu na 7.14.
  const temConfig = Object.keys(dados.config || {}).some((k) => k !== 'atualizadoEm');
  const carimboConfig = dados.config?.atualizadoEm || dados.salvoEm;
  if (temConfig && quando(carimboConfig) > corte) {
    gravar('estado', 'config', { ...(dados.config || {}), atualizadoEm: carimboConfig }, carimboConfig);
  }

  if (quando(dados.salvoEm) > corte) {
    gravar('estado', 'frequencia', {
      logAcesso: dados.logAcesso || []
    }, dados.salvoEm);
  }

  return comandos;
}

/** Ids do formato antigo, sequencial: `d1`, `r12`, `v7`. */
const ID_LEGADO = /^[rdvi]\d+$/;

/**
 * A cara de um lançamento, sem o id: data, valor e o texto que o
 * identifica. Dois lançamentos com a mesma cara são o mesmo
 * lançamento, mesmo que o id diga outra coisa.
 */
function cara(item, tipo) {
  const n = (v) => String(v ?? '').trim().toLowerCase();
  const dinheiro = Number(item?.valor);
  const valor = Number.isFinite(dinheiro) ? dinheiro.toFixed(2) : '';
  if (tipo === 'devedores') {
    return [n(item?.nome), n(item?.pgtoPrevisto), valor].join('|');
  }
  return [n(item?.data), valor, n(item?.descricao)].join('|');
}

/**
 * Os ids antigos daqui e os do banco são do MESMO mundo?
 *
 * Esta é a pergunta que decide se vale reetiquetar, e ela tem duas
 * respostas possíveis, as duas reais:
 *
 *   - **Mundos diferentes.** O celular e o PC começaram cada um do
 *     zero e criaram, cada um, o seu `d1` para gastos diferentes.
 *     Aqui é preciso reetiquetar, senão um apaga o outro.
 *   - **Mesmo mundo.** Os dois aparelhos nasceram do mesmo arquivo —
 *     a planilha importada, um backup copiado de um para o outro — e
 *     o `d1` de cá é o MESMO gasto que o `d1` de lá. Aqui
 *     reetiquetar é o desastre: os 665 lançamentos subiriam de novo
 *     com ids novos e tudo apareceria em dobro.
 *
 * Quem responde são os ids que existem dos dois lados. Se eles
 * apontam para os mesmos lançamentos, é o mesmo mundo. Sem nenhum id
 * em comum não dá para saber, e aí vale a resposta antiga, que é a
 * cautelosa: tratar como mundos diferentes.
 */
export function mesmoMundoDeIds(dados, laFora) {
  let comuns = 0;
  let iguais = 0;

  for (const tipo of LISTAS) {
    for (const item of dados?.[tipo] || []) {
      if (!ID_LEGADO.test(item?.id || '')) continue;
      const par = laFora.get(`${tipo}|${item.id}`);
      if (!par) continue;
      comuns++;
      if (cara(item, tipo) === cara(par, tipo)) iguais++;
    }
  }

  // A folga existe porque um lançamento pode ter sido editado de um
  // lado depois da cópia. Um punhado de diferenças não transforma o
  // mesmo mundo em outro; metade delas, sim.
  return comuns > 0 && iguais >= comuns * 0.7;
}

/**
 * Busca no banco só os ids antigos que existem AQUI.
 *
 * Perguntar direto ao banco, em vez de olhar o que veio na descida,
 * é o que torna a resposta confiável. A descida é incremental: ela
 * traz o que mudou desde a última visita, e os lançamentos antigos
 * quase nunca estão lá. Um aparelho que perdeu a marca de "já
 * sincronizei" — porque o arquivo foi restaurado de um backup, por
 * exemplo — olhava para uma descida sem nenhum id antigo, concluía
 * "mundos diferentes" e reetiquetava os PRÓPRIOS lançamentos, que já
 * estavam no banco. O resultado era tudo em dobro, e em silêncio.
 */
async function legadosDoBanco(cliente, dados) {
  const pedidos = [];
  for (const tipo of LISTAS) {
    for (const item of dados?.[tipo] || []) {
      if (ID_LEGADO.test(item?.id || '')) pedidos.push([tipo, item.id]);
    }
  }
  const achados = new Map();
  if (!pedidos.length) return achados;

  for (let i = 0; i < pedidos.length; i += 100) {
    const bloco = pedidos.slice(i, i + 100);
    const [r] = await cliente.executar({
      sql: `SELECT tipo, id, conteudo FROM registros
              WHERE removido = 0 AND (${bloco.map(() => '(tipo = ? AND id = ?)').join(' OR ')})`,
      args: bloco.flat()
    });
    for (const linha of r?.linhas || []) {
      try {
        const c = JSON.parse(linha.conteudo || 'null');
        if (c) achados.set(`${linha.tipo}|${linha.id}`, c);
      } catch { /* linha estragada: conta como ausente */ }
    }
  }
  return achados;
}

/**
 * Reetiqueta os lançamentos de id antigo deste aparelho.
 *
 * Por que isto existe: os ids eram sequenciais por lista, então o
 * celular e o PC criaram, cada um, o seu `d1`, `d2`… para gastos
 * DIFERENTES. Juntar sem tratar isso faria um apagar o outro em
 * silêncio. Na primeira sincronia de um aparelho que chega depois, os
 * ids antigos daqui viram ids únicos — eles são lançamentos novos do
 * ponto de vista do banco, que é exatamente o que são.
 *
 * As marcas de exclusão de id antigo são descartadas junto: elas
 * apontam para um id que agora pertence ao outro aparelho, e subir
 * isso apagaria um lançamento alheio.
 */
export function reetiquetarLegados(dados) {
  let trocados = 0;

  for (const tipo of LISTAS) {
    for (const item of dados[tipo] || []) {
      if (!ID_LEGADO.test(item.id || '')) continue;
      item.id = novoId(PREFIXO[tipo], dados[tipo]);
      item.atualizadoEm = item.atualizadoEm || agora();
      trocados++;
    }
  }

  const antes = (dados.removidos || []).length;
  dados.removidos = (dados.removidos || []).filter((r) => !ID_LEGADO.test(r.id || ''));

  return { dados, trocados, marcasDescartadas: antes - dados.removidos.length };
}

/**
 * Uma rodada completa. Devolve os dados já juntos, um resumo do que
 * mudou e a nova marca de última visita — que o chamador só guarda se
 * tudo deu certo.
 */
export async function sincronizar({ cliente, dados, desde = '' }) {
  await garantirTabela(cliente);

  // Aparelho que acabou de entrar (ou de sair e voltar) está vazio, mas
  // a marca da última visita pode ter sobrado no localStorage. Com ela,
  // só viria o que mudou depois, e a config com o saldo ficava para trás.
  if (!dados.sincroniaIniciada || !dados.config?.atualizadoEm) desde = '';

  const { remoto, maisNovo } = await baixar(cliente, desde);

  // Aparelho que chega depois, com dados próprios de id antigo: os
  // ids são reetiquetados ANTES de juntar, senão colidiriam com os do
  // aparelho que semeou o banco.
  //
  // A marca de "já entrei nesta sincronia" mora nos DADOS, não na
  // configuração do aparelho: assim, se alguém apagar a configuração e
  // reconectar, o app não reetiqueta de novo o que já está no banco —
  // o que duplicaria tudo.
  //
  // Mas só quando os ids antigos dos dois lados forem de mundos
  // diferentes. Dois aparelhos nascidos do mesmo arquivo compartilham
  // os ids, e reetiquetar ali duplicaria a vida inteira de uma vez.
  const bancoJaTemCoisa = LISTAS.some((t) => remoto[t].length > 0);
  let reetiquetagem = { trocados: 0 };
  if (!dados.sincroniaIniciada && bancoJaTemCoisa) {
    const laFora = await legadosDoBanco(cliente, dados);
    if (!mesmoMundoDeIds(dados, laFora)) reetiquetagem = reetiquetarLegados(dados);
  }

  const { dados: juntos, resumo } = juntar(dados, remoto);

  const comandos = comandosDeSubida(juntos, desde);
  // Em blocos, para não montar um pedido gigante na primeira subida,
  // quando os 671 lançamentos vão de uma vez.
  for (let i = 0; i < comandos.length; i += 50) {
    await cliente.executar(comandos.slice(i, i + 50));
  }

  juntos.sincroniaIniciada = true;

  // Depois de subir, a varredura: se o banco tiver algo que não está
  // aqui, ele vem agora, independentemente de carimbo.
  let resgatados = 0;
  const sobras = await conferirSobras(cliente, juntos);
  if (sobras) {
    for (let i = 0; i < sobras.subir.length; i += 50) {
      await cliente.executar(sobras.subir.slice(i, i + 50));
    }
    const r2 = juntar(juntos, sobras.remoto);
    Object.assign(juntos, r2.dados);
    juntos.sincroniaIniciada = true;
    resgatados = sobras.achados;
  }

  // A marca precisa passar também pelo que ACABAMOS de subir. Sem
  // isso, um aparelho que semeia um banco vazio continuaria achando
  // que nunca sincronizou — e na visita seguinte se trataria como
  // recém-chegado, reetiquetando os próprios lançamentos.
  let marca = maisNovo > desde ? maisNovo : desde;
  for (const c of comandos) {
    const em = c.args[3];
    if (em && em > marca) marca = em;
  }

  return {
    dados: juntos,
    resumo: {
      ...resumo, enviados: comandos.length + (sobras?.subir.length || 0),
      reetiquetados: reetiquetagem.trocados, resgatados
    },
    marca
  };
}

// ---------------------------------------------------------
// Configuração, que é de CADA APARELHO
//
// Endereço, token e marca de última visita ficam fora do arquivo de
// dados de propósito: se fossem junto, viajariam para os outros
// aparelhos e o token acabaria dentro do backup. Aqui eles moram no
// armazenamento local, e por isso o mesmo APK serve para quem
// sincroniza e para quem não quer nada disso.
// ---------------------------------------------------------

const CHAVE_CONFIG = 'controle-financeiro:sincronia';

/**
 * Com a conta ligada, a marca de "última visita" é outra: ela fala do
 * banco da conta, não do Turso. Misturar as duas faria a primeira
 * sincronia da conta achar que já tinha baixado tudo.
 */
function chaveDaConfig() {
  const u = contaLogada();
  return u ? `${CHAVE_CONFIG}:conta:${u.id}` : CHAVE_CONFIG;
}

export function lerConfiguracao() {
  try {
    const bruto = localStorage.getItem(chaveDaConfig());
    const c = bruto ? JSON.parse(bruto) : {};
    return { url: c.url || '', token: c.token || '', marca: c.marca || '', em: c.em || '' };
  } catch {
    return { url: '', token: '', marca: '', em: '' };
  }
}

export function gravarConfiguracao(config) {
  const atual = lerConfiguracao();
  localStorage.setItem(chaveDaConfig(), JSON.stringify({ ...atual, ...config }));
}

export function limparConfiguracao() {
  localStorage.removeItem(chaveDaConfig());
}

/** O Turso guardado neste aparelho, com ou sem conta. */
export function tursoLigado() {
  try {
    const c = JSON.parse(localStorage.getItem(CHAVE_CONFIG) || '{}');
    return Boolean(c.url && c.token);
  } catch { return false; }
}

/**
 * Ligada quando há conta logada ou endereço e token do Turso guardados
 * neste aparelho. A conta, quando existe, é quem manda.
 */
export function estaLigada() {
  return Boolean(contaLogada()) || tursoLigado();
}
