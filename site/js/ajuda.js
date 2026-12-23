// A Ajuda: os primeiros passos e o FAQ, com uma busca que entende
// o jeito que a gente pergunta.
//
// Aqui não tem desenho nenhum, só o conteúdo e a busca. Quem desenha a
// tela é o `tela.js`. Separado assim para dar para escrever pergunta
// nova sem medo de quebrar a tela, e para a busca ter teste próprio.
//
// Como a busca pensa:
//  1. tira acento, maiúscula e as palavrinhas que não dizem nada
//     ("como", "eu", "o", "de"...);
//  2. troca palavras parecidas por uma só ("excluir", "deletar",
//     "remover" viram "apagar"; "cartão" puxa "crédito" e "fatura");
//  3. corta o fim das palavras ("parcelas", "parcelado", "parcelar"
//     viram "parcel"), para o plural e o verbo não atrapalharem;
//  4. aceita erro de digitação (uma ou duas letras trocadas, conforme
//     o tamanho da palavra) e começo de palavra ("parc" já acha);
//  5. dá mais peso quando a palavra está na pergunta do que quando
//     está só na resposta.

/* ------------------------------------------------------------------
   Primeiros passos (o tutorial)
   ------------------------------------------------------------------ */
export const PASSOS = [
  {
    icone: 'casa', titulo: 'O Início te diz se dá pra gastar',
    texto: 'O número grande é <b>Quanto vai sobrar</b>: o dinheiro que você tem hoje, mais o que ainda vai entrar no mês, menos o que ainda vai sair. Verde, sobra. Amarelo, está no zero. Vermelho, falta. Toque nele para ver a conta inteira.',
  },
  {
    icone: 'cartao', titulo: 'Primeiro, acerte o seu saldo',
    texto: 'Toque em <b>Saldo em conta</b> no Início e depois em <b>Acertar meu saldo</b>. Diga quanto o banco está mostrando agora. Pronto: daqui pra frente eu sigo contando sozinho, sem você precisar lançar o passado.',
  },
  {
    icone: 'sobe', titulo: 'Lance o que entra e o que sai',
    texto: 'Em <b>Receitas</b> fica o que entra (salário, pix recebido). Em <b>Despesas</b>, o que sai. O botão amarelo <b>+</b> adiciona. Marque <b>Pago</b> ou <b>Recebido</b> quando o dinheiro de fato sair ou entrar; enquanto está <b>Pendente</b>, ele ainda conta como "vai acontecer".',
  },
  {
    icone: 'check', titulo: 'Um toque no selo muda o status',
    texto: 'Na lista, tocar no selo <b>Pendente</b> vira <b>Pago</b> na hora. No cartão de crédito existe um terceiro: <b>Aguardando</b>, para compra que ainda não entrou na fatura.',
  },
  {
    icone: 'copiar', titulo: 'Conta que se repete todo mês',
    texto: 'Ao lançar, em <b>Repete?</b>, toque em <b>Todo mês</b>. No mês seguinte aparece o botão <b>Trazer de (mês)</b> e, com um toque, todas as contas fixas vêm de uma vez, como pendentes.',
  },
  {
    icone: 'gente', titulo: 'Quem te deve fica em Devedores',
    texto: 'Emprestou ou alguém te deve? Lance em <b>Devedores</b>. Se for todo mês e a pessoa não pagar, dá para fazer a dívida <b>ir somando</b> no mês seguinte.',
  },
  {
    icone: 'porco', titulo: 'Guardou dinheiro? Vai em Investir',
    texto: 'Em <b>Investir</b> você registra o que guardou, o que tirou e o que rendeu, e pode pôr uma meta. O anel mostra quanto falta.',
  },
  {
    icone: 'ajuda', titulo: 'Ficou com dúvida? Pesquisa aqui',
    texto: 'Esta tela tem respostas para quase tudo. Escreva do seu jeito, até com erro de digitação, que eu acho.',
  },
];

/* ------------------------------------------------------------------
   O FAQ
   `p` é a pergunta, `r` a resposta (HTML simples), `t` palavras extras
   que a pessoa pode usar para procurar e que não estão no texto.
   ------------------------------------------------------------------ */
export const GRUPOS = [
  {
    chave: 'basico', nome: 'O básico', icone: 'casa',
    itens: [
      { p: 'O que é o "Quanto vai sobrar"?',
        r: 'É a conta mais importante do app: <b>o que você tem hoje na conta + o que ainda vai entrar no mês − o que ainda vai sair</b>. Serve para responder uma pergunta só: dá para gastar? Verde é sobra, amarelo ("Não gaste mais nada!") é zero, vermelho ("Quanto estou devendo") é falta. Toque no número para ver a conta linha por linha.',
        t: 'sobra sobrar gastar posso painel numero grande verde vermelho amarelo' },
      { p: 'O que é o "Plano do mês"?',
        r: 'Fica dentro do "Quanto vai sobrar". O app separa uma <b>folga pra imprevisto</b> (10%, no mínimo R$ 10) e divide o resto entre <b>guardar</b> e <b>diversão</b>. A divisão é feita sozinha: metade pra guardar se o mês começou com coisa pra repor no cofrinho, 40% se você está indo atrás da meta, 25% se já bateu a meta ou não tem meta. Com meta e prazo, ele calcula quanto precisa por mês (no máximo 70% do que sobra). A diversão conta o que você lança em Lazer e Alimentação. O que é fixo (assinaturas, o mercado do mês) e as parcelas de compras antigas ficam de fora: contam como conta do mês. A primeira parcela de uma compra nova conta. Não conta o que os devedores te devem, e só aparece no mês de hoje.',
        t: 'plano do mes assinatura parcela sugestao guardar diversao lazer alimentacao folga meta prazo porcentagem plano sobrar' },
      { p: 'O que é o "Seus gastos"?',
        r: 'É o botão embaixo dos atalhos, no Início. Ele abre uma tela com o resumo de um período inteiro: este ano, os últimos 6 ou 12 meses, o ano passado ou as datas que você escolher. Mostra quanto entrou, quanto gastou, quanto sobrou e guardou, um gráfico mês a mês (toque num mês pra ver os números dele), pra onde foi o dinheiro por categoria (toque numa categoria pra ver os maiores gastos) e umas curiosidades. Cofrinho, empréstimos e estornos não entram nos gastos. Não quer o botão? Desligue em Ajustes, em "Mostrar Seus gastos no Início".',
        t: 'seus gastos ano anual periodo datas grafico categorias resumo historico retrospectiva' },
      { p: 'O que é o resumo do mês?',
        r: 'Quando o mês vira, o app mostra uma vez como foi o mês que passou: quanto entrou, quanto gastou, quanto sobrou, quanto guardou, onde mais gastou e se gastou mais ou menos que no mês anterior. Aparece uma vez em cada aparelho.',
        t: 'resumo mes passado virou como foi comparacao' },
      { p: 'O que é o "Saldo em conta"?',
        r: 'É o dinheiro que está na sua conta agora, de verdade: o valor que você disse que tinha, mais tudo que já entrou, menos tudo que já saiu, desde sempre (não só do mês). O que ainda está pendente não entra aqui.',
        t: 'saldo dinheiro conta banco agora atual' },
      { p: 'O saldo não bate com o do banco. O que eu faço?',
        r: 'Não precisa apagar nada. No Início, toque em <b>Saldo em conta</b> → <b>Acertar meu saldo</b> e digite quanto o banco está mostrando. Eu acerto a diferença sozinho e seus lançamentos ficam onde estão. Se quiser achar o que ficou de fora, use <b>Ajustes → Seus dados → Conferir com o banco</b>.',
        t: 'errado diferente bate reajustar acertar corrigir diferenca extrato' },
      { p: 'Qual a diferença entre Pendente, Pago e Aguardando?',
        r: '<b>Pendente</b>: ainda vai acontecer (conta no "vai sair" / "vai entrar"). <b>Pago</b> ou <b>Recebido</b>: já aconteceu e já está no saldo. <b>Aguardando</b> só existe no cartão de crédito: compra que ainda não entrou na fatura; conta na fatura prevista, não na atual.',
        t: 'status estado selo situacao recebido' },
      { p: 'Como marco uma conta como paga?',
        r: 'Toque no selo colorido ao lado do valor, na lista. <b>Pendente</b> vira <b>Pago</b> na hora (em receitas, vira <b>Recebido</b>). Tocar de novo desfaz. Também dá para abrir o lançamento e escolher em "Como está?".',
        t: 'quitar paguei pagar marcar recebi receber baixa' },
      { p: 'Por onde eu começo?',
        r: 'Três passos: 1) acerte o saldo (Início → Saldo em conta → Acertar meu saldo); 2) lance as contas fixas do mês marcando "se repete todo mês"; 3) lance o salário em Receitas. A partir daí é só ir marcando o que for pago.',
        t: 'comecar inicio primeiro novo tutorial ajuda usar' },
      { p: 'Como mudo de mês?',
        r: 'Use as setinhas <b>‹ ›</b> ao lado do nome do mês. Para voltar direto para o mês de hoje, toque no <b>nome do mês</b>.',
        t: 'mes anterior proximo voltar hoje atual navegar' },
      { p: 'O que aparece na tela inicial? Dá para mudar?',
        r: 'A tela inicial mostra o saldo, quanto vai sobrar, as receitas e despesas do mês (com o que já entrou e o que ainda falta) e a fatura do cartão. Nas receitas e despesas do mês não entram cofrinho e empréstimos (tirar ou guardar no cofrinho, emprestar, receber de volta): é dinheiro que só passa pela conta, e o cartão mostra quanto ficou de fora. O saldo e o quanto vai sobrar continuam contando tudo. É sempre igual, para os números estarem no mesmo lugar toda vez.',
        t: 'inicio home personalizar mostrar esconder cartoes' },
    ],
  },
  {
    chave: 'lancar', nome: 'Lançando', icone: 'mais',
    itens: [
      { p: 'Como lanço uma despesa ou receita?',
        r: 'Vá em <b>Despesas</b> ou <b>Receitas</b> e toque no botão amarelo (<b>+ Nova despesa</b> / <b>+ Nova receita</b>). Preencha o nome, o valor e o dia. O resto (tipo, forma de pagamento, observação) é opcional.',
        t: 'adicionar novo nova criar incluir cadastrar gasto entrada salario' },
      { p: 'Como edito um lançamento?',
        r: 'Toque no lançamento na lista. Ele abre com tudo preenchido; mude o que quiser e salve.',
        t: 'editar alterar mudar trocar corrigir modificar despesa receita lancamento valor data nome' },
      { p: 'Como apago um lançamento?',
        r: 'Abra o lançamento e use o botão de apagar no fim. Para apagar vários de uma vez, marque as caixinhas na lista e use a ação de apagar que aparece embaixo. Eu sempre peço confirmação. Se for uma <b>parcela</b>, eu pergunto se é só ela ou ela e as próximas da mesma compra.',
        t: 'apagar excluir deletar remover tirar despesa receita lancamento varios parcela parcelas proximas' },
      { p: 'Como parcelo uma compra?',
        r: 'No lançamento de sempre (o <b>+ Nova despesa</b>), em <b>Repete?</b>, toque em <b>Parcelado</b>. Diga em quantas vezes e se o valor que você digitou é o total da compra ou o de cada parcela: eu crio uma parcela em cada mês, já com "1/10", "2/10" no nome. Dividindo o total, os centavos que sobram vão pra última. Em Receitas funciona igual, para quem vai te pagar em partes.',
        t: 'parcela parcelado prestacao vezes dividir crediario' },
      { p: 'Como faço uma conta se repetir todo mês?',
        r: 'Ao lançar, em <b>Repete?</b>, toque em <b>Todo mês</b>. No mês seguinte aparece o botão <b>Trazer de (mês)</b>: um toque e todas as fixas vêm de uma vez, no mesmo dia do mês e como pendentes.',
        t: 'fixa fixo recorrente repetir todo mes mensal assinatura aluguel trazer copiar' },
      { p: 'O botão "Trazer de..." sumiu. Por quê?',
        r: 'Ele só aparece quando ainda há conta fixa do mês anterior para trazer. Se você já trouxe todas (ou não marcou nenhuma como "se repete todo mês"), ele some sozinho.',
        t: 'trazer sumiu desapareceu fixas copiar nao aparece' },
      { p: 'Para que serve a observação?',
        r: 'É um bilhete só seu, no campo "Quer anotar mais alguma coisa?". Ela aparece embaixo do lançamento, na lista.',
        t: 'observacao nota anotacao lembrete comentario obs' },
      { p: 'Como procuro um lançamento?',
        r: 'Use a caixa <b>Procurar</b> no topo de Receitas, Despesas ou Devedores. Ela procura pelo nome. Para filtrar por tipo ou forma de pagamento, use o botão de filtro.',
        t: 'buscar procurar pesquisar achar encontrar filtro filtrar' },
      { p: 'O que é "Só essa" no filtro?',
        r: 'No filtro, segurar uma opção (ou clicar com o botão direito no computador) deixa marcada só ela e desmarca as outras. É mais rápido que desmarcar uma por uma.',
        t: 'filtro so essa segurar botao direito' },
      { p: 'Dá para marcar lançamentos pelo teclado?',
        r: 'No computador, sim: <b>F1</b> ou <b>Ctrl+M</b> liga o modo. Cada lançamento ganha um número; digite o número para marcar. Com algo marcado: <b>Shift+P</b> paga, <b>Shift+E</b> estorna, <b>Shift+A</b> apaga (com confirmação). <b>Esc</b> sai.',
        t: 'teclado atalho atalhos tecla f1 ctrl shift computador pc' },
      { p: 'O que é estorno?',
        r: 'É quando o dinheiro de uma compra volta (cancelou, devolveu). Abra a despesa e toque em <b>Foi estornado</b>: ela deixa de contar. Se marcou errado, <b>Desfazer o estorno</b> volta para Pendente.',
        t: 'estorno estornar devolucao reembolso cancelar cancelado volta' },
    ],
  },
  {
    chave: 'cartao', nome: 'Cartão de crédito', icone: 'cartao',
    itens: [
      { p: 'Como funciona a fatura no app?',
        r: 'Toda despesa com forma de pagamento <b>Cartão de Crédito</b> entra na fatura. O cartão da fatura em Despesas mostra a <b>fatura atual</b> (o que já entrou), o <b>total previsto</b> (somando as que estão Aguardando) e o que já foi pago. Se você não usa cartão, dá pra esconder esse cartão em <b>Ajustes → Mostrar a fatura do cartão</b>: some do Início e de Despesas, mas nada é apagado.',
        t: 'fatura cartao credito nubank conta esconder tirar sumir' },
      { p: 'Como pago a fatura?',
        r: 'Em Despesas, toque em <b>Pagar</b> no cartão da fatura. Aparecem as compras do cartão ainda em aberto, todas marcadas; desmarque o que não entrou nesta fatura e confirme. As marcadas viram Pagas de uma vez.',
        t: 'pagar fatura quitar cartao credito' },
      { p: 'Como digo o dia que a fatura fecha?',
        r: 'Em <b>Ajustes → Cartão de crédito</b>, escolha o dia do fechamento. Com isso eu sei em qual fatura cada compra cai.',
        t: 'fechamento fecha dia vencimento corte fatura' },
      { p: 'O que é "Aguardando" no cartão?',
        r: 'É a compra que você já fez, mas que ainda não apareceu na fatura (por exemplo, depois do fechamento). Ela conta no total previsto e não na fatura atual. Tocar no selo gira: Pendente → Pago → Aguardando → Pendente.',
        t: 'aguardando proxima fatura fechou status' },
      { p: 'O valor da fatura não bate com o do banco.',
        r: 'Confira três coisas: compras marcadas como Aguardando que já entraram (ou o contrário), tarifas e IOF (compras internacionais cobram IOF à parte: lance como uma despesa no cartão) e estornos que o banco já devolveu.',
        t: 'fatura errada diferente iof tarifa juros nao bate' },
    ],
  },
  {
    chave: 'devedores', nome: 'Devedores', icone: 'gente',
    itens: [
      { p: 'Para que serve a tela de Devedores?',
        r: 'Para anotar quem te deve: dinheiro emprestado, conta dividida, alguém que paga todo mês. Quando a pessoa pagar, marque como pago e o valor entra no seu saldo.',
        t: 'devedor deve emprestei emprestimo divida cobrar' },
      { p: 'A pessoa não pagou e o mês virou. A dívida some?',
        r: 'Não. Se o devedor é recorrente e está marcado para <b>ir somando quando não paga</b>, ao trazer os recorrentes para o mês novo eu junto o atrasado com o valor normal do mês. Ex.: deve R$ 100 todo mês e não pagou → no mês seguinte vem R$ 200. O antigo fica marcado como <b>Somado</b>, para não contar duas vezes.',
        t: 'acumular somar juntar atrasado nao pagou virou mes divida' },
      { p: 'O que são "valor de todo mês" e "devendo desde"?',
        r: 'São lembretes para a dívida que vai somando. <b>Valor de todo mês</b> é quanto a pessoa costuma te dever normalmente; é ele que eu somo a cada mês. <b>Devendo desde</b> é a data em que começou o atraso, para você saber há quanto tempo.',
        t: 'mensal valor normal desde quando data atraso' },
      { p: 'A pessoa pagou só o atrasado. E agora?',
        r: 'Marque como pago. No mês seguinte, ao trazer os recorrentes, a dívida volta ao valor normal de todo mês, sem somar nada.',
        t: 'pagou atrasado quitou voltou normal' },
      { p: 'Apaguei o devedor somado sem querer. Perdi o atrasado?',
        r: 'Não: quando o lançamento novo é apagado, o antigo deixa de estar "Somado" e volta a aparecer como devendo.',
        t: 'apagar excluir somado desfazer voltar' },
      { p: 'Posso tirar os devedores do "Quanto vai sobrar"?',
        r: 'Pode. Toque no "Quanto vai sobrar" no Início e desligue <b>Contar o que me devem</b>. Aí a conta fica como se ninguém fosse te pagar, que é o jeito mais seguro de planejar. O número no Início ganha a marquinha "sem devedores".',
        t: 'sem devedores ignorar tirar contar sobra seguro' },
    ],
  },
  {
    chave: 'investir', nome: 'Investir', icone: 'porco',
    itens: [
      { p: 'Como registro o que guardei?',
        r: 'Em <b>Investir</b>, toque em <b>Guardar</b> (aporte), <b>Retirar</b> (retirada) ou <b>Rendeu</b> (rendimento). O total soma desde sempre, não só no mês.',
        t: 'investimento aporte guardar poupanca cofre caixinha reserva' },
      { p: 'Como coloco uma meta?',
        r: 'Em Investir, toque no anel (ou em <b>Escolher uma meta</b>). Diga quanto quer juntar e o anel vai enchendo conforme você guarda.',
        t: 'meta objetivo alvo anel juntar' },
      { p: 'Guardar dinheiro tira do meu saldo?',
        r: 'Se o dinheiro saiu da conta corrente para uma caixinha ou cofre, lance também como uma despesa (tipo <b>Investimentos</b>) para o saldo bater com o banco. Quando tirar de volta, lance como receita.',
        t: 'saldo cofre caixinha transferir mover tirar' },
    ],
  },
  {
    chave: 'dados', nome: 'Seus dados e sincronia', icone: 'atualizar',
    itens: [
      { p: 'Onde ficam os meus dados?',
        r: 'Com conta, eles moram <b>na sua conta</b>, e as outras pessoas que usam o app não veem. Quem cuida do app tem acesso técnico ao banco de dados, mas não olha nem compartilha. O aparelho guarda só uma cópia para abrir rápido e funcionar sem internet, e ela é apagada quando você sai da conta.',
        t: 'dados seguranca privacidade onde ficam guardados nuvem conta local' },
      { p: 'Como sincronizo o celular e o computador?',
        r: 'Entre na mesma conta nos dois. O que você lançar em um aparece no outro. Se quiser ver na hora, puxe a tela para baixo (no computador, F5): o app recarrega inteiro.',
        t: 'sincronizar sincronia celular computador dois aparelhos conta login banco nuvem' },
      { p: 'Como saio da conta?',
        r: 'No computador, no botão <b>Sair</b> no pé do menu. No celular, em <b>Ajustes → Sair da conta</b>. Antes de sair eu guardo na conta o que faltava, e depois limpo o aparelho.',
        t: 'sair logout deslogar desconectar trocar conta' },
      { p: 'Como faço backup?',
        r: 'Em <b>Ajustes → Seus dados → Backup</b>, toque para guardar um arquivo com tudo. Para trazer de volta, use a mesma tela e escolha o arquivo.',
        t: 'backup copia seguranca salvar exportar restaurar importar' },
      { p: 'Para que serve "Conferir com o banco"?',
        r: 'Exporta os lançamentos do mês para você comparar lado a lado com o extrato do banco e achar o que ficou de fora ou repetido.',
        t: 'conferir extrato exportar comparar csv planilha' },
      { p: 'Como apago tudo e começo do zero?',
        r: 'Em <b>Ajustes → Seus dados → Apagar tudo</b>. Antes eu ofereço um backup, e peço confirmação duas vezes, porque não tem volta.',
        t: 'apagar tudo zerar resetar recomecar limpar' },
      { p: 'O que acontece se eu perder o celular?',
        r: 'Nada se perde: seus dados estão na conta. É só entrar nela no aparelho novo.',
        t: 'perdi roubado quebrou celular novo trocar aparelho' },
    ],
  },
  {
    chave: 'aparencia', nome: 'Aparência', icone: 'sol',
    itens: [
      { p: 'Como deixo o app escuro?',
        r: 'Em <b>Ajustes</b>, no Tema, escolha <b>Escuro</b>. No <b>Automático</b>, o app fica escuro sozinho quando o aparelho está no modo escuro.',
        t: 'escuro dark noite tema claro preto' },
      { p: 'Como troco a cor do app?',
        r: 'Em <b>Ajustes</b>, toque numa das bolinhas de Cor. A cor muda no app inteiro e se ajusta sozinha no tema escuro.',
        t: 'cor cores roxo verde azul amarelo personalizar' },
      { p: 'Como troco o fundo do app?',
        r: 'Em <b>Ajustes → Aparência → Fundo</b>. São desenhos do próprio app, como Quadriculado, Ondas e Aurora. Se quiser sem nada, escolha <b>Liso</b>.',
        t: 'fundo papel parede imagem foto wallpaper quadriculado liso' },
      { p: 'Como mudo a fonte?',
        r: 'Em <b>Ajustes → Aparência → Fonte</b>.',
        t: 'fonte letra tamanho texto' },
    ],
  },
  {
    chave: 'instalar', nome: 'Instalar e atualizar', icone: 'desce',
    itens: [
      { p: 'Como instalo o site como app?',
        r: 'No Chrome ou no Edge, abra <b>Ajustes</b> e toque em <b>Instalar como app</b> (ou no ícone de instalar na barra de endereço). No iPhone, abra no Safari, toque em <b>Compartilhar</b> e depois em <b>Adicionar à Tela de Início</b>.',
        t: 'instalar pwa app icone tela inicio atalho iphone android' },
      { p: 'O app funciona sem internet?',
        r: 'Funciona. Seus lançamentos ficam no aparelho; a sincronia só espera a internet voltar para mandar o que mudou.',
        t: 'offline sem internet rede conexao' },
      { p: 'Como atualizo o app?',
        r: 'Eu confiro sozinho toda vez que abro. Quando sai versão nova, aparece um aviso; no Android, toque para baixar e instalar. Dá para procurar na hora em <b>Ajustes → Sobre o app</b>.',
        t: 'atualizar atualizacao versao nova update baixar' },
    ],
  },
];

/* ------------------------------------------------------------------
   A busca
   ------------------------------------------------------------------ */
const VAZIAS = new Set(('a o e é de da do das dos em no na nos nas um uma uns umas que como eu meu minha ' +
  'me se pra para por com sem ao aos ou mas mais ja já tem ter ta tá to tô esta está isso esse essa ' +
  'faco faço fazer posso pode qual quais quando onde porque por que oq oque q é la lá ai aí ele ela').split(' ')
  .map((p) => p.normalize('NFD').replace(/[̀-ͯ]/g, '')));

// Cada grupo vira a primeira palavra dele.
const PARECIDAS = [
  'apagar excluir deletar remover',
  'lancar adicionar incluir cadastrar criar colocar registrar botar',
  'editar alterar mudar trocar modificar corrigir',
  'despesa gasto gastos saida boleto',
  'receita entrada salario ganho renda recebimento',
  'credito cartao fatura',
  'parcela prestacao parcelado vezes',
  'fixa fixo recorrente repetir mensal assinatura',
  'devedor devendo deve emprestei emprestimo divida',
  'sincronia sincronizar sincronizacao nuvem turso',
  'backup restaurar',
  'escuro dark noite',
  'investir investimento aporte poupanca guardar cofre caixinha',
  'buscar procurar pesquisar achar encontrar',
  'instalar pwa',
].map((g) => g.split(' '));
const TROCA = new Map();
for (const g of PARECIDAS) for (const p of g) TROCA.set(p, g[0]);
// O mesmo pela raiz, para valer em qualquer flexão: "sincroniza",
// "sincronizando" e "deletei" também caem no grupo certo.
const TROCA_RAIZ = new Map();

const limpar = (s) => String(s || '').toLowerCase()
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/<[^>]+>/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();

/** "parcelas", "parcelado" e "parcelar" viram "parcel". */
function raiz(p) {
  if (p.length <= 4) return p;
  for (const fim of ['amento', 'imento', 'acoes', 'acao', 'mente', 'ando', 'endo', 'indo', 'ados', 'adas',
    'ado', 'ada', 'ido', 'ida', 'ei', 'ou', 'iu', 'ar', 'er', 'ir', 'es', 's', 'a', 'o', 'e', 'i']) {
    if (p.endsWith(fim) && p.length - fim.length >= 4) return p.slice(0, -fim.length);
  }
  return p;
}

for (const g of PARECIDAS) for (const p of g) if (!TROCA_RAIZ.has(raiz(p))) TROCA_RAIZ.set(raiz(p), raiz(g[0]));

const termo = (p) => {
  if (TROCA.has(p)) return raiz(TROCA.get(p));
  const r = raiz(p);
  return TROCA_RAIZ.get(r) || r;
};
export const palavras = (s) => limpar(s).split(' ').filter((p) => p && !VAZIAS.has(p)).map(termo);

/** Quantas letras trocadas, até o limite (para não gastar à toa). */
function distancia(a, b, limite) {
  if (Math.abs(a.length - b.length) > limite) return limite + 1;
  let antes = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const agora = [i];
    let menor = i;
    for (let j = 1; j <= b.length; j++) {
      agora[j] = Math.min(antes[j] + 1, agora[j - 1] + 1, antes[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      menor = Math.min(menor, agora[j]);
    }
    if (menor > limite) return limite + 1;
    antes = agora;
  }
  return antes[b.length];
}

/** Quão bem uma palavra da busca casa com uma do texto: 0 a 1. */
function casa(busca, alvo) {
  if (busca === alvo) return 1;
  if (busca.length >= 3 && alvo.startsWith(busca)) return 0.85;
  if (alvo.length >= 4 && busca.startsWith(alvo)) return 0.7;
  const limite = busca.length >= 7 ? 2 : busca.length >= 4 ? 1 : 0;
  if (!limite) return 0;
  return distancia(busca, alvo, limite) <= limite ? 0.6 : 0;
}

// O índice: cada pergunta com as palavras de cada parte já preparadas.
const INDICE = GRUPOS.flatMap((g) => g.itens.map((it, i) => ({
  id: `${g.chave}-${i}`, grupo: g, item: it,
  campos: [
    [new Set(palavras(it.p)), 3],
    [new Set(palavras(it.t)), 2],
    [new Set(palavras(g.nome)), 1.5],
    [new Set(palavras(it.r)), 1],
  ],
})));

/**
 * Procura no FAQ. Devolve os itens em ordem do mais certeiro, cada um
 * com `nota`. Toda palavra da busca precisa achar algum par, senão a
 * pergunta cai bastante: quem escreve "apagar devedor" não quer ver
 * tudo sobre apagar.
 */
export function procurarAjuda(texto, maximo = 12) {
  const busca = [...new Set(palavras(texto))];
  if (!busca.length) return [];
  const achados = [];
  for (const ent of INDICE) {
    let nota = 0, cobertas = 0;
    for (const b of busca) {
      let melhor = 0;
      for (const [conjunto, peso] of ent.campos) {
        for (const a of conjunto) {
          const c = casa(b, a) * peso;
          if (c > melhor) melhor = c;
        }
      }
      if (melhor > 0) cobertas++;
      nota += melhor;
    }
    if (!cobertas) continue;
    nota *= cobertas === busca.length ? 1 : 0.35 * (cobertas / busca.length);
    achados.push({ ...ent, nota });
  }
  achados.sort((a, b) => b.nota - a.nota);
  const topo = achados[0]?.nota || 0;
  // Corta o que ficou muito atrás do primeiro: resultado fraco só confunde.
  return achados.filter((a) => a.nota >= topo * 0.4).slice(0, maximo);
}

/** As palavras do texto original que casaram com a busca, para grifar. */
export function grifar(html, texto) {
  const busca = [...new Set(palavras(texto))];
  if (!busca.length) return html;
  return html.replace(/(<[^>]+>)|([A-Za-zÀ-ÿ0-9]+)/g, (tudo, tag, palavra) => {
    if (tag) return tag;
    const p = limpar(palavra);
    if (!p || VAZIAS.has(p) || p.length < 3) return palavra;
    const t = termo(p);
    return busca.some((b) => casa(b, t) >= 0.6) ? `<mark>${palavra}</mark>` : palavra;
  });
}

export const totalDePerguntas = () => INDICE.length;
