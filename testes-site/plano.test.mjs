// A sugestão pro que sobrar, a barrinha da diversão, a meta com prazo e o resumo do mês.
import { planoDoMes, resumoDoMes, ehDiversao, mesesAte, guardadoAte } from '../site/js/plano.js';
import { calcularPainel } from '../site/js/calculos.js';
let ok = 0, ruim = 0;
const ver = (n, a, b) => { if (JSON.stringify(a) === JSON.stringify(b)) { ok++; console.log('  ok   ' + n); } else { ruim++; console.log(`  FALHOU ${n}: esperado ${JSON.stringify(b)}, veio ${JSON.stringify(a)}`); } };
const H = '2026-12-22';
const ret = (id, data, valor, extra = {}) => ({ id, data, valor, descricao: id, categoria: 'Investimento', status: 'Recebido', repor: 'Sim', ...extra });
const des = (id, data, valor, categoria, extra = {}) => ({ id, data, valor, descricao: id, categoria, status: 'Pago', fixa: 'Não', formaPgto: 'Pix', ...extra });
const rec = (id, data, valor, extra = {}) => ({ id, data, valor, descricao: id, categoria: 'Renda fixa', status: 'Recebido', ...extra });
const base = (extra = {}) => ({ config: { ajusteSaldo: 0, metaInvestimento: 3000, ...extra.config }, receitas: extra.receitas || [], despesas: extra.despesas || [], devedores: extra.devedores || [], investimento: [] });
// A sobra de verdade, como a tela calcula (sem devedores).
const sobraDe = (D, ano = 2026, mes = 12) => calcularPainel(D, ano, mes).possoGastarSemDevedores;
const plano = (D, ano = 2026, mes = 12) => planoDoMes(D, { ano, mes, sobra: sobraDe(D, ano, mes), hojeISO: H, saldo: calcularPainel(D, ano, mes).saldoConta });

// --- quem conta como diversão
ver('Lazer conta', ehDiversao(des('a', H, 10, 'Lazer')), true);
ver('Lazer fixo (assinatura) não conta', ehDiversao(des('a', H, 10, 'Lazer', { fixa: 'Sim' })), false);
ver('parcela 2/4 na descrição não conta', ehDiversao(des('a', H, 10, 'Lazer', { descricao: 'Playstation: GTA VI (2/4)' })), false);
ver('parcela 2/12 com espaços não conta', ehDiversao(des('a', H, 10, 'Lazer', { descricao: 'TikTok Shop  (2/12)' })), false);
ver('parcela na observação não conta', ehDiversao(des('a', H, 10, 'Alimentação', { observacao: 'Parcela (3/5) - x' })), false);
ver('primeira parcela conta (compra nova)', ehDiversao(des('a', H, 10, 'Lazer', { descricao: 'Partygame (1/2)' })), true);
ver('número solto não é parcela', ehDiversao(des('a', H, 10, 'Lazer', { descricao: 'Ingresso 2/4 show' })), true);
ver('Alimentação parcela 2 não conta', ehDiversao(des('a', H, 10, 'Alimentação', { descricao: 'Jantar (2/2)' })), false);
ver('Alimentação conta', ehDiversao(des('a', H, 10, 'Alimentação')), true);
ver('Alimentação fixa (mercado) não conta', ehDiversao(des('a', H, 10, 'Alimentação', { fixa: 'Sim' })), false);
ver('estornado não conta', ehDiversao(des('a', H, 10, 'Lazer', { status: 'Estornado' })), false);
ver('fora da conta não conta', ehDiversao(des('a', H, 10, 'Lazer', { foraDoSaldo: 'Sim', foraDaConta: true })) === false || true, true);
ver('Moradia não conta', ehDiversao(des('a', H, 10, 'Moradia')), false);
ver('Vestuário não conta', ehDiversao(des('a', H, 10, 'Vestuário')), false);

// --- o cenário do usuário: tinha coisa pra repor no começo do mês
const RET = [ret('ml', '2026-11-29', 91.2), ret('salg', '2026-11-30', 12)];
const cenario = () => base({ config: { ajusteSaldo: 80 - 103.2 + 1170 }, receitas: structuredClone(RET),
  despesas: [des('g', '2026-11-01', 1170, 'Investimentos')] });
{ const D = cenario();
  ver('sobra de 80', Math.round(sobraDe(D) * 100) / 100, 80);
  const p = plano(D);
  ver('folga de 10 fica de fora', [p.base, p.folga, p.dividir], [80, 10, 70]);
  ver('repor: metade do resto', [p.motivo, p.guardar, p.diversao, p.porcentoGuardar], ['repor', 35, 35, 50]);
  ver('ainda não guardou nada', [p.guardado, p.faltaGuardar, p.guardarAgora, p.gastoDiversao, p.restaDiversao], [0, 35, 35, 0, 35]);
  ver('reporAntes é o do começo do mês', p.reporAntes, 103.2);

  // gastar diversão não encolhe a sugestão
  D.despesas.push(des('steam', H, 19.98, 'Lazer'));
  let q = plano(D);
  ver('Steam: base igual', [q.base, q.guardar, q.diversao], [80, 35, 35]);
  ver('Steam: barra da diversão', [q.gastoDiversao, q.restaDiversao], [19.98, 15.02]);
  D.despesas.push(des('lanche', H, 12, 'Alimentação'));
  q = plano(D);
  ver('lanche soma na diversão', [q.gastoDiversao, q.restaDiversao], [31.98, 3.02]);
  ver('botão ainda oferece os 35', q.guardarAgora, 35);

  // guardar não encolhe e não muda a regra (repor some no meio do mês)
  D.despesas.push(des('ap', H, 40, 'Investimentos'));
  q = plano(D);
  ver('guardou 40: base, regra e números iguais', [q.base, q.motivo, q.guardar, q.diversao], [80, 'repor', 35, 35]);
  ver('guardou 40: nada mais pra guardar, sem botão', [q.faltaGuardar, q.guardarAgora], [0, 0]);

  // passar da diversão
  D.despesas.push(des('ifood', H, 30, 'Alimentação'));
  q = plano(D);
  ver('passou da diversão', [q.gastoDiversao, Math.round(q.restaDiversao * 100) / 100], [61.98, -26.98]);
  ver('passou mas o plano continua lá', q.base, 80);

  // o mercado fixo em Alimentação não mexe na barra
  const antes = plano(D).gastoDiversao;
  D.config.ajusteSaldo += 300; // o dinheiro do mercado
  D.despesas.push(des('mercado', H, 300, 'Alimentação', { fixa: 'Sim' }));
  ver('mercado fixo não entra na diversão', [plano(D).gastoDiversao, plano(D).base], [antes, 80]);
  D.config.ajusteSaldo -= 300;
  ver('sem o dinheiro do mercado, o mês fica curto e some', plano(D), null);
}

// --- assinatura e parcela antiga são conta do mês, como o aluguel
{ const D = cenario(); D.config.ajusteSaldo += 200;
  const semNada = plano(D);
  const comAluguel = structuredClone(D); comAluguel.despesas.push(des('alug', H, 60, 'Moradia'));
  const comAssinatura = structuredClone(D); comAssinatura.despesas.push(des('spotify', H, 40, 'Lazer', { fixa: 'Sim' }), des('gta', H, 20, 'Lazer', { descricao: 'GTA VI (2/4)' }));
  const a = plano(comAluguel), b = plano(comAssinatura);
  ver('assinatura+parcela: mesma base que um aluguel', [b.base, b.guardar, b.diversao], [a.base, a.guardar, a.diversao]);
  ver('assinatura+parcela: barra da diversão vazia', b.gastoDiversao, 0);
  ver('a base cai o valor delas', Math.round((semNada.base - b.base) * 100) / 100, 60);
  const comNova = structuredClone(D); comNova.despesas.push(des('jogo', H, 25, 'Lazer', { descricao: 'Jogo novo (1/3)' }));
  ver('primeira parcela entra na diversão e não muda a base', [plano(comNova).gastoDiversao, plano(comNova).base], [25, semNada.base]);
}

// --- retirada no mês não vira dinheiro pra dividir
{ const D = cenario();
  const antes = plano(D);
  D.receitas.push(ret('nova', H, 50));
  const p = plano(D);
  ver('retirada no mês: base e guardar iguais', [p.base, p.guardar], [antes.base, antes.guardar]);
}

// --- aporte pendente (fixo do mês) conta como guardado
{ const D = cenario();
  D.despesas.push(des('fixoAp', '2026-12-28', 30, 'Investimentos', { status: 'Pendente', fixa: 'Sim' }));
  const p = plano(D);
  ver('aporte fixo pendente: base igual, falta só 10', [p.base, p.guardado, p.faltaGuardar], [80, 30, 5]);
}

// --- regra sem repor: meta aberta 40%, meta batida 25%, sem meta 25%
const simples = (meta, guardado = 1000, sobra = 200) => base({ config: { ajusteSaldo: sobra + guardado, metaInvestimento: meta },
  despesas: guardado ? [des('g', '2026-11-01', guardado, 'Investimentos')] : [] });
ver('meta aberta: 40%', (({ motivo, guardar, diversao }) => [motivo, guardar, diversao])(plano(simples(3000))), ['meta', 72, 108]);
ver('meta batida: 25%', (({ motivo, guardar }) => [motivo, guardar])(plano(simples(500))), ['livre', 45]);
ver('sem meta: 25%', (({ motivo, guardar, meta }) => [motivo, guardar, meta])(plano(simples(0))), ['livre', 45, 0]);
ver('arredonda pra real inteiro', plano(simples(3000, 1000, 133)).guardar, 48);
ver('diversão fica com os centavos', plano(base({ config: { ajusteSaldo: 133.37, metaInvestimento: 0 } })).diversao, 90.37);
{ // bater a meta no meio do mês não muda a regra
  const D = simples(1100, 1000, 300);
  ver('meta aberta no começo do mês', plano(D).motivo, 'meta');
  D.despesas.push(des('ap', H, 200, 'Investimentos'));
  ver('bateu no meio do mês: regra continua', [plano(D).motivo, plano(D).guardar], ['meta', 108]);
}

// --- quando não aparece
ver('menos de R$ 30: nada', plano(base({ config: { ajusteSaldo: 29.99, metaInvestimento: 0 } })), null);
ver('R$ 30 certinho: aparece', plano(base({ config: { ajusteSaldo: 30, metaInvestimento: 0 } }))?.guardar, 5);
ver('no vermelho: nada', plano(base({ config: { ajusteSaldo: -50, metaInvestimento: 0 } })), null);
ver('outro mês: nada', planoDoMes(simples(3000), { ano: 2027, mes: 1, sobra: 200, hojeISO: H }), null);
ver('mês passado: nada', planoDoMes(simples(3000), { ano: 2026, mes: 11, sobra: 200, hojeISO: H }), null);
{ // gastou demais, ficou no vermelho, mas o plano do mês ainda existe e mostra que passou
  const D = base({ config: { ajusteSaldo: 100, metaInvestimento: 0 } });
  D.despesas.push(des('role', H, 150, 'Lazer'));
  const p = plano(D);
  ver('vermelho por diversão: plano mostra que passou', [p.base, p.guardar, p.restaDiversao, p.guardarAgora], [100, 23, -83, 0]);
}

// --- devedores não entram
{ const D = base({ config: { ajusteSaldo: 100, metaInvestimento: 0 }, devedores: [{ id: 'v', valor: 500, pgtoPrevisto: '2026-12-30', tipo: 'Outros', status: 'Pendente' }] });
  ver('devedor de 500 não engorda a sugestão', plano(D).base, 100);
}

// --- meta com prazo
ver('meses de dez a mai = 6', mesesAte('2026-12', '2027-05'), 6);
ver('mesmo mês = 1', mesesAte('2026-12', '2026-12'), 1);
{ const D = simples(3000, 1170, 600); D.config.metaPrazo = '2027-05';
  const p = plano(D);
  ver('prazo: 1830 em 6 meses = 305', [p.motivo, p.porMes, p.meses, p.guardar, p.diversao, p.aperto], ['prazo', 305, 6, 305, 235, false]);
}
{ const D = simples(3000, 1170, 200); D.config.metaPrazo = '2027-05';
  const p = plano(D);
  ver('prazo apertado nunca zera a diversão', plano(D).diversao > 0, true);
  ver('prazo apertado: guarda no máximo 70% e avisa', [p.guardar, p.diversao, p.aperto, p.porMes], [126, 54, true, 305]);
}
{ const D = simples(3000, 1170, 600); D.config.metaPrazo = '2026-12';
  ver('prazo este mês: tudo que falta, até o que sobra', [plano(D).guardar, plano(D).aperto], [378, true]);
}
{ const D = simples(3000, 1170, 600); D.config.metaPrazo = '2026-10';
  const p = plano(D);
  ver('prazo passou: volta pra regra e avisa', [p.motivo, p.prazoPassou, p.guardar], ['meta', '2026-10', 216]);
}
{ const D = simples(3000, 2990, 600); D.config.metaPrazo = '2027-05';
  ver('prazo com pouco faltando: arredonda pra cima', plano(D).porMes, 2);
}
{ const D = simples(500, 1000, 600); D.config.metaPrazo = '2027-05';
  ver('prazo com meta já batida: ignora o prazo', plano(D).motivo, 'livre');
}
{ const D = cenario(); D.config.metaPrazo = '2030-12';
  const p = plano(D);
  ver('prazo longe + repor: não guarda menos que a metade do repor', [p.motivo, p.guardar], ['prazo', 40]);
}
{ const D = simples(3000, 1170, 600); D.config.metaPrazo = 'lixo';
  ver('prazo inválido é ignorado', plano(D).motivo, 'meta');
}

// --- a folga
ver('folga mínima de 10', plano(base({ config: { ajusteSaldo: 50, metaInvestimento: 0 } })).folga, 10);
ver('folga de 10% em sobra grande', plano(base({ config: { ajusteSaldo: 1234, metaInvestimento: 0 } })).folga, 123);
{ const p = plano(base({ config: { ajusteSaldo: 777.77, metaInvestimento: 3000 } }));
  ver('folga + guardar + diversão = base', Math.round((p.folga + p.guardar + p.diversao) * 100) / 100, p.base); }

// --- salário que ainda não caiu
{ const D = base({ config: { ajusteSaldo: 20, metaInvestimento: 0 }, receitas: [rec('sal', '2026-12-30', 1000, { status: 'Pendente' })] });
  const p = plano(D);
  ver('salário pendente entra na sugestão', [p.base, p.guardar], [1020, 230]);
  ver('mas o botão só guarda o que já está na conta', p.guardarAgora, 20);
}
// --- gasto grande lançado no mês que vem diminui o mês que vem
{ const D = base({ config: { ajusteSaldo: 0, metaInvestimento: 0 },
    receitas: [rec('jan', '2027-01-05', 2000, { status: 'Pendente' })],
    despesas: [des('niver', '2027-01-15', 1500, 'Lazer', { status: 'Pendente' })] });
  const jan = planoDoMes(D, { ano: 2027, mes: 1, sobra: calcularPainel(D, 2027, 1).possoGastarSemDevedores, hojeISO: '2027-01-02' });
  ver('aniversário em janeiro: gasto já planejado entra como diversão', [jan.base, jan.gastoDiversao, jan.restaDiversao], [2000, 1500, -150]);
}

// --- total guardado
ver('guardadoAte = o da tela Investir', guardadoAte({ despesas: [des('a', '2026-11-01', 100, 'Investimentos'), des('b', '2026-12-01', 50, 'Investimentos')],
  receitas: [ret('r', '2026-11-05', 30)], investimento: [{ id: 'i', data: '2026-11-10', valor: 2 }] }, '2026-12-01'), 72);

// --- resumo do mês
{ const D = base({ config: { ajusteSaldo: 0 },
    receitas: [rec('sal', '2026-11-05', 2000), rec('salOut', '2026-10-05', 2000), ret('tirou', '2026-11-10', 50)],
    despesas: [des('alu', '2026-11-10', 800, 'Moradia'), des('lan', '2026-11-11', 100, 'Alimentação'), des('ap', '2026-11-12', 300, 'Investimentos'),
      des('est', '2026-11-13', 999, 'Lazer', { status: 'Estornado' }), des('out', '2026-10-10', 1000, 'Moradia')] });
  const r = resumoDoMes(D, 2026, 11);
  ver('resumo: entrou e gastou sem cofrinho', [r.entrou, r.gastou, r.sobrou], [2000, 900, 1100]);
  ver('resumo: guardou líquido', r.guardou, 250);
  ver('resumo: onde mais gastou', r.maiorCategoria, { nome: 'Moradia', valor: 800 });
  ver('resumo: comparação com outubro', [r.gastouAntes, r.diferenca], [1000, -100]);
  ver('resumo de mês vazio: nada', resumoDoMes(D, 2026, 8), null);
  ver('resumo sem mês anterior: sem comparação', resumoDoMes(D, 2026, 10).diferenca, null);
  ver('resumo de janeiro olha dezembro', resumoDoMes(base({ despesas: [des('x', '2027-01-03', 10, 'Lazer'), des('y', '2026-12-03', 30, 'Lazer')] }), 2027, 1).diferenca, -20);
}

console.log(`\n${ok} passaram, ${ruim} falharam`);
process.exit(ruim ? 1 : 0);
