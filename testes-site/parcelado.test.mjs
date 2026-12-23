// O parcelado dentro do lançamento novo.
import { valoresDasParcelas, montarParcelas, limitarVezes, nomeDaParcela } from '../site/js/parcelado.js';
let ok = 0, ruim = 0;
const ver = (n, a, b) => { if (JSON.stringify(a) === JSON.stringify(b)) { ok++; console.log('  ok   ' + n); } else { ruim++; console.log(`  FALHOU ${n}: esperado ${JSON.stringify(b)}, veio ${JSON.stringify(a)}`); } };
const soma = (l) => Math.round(l.reduce((s, v) => s + v * 100, 0)) / 100;

ver('600 em 12x dá 50 cada', valoresDasParcelas(600, 12), Array(12).fill(50));
ver('100 em 3x: a última fica com o centavo', valoresDasParcelas(100, 3), [33.33, 33.33, 33.34]);
ver('100 em 3x soma 100', soma(valoresDasParcelas(100, 3)), 100);
ver('1899,90 em 7x soma certinho', soma(valoresDasParcelas(1899.9, 7)), 1899.9);
ver('0,05 em 2x', valoresDasParcelas(0.05, 2), [0.02, 0.03]);
ver('valor de cada parcela: todas iguais', valoresDasParcelas(85.71, 7, 'cada'), Array(7).fill(85.71));
ver('cada parcela: total é a conta de vezes', soma(valoresDasParcelas(85.71, 7, 'cada')), 599.97);
for (let i = 0; i < 300; i++) {
  const total = Math.round(Math.random() * 1e6) / 100, n = 2 + Math.floor(Math.random() * 59);
  const l = valoresDasParcelas(total, n);
  if (soma(l) !== total || l.length !== n || l.some((v) => v < 0) || Math.abs(l[n - 1] - l[0]) > n / 100 + 1e-9) { ver(`aleatório ${total} em ${n}x`, l, 'soma errada'); break; }
  if (i === 299) ver('300 divisões aleatórias somam o total', true, true);
}

ver('vezes abaixo de 2 vira 2', limitarVezes(1), 2);
ver('vezes acima de 60 vira 60', limitarVezes(99), 60);
ver('vezes quebrada arredonda', limitarVezes(3.6), 4);
ver('vezes que não é número vira 2', limitarVezes('abc'), 2);

const p = montarParcelas({ valor: 300, vezes: 3, dataInicial: '2026-12-22' });
ver('datas mês a mês, virando o ano', p.map((x) => x.data), ['2026-12-22', '2027-01-22', '2027-02-22']);
ver('número e total de cada', p.map((x) => `${x.n}/${x.de}`), ['1/3', '2/3', '3/3']);
ver('dia 31 não pula fevereiro', montarParcelas({ valor: 40, vezes: 4, dataInicial: '2027-01-31' }).map((x) => x.data), ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
ver('ano bissexto', montarParcelas({ valor: 20, vezes: 2, dataInicial: '2028-01-31' })[1].data, '2028-02-29');
ver('sem data não monta nada', montarParcelas({ valor: 20, vezes: 2, dataInicial: '' }), []);
ver('modo cada', montarParcelas({ valor: 50, vezes: 2, modo: 'cada', dataInicial: '2026-05-05' }).map((x) => x.valor), [50, 50]);

ver('nome da parcela', nomeDaParcela('Notebook', 3, 12), 'Notebook (3/12)');
ver('nome que já tinha (x/y) não duplica', nomeDaParcela('Notebook (1/10)', 2, 12), 'Notebook (2/12)');
ver('sem nome', nomeDaParcela('', 1, 2), 'Parcela (1/2)');

console.log(`\n${ok} passaram, ${ruim} falharam`);
process.exit(ruim ? 1 : 0);
