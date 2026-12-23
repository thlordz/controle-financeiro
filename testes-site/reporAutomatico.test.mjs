// Aporte comum lançado em Despesas também abate o "Pra repor".
import { praRepor, aporteRepoe } from '../site/js/dominio.js';
let ok = 0, ruim = 0;
const ver = (n, a, b) => { if (JSON.stringify(a) === JSON.stringify(b)) { ok++; console.log('  ok   ' + n); } else { ruim++; console.log(`  FALHOU ${n}: esperado ${JSON.stringify(b)}, veio ${JSON.stringify(a)}`); } };
const ret = (id, data, valor) => ({ id, data, valor, descricao: id, categoria: 'Investimento', status: 'Recebido', repor: 'Sim' });
const RET = [ret('ml', '2026-11-29', 91.2), ret('salg', '2026-12-09', 12), ret('st1', '2026-12-09', 19.98), ret('lan', '2026-12-14', 19.9), ret('st2', '2026-12-14', 49.8)];
const ap = (id, data, valor, extra = {}) => ({ id, data, valor, descricao: id, categoria: 'Investimentos', status: 'Pago', ...extra });
const D = (despesas, receitas = RET) => ({ receitas: structuredClone(receitas), despesas });
const faltas = (p) => Object.fromEntries(p.itens.map((i) => [i.id, i.falta]));

ver('sem aporte, falta tudo', praRepor(D([])).falta, 192.88);
{ const p = praRepor(D([ap('a', '2026-12-22', 80)]));
  ver('80 comuns abatem da mais antiga', [p.falta, faltas(p).ml, faltas(p).salg], [112.88, 11.2, 12]); }
ver('aporte de antes de 22/12 não conta (o dos 270)', praRepor(D([ap('a', '2026-12-18', 270)])).falta, 192.88);
ver('marcado "Não" não conta', praRepor(D([ap('a', '2026-12-22', 80, { repor: 'Não' })])).falta, 192.88);
ver('pendente não conta', praRepor(D([ap('a', '2026-12-22', 80, { status: 'Pendente' })])).falta, 192.88);
ver('outra categoria não conta', praRepor(D([ap('a', '2026-12-22', 80, { categoria: 'Mercado' })])).falta, 192.88);
ver('estornado não conta', praRepor(D([ap('a', '2026-12-22', 80, { status: 'Estornado' })])).falta, 192.88);
{ const p = praRepor(D([ap('a', '2026-12-22', 500)]));
  ver('mais que o total zera tudo e não passa de zero', [p.falta, p.abertos.length, p.jaVoltou], [0, 0, 192.88]); }
{ const p = praRepor(D([ap('a', '2026-12-22', 80)], [...RET, ret('nova', '2026-12-28', 30)]));
  ver('não cobre retirada feita depois dele', faltas(p).nova, 30); }
{ const p = praRepor(D([ap('a', '2026-12-22', 50), ap('b', '2026-12-29', 200)], [...RET, ret('nova', '2026-12-28', 30)]));
  ver('o aporte seguinte cobre a nova', [p.falta, faltas(p).nova], [0, 0]); }
{ const btn = ap('b', '2026-12-22', 49.8, { repoe: ['st2'], repoeEm: 1 });
  const p = praRepor(D([ap('a', '2026-12-22', 80), btn]));
  ver('botão e comum juntos não perdem nenhum real', [p.falta, faltas(p).st2, faltas(p).ml], [63.08, 0, 11.2]);
  ver('o do botão não é tratado como comum', aporteRepoe(btn), false); }
{ const p = praRepor(D([ap('a', '2026-12-23', 40), ap('b', '2026-12-22', 60)]));
  ver('vários comuns somam, pela data', [p.falta, faltas(p).ml, faltas(p).salg], [92.88, 0, 3.2]); }
ver('valor zero ou vazio não quebra', praRepor(D([ap('a', '2026-12-22', 0), ap('b', '2026-12-22', '')])).falta, 192.88);
console.log(`\n${ok} passaram, ${ruim} falharam`); process.exit(ruim ? 1 : 0);
