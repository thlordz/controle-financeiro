// Sequências aleatórias em lançamentos fixos, comparadas com um modelo
// simples do que a pessoa espera ver. node testes/fixosAleatorio.test.mjs [quantas] [semente]
import * as M from '../site/js/dominio.js';
const N = Number(process.argv[2]) || 6000, S0 = Number(process.argv[3]) || 1;
const H = 9, HOJE = 2;                    // 2026-10 .. 2027-07; hoje é 2026-12
const ym = (i) => { const n = 2026 * 12 + 9 + i; return `${Math.floor(n / 12)}-${String(n % 12 + 1).padStart(2, '0')}`; };
const T = {
  receitas: { data: 'data', nome: 'descricao', fixo: 'fixa', copia: M.copiarFixasReceitas },
  despesas: { data: 'data', nome: 'descricao', fixo: 'fixa', copia: M.copiarFixasDespesas },
  devedores: { data: 'pgtoPrevisto', nome: 'nome', fixo: 'recorrente', copia: M.copiarRecorrentesDevedores },
};
const rnd = (s) => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
let falhas = 0, passos = 0; const usados = {};
for (let k = 0; k < N && falhas < 3; k++) {
  const r = rnd(S0 * 100003 + k), int = (n) => Math.floor(r() * n), escolhe = (l) => l[int(l.length)];
  const tipo = escolhe(Object.keys(T)), c = T[tipo], legado = r() < 0.3;
  const d = { receitas: [], despesas: [], devedores: [], investimento: [], removidos: [], config: {} };
  const dois = r() < 0.4;                 // duas séries com nomes diferentes, para uma não sujar a outra
  const series = [];
  const hist = [];
  let aberto = HOJE;
  const abre = (dd, ate) => { for (let i = HOJE; i <= ate; i++) { const [a, m] = ym(i).split('-').map(Number); c.copia(dd, a, m); } };
  const criar = (nome) => {
    const ini = int(4), v = 10 + int(90);
    const x = { id: `${tipo[0]}-${nome}`, [c.data]: `${ym(ini)}-05`, valor: v, [c.nome]: nome, [c.fixo]: 'Sim', categoria: 'Outros', formaPgto: 'Pix', status: tipo === 'receitas' ? 'Recebido' : 'Pago', ...(tipo === 'devedores' ? { tipo: 'Streaming', pagouEm: '' } : {}) };
    d[tipo].push(x); M.completarSerie(d, tipo, x, ym(HOJE));
    const s = { nome, cel: Array(H + 1).fill(null), acabou: false, ids: new Set() };
    for (let i = ini; i <= H; i++) s.cel[i] = { v, dia: '05', nome };
    series.push(s); hist.push(`criar ${nome} ${ym(ini)} ${v}`);
  };
  criar('A'); if (dois) criar('B');
  abre(d, aberto);
  if (legado) for (const x of d[tipo]) delete x.veioDe;
  const acha = (s, i) => d[tipo].filter((x) => x[c.data].startsWith(ym(i)) && x.__s !== undefined ? x.__s === s.nome : x[c.data].startsWith(ym(i)) && String(x[c.nome]).startsWith(s.nome));
  const tira = (ids) => { for (const id of ids) { d[tipo] = d[tipo].filter((x) => x.id !== id); M.registrarRemocao(d, tipo, id); } };
  const confere = (dd, ate) => {
    for (const s of series) for (let i = 0; i <= ate; i++) {
      const l = dd[tipo].filter((x) => x[c.data].startsWith(ym(i)) && String(x[c.nome]).startsWith(s.nome));
      const e = s.cel[i];
      if (l.length !== (e ? 1 : 0)) return `${s.nome} ${ym(i)}: ${l.length} lançamento(s), esperado ${e ? 1 : 0}`;
      if (e && (l[0].valor !== e.v || l[0][c.data].slice(8) !== e.dia || l[0][c.nome] !== e.nome)) return `${s.nome} ${ym(i)}: ${l[0].valor}/${l[0][c.data]}/${l[0][c.nome]}, esperado ${e.v}/${e.dia}/${e.nome}`;
    }
    if (new Set(dd[tipo].map((x) => x.id)).size !== dd[tipo].length) return 'id repetido';
    return '';
  };
  const passosAqui = 3 + int(12);
  for (let p = 0; p < passosAqui; p++) {
    const s = escolhe(series);
    const vivos = s.cel.map((e, i) => e && i <= aberto ? i : -1).filter((i) => i >= 0);
    const op = escolhe(['abrir', 'editSo', 'editProx', 'apagaSo', 'apagaSo', 'apagaProx', 'liga', 'liga', 'pagar', 'mesmo']);
    if (op === 'abrir') { aberto = Math.max(aberto, HOJE + int(H - HOJE - 1)); abre(d, aberto); hist.push(`abrir ${ym(aberto)}`); }
    else if (vivos.length) {
      const i = escolhe(vivos), l = acha(s, i), x = l[0];
      if (!x) { falhas++; console.log('  FALHOU sumiu', hist.join(' > ')); break; }
      const ultimo = s.cel.reduce((u, e, j) => e ? j : u, -1);
      const segue = M.segueFixo(tipo, x), devia = !(s.acabou && i === ultimo);
      if (segue !== devia) { falhas++; console.log(`  FALHOU semente ${k} (${tipo}${legado ? ', antigo' : ''}): ${ym(i)} mostra "todo mês" = ${segue}, esperado ${devia}\n         ${hist.join(' > ')}`); break; }
      const nv = 10 + int(90), nd = escolhe(['05', '05', '12', '20']), nn = r() < 0.3 ? s.nome + int(9) : x[c.nome];
      const novo = { valor: nv, [c.data]: `${ym(i)}-${nd}`, [c.nome]: nn, [c.fixo]: segue ? 'Sim' : 'Não' };
      if (op === 'editSo' || op === 'editProx') {
        const modo = segue ? (op === 'editSo' ? 'so' : 'proximos') : '';
        tira(M.salvarNaSerie(d, tipo, x, novo, { modo, ate: ym(aberto) }).remover);
        const ate = modo === 'proximos' ? H : i;
        for (let j = i; j <= ate; j++) if (s.cel[j]) {
          const antes = s.cel[i]; if (j > i) s.cel[j] = { v: nv, nome: nn, dia: s.diaVelho === nd ? s.cel[j].dia : nd };
          else { s.diaVelho = antes.dia; s.cel[j] = { v: nv, nome: nn, dia: nd }; }
        }
        delete s.diaVelho;
        hist.push(`${op}${segue ? '' : '(solto)'} ${ym(i)} ${nv}/${nd}/${nn}`);
      } else if (op === 'apagaSo' || op === 'apagaProx') {
        const modo = segue && op === 'apagaProx' ? 'proximos' : 'so';
        tira(M.apagarDaSerie(d, tipo, x, modo).remover);
        if (modo === 'proximos') { for (let j = i; j <= H; j++) s.cel[j] = null; s.acabou = true; } else s.cel[i] = null;
        hist.push(`${op} ${ym(i)}`);
      } else if (op === 'liga') {
        tira(M.salvarNaSerie(d, tipo, x, { [c.fixo]: segue ? 'Não' : 'Sim' }, { ate: ym(aberto) }).remover);
        if (segue) { for (let j = i + 1; j <= H; j++) s.cel[j] = null; s.acabou = true; }
        else { for (let j = i + 1; j <= H; j++) s.cel[j] = { ...s.cel[i] }; s.acabou = false; }
        hist.push(`${segue ? 'desligar' : 'religar'} ${ym(i)}`);
      } else if (op === 'pagar') { if (tipo === 'devedores') x.pagouEm = '2026-12-21'; else x.status = 'Pago'; hist.push(`pagar ${ym(i)}`); }
      else { tira(M.salvarNaSerie(d, tipo, x, { valor: x.valor, [c.data]: x[c.data], [c.nome]: x[c.nome], [c.fixo]: segue ? 'Sim' : 'Não' }, { ate: ym(aberto) }).remover); hist.push(`salvar igual ${ym(i)}`); }
      usados[op] = (usados[op] || 0) + 1;
      abre(d, aberto);                    // a tela redesenha depois de cada ação
    }
    passos++;
    const e1 = confere(d, aberto);
    const futuro = structuredClone(d); abre(futuro, H);
    const e = e1 || (confere(futuro, H) && 'no futuro: ' + confere(futuro, H));
    if (e) { falhas++; console.log(`  FALHOU semente ${k} (${tipo}${legado ? ', antigo' : ''}): ${e}\n         ${hist.join(' > ')}`); break; }
  }
}
console.log(JSON.stringify(usados));
console.log(`\n${N} sequências, ${passos} ações: ${falhas ? '0 passaram, ' + falhas + ' falharam' : '1 passaram, 0 falharam'}`);
process.exit(falhas ? 1 : 0);
