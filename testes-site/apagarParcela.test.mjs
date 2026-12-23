// Apagar parcela: achar "esta e as próximas" da mesma compra.
import { parcelaDe, proximasParcelas, irmasDaParcela, montarParcelas, nomeDaParcela, novoCodigoDaCompra, nomeSemParcela, renomearParcela, jaPaga } from '../site/js/parcelado.js';
let ok = 0, ruim = 0;
const ver = (n, a, b) => { if (JSON.stringify(a) === JSON.stringify(b)) { ok++; console.log('  ok   ' + n); } else { ruim++; console.log(`  FALHOU ${n}: esperado ${JSON.stringify(b)}, veio ${JSON.stringify(a)}`); } };
const ids = (l) => l.map((x) => x.id);

// Parcelas novas: "(n/N)" no nome, como o lançamento novo grava.
const nova = (desc, vezes, cat = 'Outros', pre = 'n', data = '2026-12-10') =>
  montarParcelas({ valor: 300, vezes, dataInicial: data }).map((p) => ({ id: `${pre}${p.n}`, data: p.data, valor: p.valor, descricao: nomeDaParcela(desc, p.n, p.de), categoria: cat, fixa: 'Não' }));
// Parcelas antigas: nome limpo e "Parcela (n/N)" na observação.
const antiga = (desc, vezes, cat = 'Outros', pre = 'a') => Array.from({ length: vezes }, (_, i) => ({ id: `${pre}${i + 1}`, data: `2027-${String(i + 1).padStart(2, '0')}-05`, valor: 50, descricao: desc, categoria: cat, observacao: `Parcela (${i + 1}/${vezes})`, fixa: '' }));

const note = nova('Notebook', 6);
ver('lê a parcela do nome', parcelaDe(note[1]) && [parcelaDe(note[1]).n, parcelaDe(note[1]).de], [2, 6]);
ver('da 2/6: as próximas são 3 a 6', ids(proximasParcelas(note, note[1])), ['n3', 'n4', 'n5', 'n6']);
ver('da 1/6: as próximas são 2 a 6', ids(proximasParcelas(note, note[0])), ['n2', 'n3', 'n4', 'n5', 'n6']);
ver('da última: não tem próximas', ids(proximasParcelas(note, note[5])), []);

const velha = antiga('Geladeira', 4);
ver('lê a parcela da observação (formato antigo)', [parcelaDe(velha[0]).n, parcelaDe(velha[0]).de], [1, 4]);
ver('antiga: da 2/4, as próximas são 3 e 4', ids(proximasParcelas(velha, velha[1])), ['a3', 'a4']);

// Não pode levar o que não é da mesma compra.
const outraMesmoNome = nova('Notebook', 10, 'Outros', 'x');           // outro total de parcelas
const outraCategoria = nova('Notebook', 6, 'Educação', 'c');          // mesma conta, outra categoria
const outroNome = nova('Notebooks', 6, 'Outros', 'o');                // nome parecido
const avulso = [{ id: 'av', data: '2027-02-10', valor: 99, descricao: 'Notebook', categoria: 'Outros' }]; // sem (n/N)
const tudo = [...note, ...outraMesmoNome, ...outraCategoria, ...outroNome, ...avulso, ...velha];
ver('no meio de outras compras, só leva as irmãs', ids(proximasParcelas(tudo, note[3])), ['n5', 'n6']);
ver('total diferente não é irmã', ids(proximasParcelas(tudo, outraMesmoNome[7])), ['x9', 'x10']);
ver('categoria diferente não é irmã', ids(proximasParcelas(tudo, outraCategoria[4])), ['c6']);
ver('lançamento sem (n/N) não é parcela', parcelaDe(avulso[0]), null);
ver('lançamento sem (n/N): nada de próximas', ids(proximasParcelas(tudo, avulso[0])), []);

// Diferenças pequenas no nome não separam a compra.
const acento = [{ id: 'k1', descricao: 'Tênis  Nike (1/3)', categoria: 'Vestuário' }, { id: 'k2', descricao: 'tenis nike (2/3)', categoria: 'vestuario' }, { id: 'k3', descricao: 'Tênis Nike (3/3)', categoria: 'Vestuário' }];
ver('acento, maiúscula e espaço sobrando não separam', ids(proximasParcelas(acento, acento[0])), ['k2', 'k3']);

// Fora de ordem na lista: devolve em ordem de parcela.
const baguncado = [note[5], note[2], note[0], note[4], note[1], note[3]];
ver('lista fora de ordem: volta em ordem', ids(proximasParcelas(baguncado, note[2])), ['n4', 'n5', 'n6']);

// Já apagou uma do meio: segue com as que sobraram.
const semA4 = note.filter((x) => x.id !== 'n4');
ver('faltando uma do meio, leva as que existem', ids(proximasParcelas(semA4, note[1])), ['n3', 'n5', 'n6']);

// Coisas estranhas não quebram.
ver('(0/3) não é parcela', parcelaDe({ descricao: 'X (0/3)' }), null);
ver('(5/3) não é parcela', parcelaDe({ descricao: 'X (5/3)' }), null);
ver('(1/1) não é parcela', parcelaDe({ descricao: 'X (1/1)' }), null);
ver('item vazio', parcelaDe(null), null);
ver('lista vazia', proximasParcelas([], note[0]), []);
ver('não devolve ela mesma', ids(proximasParcelas(note, note[2])).includes('n3'), false);

// Apagando de uma parcela futura (a 4ª de 6): as anteriores ficam de fora.
const futura = nova('Celular', 6, 'Outros', 'f');
ver('da 4/6: leva só a 5 e a 6', ids(proximasParcelas(futura, futura[3])), ['f5', 'f6']);
ver('da 4/6: a 1, a 2 e a 3 não entram', ids(proximasParcelas(futura, futura[3])).some((i) => ['f1', 'f2', 'f3'].includes(i)), false);
const sobra = futura.filter((x) => !['f4', ...ids(proximasParcelas(futura, futura[3]))].includes(x.id));
ver('depois de apagar da 4ª em diante, sobram a 1, a 2 e a 3', ids(sobra), ['f1', 'f2', 'f3']);
ver('a 1ª ainda acha as que sobraram depois dela', ids(proximasParcelas(sobra, sobra[0])), ['f2', 'f3']);
ver('a 3ª virou a última: não tem próximas', ids(proximasParcelas(sobra, sobra[2])), []);
// Mesmo com a lista começando pela futura e as anteriores já pagas.
const pagas = futura.map((x, i) => ({ ...x, status: i < 3 ? 'Pago' : 'Pendente' }));
ver('anteriores pagas não entram', ids(proximasParcelas([...pagas].reverse(), pagas[3])), ['f5', 'f6']);

// ---- O código escondido da compra ----
const cod = novoCodigoDaCompra();
const comCodigo = nova('Fone', 5, 'Outros', 'k').map((x) => ({ ...x, compra: cod }));
ver('códigos novos não se repetem', new Set(Array.from({ length: 200 }, novoCodigoDaCompra)).size, 200);
ver('com código: da 2/5, as próximas são 3 a 5', ids(proximasParcelas(comCodigo, comCodigo[1])), ['k3', 'k4', 'k5']);
const renomeada = comCodigo.map((x) => x.id === 'k4' ? { ...x, descricao: 'Fone JBL (4/5)' } : x);
ver('com código: renomear uma não separa', ids(proximasParcelas(renomeada, renomeada[1])), ['k3', 'k4', 'k5']);
const outraCat = comCodigo.map((x) => x.id === 'k3' ? { ...x, categoria: 'Lazer' } : x);
ver('com código: mudar a categoria de uma não separa', ids(proximasParcelas(outraCat, outraCat[1])), ['k3', 'k4', 'k5']);
const outroValor = comCodigo.map((x) => x.id === 'k5' ? { ...x, valor: 12.34 } : x);
ver('valor diferente nunca separa (com código)', ids(proximasParcelas(outroValor, outroValor[1])), ['k3', 'k4', 'k5']);
const semCodValor = note.map((x) => x.id === 'n6' ? { ...x, valor: 1 } : x);
ver('valor diferente nunca separa (sem código)', ids(proximasParcelas(semCodValor, semCodValor[3])), ['n5', 'n6']);
const semNumero = comCodigo.map((x) => x.id === 'k5' ? { ...x, descricao: 'Fone' } : x);
ver('com código: tirar o (5/5) do nome não separa (vai pela data)', ids(proximasParcelas(semNumero, semNumero[2])), ['k4', 'k5']);
const outraCompraMesmoNome = nova('Fone', 5, 'Outros', 'z').map((x) => ({ ...x, compra: novoCodigoDaCompra() }));
ver('duas compras iguais com códigos diferentes não se misturam', ids(proximasParcelas([...comCodigo, ...outraCompraMesmoNome], comCodigo[2])), ['k4', 'k5']);
ver('irmãs: todas menos ela, em ordem', ids(irmasDaParcela(comCodigo, comCodigo[2])), ['k1', 'k2', 'k4', 'k5']);
ver('irmãs sem código também', ids(irmasDaParcela(velha, velha[0])), ['a2', 'a3', 'a4']);

// ---- Renomear ----
ver('nome sem o (n/N)', nomeSemParcela('Notebook  Dell (3/12)'), 'Notebook Dell');
ver('renomear mantém o número de cada uma', renomearParcela('Notebook (3/12)', 'Laptop'), 'Laptop (3/12)');
ver('renomear com o (n/N) digitado no nome novo não duplica', renomearParcela('Notebook (3/12)', 'Laptop (1/12)'), 'Laptop (3/12)');
ver('renomear parcela antiga (número na observação)', renomearParcela('Geladeira', 'Geladeira Brastemp'), 'Geladeira Brastemp');
ver('nome vazio vira Parcela', renomearParcela('X (2/3)', '  '), 'Parcela (2/3)');
ver('(1/6) continua (1/6): o total não muda ao renomear', renomearParcela('Celular (1/6)', 'iPhone'), 'iPhone (1/6)');

// ---- Pagas ----
ver('pago conta como paga', jaPaga({ status: 'Pago' }), true);
ver('recebido conta como paga', jaPaga({ status: 'Recebido' }), true);
ver('pendente não', jaPaga({ status: 'Pendente' }), false);
ver('aguardando não', jaPaga({ status: 'Aguardando' }), false);
const adiantadas = nova('Sofá', 6, 'Moradia', 's').map((x, i) => ({ ...x, status: [0, 1, 4].includes(i) ? 'Pago' : 'Pendente' }));
const prox = proximasParcelas(adiantadas, adiantadas[1]);
ver('da 2/6 com a 5ª adiantada: as próximas pendentes são 3, 4 e 6', ids(prox.filter((x) => !jaPaga(x))), ['s3', 's4', 's6']);
ver('e a paga que fica é a 5ª', ids(prox.filter(jaPaga)), ['s5']);

console.log(`\n${ok} passaram, ${ruim} falharam`);
if (ruim) process.exit(1);
