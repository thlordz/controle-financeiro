// "Saí da conta, entrei de novo e o saldo foi pra R$ -X." (7.14)
// O aparelho que saiu ficava com config { ajusteSaldo: 0 } sem carimbo,
// e ela subia com o carimbo do arquivo como se fosse a mais nova.
import { comandosDeSubida } from '../site/js/sincronia.js';
import { juntar } from '../site/js/juntar.js';

let ok = 0, falhou = 0;
const checar = (nome, cond) => { if (cond) ok++; else { falhou++; console.log('FALHOU:', nome); } };
const vazio = () => ({ receitas: [], despesas: [], devedores: [], investimento: [], removidos: [], logAcesso: [] });
const subiuConfig = (cmds) => cmds.some((c) => c.args?.[0] === 'estado' && c.args?.[1] === 'config');

// 1. Aparelho que acabou de sair: config vazia não sobe.
const saiu = { ...vazio(), config: {}, salvoEm: '2026-12-22T19:00:00.000Z' };
checar('config vazia não sobe', !subiuConfig(comandosDeSubida(saiu, '')));
checar('config só com carimbo não sobe',
  !subiuConfig(comandosDeSubida({ ...saiu, config: { atualizadoEm: '2026-12-22T19:00:00.000Z' } }, '')));

// 2. Config de verdade continua subindo (mesmo antiga, sem carimbo).
const velha = { ...vazio(), config: { ajusteSaldo: 5300.25 }, salvoEm: '2026-12-22T19:00:00.000Z' };
checar('config com ajuste sobe', subiuConfig(comandosDeSubida(velha, '')));
const comAparencia = { ...vazio(), config: { aparencia: { cor: 'rosa' }, atualizadoEm: '2026-12-22T19:00:00.000Z' } };
checar('config com aparência sobe', subiuConfig(comandosDeSubida(comAparencia, '')));

// 3. Ao entrar de novo, o aparelho vazio recebe o ajuste da conta.
const conta = { ...vazio(), despesas: [{ id: 'd1', valor: 10, atualizadoEm: '2026-12-01T00:00:00.000Z' }],
  config: { ajusteSaldo: 5300.25, aparencia: { cor: 'rosa', tema: 'escuro' }, atualizadoEm: '2026-12-20T00:00:00.000Z' } };
const { dados } = juntar({ ...saiu }, conta);
checar('ajuste volta da conta', dados.config.ajusteSaldo === 5300.25);
checar('aparência vem da conta', dados.config.aparencia?.cor === 'rosa');

// 4. A aparência mais nova de outro aparelho ganha.
const pc = { ...conta, config: { ...conta.config, aparencia: { cor: 'azul' }, atualizadoEm: '2026-12-22T10:00:00.000Z' } };
checar('aparência mais nova ganha', juntar(conta, pc).dados.config.aparencia.cor === 'azul');
checar('ajuste continua', juntar(conta, pc).dados.config.ajusteSaldo === 5300.25);

console.log(`${ok} passaram, ${falhou} falharam`);
if (falhou) process.exit(1);
