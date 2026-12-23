// Dois aparelhos mexendo no mesmo fixo e sincronizando; e fixo que muda de mês.
import * as M from '../site/js/dominio.js';
import { juntar } from '../site/js/juntar.js';
let passou = 0, falhou = 0;
const teste = (n, fn) => { try { fn(); passou++; } catch (e) { falhou++; console.log('  FALHOU ' + n + '\n         ' + e.message); } };
const ym = (i) => { const n = 2026 * 12 + 11 + i; return `${Math.floor(n / 12)}-${String(n % 12 + 1).padStart(2, '0')}`; };
const abre = (d, ate) => { for (let i = 0; i <= ate; i++) { const [a, m] = ym(i).split('-').map(Number); M.copiarFixasDespesas(d, a, m); } };
const base = () => ({ receitas: [], devedores: [], investimento: [], removidos: [], config: {}, despesas: [{ id: 'd-a', data: '2026-12-05', valor: 100, descricao: 'Aluguel', fixa: 'Sim', status: 'Pago', categoria: 'Moradia', formaPgto: 'Pix' }] });
const tira = (d, ids) => { for (const id of ids) { d.despesas = d.despesas.filter((x) => x.id !== id); M.registrarRemocao(d, 'despesas', id); } };
const no = (d, i) => d.despesas.filter((x) => x.data.startsWith(ym(i)));
const ver = (d) => d.despesas.map((x) => x.data.slice(2, 7) + '=' + x.valor).sort().join(' ');
const igual = (a, b) => { if (a !== b) throw new Error(`esperado: ${b}\n         obtido:   ${a}`); };
const une = (a, b) => { const j = juntar(structuredClone(a), structuredClone(b)); return j.dados || j; };
const rnd = (s) => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
teste('1200 sequências: celular e computador alternando, com sincronia, nunca repetem', () => {
  for (let k = 0; k < 1200; k++) {
    const r = rnd(k + 7), int = (n) => Math.floor(r() * n);
    let ap = [base(), null]; ap[1] = structuredClone(ap[0]); const h = [];
    for (let p = 0; p < 8; p++) {
      const q = int(2), d = ap[q], vivos = d.despesas.filter((x) => x.data <= ym(5) + '-31');
      abre(ap[0], int(5)); abre(ap[1], int(5));        // cada um abre meses por conta própria
      const x = vivos[int(vivos.length)], op = int(5);
      if (x && d.despesas.includes(x)) {
        h.push(['apagaSo', 'apagaProx', 'liga', 'editSo', 'editProx'][op] + ' ' + x.data.slice(0, 7) + ' ap' + q);
        if (op < 2) tira(d, M.apagarDaSerie(d, 'despesas', x, op && M.segueFixo('despesas', x) ? 'proximos' : 'so').remover);
        else if (op === 2) tira(d, M.salvarNaSerie(d, 'despesas', x, { fixa: M.segueFixo('despesas', x) ? 'Não' : 'Sim' }, { ate: ym(3) }).remover);
        else tira(d, M.salvarNaSerie(d, 'despesas', x, { valor: 1 + int(90), fixa: M.segueFixo('despesas', x) ? 'Sim' : 'Não' }, { modo: M.segueFixo('despesas', x) ? (op === 3 ? 'so' : 'proximos') : '' }).remover);
      }
      const j = une(ap[q], ap[1 - q]); M.limparCopiasRepetidas(j);
      ap = [j, structuredClone(j)]; abre(ap[0], 5); abre(ap[1], 5);
      for (const z of ap) for (let i = 0; i <= 5; i++) if (no(z, i).length > 1) throw new Error(`sequência ${k}: ${ym(i)} com ${no(z, i).length}. ${h.join(' > ')}`);
    }
  }
});
teste('só este vai para outro mês: o velho não volta, o novo fica com os dois', () => { const d = base(); abre(d, 2); M.salvarNaSerie(d, 'despesas', no(d, 1)[0], { data: '2027-02-01', valor: 70 }, { modo: 'so' }); abre(d, 4); igual(ver(d), '26-12=100 27-02=100 27-02=70 27-03=100 27-04=100'); });
teste('só este vai para um mês ainda não aberto: o fixo dele vem mesmo assim', () => { const d = base(); abre(d, 1); M.salvarNaSerie(d, 'despesas', no(d, 1)[0], { data: '2027-04-01', valor: 70 }, { modo: 'so' }); abre(d, 4); igual(ver(d), '26-12=100 27-02=100 27-03=100 27-04=100 27-04=70'); });
teste('este e os próximos um mês pra frente', () => { const d = base(); abre(d, 3); M.salvarNaSerie(d, 'despesas', no(d, 1)[0], { data: '2027-02-10', valor: 50 }, { modo: 'proximos' }); abre(d, 5); igual(ver(d), '26-12=100 27-02=50 27-03=50 27-04=50 27-05=50'); });
teste('este e os próximos um mês pra trás', () => { const d = base(); abre(d, 3); M.salvarNaSerie(d, 'despesas', no(d, 2)[0], { data: '2027-01-20', valor: 50 }, { modo: 'proximos' }); abre(d, 4); igual(ver(d), '26-12=100 27-01=100 27-01=50 27-02=50 27-03=50 27-04=50'); });
teste('desligou e mudou de mês junto: o velho não volta', () => { const d = base(); abre(d, 3); const x = no(d, 1)[0]; tira(d, M.salvarNaSerie(d, 'despesas', x, { data: '2027-02-10', fixa: 'Não' }).remover); abre(d, 4); igual(ver(d), '26-12=100 27-02=100'); });
teste('o que foi para outro mês pode ser apagado sem levar o fixo', () => { const d = base(); abre(d, 2); const x = no(d, 1)[0]; M.salvarNaSerie(d, 'despesas', x, { data: '2027-02-01', valor: 70 }, { modo: 'so' }); tira(d, M.apagarDaSerie(d, 'despesas', x, 'so').remover); abre(d, 3); igual(ver(d), '26-12=100 27-02=100 27-03=100'); });
teste('dia 31: fevereiro encurta e março volta', () => { const d = base(); d.despesas[0].data = '2026-12-31'; abre(d, 3); igual(d.despesas.map((x) => x.data.slice(5)).join(' '), '12-31 01-31 02-28 03-31'); });
teste('dia 31: editar os próximos em fevereiro não estraga março', () => { const d = base(); d.despesas[0].data = '2026-12-31'; abre(d, 3); M.salvarNaSerie(d, 'despesas', no(d, 2)[0], { valor: 9, data: '2027-02-28' }, { modo: 'proximos' }); abre(d, 4); igual(d.despesas.map((x) => x.data.slice(5) + '=' + x.valor).join(' '), '12-31=100 01-31=100 02-28=9 03-31=9 04-30=9'); });
teste('apagar um lançado à mão com o nome do fixo não faz o mês reaparecer', () => { const d = base(); d.despesas.push({ id: 'm', data: '2027-01-08', valor: 5, descricao: 'Aluguel', fixa: 'Não', status: 'Pago' }); abre(d, 1); tira(d, M.apagarDaSerie(d, 'despesas', no(d, 1)[0], 'so').remover); abre(d, 3); igual(ver(d), '26-12=100 27-02=100 27-03=100'); });
teste('comum, que nunca foi fixo, apaga e edita normal', () => { const d = base(); d.despesas[0].fixa = 'Não'; M.salvarNaSerie(d, 'despesas', d.despesas[0], { valor: 3, data: '2027-01-01' }); abre(d, 3); igual(ver(d), '27-01=3'); tira(d, M.apagarDaSerie(d, 'despesas', d.despesas[0], 'so').remover); igual(ver(d), ''); });
console.log(`\n${passou} passaram, ${falhou} falharam`); process.exit(falhou ? 1 : 0);
