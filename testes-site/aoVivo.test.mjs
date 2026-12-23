// Tempo real: só recado "mudou", com limite, fecha escondido, religa sozinho.
const guardado = new Map();
globalThis.localStorage = { getItem: (k) => guardado.get(k) ?? null, setItem: (k, v) => guardado.set(k, String(v)), removeItem: (k) => guardado.delete(k) };
const ouvintes = {};
globalThis.document = { visibilityState: 'visible', addEventListener: (t, f) => { (ouvintes[t] ||= []).push(f); }, removeEventListener: () => {} };
globalThis.window = { addEventListener: (t, f) => { (ouvintes['w:' + t] ||= []).push(f); }, removeEventListener: () => {} };
const disparar = (t) => (ouvintes[t] || []).forEach((f) => f());
let ok = 0, ruim = 0;
const ver = (n, a, b) => { if (JSON.stringify(a) === JSON.stringify(b)) { ok++; console.log('  ok   ' + n); } else { ruim++; console.log(`  FALHOU ${n}: esperado ${JSON.stringify(b)}, veio ${JSON.stringify(a)}`); } };
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

const conta = await import('../site/js/conta.js');
const logar = (id) => guardado.set('cf:conta', JSON.stringify({ acesso: 'tok-' + id.length + '-' + Math.random(), renovacao: 'r', expiraEm: Date.now() + 3600e3, usuario: { id, email: 'x' } }));
logar('user-123');
const { ligarAoVivo, avisarOutros, nomeDoCanal, aoVivoConectado } = await import('../site/js/aoVivo.js');

const sockets = [];
class FakeWS {
  constructor(url) { this.url = url; this.readyState = 0; this.enviados = []; sockets.push(this); setTimeout(() => { if (this.readyState === 0) { this.readyState = 1; this.onopen?.(); } }, 5); }
  send(s) { this.enviados.push(JSON.parse(s)); }
  close() { this.readyState = 3; this.fechado = true; }
  chega(m) { this.onmessage?.({ data: JSON.stringify(m) }); }
  cai() { this.readyState = 3; this.onclose?.(); }
  aceitar() { const j = this.enviados.find((m) => m.event === 'phx_join'); this.chega({ topic: j.topic, event: 'phx_reply', ref: j.ref, payload: { status: 'ok', response: {} } }); return j; }
}
let sincronias = 0, agora = 0;
const mudou = (topic) => ({ topic, event: 'broadcast', payload: { type: 'broadcast', event: 'mudou', payload: {} } });
const ctl = ligarAoVivo({ WS: FakeWS, quemSou: () => conta.contaLogada()?.id || '', ligada: () => true,
  aoMudar: () => { sincronias++; }, relogio: () => agora });
await espera(30);
const s = sockets[0];
const canal = await nomeDoCanal('user-123');
ver('conecta no realtime do supabase', /^wss:\/\/.+\/realtime\/v1\/websocket\?apikey=.+&vsn=1\.0\.0$/.test(s.url), true);
const join = s.enviados[0];
ver('entra no canal com hash, sem o id', [join.event, join.topic === `realtime:${canal}`, JSON.stringify(join).includes('user-123')], ['phx_join', true, false]);
ver('canal público e sem eco', [join.payload.config.private, join.payload.config.broadcast.self], [false, false]);
ver('não manda o token de login', 'access_token' in join.payload || JSON.stringify(join).includes(JSON.parse(guardado.get('cf:conta')).acesso), false);
ver('não avisa antes de entrar', avisarOutros(), false);
s.aceitar();
ver('conectado', aoVivoConectado(), true);
ver('avisa os outros', avisarOutros(), true);
const recado = s.enviados.at(-1);
ver('o recado não leva dado nenhum', [recado.event, recado.payload.event, recado.payload.payload], ['broadcast', 'mudou', {}]);
ver('canais de contas diferentes são diferentes', canal !== await nomeDoCanal('user-456'), true);

s.chega(mudou(join.topic)); await espera(20);
ver('recado de outro aparelho sincroniza', sincronias, 1);
agora = 1000;
for (let i = 0; i < 20; i++) s.chega(mudou(join.topic));
await espera(50);
ver('20 recados seguidos não sincronizam 20 vezes', sincronias, 1);
await espera(3100);
ver('…sincroniza uma vez depois do intervalo', sincronias, 2);
agora = 99999;
s.chega(mudou('realtime:outro'));
s.chega({ topic: join.topic, event: 'broadcast', payload: { type: 'broadcast', event: 'outra', payload: {} } });
s.chega({ topic: join.topic, event: 'broadcast' });
s.onmessage({ data: 'lixo' });
await espera(30);
ver('outro canal, outro evento ou lixo: ignora', sincronias, 2);

// esconder fecha; voltar religa
document.visibilityState = 'hidden'; disparar('visibilitychange');
ver('escondido: fecha a conexão', [s.fechado, aoVivoConectado(), avisarOutros()], [true, false, false]);
await espera(2500);
ver('escondido: não tenta religar', sockets.length, 1);
document.visibilityState = 'visible'; disparar('visibilitychange'); await espera(30);
ver('voltou: abre outra', sockets.length, 2);
sockets[1].aceitar();

// a conexão cai: religa sozinha
sockets[1].cai();
ver('caiu: desconectado', aoVivoConectado(), false);
await espera(2100);
ver('caiu: religa em 2s', sockets.length, 3);
sockets[2].chega({ topic: sockets[2].enviados[0].topic, event: 'phx_error', payload: {} });
await espera(2100);
ver('erro do canal: ainda não religou (espera maior)', sockets.length, 3);
await espera(3100);
ver('…religa depois', sockets.length, 4);
sockets[3].aceitar();

// trocar de conta muda o canal
logar('user-456'); ctl.religarAgora(); await espera(30);
const novo = sockets.at(-1).enviados[0];
ver('trocou de conta: canal novo', novo.topic, `realtime:${await nomeDoCanal('user-456')}`);
ver('…e o antigo fechou', sockets[3].fechado, true);

// saiu da conta: não conecta
guardado.delete('cf:conta'); const antes = sockets.length; ctl.religarAgora(); await espera(30);
ver('sem conta: não conecta', sockets.length, antes);
ctl.desligar();
console.log(`\n${ok} passaram, ${ruim} falharam`);
process.exit(ruim ? 1 : 0);
