// Porto do Farol — protótipo PWA (canvas 2D, sem dependências)
// Observação: no protótipo a simulação roda no navegador (localStorage).
// Na versão real, timers e economia vão para o servidor.

import { TW, TH, MAP, ILHA, AREA_INICIAL, LOTES, MENU, B, NPC, PACOTES, MORADORES, LAZER, EVENTOS, TROPAS, VAGAS_QUARTEL } from './data.js';
import * as on from './online.js';
import * as arena from './arena.js';

const SAVE_KEY = 'portoDoFarol.v1';
const IND = [
  ['economia', 'Economia', '📈'],
  ['saude', 'Saúde', '❤️'],
  ['seguranca', 'Segurança', '🛡️'],
  ['felicidade', 'Felicidade', '😊'],
  ['ambiente', 'Ambiente', '🌲'],
];
const IND_AJUDA = {
  economia: 'Sobe com empregos ocupados e renda. Construa feiras e tavernas e mantenha todos trabalhando.',
  saude: 'Clínicas cobrem casas num raio de 6. Cai com poluição e falta de peixe. Abaixo de 40: risco de epidemia.',
  seguranca: 'Postos da guarda cobrem casas num raio de 6. Lampiões ajudam; desemprego e tavernas atrapalham. Abaixo de 35: roubos.',
  felicidade: 'Média dos outros indicadores, mais feiras, tavernas e decoração. Imposto acima de 10% derruba. Abaixo de 25: greve.',
  ambiente: 'Serrarias e cais poluem; pinheiros limpam o ar.',
};
const EMOJI = { moedas: '🪙', gemas: '💎', madeira: '🪵', peixe: '🐟', pop: '👥', relogio: '⏳', saude: '❤️', seguranca: '🛡️', felicidade: '😊' };
const ICON_ASSET = {
  moedas: 'icone_moeda', gemas: 'icone_gema', madeira: 'icone_madeira', peixe: 'icone_peixe', pop: 'icone_populacao',
  relogio: 'icone_relogio', saude: 'icone_saude', seguranca: 'icone_seguranca', felicidade: 'icone_felicidade',
};

let s;          // estado salvo
let st = {};    // estatísticas derivadas (não salvas)
const ui = { placing: null, sheet: null, sheetArg: null, rankTab: 'prosperidade', installEvt: null, confirmar: null };
const floats = [];      // textos flutuantes (+12 🪙)
let hits = [];          // áreas clicáveis desenhadas no canvas (bolhas, placas)

// ---------- utilidades ----------
const $ = q => document.querySelector(q);
// texto vindo de outros jogadores nunca entra como HTML
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fmt = n => {
  n = Math.floor(n);
  if (n >= 100000) return Math.round(n / 1000) + 'k';
  if (n >= 10000) return (n / 1000).toFixed(1).replace('.', ',') + 'k';
  return n.toLocaleString('pt-BR');
};
function fmtTempo(seg) {
  seg = Math.max(0, Math.ceil(seg));
  const d = Math.floor(seg / 86400), h = Math.floor(seg % 86400 / 3600), m = Math.floor(seg % 3600 / 60), x = seg % 60;
  if (d) return `${d}d ${h}h`;
  if (h) return m ? `${h}h ${m}min` : `${h}h`;
  if (m) return x ? `${m}min ${x}s` : `${m}min`;
  return `${x}s`;
}
const def = p => B[p.t];
const iso = (x, y) => [(x - y) * TW / 2, (x + y) * TH / 2];

// ---------- assets (imagens do Gemini, opcionais) ----------
const A = {};      // nome -> canvas processado
const AICO = {};   // recurso -> dataURL para a interface
const TAM = {};    // nome do asset -> tamanho do footprint
for (const t in B) {
  const d = B[t];
  for (const n of (d.imgs || [d.img])) if (n) TAM[n] = d.size;
}
TAM.obra = 2; for (const k in EVENTOS) TAM[EVENTOS[k].img] = 3; TAM.placa_terreno = 2; TAM.nevoa_1 = 2; TAM.nevoa_2 = 2;
// ajuste fino de cada arte: largura relativa ao terreno e quanto ela "afunda" no chão
const ESC = { pinheiro_alto: 0.8, arvore_frutas: 0.85, lampiao: 0.55, arvore: 0.8, farol: 1.15, guarda: 0.75, arvore_natal: 0.8, boneco_neve: 0.8, corvo_cerca: 0.75 };
const DESCE = { cais_pesca: 0.1, lampiao: 0.02, calcada: 0.17 };
const ASSETS = ['ponte', 'ponte_x', 'pergaminho_selado', 'tile_neve', 'tile_agua', 'tile_agua_gelo', 'tile_cais', 'tile_pedra', 'obra', 'placa_terreno', 'nevoa_1', 'nevoa_2', 'cadeado', ...Object.keys(TAM), ...Object.values(ICON_ASSET), ...MORADORES.map(m => m.img)];

function processar(im, nome) {
  const c = document.createElement('canvas');
  c.width = im.naturalWidth; c.height = im.naturalHeight;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(im, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height), p = d.data;
  let minX = c.width, minY = c.height, maxX = -1, maxY = -1;
  for (let i = 0; i < p.length; i += 4) {
    const r = p[i], g = p[i + 1], b = p[i + 2];
    // remove o fundo magenta (#FF00FF) e as bordas rosadas
    if (r > 120 && b > 120 && g < 0.55 * Math.min(r, b)) p[i + 3] = 0;
    if (p[i + 3] > 24) {
      const k = i / 4, px = k % c.width, py = (k / c.width) | 0;
      if (px < minX) minX = px; if (px > maxX) maxX = px;
      if (py < minY) minY = py; if (py > maxY) maxY = py;
    }
  }
  if (maxX < 0) return null;
  x.putImageData(d, 0, 0);
  const w = maxX - minX + 1;
  // tiles: usa só a face de cima do losango (sem a espessura do bloco), para o chão não ter emendas
  const h = nome.startsWith('tile') ? Math.min(maxY - minY + 1, Math.round(w / 2)) : maxY - minY + 1;
  const alvo = nome.startsWith('icone') ? 64 : nome.startsWith('tile') ? TW * 2 : (TAM[nome] || 2) * TW * 3;
  const esc = Math.min(1, alvo / w);
  const o = document.createElement('canvas');
  o.width = Math.max(1, Math.round(w * esc)); o.height = Math.max(1, Math.round(h * esc));
  const ox = o.getContext('2d');
  ox.imageSmoothingEnabled = true; ox.imageSmoothingQuality = 'high';
  ox.drawImage(c, minX, minY, w, h, 0, 0, o.width, o.height);
  return o;
}
function carregarAssets() {
  return Promise.all(ASSETS.map(n => new Promise(res => {
    const im = new Image();
    im.onload = () => { try { const c = processar(im, n); if (c) A[n] = c; } catch (e) { /* ignora */ } res(); };
    im.onerror = () => res();
    im.src = 'assets/' + n + '.png';
  }))).then(() => {
    for (const k in ICON_ASSET) if (A[ICON_ASSET[k]]) AICO[k] = A[ICON_ASSET[k]].toDataURL();
  });
}
const URLS = {};
const urlDe = n => (URLS[n] ||= A[n].toDataURL());
const ico = k => AICO[k] ? `<img class="ico" src="${AICO[k]}" alt="">` : (EMOJI[k] || '');

// ---------- estado ----------
function novoJogo() {
  const n = {
    v: 1, clock: 0, lastReal: Date.now(), speed: 1, nome: 'Porto do Farol',
    rec: { moedas: 600, gemas: 60, madeira: 60, peixe: 40 },
    pop: 8, imposto: 0.10,
    ind: { economia: 45, saude: 60, seguranca: 60, felicidade: 60, ambiente: 70 },
    construtores: 2, nextId: 1, predios: [], lotes: {},
    proxCrise: 120000, greveAte: 0, anuncios: { dia: '', n: 0 },
  };
  const add = (t, x, y) => n.predios.push({ id: n.nextId++, t, x, y, nivel: 1, estado: 'ok', estoque: 0 });
  add('prefeitura', 13, 13);
  add('casebre', 10, 11);
  add('serraria', 16, 10);
  [[9, 9], [12, 9], [18, 12], [10, 17], [17, 17], [14, 18]].forEach(([x, y]) => add('arvore', x, y));
  return n;
}
// indicadores iniciais = valores de equilíbrio (evita setas de queda logo no início)
function equilibrar() {
  sim(0.01);
  if (st.alvo) for (const k in st.alvo) s.ind[k] = st.alvo[k];
  s.ind.felicidade = clamp(0.25 * (s.ind.saude + s.ind.seguranca + s.ind.ambiente + s.ind.economia) + 5, 0, 100);
}
function salvar() {
  if (ui.visita || s.copiaDeVisita) return;
  try { s.lastReal = Date.now(); localStorage.setItem(SAVE_KEY, JSON.stringify(s, (k, v) => (k === '_r' ? undefined : v))); } catch (e) { /* cheio ou bloqueado */ }
}
// calcula o que a cidade produziu enquanto o jogador esteve fora (até 8 h)
function progressoOffline() {
  const fora = clamp(Date.now() - (s.lastReal || Date.now()), 0, 8 * 3600e3);
  if (fora > 2000) {
    for (let t = 0; t < fora; t += 5000) { const d = Math.min(5000, fora - t); s.clock += d; sim(d / 1000); }
    if (fora > 60000) setTimeout(() => toast(`Bem-vindo de volta! Você ficou fora ${fmtTempo(fora / 1000)}. Toque nos prédios para coletar.`, 'bom'), 600);
  }
}
// ---------- créditos do servidor (presentes e navios) ----------
// Cada presente/navio resgatado fica anotado neste aparelho até a vila salva já contê-lo.
// Assim, se a vila for trocada pela cópia da nuvem logo depois, as gemas não somem.
const CRED_KEY = 'portoDoFarol.creditos';
const DISPOSITIVO = (() => {
  try {
    let d = localStorage.getItem('portoDoFarol.dispositivo');
    if (!d) { d = Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem('portoDoFarol.dispositivo', d); }
    return d;
  } catch (e) { return 'desconhecido'; }
})();
function lerCreditos() { try { return JSON.parse(localStorage.getItem(CRED_KEY) || '[]'); } catch (e) { return []; } }
function gravarCreditos(l) { try { localStorage.setItem(CRED_KEY, JSON.stringify(l.filter(c => Date.now() - c.t < 30 * 86400e3).slice(-200))); } catch (e) { /* ignora */ } }
function aplicarCreditos(alvo = ui.minha || s) {
  if (!alvo || !alvo.rec) return false;
  if (!Array.isArray(alvo.creditos)) alvo.creditos = [];
  let mudou = false;
  for (const c of lerCreditos()) {
    if (alvo.creditos.includes(c.chave)) continue;
    alvo.rec[c.rec] = (alvo.rec[c.rec] || 0) + c.qtd;
    alvo.creditos.push(c.chave);
    mudou = true;
  }
  if (alvo.creditos.length > 300) alvo.creditos = alvo.creditos.slice(-300);
  return mudou;
}
function registrarCreditos(novos) {
  const l = lerCreditos();
  for (const n of novos) if (!l.some(x => x.chave === n.chave)) l.push({ ...n, t: Date.now() });
  gravarCreditos(l);
  return aplicarCreditos();
}

function carregar() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      s = JSON.parse(raw);
      aplicarCreditos(s);
      progressoOffline();
      return;
    }
  } catch (e) { /* save corrompido */ }
  s = novoJogo();
  equilibrar();
  setTimeout(() => toast('Bem-vindo, intendente! Toque em 🔨 Construir para erguer casas e um cais de pesca.', 'bom'), 800);
}

// ---------- mapa ----------
const ILHAS = LOTES.filter(l => l.ilha);
function terra(x, y) {
  for (const l of ILHAS) {
    if (x >= l.x0 && x <= l.x1 && y >= l.y0 && y <= l.y1) return !((x === l.x0 || x === l.x1) && (y === l.y0 || y === l.y1));
  }
  if (x < ILHA.min || y < ILHA.min || x > ILHA.max || y > ILHA.max) return false;
  if ((x === ILHA.min || x === ILHA.max) && (y === ILHA.min || y === ILHA.max)) return false;
  return true;
}
const loteDe = (x, y) => LOTES.find(l => x >= l.x0 && x <= l.x1 && y >= l.y0 && y <= l.y1);
function liberado(x, y) {
  if (!terra(x, y)) return false;
  const a = AREA_INICIAL;
  if (x >= a.x0 && x <= a.x1 && y >= a.y0 && y <= a.y1) return true;
  const l = loteDe(x, y);
  return !!(l && s.lotes[l.id] && s.lotes[l.id].estado === 'aberto');
}
function ocupacao() {
  const g = new Map();
  for (const p of s.predios) {
    const n = def(p).size;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) g.set((p.x + i) + ',' + (p.y + j), p);
  }
  return g;
}
// ocupação sem um prédio (para mover ele sem que ele "bata" nele mesmo)
function ocupacaoSem(id) {
  const g = ocupacao();
  for (const [k, p] of g) if (p.id === id) g.delete(k);
  return g;
}
const occPlacing = () => (ui.placing && ui.placing.mover ? ocupacaoSem(ui.placing.mover) : ocupacao());
function motivoInvalido(t, x, y, occ = ocupacao()) {
  const n = B[t].size;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const a = x + i, b = y + j;
    if (!terra(a, b)) return 'Fora da ilha';
    if (!liberado(a, b)) return 'Terreno bloqueado: explore-o primeiro';
    if (occ.get(a + ',' + b)) return 'Espaço ocupado';
  }
  if (B[t].agua) {
    let agua = false;
    for (let i = -1; i <= n && !agua; i++) for (let j = -1; j <= n; j++) {
      const borda = i === -1 || i === n || j === -1 || j === n;
      if (borda && !terra(x + i, y + j)) { agua = true; break; }
    }
    if (!agua) return 'Precisa encostar no mar';
  }
  return null;
}

// ---------- regras ----------
const pref = () => s.predios.find(p => p.t === 'prefeitura');
const pf = () => Math.max(1, pref().nivel);
const contar = t => s.predios.filter(p => p.t === t).length;
const maxDe = t => B[t].max ? B[t].max[pf() - 1] : 99;
const nivelMax = p => (def(p).deco ? 1 : 3);
const ocupados = () => s.predios.filter(p => p.estado === 'obra').length + Object.values(s.lotes).filter(l => l.estado === 'obra').length;
function nomeP(p, nivel = p.nivel) {
  const d = def(p);
  return Array.isArray(d.nome) ? d.nome[clamp(nivel, 1, d.nome.length) - 1] : d.nome;
}
function custoNivel(t, n) {
  const d = B[t];
  if (t === 'prefeitura') return d.niveis[n - 1].custo;
  const f = Math.pow(1.8, n - 1), c = {};
  for (const k in d.custo) c[k] = Math.round(d.custo[k] * f);
  return c;
}
const tempoNivel = (t, n) => t === 'prefeitura' ? B[t].niveis[n - 1].tempo : Math.round(B[t].tempo * Math.pow(2.2, n - 1));
const ef = n => Math.pow(1.4, Math.max(1, n) - 1);
const popDe = p => (def(p).pop ? def(p).pop[clamp(p.nivel, 1, 3) - 1] : 0);
const jobsDe = p => (def(p).jobs ? Math.round(def(p).jobs * (p.t === 'prefeitura' ? p.nivel : Math.pow(1.25, p.nivel - 1))) : 0);
function prodDe(p) {
  const d = def(p);
  if (!d.prod) return null;
  const k = Object.keys(d.prod)[0];
  return { k, v: d.prod[k] * ef(p.nivel) };
}
function capDe(p) {
  if (p.t === 'prefeitura') return Math.max(150, (st.impMin || 0) * 30);
  const pr = prodDe(p);
  return pr ? Math.round(pr.v * 30) : 0;
}
const pode = c => Object.entries(c).every(([k, v]) => (s.rec[k] || 0) >= v);
const pagar = c => { for (const k in c) s.rec[k] -= c[k]; };
const custoTxt = c => Object.entries(c).map(([k, v]) => `<span class="${(s.rec[k] || 0) >= v ? '' : 'falta'}">${ico(k)} ${fmt(v)}</span>`).join(' ') || 'grátis';
function custoAcelerar(restSeg) {
  const min = restSeg / 60;
  if (min <= 5) return 0; // últimos 5 minutos são grátis
  return Math.ceil(0.9 * Math.pow(min, 0.75)) + 1;
}
function loteCusto(lote) {
  if (lote && lote.ilha) return { custo: lote.custo, tempo: lote.tempo, k: 0 };
  const k = Object.keys(s.lotes).filter(id => !(LOTES.find(l => l.id === id) || {}).ilha).length;
  return { custo: { moedas: Math.round(1000 * Math.pow(1.8, k)), madeira: Math.round(80 * Math.pow(1.8, k)) }, tempo: 60 * Math.pow(4, k), k };
}

// ---------- ações ----------
function iniciarConstrucao(t, x, y) {
  const c = custoNivel(t, 1);
  const motivo = motivoInvalido(t, x, y);
  if (motivo) return toast(motivo, 'erro'), false;
  if (contar(t) >= maxDe(t)) return toast('Limite atingido. Melhore a Prefeitura.', 'erro'), false;
  if (ocupados() >= s.construtores) return toast('Todos os construtores estão ocupados.', 'erro'), false;
  if (!pode(c)) return toast('Recursos insuficientes.', 'erro'), false;
  pagar(c);
  const tempo = tempoNivel(t, 1) * 1000;
  s.predios.push({ id: s.nextId++, t, x, y, nivel: 0, alvo: 1, estado: 'obra', inicio: s.clock, fim: s.clock + tempo, estoque: 0 });
  salvar();
  return true;
}
function bloqueioMelhoria(p) {
  const n = p.nivel + 1;
  if (p.estado === 'obra') return 'Em obra';
  if (n > nivelMax(p)) return 'Nível máximo do protótipo';
  if (p.t !== 'prefeitura' && n > pf() + 1) return `Exige Prefeitura nível ${n - 1}`;
  if (ocupados() >= s.construtores) return 'Construtores ocupados';
  if (!pode(custoNivel(p.t, n))) return 'Recursos insuficientes';
  return null;
}
function melhorar(p) {
  const motivo = bloqueioMelhoria(p);
  if (motivo) return toast(motivo, 'erro');
  const n = p.nivel + 1;
  pagar(custoNivel(p.t, n));
  Object.assign(p, { estado: 'obra', alvo: n, inicio: s.clock, fim: s.clock + tempoNivel(p.t, n) * 1000 });
  salvar();
}
// ---------- gemas ----------
// Online, o saldo vive no servidor: o jogo só mostra o valor que o servidor devolve.
// Offline (ou com o banco antigo), continua como antes, guardado no aparelho.
async function atualizarGemas() {
  if (!on.logado() || ui.visita) return;
  try {
    const casa = s;
    for (let n = Math.max(2, (casa.pfPremiado || 1) + 1); n <= pf(); n++) { await on.gemasPrefeitura(n); casa.pfPremiado = n; }
    casa.rec.gemas = await on.minhasGemas();
    ui.gemasNuvem = true;
    salvar();
    atualizarHUD();
  } catch (e) {
    console.warn('Saldo de gemas no servidor indisponível', e);
    ui.gemasNuvem = false;
  }
}
async function gastarGemas(g, motivo) {
  const casa = ui.minha || s;
  if (casa.rec.gemas < g) { toast('Gemas insuficientes.', 'erro'); return false; }
  if (!ui.gemasNuvem || !on.logado()) { casa.rec.gemas -= g; return true; }
  if (ui.gastando) return false;
  ui.gastando = true;
  try {
    casa.rec.gemas = await on.gastarGemas(g, motivo);
    return true;
  } catch (e) {
    toast(/insuficientes/.test(e.message || '') ? 'Gemas insuficientes.' : 'Sem conexão com o servidor. Tente de novo.', 'erro');
    atualizarGemas();
    return false;
  } finally { ui.gastando = false; }
}
async function acelerar(obj) {
  const g = custoAcelerar((obj.fim - s.clock) / 1000);
  if (g > 0 && !(await gastarGemas(g, 'acelerar obra'))) return;
  obj.fim = s.clock;
  checarObras();
  salvar();
}
function concluir(p) {
  const antes = p.nivel;
  p.estado = 'ok'; p.nivel = p.alvo; delete p.alvo; delete p.inicio; delete p.fim;
  if (p.t === 'prefeitura') {
    if (ui.gemasNuvem && on.logado()) {
      const casa = s, nivel = p.nivel;
      on.gemasPrefeitura(nivel).then(g => { casa.rec.gemas = g; casa.pfPremiado = Math.max(casa.pfPremiado || 1, nivel); }).catch(() => {});
    } else s.rec.gemas += 20;
    toast(`🏛️ Prefeitura nível ${p.nivel}! +20 💎 e novos prédios liberados.`, 'bom');
  } else {
    toast(antes ? `${nomeP(p)} melhorado para o nível ${p.nivel}!` : `${nomeP(p)} pronto!`, 'bom');
  }
  addFloat(p, '✔');
}
function checarObras() {
  for (const p of s.predios) if (p.estado === 'obra' && p.fim <= s.clock) concluir(p);
  for (const id in s.lotes) {
    const l = s.lotes[id];
    if (l.estado === 'obra' && l.fim <= s.clock) {
      l.estado = 'aberto';
      const lote = LOTES.find(x => x.id === id);
      toast(`🗺️ ${lote.nome} foi explorado! Novo terreno disponível.`, 'bom');
      const occ = ocupacao();
      for (let i = 0; i < 4; i++) {
        const x = lote.x0 + Math.floor(Math.random() * (lote.x1 - lote.x0 + 1));
        const y = lote.y0 + Math.floor(Math.random() * (lote.y1 - lote.y0 + 1));
        if (terra(x, y) && !occ.get(x + ',' + y)) { s.predios.push({ id: s.nextId++, t: 'arvore', x, y, nivel: 1, estado: 'ok', estoque: 0 }); occ.set(x + ',' + y, 1); }
      }
    }
  }
}
// o que falta para poder explorar este lote (null = pode)
function exigenciaLote(lote) {
  if (lote.ilha) {
    const r = lote.req || {};
    if (r.pf && pf() < r.pf) return `Exige Prefeitura nível ${r.pf}`;
    if (r.pop && s.pop < r.pop) return `Exige ${r.pop} moradores (você tem ${Math.floor(s.pop)})`;
    return null;
  }
  const { k } = loteCusto(lote);
  return k >= pf() ? `Exige Prefeitura nível ${k + 1}` : null;
}
function explorar(lote) {
  const { custo, tempo } = loteCusto(lote);
  const falta = exigenciaLote(lote);
  if (falta) return toast(falta, 'erro');
  if (ocupados() >= s.construtores) return toast('Todos os construtores estão ocupados.', 'erro');
  if (!pode(custo)) return toast('Recursos insuficientes.', 'erro');
  pagar(custo);
  s.lotes[lote.id] = { estado: 'obra', inicio: s.clock, fim: s.clock + tempo * 1000 };
  salvar();
  fecharSheet();
}
function coletar(p) {
  const qtd = Math.floor(p.estoque || 0);
  if (qtd < 1) return false;
  const k = p.t === 'prefeitura' ? 'moedas' : prodDe(p).k;
  s.rec[k] += qtd;
  p.estoque -= qtd;
  addFloat(p, `+${qtd} ${EMOJI[k]}`);
  return true;
}
function demolir(p) {
  s.predios = s.predios.filter(x => x !== p);
  salvar();
  fecharSheet();
  toast(`${nomeP(p)} demolido.`);
}

// ---------- simulação (dt em segundos de jogo) ----------
function sim(dt) {
  checarObras();
  let popMax = 0, jobs = 0, poll = 0, felB = 0, segB = 0, deco = 0, verde = 0, manut = 0, totPop = 0, comida = 0;
  const casas = [], serv = { saude: [], seguranca: [] }, ativos = [];
  for (const p of s.predios) {
    const d = def(p);
    if (d.pop && p.nivel >= 1) { popMax += popDe(p); casas.push(p); totPop += popDe(p); } // casa em reforma segue habitada
    if (p.estado !== 'ok') continue;
    if (d.consome && Object.keys(d.consome).some(r => (s.rec[r] || 0) <= 0)) { p.parado = true; continue; } // sem lenha, as termas param
    p.parado = false;
    ativos.push(p);
    jobs += jobsDe(p);
    poll += (d.poluicao || 0) * ef(p.nivel);
    felB += (d.fel || 0) * ef(p.nivel);
    segB += d.seg || 0;
    if (d.deco && !d.piso) deco++;
    comida += d.comida || 0;
    verde += d.verde || 0;
    manut += (d.manut || 0) * p.nivel;
    if (d.cobre) serv[d.cobre].push(p);
  }
  const workers = s.pop * 0.6;
  const occ = jobs > 0 ? Math.min(1, workers / jobs) : 0;
  const employed = Math.min(workers, jobs);
  const unemp = workers > 0.5 ? Math.max(0, workers - jobs) / workers : 0;
  const greve = s.clock < s.greveAte;
  const mult = occ * (greve ? 0.7 : 1);

  let rendaMin = 0;
  const temAlambique = ativos.some(p => def(p).alambique);
  for (const p of ativos) {
    const pr = prodDe(p);
    if (!pr) continue;
    let r = pr.v * mult;
    if (LAZER.includes(p.t) && temAlambique) r *= 1.3;
    if (p.t === 'casa_de_shows' && noite()) r *= 1.5;
    if (pr.k === 'moedas') rendaMin += r;
    p.estoque = Math.min(capDe(p), (p.estoque || 0) + r * dt / 60);
  }
  const impMin = employed * 4 * s.imposto * (1 + s.ind.economia / 200) * (greve ? 0.7 : 1);
  st.impMin = impMin;
  rendaMin += impMin;
  const pr = pref();
  pr.estoque = Math.min(capDe(pr), (pr.estoque || 0) + impMin * dt / 60);

  const consumo = s.pop * 0.1 * (1 - Math.min(0.4, comida)); // moinhos: pão reduz o peixe consumido
  s.rec.peixe -= consumo * dt / 60;
  const fome = s.rec.peixe <= 0;
  if (fome) s.rec.peixe = 0;
  s.rec.moedas = Math.max(0, s.rec.moedas - manut * dt / 60);

  const cov = tipo => {
    if (!totPop) return 0;
    let c = 0;
    for (const h of casas) {
      const hs = def(h).size, hx = h.x + hs / 2, hy = h.y + hs / 2;
      if (serv[tipo].some(v => {
        const vs = def(v).size;
        return Math.max(Math.abs(v.x + vs / 2 - hx), Math.abs(v.y + vs / 2 - hy)) <= def(v).raio + (v.nivel - 1);
      })) c += popDe(h);
    }
    return c / totPop;
  };
  const covS = cov('saude'), covG = cov('seguranca');
  // expansão: termas, alambique, lazer, prisão, casa de shows, acolhidos e consciência moral
  let saudeB = 0, brigas = 0, ordem = 0, defesa = 0;
  const temClinica = ativos.some(p => p.t === 'clinica');
  const vigiado = q => ativos.some(v => (v.t === 'guarda' || v.t === 'prisao') && Math.max(Math.abs(v.x - q.x), Math.abs(v.y - q.y)) <= 6);
  for (const p of ativos) {
    const d = def(p);
    saudeB += (d.saude || 0) * ef(p.nivel);
    if (d.alambique) saudeB -= temClinica ? 2 : 6;
    if (d.contem) ordem = Math.max(ordem, d.contem);
    defesa += (d.defesa || 0) * p.nivel;
    if ((d.seg || 0) < 0) brigas += -d.seg * (d.precisaSeg && !vigiado(p) ? 1.5 : 1);
    if (d.consome) for (const r in d.consome) s.rec[r] = Math.max(0, (s.rec[r] || 0) - d.consome[r] * dt / 60);
  }
  segB += brigas - brigas * (1 - ordem); // as brigas já estavam em segB: a prisão devolve a parte que segura
  if (ativos.some(p => p.t === 'casa_de_shows' && !vigiado(p))) segB -= 4;
  if ((s.acolhidos || 0) > 0) s.acolhidos = Math.max(0, s.acolhidos - dt / 120);
  const lotado = s.pop > popMax + 0.5;
  const I = s.ind, alvo = {};
  alvo.ambiente = clamp(70 - poll * 3 + Math.min(45, verde), 0, 100); // até +45 de árvores, sebes e estufas
  alvo.saude = clamp(45 + 45 * covS - Math.max(0, poll - 6) * 1.5 + (fome ? -30 : 5) + saudeB, 0, 100);
  alvo.seguranca = clamp(45 + 45 * covG - 60 * unemp + Math.min(10, segB), 0, 100);
  alvo.economia = clamp(15 + 55 * occ + Math.min(30, rendaMin / 3), 0, 100);
  alvo.felicidade = clamp(0.25 * (I.saude + I.seguranca + I.ambiente + I.economia) + felB + Math.min(10, deco)
    - Math.max(0, (s.imposto - 0.10) * 150) - (fome ? 15 : 0) + Math.min(10, s.moral || 0) - (lotado ? 4 : 0), 0, 100);
  const k = Math.min(1, 0.03 * dt);
  for (const i in alvo) I[i] += (alvo[i] - I[i]) * k;

  const atr = clamp((I.felicidade + I.saude + (1 - unemp) * 100) / 150, 0, 1.5);
  if (s.pop < popMax) s.pop += (popMax - s.pop) * Math.min(1, 0.01 * atr * dt);
  if (I.felicidade < 30) s.pop -= s.pop * 0.0008 * dt;
  s.pop = clamp(s.pop, 0, popMax + Math.ceil(s.acolhidos || 0)); // acolhidos ficam até achar casa
  st.defesa = defesa;

  st = { popMax, jobs, workers, occ, employed, unemp, rendaMin, impMin, consumo, fome, manut, alvo, covS, covG, poll, greve, mult, defesa, saudeB };
  tickEventos();
  tickTreino();

  if (s.clock >= s.proxCrise) { s.proxCrise = s.clock + 90000; crises(); }
}
// ---------- eventos marítimos (piratas, imigrantes, navio negreiro) ----------
const noite = () => { const h = new Date().getHours(); return h >= 18 || h < 6; };
const tem = t => s.predios.some(p => p.t === t && p.estado === 'ok');
function tickEventos() {
  if (!ui.pronto || ui.visita) return;
  const e = s.evento;
  if (e) {
    // política automática da Guarita para imigrantes
    if (e.tipo === 'imigrantes' && tem('fronteira') && s.politica && s.politica !== 'perguntar' && !e.auto) {
      e.auto = true;
      const op = s.politica === 'triagem' && !(tem('clinica') && tem('guarda')) ? 'aceitar' : s.politica;
      return decidirEvento(op, true);
    }
    if (s.clock >= e.fim) decidirEvento('prazo');
    return;
  }
  if (!s.proxEvento) s.proxEvento = s.clock + 6 * 60000;
  if (s.clock < s.proxEvento || pf() < 2) return;
  s.proxEvento = s.clock + (8 + Math.random() * 6) * 60000;
  const r = Math.random(), segBaixa = s.ind.seguranca < 50;
  const tipo = r < (segBaixa ? 0.5 : 0.3) ? 'pirata'
    : r < 0.85 || (s.negreiroVisto && s.clock - s.negreiroVisto < 60 * 60000) ? 'imigrantes' : 'negreiro';
  const n = tipo === 'pirata' ? 0 : tipo === 'negreiro' ? 10 + Math.floor(Math.random() * 8) : 6 + Math.floor(Math.random() * 10);
  s.evento = { tipo, n, ini: s.clock, fim: s.clock + EVENTOS[tipo].prazo * 1000 };
  if (tipo === 'negreiro') s.negreiroVisto = s.clock;
  salvar();
  mostrarEvento();
}
function opcoesEvento(e) {
  const d = st.defesa || 0, triagem = tem('fronteira') && tem('clinica') && tem('guarda');
  const chance = Math.round(clamp(0.25 * d + s.ind.seguranca / 250, 0, 0.95) * 100);
  const trib = Math.max(100, Math.round(s.rec.moedas * 0.2));
  if (e.tipo === 'pirata') return {
    texto: `Um navio pirata cerca o porto e exige um tributo. Se ninguém agir em ${fmtTempo((e.fim - s.clock) / 1000)}, eles desembarcam para saquear.`,
    ops: [
      ['repelir', `⚔️ Repelir (${chance}% de chance)`, d ? 'Guardas e canhões defendem o porto. Vitória rende o butim.' : 'Sem Torre da guarda ou Bateria de Canhões, não há como lutar.', !d],
      ['tributo', `💰 Pagar tributo (${fmt(trib)} moedas)`, 'Eles vão embora sem violência.', false],
      ['mercado', '🏴‍☠️ Mercado negro', `+${fmt(400 * pf())} moedas, mas a Segurança cai muito e eles voltam mais cedo.`, false],
    ] };
  if (e.tipo === 'imigrantes') return {
    texto: `${e.n} imigrantes pedem para desembarcar. Mão de obra é bem-vinda, mas no inverno podem trazer doenças.${tem('fronteira') ? '' : ' Construa a Guarita de Fronteira para fazer triagem e definir uma política automática.'}`,
    ops: [
      ['aceitar', '🤝 Aceitar todos', `+${e.n} moradores agora. Risco de doença (−Saúde).`, false],
      ['triagem', '🩺 Triagem e quarentena (100 moedas)', triagem ? `+${e.n} moradores, sem risco de doença.` : 'Exige Guarita de Fronteira, Clínica e Torre da guarda.', !triagem],
      ['recusar', '🚫 Recusar', 'O navio segue viagem.', false],
    ] };
  return {
    texto: `Um navio negreiro, com ${e.n} pessoas escravizadas no porão, pede para atracar. O tráfico de pessoas é um crime contra a humanidade. O que a vila faz?`,
    ops: [
      ['libertar', '⛓️‍💥 Apreender o navio e libertar os cativos', `+${e.n} moradores livres de uma vez: vão precisar de casa e comida, mas a vila ganha força moral (+Felicidade permanente).`, false],
      ['recusar', '🚫 Recusar a atracação', 'O navio é expulso do porto e segue viagem.', false],
    ] };
}
function mostrarEvento() {
  const e = s.evento;
  if (!e || ui.visita) return;
  const { texto, ops } = opcoesEvento(e);
  $('#evento-titulo').textContent = EVENTOS[e.tipo].titulo;
  $('#evento-texto').textContent = texto;
  $('#evento-navio').src = 'assets/' + EVENTOS[e.tipo].img + '.png';
  $('#evento-ops').innerHTML = ops.map(([id, rot, sub, off]) =>
    `<button class="btn ${id === 'recusar' || id === 'tributo' ? 'azul' : id === 'mercado' ? 'vermelho' : 'verde'}" data-action="evento" data-op="${id}" ${off ? 'disabled' : ''}>${rot}<small>${sub}</small></button>`).join('');
  $('#evento').hidden = false;
}
function acolher(n) {
  s.acolhidos = (s.acolhidos || 0) + n;
  s.pop += n;
}
function decidirEvento(op, auto = false) {
  const e = s.evento;
  if (!e) return;
  const I = s.ind, msg = [];
  if (e.tipo === 'pirata') {
    if (op === 'repelir') {
      const ok = Math.random() < clamp(0.25 * (st.defesa || 0) + I.seguranca / 250, 0, 0.95);
      if (ok) { const b = 150 * pf(); s.rec.moedas += b; I.felicidade = Math.min(100, I.felicidade + 5); msg.push(`⚔️ Piratas repelidos! O butim rendeu +${fmt(b)} moedas.`, 'bom'); }
      else { const p = Math.floor(s.rec.moedas * 0.15); s.rec.moedas -= p; I.seguranca = Math.max(0, I.seguranca - 8); msg.push(`⚔️ A defesa falhou: os piratas levaram ${fmt(p)} moedas.`, 'crise'); }
    } else if (op === 'tributo') {
      const p = Math.min(s.rec.moedas, Math.max(100, Math.round(s.rec.moedas * 0.2))); s.rec.moedas -= p; msg.push(`💰 Tributo pago (${fmt(p)} moedas). Os piratas foram embora.`, '');
    } else if (op === 'mercado') {
      s.rec.moedas += 400 * pf(); I.seguranca = Math.max(0, I.seguranca - 15); s.proxEvento = s.clock + 4 * 60000;
      msg.push(`🏴‍☠️ Negócio feito no mercado negro: +${fmt(400 * pf())} moedas, mas a vila ficou mais perigosa.`, 'crise');
    } else {
      const m = Math.floor(s.rec.moedas * 0.25), w = Math.floor(s.rec.madeira * 0.3), f = Math.floor(s.rec.peixe * 0.3);
      s.rec.moedas -= m; s.rec.madeira -= w; s.rec.peixe -= f; I.seguranca = Math.max(0, I.seguranca - 10);
      msg.push(`🏴‍☠️ Ninguém respondeu: os piratas saquearam ${fmt(m)} moedas, ${fmt(w)} madeira e ${fmt(f)} peixe.`, 'crise');
    }
  } else if (e.tipo === 'imigrantes') {
    if (op === 'aceitar') {
      acolher(e.n);
      const doenca = Math.random() < 0.4;
      if (doenca) I.saude = Math.max(0, I.saude - 15);
      msg.push(`🤝 ${e.n} imigrantes desembarcaram${doenca ? ', mas trouxeram uma gripe forte (−Saúde)' : ''}.${auto ? ' (política da Guarita)' : ''}`, doenca ? 'crise' : 'bom');
    } else if (op === 'triagem') {
      s.rec.moedas = Math.max(0, s.rec.moedas - 100); acolher(e.n);
      msg.push(`🩺 ${e.n} imigrantes passaram pela quarentena e se juntaram à vila.${auto ? ' (política da Guarita)' : ''}`, 'bom');
    } else msg.push(`🚫 O navio de imigrantes seguiu viagem.${auto ? ' (política da Guarita)' : ''}`, '');
  } else {
    if (op === 'libertar') {
      acolher(e.n); s.moral = Math.min(10, (s.moral || 0) + 4);
      msg.push(`⛓️‍💥 O navio foi apreendido e ${e.n} pessoas foram libertadas. Elas precisam de casa e comida, e a vila ganhou força moral.`, 'bom');
    } else msg.push('🚫 O navio negreiro foi expulso do porto.', '');
  }
  s.evento = null;
  $('#evento').hidden = true;
  toast(msg[0], msg[1]);
  salvar();
  atualizarHUD();
}

function crises() {
  const I = s.ind, r = Math.random;
  if (I.saude < 40 && r() < (40 - I.saude) / 40 * 0.6) {
    const perda = Math.max(1, Math.ceil(s.pop * 0.1)); s.pop -= perda;
    return toast(`🦠 Epidemia! ${perda} moradores deixaram a cidade. Construa clínicas perto das casas.`, 'crise');
  }
  if (I.seguranca < 35 && r() < (35 - I.seguranca) / 35 * 0.6) {
    const perda = Math.floor(s.rec.moedas * 0.15); s.rec.moedas -= perda;
    return toast(`🦹 Onda de roubos! −${fmt(perda)} moedas. Postos da guarda e empregos ajudam.`, 'crise');
  }
  if (I.felicidade < 25 && r() < 0.5) {
    s.greveAte = s.clock + 120000;
    return toast('✊ Greve! Produção −30% por 2 min. Baixe os impostos ou anime a cidade.', 'crise');
  }
  if (I.economia >= 70 && I.saude >= 70 && I.seguranca >= 70 && I.felicidade >= 70 && r() < 0.35) {
    const b = 100 * pf(); s.rec.moedas += b;
    toast(`🎉 Festival no porto! Turistas deixaram +${b} moedas.`, 'bom');
  }
}

// ---------- ranking ----------
const geo = arr => Math.exp(arr.reduce((a, v) => a + Math.log(Math.max(1, v)), 0) / arr.length);
function metricas(ind, pop, renda) {
  return {
    prosperidade: geo(ind) * Math.log10(pop + 10),
    riqueza: renda / Math.pow(pop + 1, 0.8) * 10,
    seguranca: ind[2],
    saude: ind[1],
  };
}
function ranking(cat) {
  const t = s.clock / 600000;
  const lista = NPC.map((c, i) => ({ nome: c.nome, m: metricas(c.ind.map((v, j) => v + Math.sin(t + i + j) * 2), c.pop, c.renda), pop: c.pop }));
  lista.push({ nome: s.nome, eu: true, pop: Math.floor(s.pop), m: metricas(IND.map(([k]) => s.ind[k]), s.pop, st.rendaMin || 0) });
  return lista.sort((a, b) => b.m[cat] - a.m[cat]);
}

// ---------- canvas ----------
const cv = $('#c');
let ctx = cv.getContext('2d');
let dpr = 1, W = 0, H = 0;
const cam = { x: 0, y: 0, z: 1 };
function resize() {
  dpr = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth; H = window.innerHeight;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
}
function centrar(tx, ty) {
  const [wx, wy] = iso(tx, ty);
  cam.x = W / 2 - wx * cam.z; cam.y = H / 2 - wy * cam.z;
}
const paraTela = (wx, wy) => [wx * cam.z + cam.x, wy * cam.z + cam.y];
function paraTile(sx, sy) {
  const wx = (sx - cam.x) / cam.z, wy = (sy - cam.y) / cam.z;
  const a = wy / (TH / 2), b = wx / (TW / 2);
  return [Math.floor((a + b) / 2), Math.floor((a - b) / 2)];
}
function poly(pts, cor, stroke) {
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  if (cor) { ctx.fillStyle = cor; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); }
}
function losango(x, y, n = 1) {
  return [iso(x, y), iso(x + n, y), iso(x + n, y + n), iso(x, y + n)];
}
const FONTE = '"Jersey 15", system-ui, sans-serif';
const lerp = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];

const neve = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), v: 0.02 + Math.random() * 0.04, r: 1 + Math.random() * 1.6, f: Math.random() * 6 }));

// O chão é desenhado uma vez numa imagem grande e só é refeito quando um terreno é liberado.
const CH0 = -6, CH1 = MAP + 6;
let chao = null, chaoSig = '';
const CHX = (CH1 - CH0) * TW / 2, CHY = -CH0 * TH;
function texturaTile(img, x, y) {
  const pts = losango(x, y), [tx, ty] = iso(x, y), k = 1.08;
  ctx.save();
  ctx.beginPath(); ctx.moveTo(...pts[0]); for (let i = 1; i < 4; i++) ctx.lineTo(...pts[i]); ctx.closePath(); ctx.clip();
  ctx.drawImage(img, tx - TW * k / 2, ty - TH * (k - 1) / 2, TW * k, TH * k);
  ctx.restore();
}
function montarChao() {
  const sig = Object.keys(s.lotes).filter(k => s.lotes[k].estado === 'aberto').sort().join(',');
  if (chao && sig === chaoSig) return;
  chaoSig = sig;
  chao = chao || document.createElement('canvas');
  chao.width = (CH1 - CH0) * TW; chao.height = (CH1 - CH0) * TH + 16;
  const real = ctx;
  ctx = chao.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, CHX, CHY);
  ctx.imageSmoothingEnabled = false;
  // diagonais em ordem de profundidade
  for (let d = 2 * CH0; d <= 2 * (CH1 - 1); d++) for (let x = CH0; x < CH1; x++) {
    const y = d - x;
    if (y < CH0 || y >= CH1) continue;
    const pts = losango(x, y);
    if (!terra(x, y)) {
      // mar aberto e, colado nas ilhas, água com placas de gelo
      const perto = terra(x - 1, y) || terra(x, y - 1) || terra(x + 1, y) || terra(x, y + 1) || terra(x - 1, y - 1);
      const agua = perto && A.tile_agua_gelo ? A.tile_agua_gelo : A.tile_agua;
      poly(pts, '#0d567b');
      if (agua) texturaTile(agua, x, y);
      else if (perto) poly(pts, 'rgba(225,242,255,0.35)');
      continue;
    }
    if (A.tile_neve) texturaTile(A.tile_neve, x, y);
    else poly(pts, (x + y) % 2 ? '#eef2fc' : '#e6ecf9', '#d5ddf0');
    if (!liberado(x, y)) poly(pts, 'rgba(110,125,165,0.38)');
    // paredão da ilha (dá profundidade como na referência)
    const h = 10;
    if (!terra(x, y + 1)) { const l = pts[3], b = pts[2]; poly([l, b, [b[0], b[1] + h], [l[0], l[1] + h]], '#7d89ae'); }
    if (!terra(x + 1, y)) { const b = pts[2], r = pts[1]; poly([b, r, [r[0], r[1] + h], [b[0], b[1] + h]], '#9ea9cb'); }
  }
  ctx = real;
}
// nuvens de névoa sobre os terrenos ainda não explorados
const NUVENS = {};
function nuvensDoLote(l) {
  if (NUVENS[l.id]) return NUVENS[l.id];
  const lista = [];
  let i = 0;
  for (let y = l.y0; y <= l.y1; y += 2) for (let x = l.x0; x <= l.x1; x += 2) {
    if (!terra(x, y)) continue;
    const jx = ((x * 37 + y * 17) % 7) / 10 - 0.3, jy = ((x * 13 + y * 29) % 7) / 10 - 0.3;
    lista.push({ x: Math.min(x + 1 + jx, l.x1 + 0.6), y: Math.min(y + 1 + jy, l.y1 + 0.6), img: i++ % 2 ? 'nevoa_2' : 'nevoa_1', f: (x * 7 + y * 3) % 10 });
  }
  lista.sort((a, b) => a.x + a.y - (b.x + b.y));
  return (NUVENS[l.id] = lista);
}
function desenharNevoa(t) {
  if (!A.nevoa_1) return;
  for (const l of LOTES) {
    const est = s.lotes[l.id];
    if (est && est.estado === 'aberto') continue;
    ctx.globalAlpha = est && est.estado === 'obra' ? 0.55 : 0.97;
    for (const n of nuvensDoLote(l)) {
      const img = A[n.img], w = TW * 2.4, h = w * img.height / img.width;
      const [cx, cy] = iso(n.x, n.y);
      const dx = Math.sin(t / 2600 + n.f) * 4, dy = Math.cos(t / 3100 + n.f) * 2;
      ctx.drawImage(img, cx - w / 2 + dx, cy - h * 0.7 + dy, w, h);
    }
  }
  ctx.globalAlpha = 1;
}
function desenharTiles(t) {
  montarChao();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(chao, -CHX, -CHY);
  ctx.imageSmoothingEnabled = true;
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  for (let y = CH0; y < CH1; y++) for (let x = CH0; x < CH1; x++) {
    if (terra(x, y) || Math.sin(t / 900 + x * 1.7 + y * 0.9) < 0.9) continue;
    const [cx, cy] = iso(x + 0.5, y + 0.5);
    ctx.fillRect(cx - 6, cy, 12, 1.5);
  }
}

function prisma(x, y, n, h, parede, lado, topo, ins = 0.12) {
  const T = iso(x + ins, y + ins), R = iso(x + n - ins, y + ins), Bt = iso(x + n - ins, y + n - ins), L = iso(x + ins, y + n - ins);
  const up = p => [p[0], p[1] - h];
  poly([L, Bt, up(Bt), up(L)], lado);
  poly([Bt, R, up(R), up(Bt)], parede);
  if (topo) poly([up(T), up(R), up(Bt), up(L)], topo);
  return { T, R, B: Bt, L, h };
}
function janelas(c, n) {
  ctx.fillStyle = '#ffd36b';
  for (const f of n > 1 ? [0.3, 0.7] : [0.5]) {
    const a = lerp(c.L, c.B, f), b = lerp(c.B, c.R, f);
    ctx.fillRect(a[0] - 2, a[1] - c.h * 0.6, 4, 6);
    ctx.fillRect(b[0] - 2, b[1] - c.h * 0.6, 4, 6);
  }
}
function telhado(c, rh, cor, listrado) {
  const up = p => [p[0], p[1] - c.h];
  const T = up(c.T), R = up(c.R), Bt = up(c.B), L = up(c.L);
  const apice = [(T[0] + Bt[0]) / 2, (T[1] + Bt[1]) / 2 - rh];
  poly([L, Bt, apice], escurecer(cor));
  poly([Bt, R, apice], cor);
  if (listrado) {
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 2;
    for (const f of [0.25, 0.5, 0.75]) { const a = lerp(L, Bt, f), b = lerp(Bt, R, f); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(apice[0], apice[1]); ctx.moveTo(b[0], b[1]); ctx.lineTo(apice[0], apice[1]); ctx.stroke(); }
  } else {
    // neve no topo do telhado
    poly([lerp(apice, L, 0.5), lerp(apice, Bt, 0.5), apice], '#f4f7ff');
    poly([lerp(apice, Bt, 0.5), lerp(apice, R, 0.5), apice], '#ffffff');
  }
  return apice;
}
function escurecer(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) * 0.75, g = ((n >> 8) & 255) * 0.75, b = (n & 255) * 0.75;
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

// desenha um prédio; devolve o y (mundo) do topo, para posicionar bolhas e barras
function desenharPredio(p, alpha = 1, gx = p.x, gy = p.y) {
  const d = def(p), n = d.size, nivel = Math.max(1, p.nivel);
  const base = iso(gx + n, gy + n), baseY = base[1];
  ctx.globalAlpha = alpha;
  const novo = p.estado === 'obra' && p.nivel === 0;
  const nomeImg = novo ? 'obra' : (d.imgs ? d.imgs[nivel - 1] : d.img);
  const img = A[nomeImg];
  let topo;
  if (img) {
    const w = n * TW * 0.98 * (ESC[nomeImg] || 1), h = w * img.height / img.width;
    const y0 = baseY - h + h * (DESCE[nomeImg] || 0);
    ctx.drawImage(img, base[0] - w / 2, y0, w, h);
    topo = y0;
    if (alpha === 1) p._r = [base[0] - w / 2, y0, w, h];
  } else if (novo) {
    const c = prisma(gx, gy, n, 18, 'rgba(0,0,0,0)', 'rgba(0,0,0,0)', null, 0.15);
    ctx.strokeStyle = '#8a6246'; ctx.lineWidth = 2;
    for (const [a, b] of [[c.L, c.B], [c.B, c.R]]) {
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(a[0], a[1] - 18); ctx.lineTo(b[0], b[1] - 18); ctx.lineTo(b[0], b[1]);
      ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1] - 18); ctx.stroke();
    }
    poly(losango(gx + 0.15, gy + 0.15, n - 0.3), 'rgba(181,133,96,0.35)');
    topo = baseY - n * TH - 18;
  } else if (p.t === 'arvore') {
    const [cx, cy] = iso(gx + 0.5, gy + 0.5);
    ctx.fillStyle = '#6b4a33'; ctx.fillRect(cx - 2, cy - 4, 4, 8);
    for (let i = 0; i < 3; i++) poly([[cx - 12 + i * 2, cy - 4 - i * 9], [cx + 12 - i * 2, cy - 4 - i * 9], [cx, cy - 20 - i * 9]], i % 2 ? '#2f6b55' : '#3a7d63');
    poly([[cx - 5, cy - 31], [cx + 5, cy - 31], [cx, cy - 38]], '#ffffff');
    topo = cy - 40;
  } else if (p.t === 'lampiao') {
    const [cx, cy] = iso(gx + 0.5, gy + 0.5);
    ctx.fillStyle = '#2e3a5c'; ctx.fillRect(cx - 1.5, cy - 30, 3, 32);
    ctx.fillStyle = 'rgba(255,211,107,0.25)'; ctx.beginPath(); ctx.arc(cx, cy - 32, 10, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffd36b'; ctx.fillRect(cx - 4, cy - 36, 8, 8);
    topo = cy - 40;
  } else if (p.t === 'cais') {
    const c = prisma(gx, gy, n, 6, '#8a6246', '#6b4a33', '#b58560', 0.05);
    ctx.strokeStyle = '#8a6246'; ctx.lineWidth = 1;
    for (let f = 0.15; f < 1; f += 0.15) { const a = lerp(c.T, c.R, f), b = lerp(c.L, c.B, f); ctx.beginPath(); ctx.moveTo(a[0], a[1] - 6); ctx.lineTo(b[0], b[1] - 6); ctx.stroke(); }
    const [cx, cy] = iso(gx + 1, gy + 1);
    poly([[cx - 10, cy - 10], [cx + 10, cy - 10], [cx + 6, cy - 4], [cx - 6, cy - 4]], '#c0473f');
    ctx.fillStyle = '#e8dcc0'; ctx.fillRect(cx - 7, cy - 22, 3, 6); ctx.fillRect(cx + 3, cy - 18, 4, 4);
    topo = cy - 30;
  } else {
    const alt = d.altura + (d.pop ? (nivel - 1) * 14 : (nivel - 1) * 6) + (p.t === 'prefeitura' ? (nivel - 1) * 10 : 0);
    const c = prisma(gx, gy, n, alt, d.parede, d.lado, null);
    janelas(c, n);
    if (d.cruz) { const [cx, cy] = lerp(c.B, c.R, 0.5); ctx.fillStyle = '#c0473f'; ctx.fillRect(cx - 5, cy - alt * 0.85, 10, 3); ctx.fillRect(cx - 1.5, cy - alt * 0.85 - 3.5, 3, 10); }
    if (d.farol) {
      ctx.fillStyle = '#c0473f';
      for (let f = 0.15; f < 0.9; f += 0.3) { const a = [c.L[0], c.L[1] - alt * f], b = [c.B[0], c.B[1] - alt * f], r = [c.R[0], c.R[1] - alt * f]; poly([a, b, r, [r[0], r[1] - 8], [b[0], b[1] - 8], [a[0], a[1] - 8]], '#c0473f'); }
      const [cx, cy] = [(c.T[0] + c.B[0]) / 2, (c.T[1] + c.B[1]) / 2 - alt];
      const pulso = 0.5 + 0.5 * Math.sin(performance.now() / 300);
      ctx.fillStyle = `rgba(255,220,120,${0.25 + 0.35 * pulso})`; ctx.beginPath(); ctx.arc(cx, cy - 6, 16, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffd36b'; ctx.fillRect(cx - 5, cy - 12, 10, 10);
      topo = cy - 20;
    } else {
      const ap = telhado(c, n * 9, d.telhado, d.listrado);
      topo = ap[1];
      if (p.t === 'prefeitura' && nivel >= 2) {
        const tw = prisma(gx + 1.1, gy + 1.1, 0.8, alt + 26 + (nivel - 2) * 14, '#d7dcef', '#aab2d2', null, 0);
        ctx.fillStyle = '#fff8e1';
        const [cx, cy] = lerp(tw.B, tw.R, 0.5); ctx.beginPath(); ctx.arc(cx, cy - tw.h + 8, 4, 0, 7); ctx.fill();
        topo = Math.min(topo, telhado(tw, 14, '#c0473f')[1]);
      }
      if (d.pop) { const up = [c.R[0], c.R[1] - alt], [cx, cy] = lerp(ap, up, 0.45); ctx.fillStyle = '#5b3b2a'; ctx.fillRect(cx - 2, cy - 9, 5, 10); ctx.fillStyle = '#fff'; ctx.fillRect(cx - 3, cy - 10, 7, 2); }
    }
  }
  ctx.globalAlpha = 1;
  return topo;
}

// ---------- moradores passeando pela vila ----------
const andarilhos = [];
const temPredio = t => s.predios.some(p => p.t === t && p.nivel >= 1);
function passavel(x, y, occ) {
  if (!terra(x, y) || !liberado(x, y)) return false;
  const p = occ.get(x + ',' + y);
  return !p || !!def(p).piso;
}
// menor caminho em grade (o mapa é pequeno: 24×24)
function caminho(occ, x0, y0, x1, y1) {
  const chave = (x, y) => x * 100 + y, veio = new Map([[chave(x0, y0), null]]), fila = [[x0, y0]];
  while (fila.length) {
    const [x, y] = fila.shift();
    if (x === x1 && y === y1) {
      const rota = []; let k = chave(x, y);
      while (k !== null && k !== chave(x0, y0)) { rota.unshift([Math.floor(k / 100), k % 100]); k = veio.get(k); }
      return rota;
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy, k = chave(nx, ny);
      if (veio.has(k) || !passavel(nx, ny, occ)) continue;
      veio.set(k, chave(x, y)); fila.push([nx, ny]);
    }
  }
  return [];
}
function livresPerto(occ, cx, cy, raio) {
  const r = [];
  for (let y = cy - raio; y <= cy + raio; y++) for (let x = cx - raio; x <= cx + raio; x++) if (passavel(x, y, occ)) r.push([x, y]);
  return r;
}
const sortear = arr => arr[Math.floor(Math.random() * arr.length)];
function atualizarMoradores(dt) {
  if (ui.visita || !s.predios) return;
  const occ = ocupacao();
  const querem = MORADORES.filter(m => (m.de ? temPredio(m.de) : s.pop >= (m.pop || 0)));
  for (let i = andarilhos.length - 1; i >= 0; i--) if (!querem.includes(andarilhos[i].m)) andarilhos.splice(i, 1);
  for (const m of querem) {
    if (andarilhos.some(a => a.m === m)) continue;
    const casa = m.de ? s.predios.find(p => p.t === m.de) : pref();
    const n = casa ? def(casa).size : 1;
    const op = livresPerto(occ, casa ? casa.x + Math.floor(n / 2) : 14, casa ? casa.y + Math.floor(n / 2) : 14, n + 1);
    if (!op.length) continue;
    const [x, y] = sortear(op);
    andarilhos.push({ m, x, y, rota: [], pausa: Math.random() * 2, dir: m.olha, fase: Math.random() * 10 });
  }
  const calcadas = s.predios.filter(p => def(p).piso).map(p => [p.x, p.y]);
  for (const a of andarilhos) {
    const tx = Math.round(a.x), ty = Math.round(a.y);
    if (!passavel(tx, ty, occ)) { // um prédio foi construído em cima: pula para um lugar livre
      const op = livresPerto(occ, tx, ty, 3);
      if (op.length) { [a.x, a.y] = sortear(op); a.rota = []; }
      continue;
    }
    if (!a.rota.length) {
      if ((a.pausa -= dt) > 0) continue;
      // passeia por perto, preferindo as calçadas
      const perto = calcadas.filter(([x, y]) => Math.abs(x - tx) + Math.abs(y - ty) <= 10 && passavel(x, y, occ));
      const alvo = perto.length && Math.random() < 0.6 ? sortear(perto) : sortear(livresPerto(occ, tx, ty, 5));
      if (alvo) a.rota = caminho(occ, tx, ty, alvo[0], alvo[1]).slice(0, 14);
      a.pausa = 1.5 + Math.random() * 4;
      if (!a.rota.length) continue;
    }
    const [nx, ny] = a.rota[0];
    const dx = nx - a.x, dy = ny - a.y, dist = Math.hypot(dx, dy), passo = a.m.vel * dt;
    const telaDx = dx - dy; // para onde ele anda na tela
    if (Math.abs(telaDx) > 0.01) a.dir = telaDx > 0 ? 1 : -1;
    if (dist <= passo) { a.x = nx; a.y = ny; a.rota.shift(); } else { a.x += dx / dist * passo; a.y += dy / dist * passo; }
    a.fase += dt * 9;
  }
}
function desenharMorador(a, t) {
  const img = A[a.m.img];
  if (!img) return;
  const [cx, cy] = iso(a.x + 0.5, a.y + 0.5);
  const h = a.m.alt, w = h * img.width / img.height;
  const anda = a.rota.length > 0, pulo = anda ? Math.abs(Math.sin(a.fase)) * 1.6 : 0;
  ctx.fillStyle = 'rgba(28,43,74,0.22)';
  ctx.beginPath(); ctx.ellipse(cx, cy, w * 0.32, w * 0.12, 0, 0, 7); ctx.fill();
  ctx.save();
  ctx.translate(cx, cy - pulo);
  if (a.dir !== a.m.olha) ctx.scale(-1, 1); // vira para o lado em que está andando
  ctx.drawImage(img, -w / 2, -h, w, h);
  ctx.restore();
}

function render(t) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, cv.width, cv.height);
  ctx.setTransform(dpr * cam.z, 0, 0, dpr * cam.z, dpr * cam.x, dpr * cam.y);
  desenharTiles(t);
  desenharNevoa(t);
  if (s.evento && !ui.visita) {
    const img = A[EVENTOS[s.evento.tipo].img];
    if (img) {
      const w = TW * 3.2, h = w * img.height / img.width, [cx, cy] = iso(21, 16);
      ctx.drawImage(img, cx - w / 2, cy - h * 0.8 + Math.sin(t / 700) * 3, w, h);
    }
  }

  // prédios em ordem de profundidade
  const movendo = ui.placing && ui.placing.mover;
  const lista = s.predios.filter(p => p.id !== movendo).map(p => ({ p, k: def(p).piso ? p.x + p.y - 1000 : p.x + p.y + def(p).size * 2 }));
  if (!ui.visita) for (const a of andarilhos) lista.push({ npc: a, p: { x: a.x }, k: a.x + a.y + 2.01 });
  if (ui.placing) {
    const orig = movendo ? s.predios.find(q => q.id === movendo) : null;
    const fantasma = { t: ui.placing.t, x: ui.placing.x, y: ui.placing.y, nivel: orig ? orig.nivel : 1, estado: orig ? orig.estado : 'ok' };
    lista.push({ ghost: true, p: fantasma, k: def(fantasma).piso ? fantasma.x + fantasma.y - 999 : ui.placing.x + ui.placing.y + B[ui.placing.t].size * 2 + 0.5 });
  }
  // pontes sobre os canais, para as ilhas exploradas
  for (const l of LOTES) if (l.ponte && s.lotes[l.id] && s.lotes[l.id].estado === 'aberto') {
    lista.push({ ponte: l.ponte, p: { x: l.ponte.x, y: l.ponte.y }, k: l.ponte.x + l.ponte.y + 4 });
  }
  lista.sort((a, b) => a.k - b.k || a.p.x - b.p.x);
  const overlays = [];
  for (const it of lista) {
    if (it.npc) { desenharMorador(it.npc, t); continue; }
    if (it.ponte) {
      const img = A[it.ponte.eixo === 'x' ? 'ponte_x' : 'ponte'];
      if (img) {
        const [bx, by] = iso(it.ponte.x + 2, it.ponte.y + 2), w = TW * 2.1, h = w * img.height / img.width;
        ctx.drawImage(img, bx - w / 2, by - h + TH * 0.1, w, h);
      }
      continue;
    }
    if (it.ghost) {
      const ok = !motivoInvalido(it.p.t, it.p.x, it.p.y, occPlacing());
      poly(losango(it.p.x, it.p.y, B[it.p.t].size), ok ? 'rgba(60,170,90,0.45)' : 'rgba(200,60,60,0.45)', ok ? '#2f8a4c' : '#a33');
      desenharPredio(it.p, 0.75);
      continue;
    }
    const topo = desenharPredio(it.p);
    overlays.push({ p: it.p, topo });
  }
  // terrenos bloqueados: placas
  const placas = [];
  for (const l of LOTES) {
    const est = s.lotes[l.id];
    if (est && est.estado === 'aberto') continue;
    const [wx, wy] = iso((l.x0 + l.x1 + 1) / 2, (l.y0 + l.y1 + 1) / 2);
    placas.push({ l, est, wx, wy });
  }

  // camada de interface do canvas (coordenadas de tela)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  hits = [];
  if (s.evento && !ui.visita) {
    const [sx, sy] = paraTela(...iso(21, 16));
    const y0 = sy - TW * 3.2 * cam.z * 0.9 - 30 + Math.sin(t / 400) * 3;
    const sel = A.pergaminho_selado || null;
    ctx.fillStyle = '#f3e3c3'; ctx.strokeStyle = '#5b3b2a'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(sx, y0, 20, 0, 7); ctx.fill(); ctx.stroke();
    if (sel) ctx.drawImage(sel, sx - 15, y0 - 13, 30, 26); else { ctx.font = '20px system-ui'; ctx.fillText('📜', sx, y0 + 1); }
    hits.push({ x: sx - 24, y: y0 - 24, w: 48, h: 48, fn: mostrarEvento });
  }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const { p, topo } of overlays) {
    const n = def(p).size;
    const [sx] = paraTela(iso(p.x + n / 2, p.y + n / 2)[0], 0);
    const sy = paraTela(0, topo)[1] - 10;
    if (p.estado === 'obra') {
      const tot = p.fim - p.inicio, f = tot > 0 ? clamp(1 - (p.fim - s.clock) / tot, 0, 1) : 1;
      ctx.fillStyle = 'rgba(28,43,74,0.9)'; rr(sx - 34, sy - 16, 68, 22, 8); ctx.fill();
      ctx.fillStyle = '#3c9a5a'; rr(sx - 30, sy - 2, 60 * f, 3, 1.5); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.fillText('⏳ ' + fmtTempo((p.fim - s.clock) / 1000), sx, sy - 8);
    } else if (!ui.visita && p.estoque >= Math.max(1, capDe(p) * 0.15)) {
      const k = p.t === 'prefeitura' ? 'moedas' : prodDe(p).k;
      const bob = Math.sin(t / 300 + p.id) * 2;
      const cheio = p.estoque >= capDe(p) - 0.5;
      ctx.fillStyle = cheio ? '#c8873a' : '#fff'; ctx.strokeStyle = '#1c2b4a'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(sx, sy - 6 + bob, 15, 0, 7); ctx.fill(); ctx.stroke();
      const icoImg = A[ICON_ASSET[k]];
      if (icoImg) ctx.drawImage(icoImg, sx - 10, sy - 16 + bob, 20, 20);
      else { ctx.font = '16px system-ui, sans-serif'; ctx.fillText(EMOJI[k], sx, sy - 5 + bob); }
      hits.push({ x: sx - 18, y: sy - 24 + bob, w: 36, h: 36, fn: () => coletar(p) });
    }
  }
  for (const { l, est, wx, wy } of placas) {
    const [sx, sy] = paraTela(wx, wy);
    const img = A.placa_terreno;
    if (img) {
      const w = clamp(200 * cam.z, 112, 178), h = w * img.height / img.width, x0 = sx - w / 2, y0 = sy - h * 0.7;
      const k = w / 178;
      ctx.drawImage(img, x0, y0, w, h);
      const by = y0 + h * 0.367, bw = w * 0.86;
      ctx.fillStyle = '#3b2415';
      if (est && est.estado === 'obra') {
        ctx.font = `${Math.round(15 * k)}px ${FONTE}`;
        ctx.fillText(l.nome, sx, by - 7 * k, bw);
        ctx.fillText('⏳ ' + fmtTempo((est.fim - s.clock) / 1000), sx, by + 8 * k, bw);
      } else {
        let fs = Math.round(20 * k);
        ctx.font = `${fs}px ${FONTE}`;
        while (ctx.measureText(l.nome).width > bw - 22 * k && fs > 11) ctx.font = `${--fs}px ${FONTE}`;
        const tw = ctx.measureText(l.nome).width, cad = A.cadeado, cw = 12 * k;
        const ix = sx - (tw + cw + 5 * k) / 2;
        if (cad) ctx.drawImage(cad, ix, by - cw * 0.85, cw, cw * cad.height / cad.width);
        ctx.fillText(l.nome, ix + cw + 5 * k + tw / 2, by + 1);
      }
      hits.push({ x: x0, y: y0, w, h, fn: () => abrirSheet('lote', l.id) });
      continue;
    }
    ctx.font = 'bold 12px system-ui, sans-serif';
    const txt = est && est.estado === 'obra' ? `${l.nome} · ⏳ ${fmtTempo((est.fim - s.clock) / 1000)}` : `🔒 ${l.nome}`;
    const w = ctx.measureText(txt).width + 18;
    ctx.fillStyle = '#c8873a'; ctx.strokeStyle = '#6b4320'; ctx.lineWidth = 2;
    rr(sx - w / 2, sy - 12, w, 24, 4); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#2a1a0a'; ctx.fillText(txt, sx, sy + 1);
    hits.push({ x: sx - w / 2, y: sy - 12, w, h: 24, fn: () => abrirSheet('lote', l.id) });
  }
  // textos flutuantes
  ctx.font = 'bold 15px system-ui, sans-serif';
  for (let i = floats.length - 1; i >= 0; i--) {
    const f = floats[i], age = (t - f.t0) / 1200;
    if (age > 1) { floats.splice(i, 1); continue; }
    const [sx, sy] = paraTela(f.wx, f.wy);
    ctx.globalAlpha = 1 - age;
    ctx.lineWidth = 3; ctx.strokeStyle = '#1c2b4a'; ctx.strokeText(f.txt, sx, sy - 30 - age * 30);
    ctx.fillStyle = '#fff'; ctx.fillText(f.txt, sx, sy - 30 - age * 30);
    ctx.globalAlpha = 1;
  }
  // neve
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (const f of neve) {
    f.y += f.v / 60; if (f.y > 1.02) { f.y = -0.02; f.x = Math.random(); }
    const x = (f.x + Math.sin(t / 1500 + f.f) * 0.01) * W;
    ctx.fillRect(x, f.y * H, f.r * 1.6, f.r * 1.6);
  }
}
function rr(x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function addFloat(p, txt) {
  const n = def(p).size, [wx, wy] = iso(p.x + n / 2, p.y + n / 2);
  floats.push({ wx, wy, txt, t0: performance.now() });
}

// ---------- entrada (toque, arrastar, pinça, roda) ----------
const ptrs = new Map();
let gesto = null;
cv.addEventListener('pointerdown', e => {
  cv.setPointerCapture(e.pointerId);
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (ptrs.size === 1) gesto = { tipo: 'pan', sx: e.clientX, sy: e.clientY, cx: cam.x, cy: cam.y, moveu: false };
  else if (ptrs.size === 2) {
    const [a, b] = [...ptrs.values()];
    gesto = { tipo: 'pinca', d0: Math.hypot(a.x - b.x, a.y - b.y), z0: cam.z, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, cx: cam.x, cy: cam.y, moveu: true };
  }
});
cv.addEventListener('pointermove', e => {
  if (!ptrs.has(e.pointerId)) return;
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (!gesto) return;
  if (gesto.tipo === 'pan' && ptrs.size === 1) {
    const dx = e.clientX - gesto.sx, dy = e.clientY - gesto.sy;
    if (Math.hypot(dx, dy) > 8) gesto.moveu = true;
    if (gesto.moveu) { cam.x = gesto.cx + dx; cam.y = gesto.cy + dy; limitarCam(); }
  } else if (gesto.tipo === 'pinca' && ptrs.size === 2) {
    const [a, b] = [...ptrs.values()];
    const z = clamp(gesto.z0 * Math.hypot(a.x - b.x, a.y - b.y) / gesto.d0, 0.5, 3);
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    cam.x = mx - (gesto.mx - gesto.cx) * z / gesto.z0; cam.y = my - (gesto.my - gesto.cy) * z / gesto.z0; cam.z = z;
    limitarCam();
  }
});
const fimPtr = e => {
  if (!ptrs.has(e.pointerId)) return;
  ptrs.delete(e.pointerId);
  if (gesto && gesto.tipo === 'pan' && !gesto.moveu && ptrs.size === 0 && e.type === 'pointerup') toque(e.clientX, e.clientY);
  if (ptrs.size === 0) gesto = null;
  else if (ptrs.size === 1) { const [p] = [...ptrs.values()]; gesto = { tipo: 'pan', sx: p.x, sy: p.y, cx: cam.x, cy: cam.y, moveu: true }; }
};
cv.addEventListener('pointerup', fimPtr);
cv.addEventListener('pointercancel', fimPtr);
cv.addEventListener('wheel', e => {
  e.preventDefault();
  const z = clamp(cam.z * (e.deltaY < 0 ? 1.1 : 0.9), 0.5, 3);
  cam.x = e.clientX - (e.clientX - cam.x) * z / cam.z; cam.y = e.clientY - (e.clientY - cam.y) * z / cam.z; cam.z = z;
  limitarCam();
}, { passive: false });
function limitarCam() {
  const [cx, cy] = iso(MAP / 2, MAP / 2);
  const sx = cx * cam.z + cam.x, sy = cy * cam.z + cam.y;
  const mx = MAP * TW / 2 * cam.z * 0.6, my = MAP * TH / 2 * cam.z * 0.8;
  cam.x += clamp(sx, W / 2 - mx, W / 2 + mx) - sx;
  cam.y += clamp(sy, H / 2 - my, H / 2 + my) - sy;
}

function toque(x, y) {
  if (ui.visita) {
    const [tx, ty] = paraTile(x, y), p = ocupacao().get(tx + ',' + ty);
    if (p) toast(`${def(p).emoji} ${nomeP(p, Math.max(1, p.nivel))}${p.nivel ? ' · nível ' + p.nivel : ' (em obra)'}`);
    return;
  }
  if (ui.placing) {
    const [tx, ty] = paraTile(x, y), n = B[ui.placing.t].size;
    ui.placing.x = tx - Math.floor((n - 1) / 2); ui.placing.y = ty - Math.floor((n - 1) / 2);
    atualizarPlacebar();
    return;
  }
  for (let i = hits.length - 1; i >= 0; i--) {
    const h = hits[i];
    if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) { h.fn(); return; }
  }
  const [tx, ty] = paraTile(x, y);
  const wx = (x - cam.x) / cam.z, wy = (y - cam.y) / cam.z;
  const porImg = [...s.predios].sort((a, b) => (b.x + b.y + def(b).size * 2) - (a.x + a.y + def(a).size * 2))
    .find(q => q._r && !def(q).deco && wx >= q._r[0] && wx <= q._r[0] + q._r[2] && wy >= q._r[1] && wy <= q._r[1] + q._r[3]);
  const p = porImg || ocupacao().get(tx + "," + ty);
  if (p) {
    if (p.estado === 'ok' && coletar(p)) return;
    return abrirSheet('predio', p.id);
  }
  if (terra(tx, ty) && !liberado(tx, ty)) { const l = loteDe(tx, ty); if (l) return abrirSheet('lote', l.id); }
  fecharSheet();
}

// ---------- posicionamento ----------
function comecarPosicionar(t) {
  fecharSheet();
  const [cx, cy] = paraTile(W / 2, H / 2), n = B[t].size, occ = ocupacao();
  let melhor = null;
  for (let r = 0; r < MAP && !melhor; r++) {
    for (let dy = -r; dy <= r && !melhor; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      if (!motivoInvalido(t, cx + dx, cy + dy, occ)) { melhor = [cx + dx, cy + dy]; break; }
    }
  }
  if (!melhor) melhor = [cx - Math.floor((n - 1) / 2), cy - Math.floor((n - 1) / 2)];
  ui.placing = { t, x: melhor[0], y: melhor[1] };
  const [px, py] = paraTela(...iso(melhor[0] + n / 2, melhor[1] + n / 2));
  if (px < 40 || px > W - 40 || py < 120 || py > H - 160) centrar(melhor[0] + n / 2, melhor[1] + n / 2);
  $('#nav').hidden = true; $('#placebar').hidden = false;
  atualizarPlacebar();
}
// mover um prédio já construído: usa o mesmo modo de posicionar, começando onde ele está
function comecarMover(p) {
  fecharSheet();
  ui.placing = { t: p.t, x: p.x, y: p.y, mover: p.id, de: [p.x, p.y] };
  $('#nav').hidden = true; $('#placebar').hidden = false;
  atualizarPlacebar();
}
function moverPara(id, x, y) {
  const p = s.predios.find(q => q.id === id);
  if (!p) return false;
  const motivo = motivoInvalido(p.t, x, y, ocupacaoSem(id));
  if (motivo) return toast(motivo, 'erro'), false;
  if (x === p.x && y === p.y) return true;
  p.x = x; p.y = y; delete p._r;
  salvar();
  toast(`${def(p).emoji} ${nomeP(p, Math.max(1, p.nivel))} mudou de lugar.`, 'bom');
  return true;
}
function atualizarPlacebar() {
  if (!ui.placing) return;
  const m = motivoInvalido(ui.placing.t, ui.placing.x, ui.placing.y, occPlacing());
  const dica = ui.placing.mover ? 'Toque no mapa para escolher o lugar · ✓ para confirmar' : 'Toque no mapa para mover · ✓ para construir';
  $('#placeinfo').innerHTML = `<b>${B[ui.placing.t].emoji} ${Array.isArray(B[ui.placing.t].nome) ? B[ui.placing.t].nome[0] : B[ui.placing.t].nome}</b><br><small>${m ? '⚠️ ' + m : dica}</small>`;
  $('#place-ok').disabled = !!m;
}
function pararPosicionar() {
  ui.placing = null;
  $('#nav').hidden = false; $('#placebar').hidden = true;
}

// ---------- interface (HTML) ----------
function toast(msg, tipo = '') {
  const el = document.createElement('div');
  el.className = 'toast ' + tipo; el.textContent = msg;
  $('#toasts').prepend(el);
  while ($('#toasts').children.length > 3) $('#toasts').lastChild.remove();
  setTimeout(() => el.classList.add('sai'), tipo === 'crise' ? 5500 : 3500);
  setTimeout(() => el.remove(), tipo === 'crise' ? 6000 : 4000);
}
function corInd(v) { return v >= 65 ? '#4fbf74' : v >= 40 ? '#e7b84a' : '#e0574f'; }
function atualizarHUD() {
  $('#top').innerHTML = [
    `<div class="chip">${ico('moedas')} ${fmt(s.rec.moedas)}</div>`,
    `<div class="chip">${ico('gemas')} ${fmt(s.rec.gemas)}</div>`,
    `<div class="chip">${ico('madeira')} ${fmt(s.rec.madeira)}</div>`,
    `<div class="chip ${st.fome ? 'alerta' : ''}">${ico('peixe')} ${fmt(s.rec.peixe)}</div>`,
    `<div class="chip">${ico('pop')} ${fmt(s.pop)}/${fmt(st.popMax || 0)}</div>`,
    `<div class="chip">🔨 ${ocupados()}/${s.construtores}</div>`,
  ].join('');
  $('#inds').innerHTML = IND.map(([k, , e]) => {
    const v = s.ind[k], a = st.alvo ? st.alvo[k] : v, seta = a > v + 1 ? '▲' : a < v - 1 ? '▼' : '';
    return `<div class="ind" data-action="cidade"><span>${AICO[k] ? ico(k) : e}</span><div class="bar"><i style="width:${v}%;background:${corInd(v)}"></i></div><small>${Math.round(v)}${seta}</small></div>`;
  }).join('');
}

function abrirSheet(tipo, arg) {
  ui.sheet = tipo; ui.sheetArg = arg; ui.confirmar = null;
  $('#sheet').hidden = false;
  renderSheet();
}
function fecharSheet() { ui.sheet = null; $('#sheet').hidden = true; }
function renderSheet() {
  if (!ui.sheet) return;
  const fn = { construir: sheetConstruir, predio: sheetPredio, lote: sheetLote, cidade: sheetCidade, ranking: sheetRanking, loja: sheetLoja, navio: sheetNavio }[ui.sheet];
  const html = fn(ui.sheetArg);
  if (html === null) return fecharSheet();
  $('#sheet-body').innerHTML = html;
}

function sheetConstruir() {
  const aba = ui.abaConstruir || 'predios';
  const cards = MENU.filter(t => (aba === 'deco') === !!B[t].deco).map(t => {
    const d = B[t], c = custoNivel(t, 1), qtd = contar(t), mx = maxDe(t);
    let motivo = null;
    if (pf() < d.unlock) motivo = `Prefeitura nível ${d.unlock}`;
    else if (qtd >= mx) motivo = mx === 0 ? `Prefeitura nível ${pf() + 1}` : 'Limite atingido';
    const nImg = d.imgs ? d.imgs[0] : d.img;
    const thumb = A[nImg] ? `<img src="${urlDe(nImg)}" alt="">` : d.emoji;
    return `<button class="card ${motivo ? 'off' : ''}" ${motivo ? 'disabled' : ''} data-action="build" data-t="${t}">
      <div class="thumb">${thumb}</div>
      <b>${Array.isArray(d.nome) ? d.nome[0] : d.nome}</b>
      <small>${d.resumo}</small>
      <div class="custo">${custoTxt(c)}</div>
      <small>${ico('relogio')} ${fmtTempo(tempoNivel(t, 1))} · ${qtd}/${mx}</small>
      ${motivo ? `<small class="lock">🔒 ${motivo}</small>` : ''}
    </button>`;
  }).join('');
  const abas = [['predios', '🏠 Prédios'], ['deco', '🎄 Decoração']].map(([k, n]) => `<button class="${aba === k ? 'on' : ''}" data-action="aba-construir" data-k="${k}">${n}</button>`).join('');
  return `<h2>🔨 Construir</h2><p class="sub">Construtores livres: ${s.construtores - ocupados()} de ${s.construtores}</p><div class="seg tabs">${abas}</div><div class="grid">${cards}</div>`;
}

function sheetPredio(id) {
  const p = s.predios.find(x => x.id === id);
  if (!p) return null;
  const d = def(p), linhas = [];
  let html = `<h2>${d.emoji} ${nomeP(p, Math.max(1, p.nivel))} <span class="nv">${p.nivel ? 'Nível ' + p.nivel : 'Em construção'}</span></h2><p class="sub">${d.desc}</p>`;
  if (p.estado === 'obra') {
    const rest = (p.fim - s.clock) / 1000, g = custoAcelerar(rest);
    const tot = p.fim - p.inicio, f = tot > 0 ? clamp(1 - (p.fim - s.clock) / tot, 0, 1) : 1;
    html += `<div class="prog"><i style="width:${f * 100}%"></i></div><p>${ico('relogio')} Faltam <b>${fmtTempo(rest)}</b>${p.nivel ? ` para o nível ${p.alvo}` : ''}</p>
      <button class="btn azul" data-action="acelerar" data-id="${p.id}">${g ? `Acelerar agora · ${ico('gemas')} ${g}` : 'Concluir grátis'}</button>
      <p class="dica">Os últimos 5 minutos de qualquer obra são grátis.</p>`;
    return html;
  }
  if (d.pop) linhas.push(`${ico('pop')} Moradia para <b>${popDe(p)}</b> pessoas`);
  if (d.jobs) linhas.push(`👷 <b>${jobsDe(p)}</b> empregos`);
  const pr = prodDe(p);
  if (pr) linhas.push(`${ico(pr.k)} Produz <b>${(pr.v * (st.mult || 0)).toFixed(1).replace('.', ',')}</b>/min <small>(${Math.round((st.mult || 0) * 100)}% dos trabalhadores${st.greve ? ', greve!' : ''})</small>`);
  if (d.cobre) linhas.push(`📍 Cobre casas num raio de <b>${d.raio + p.nivel - 1}</b> · manutenção ${ico('moedas')} ${d.manut * p.nivel}/min`);
  if (d.fel) linhas.push(`${ico('felicidade')} Felicidade +${Math.round(d.fel * ef(p.nivel))}`);
  if (p.t === 'prefeitura') linhas.push(`${ico('moedas')} Impostos: <b>${(st.impMin || 0).toFixed(1).replace('.', ',')}</b>/min com alíquota de ${Math.round(s.imposto * 100)}%`);
  if (pr || p.t === 'prefeitura') {
    const k = pr ? pr.k : 'moedas';
    linhas.push(`📦 Armazenado: <b>${fmt(p.estoque)}</b> / ${fmt(capDe(p))}`);
    html += `<ul class="linhas">${linhas.map(l => `<li>${l}</li>`).join('')}</ul>
      <button class="btn verde" data-action="coletar" data-id="${p.id}" ${p.estoque < 1 ? 'disabled' : ''}>Coletar ${ico(k)} ${fmt(p.estoque)}</button>`;
  } else {
    html += `<ul class="linhas">${linhas.map(l => `<li>${l}</li>`).join('')}</ul>`;
  }
  if (p.t === 'prefeitura') html += `<button class="btn azul" data-action="cidade">Impostos e indicadores</button>`;
  if (p.t === 'quartel' && p.estado === 'ok') {
    const tr = s.tropas || {}, fila = s.treino || [];
    html += `<h3>Tropas · ${totalTropas()}/${vagas()} vagas · nível ${p.nivel} (+${(p.nivel - 1) * 25}% força)</h3>` + Object.entries(TROPAS).map(([k, T]) => {
      const bloq = p.nivel < T.quartel ? `Quartel nível ${T.quartel}` : totalTropas() >= vagas() ? 'Quartel lotado' : !pode(T.custo) ? 'Recursos insuficientes' : null;
      return `<div class="oferta"><b><img class="ico" src="assets/${T.img}.png" alt="" onerror="this.remove()"> ${T.emoji} ${T.nome} · ${tr[k] || 0} prontos</b>
        <small>⚔️ ${T.atk} · 🛡️ ${T.def} · ❤️ ${T.vida} · ${k === 'arqueiro' ? 'flechas ignoram a defesa' : 'luta corpo a corpo'}</small>
        <div class="custo">${custoTxt(T.custo)} · ${ico('relogio')} ${fmtTempo(T.tempo)}</div>
        <div class="arena-2"><button class="btn" data-action="treinar" data-t="${k}" data-n="1" ${bloq ? 'disabled' : ''}>${bloq || 'Treinar 1'}</button>
        <button class="btn azul" data-action="treinar" data-t="${k}" data-n="5" ${bloq ? 'disabled' : ''}>Treinar 5</button></div></div>`;
    }).join('') + (fila.length ? `<p class="dica">Em treino: ${fila.length} · próximo pronto em ${fmtTempo(Math.max(0, (fila[0].fim - s.clock) / 1000))}</p>` : '');
  }
  if (p.t === 'fronteira' && p.estado === 'ok') {
    const pol = s.politica || 'perguntar';
    html += `<h3>Política de imigração</h3><div class="seg tabs wrap">${[['perguntar', 'Perguntar'], ['aceitar', 'Aceitar todos'], ['triagem', 'Triagem'], ['recusar', 'Recusar']]
      .map(([k, n]) => `<button class="${pol === k ? 'on' : ''}" data-action="politica" data-p="${k}">${n}</button>`).join('')}</div>
      <p class="dica">Triagem e quarentena custam 100 moedas por navio e exigem Clínica e Torre da guarda (sem elas, vira "Aceitar todos").</p>`;
  }
  if (p.parado) html += `<p class="alerta-txt">Parado: sem ${Object.keys(def(p).consome || {}).join(', ')} no estoque.</p>`;
  if (!d.deco) {
    const n = p.nivel + 1;
    if (n <= nivelMax(p)) {
      const mot = bloqueioMelhoria(p);
      const ganho = d.pop ? `${popDe(p)} → ${d.pop[n - 1]} moradores` : pr ? `produção +40%` : p.t === 'prefeitura' ? 'libera prédios, terrenos e +20 💎' : 'efeito +40%';
      html += `<div class="upg"><b>Melhorar para nível ${n}</b><small>${ganho}</small>
        <div class="custo">${custoTxt(custoNivel(p.t, n))} · ${ico('relogio')} ${fmtTempo(tempoNivel(p.t, n))}</div>
        <button class="btn" data-action="melhorar" data-id="${p.id}" ${mot ? 'disabled' : ''}>${mot || 'Melhorar'}</button></div>`;
    } else html += `<p class="dica">Nível máximo no protótipo.</p>`;
  }
  html += `<button class="btn azul" data-action="mover" data-id="${p.id}">↔️ Mudar de lugar</button>`;
  if (p.t !== 'prefeitura') {
    html += ui.confirmar === p.id
      ? `<button class="btn vermelho" data-action="demolir" data-id="${p.id}">Confirmar demolição (sem reembolso)</button>`
      : `<button class="btn link" data-action="pre-demolir" data-id="${p.id}">Demolir</button>`;
  }
  return html;
}

function sheetLote(id) {
  const l = LOTES.find(x => x.id === id), est = s.lotes[id];
  if (!l || (est && est.estado === 'aberto')) return null;
  const tam = `${l.x1 - l.x0 + 1}×${l.y1 - l.y0 + 1}`;
  let html = `<h2>🗺️ ${l.nome}</h2><p class="sub">Terreno de ${tam} tiles coberto por névoa. Explore para expandir a cidade.</p>`;
  if (est && est.estado === 'obra') {
    const rest = (est.fim - s.clock) / 1000, g = custoAcelerar(rest);
    return html + `<p>${ico('relogio')} Exploração termina em <b>${fmtTempo(rest)}</b></p>
      <button class="btn azul" data-action="acelerar-lote" data-id="${id}">${g ? `Acelerar · ${ico('gemas')} ${g}` : 'Concluir grátis'}</button>`;
  }
  const { custo, tempo } = loteCusto(l);
  const mot = exigenciaLote(l) || (ocupados() >= s.construtores ? 'Construtores ocupados' : !pode(custo) ? 'Recursos insuficientes' : null);
  const req = l.req ? [l.req.pf && `Prefeitura nível ${l.req.pf}`, l.req.pop && `${l.req.pop} moradores`].filter(Boolean).join(' e ') : '';
  return html + `<div class="custo">${custoTxt(custo)} · ${ico('relogio')} ${fmtTempo(tempo)}</div>
    <p class="dica">${l.ilha ? `Ilha nova. ${l.dica || ''} Exige ${req}.` : 'Cada terreno explorado deixa o próximo 1,8× mais caro. Você pode explorar 1 terreno por nível da Prefeitura.'}</p>
    <button class="btn" data-action="explorar" data-id="${id}" ${mot ? 'disabled' : ''}>${mot || 'Explorar terreno'}</button>`;
}

function sheetCidade() {
  const inds = IND.map(([k, nome, e]) => {
    const v = s.ind[k], a = st.alvo ? st.alvo[k] : v;
    return `<div class="indl"><div class="indh"><span>${AICO[k] ? ico(k) : e} <b>${nome}</b></span><span>${Math.round(v)} <small>→ ${Math.round(a)}</small></span></div>
      <div class="bar grande"><i style="width:${v}%;background:${corInd(v)}"></i><em style="left:${a}%"></em></div><small>${IND_AJUDA[k]}</small></div>`;
  }).join('');
  const penal = Math.max(0, (s.imposto - 0.10) * 150);
  const conta = on.logado()
    ? (on.temConta
      ? `<p class="conta">☁️ Online como <b>${esc(s.apelido || 'Intendente')}</b> · salvo na nuvem a cada 30 s. Para abrir esta vila em outro aparelho, toque em "Já tenho uma vila" e use seu apelido e aniversário.</p>`
      : '<button class="btn azul" data-action="ir-proteger">🔑 Proteger minha vila (abrir em outros aparelhos)</button>')
    : on.disponivel() ? '<button class="btn azul" data-action="ir-online">☁️ Entrar online (ranking real e vizinhos)</button>' : '<p class="dica">Modo offline.</p>';
  return `<h2>🏛️ ${esc(s.nome)}</h2>${conta}
    <div class="stats">
      <div>${ico('pop')} População<b>${fmt(s.pop)} / ${fmt(st.popMax || 0)}</b></div>
      <div>👷 Empregos<b>${fmt(st.employed || 0)} / ${fmt(st.jobs || 0)}</b></div>
      <div>🚫 Desemprego<b>${Math.round((st.unemp || 0) * 100)}%</b></div>
      <div>${ico('moedas')} Renda<b>${(st.rendaMin || 0).toFixed(1).replace('.', ',')}/min</b></div>
      <div>${ico('peixe')} Consumo<b>${(st.consumo || 0).toFixed(1).replace('.', ',')}/min</b></div>
      <div>🔧 Manutenção<b>${fmt(st.manut || 0)}/min</b></div>
    </div>
    <div class="imposto"><b>Imposto: <span id="imp-v">${Math.round(s.imposto * 100)}%</span></b>
      <input type="range" min="0" max="30" value="${Math.round(s.imposto * 100)}" id="imp">
      <small id="imp-e">${penal ? `Felicidade −${Math.round(penal)}` : 'Até 10% não afeta a Felicidade'}</small></div>
    ${st.fome ? '<p class="alerta-txt">⚠️ Sem peixe! Saúde e Felicidade estão caindo. Construa ou colete o cais de pesca.</p>' : ''}
    <h3>Indicadores</h3>${inds}
    <h3>Opções do protótipo</h3>
    ${INSTALADO() ? '' : '<button class="btn azul" data-action="como-instalar">📲 Colocar o jogo na tela inicial</button>'}
    ${ui.confirmar === 'reset' ? '<button class="btn vermelho" data-action="reset">Confirmar: apagar cidade e recomeçar</button>' : '<button class="btn link" data-action="pre-reset">Recomeçar do zero</button>'}`;
}

function sheetRanking() {
  if (on.logado()) return sheetRankingOnline();
  const cats = [['prosperidade', 'Prosperidade'], ['riqueza', 'Riqueza'], ['seguranca', 'Segurança'], ['saude', 'Saúde']];
  const lista = ranking(ui.rankTab);
  const exp = {
    prosperidade: 'Média geométrica dos indicadores × tamanho (log). Abandonar um indicador derruba sua nota.',
    riqueza: 'Renda por habitante: eficiência, não tamanho.',
    seguranca: 'Indicador de Segurança da cidade.',
    saude: 'Indicador de Saúde da cidade.',
  }[ui.rankTab];
  return `<h2>🏆 Ranking da liga</h2>
    <div class="seg tabs">${cats.map(([k, n]) => `<button class="${ui.rankTab === k ? 'on' : ''}" data-action="rank" data-k="${k}">${n}</button>`).join('')}</div>
    <p class="dica">${exp}</p>
    <ol class="rank">${lista.map((c, i) => `<li class="${c.eu ? 'eu' : ''}"><span class="pos">${i + 1}</span><span class="nm">${c.nome}<small>${ico('pop')} ${fmt(c.pop)}</small></span><b>${Math.round(c.m[ui.rankTab])}</b></li>`).join('')}</ol>
    <p class="dica">Cidades fictícias: entre online (em 🏛️ Cidade) para competir com jogadores de verdade.</p>`;
}

// ---------- online: ranking real, vizinhos, visitas e navios ----------
const EXP_RANK = {
  prosperidade: 'Média geométrica dos indicadores × tamanho (log). Abandonar um indicador derruba sua nota.',
  riqueza: 'Renda por habitante: eficiência, não tamanho.',
  seguranca: 'Indicador de Segurança da cidade.',
  saude: 'Indicador de Saúde da cidade.',
  vizinhos: 'Cidades de outros jogadores, das mais ativas para as menos. Toque para visitar e mandar navios.',
};
async function carregarRanking(cat) {
  ui.rankDados = ui.rankDados || {};
  ui.rankDados[cat] = 'carregando';
  renderSheet();
  try {
    if (on.logado()) await sincronizar();
    ui.rankDados[cat] = cat === 'vizinhos' ? await on.vizinhos() : await on.ranking(cat);
  } catch (e) {
    console.warn(e);
    ui.rankDados[cat] = 'erro';
  }
  renderSheet();
}
// ---------- arena ----------
// força da ilha para os duelos (vem dos prédios de defesa e da população)
// ---------- quartel e tropas ----------
const quartel = () => s.predios.find(p => p.t === 'quartel' && p.estado === 'ok');
const totalTropas = () => Object.values(s.tropas || {}).reduce((a, n) => a + n, 0) + (s.treino || []).length;
const vagas = () => (quartel() ? quartel().nivel * VAGAS_QUARTEL : 0);
function tickTreino() {
  const f = s.treino && s.treino[0];
  if (!f || s.clock < f.fim) return;
  s.treino.shift();
  s.tropas = s.tropas || {};
  s.tropas[f.t] = (s.tropas[f.t] || 0) + 1;
  if (s.treino[0]) s.treino[0].fim = s.clock + TROPAS[s.treino[0].t].tempo * 1000;
  if (ui.pronto && !s.treino.length) toast('🏰 Treino concluído! As tropas estão prontas para a arena.', 'bom');
}
function treinar(t, n = 1) {
  const T = TROPAS[t], q = quartel();
  if (!q || q.nivel < T.quartel) return toast(`Exige Quartel nível ${T.quartel}.`, 'erro');
  for (let i = 0; i < n; i++) {
    if (totalTropas() >= vagas()) return toast('Quartel lotado. Melhore o Quartel para mais vagas.', 'erro');
    if (!pode(T.custo)) return toast('Recursos insuficientes.', 'erro');
    pagar(T.custo);
    s.treino = s.treino || [];
    s.treino.push({ t, fim: s.treino.length ? 0 : s.clock + T.tempo * 1000 });
  }
  salvar();
}
// baixas depois de um duelo: quem perde perde 25% das tropas, quem ganha 10%
function baixas(frac) {
  let perdeu = 0;
  for (const k in s.tropas || {}) { const p = Math.round(s.tropas[k] * frac); s.tropas[k] -= p; perdeu += p; }
  return perdeu;
}

function forcaIlha() {
  const ok = t => s.predios.filter(p => p.t === t && p.estado === 'ok');
  const niv = t => ok(t).reduce((a, p) => a + p.nivel, 0);
  const mult = quartel() ? 1 + 0.25 * (quartel().nivel - 1) : 1, tr = s.tropas || {};
  const soma = (campo, filtro = () => true) => Object.entries(tr).filter(([k]) => filtro(k)).reduce((a, [k, n]) => a + n * TROPAS[k][campo] * mult, 0);
  return {
    ataque: Math.round(12 + niv('guarda') * 3 + niv('bateria_de_canhoes') * 5 + Math.min(20, s.pop / 10) + soma('atk', k => k !== 'arqueiro')),
    flechas: Math.round(soma('atk', k => k === 'arqueiro')),
    defesa: Math.round(Math.min(75, 20 + niv('guarda') * 4 + niv('prisao') * 3 + niv('fronteira') * 2 + s.ind.seguranca / 5 + soma('def') / 4)),
    canhoes: ok('bateria_de_canhoes').length > 0,
    vida: Math.round(100 + Math.min(100, s.pop) + pf() * 10 + soma('vida')),
    tropas: { ...tr },
  };
}
function abrirArena() {
  if (!on.logado()) return toast('Entre online (🏛️ Cidade) para lutar na arena.', 'erro');
  arena.abrir({
    sb: on.cliente(),
    eu: { id: on.cidadeId, nome: s.nome, apelido: s.apelido || 'Capitão' },
    forca: forcaIlha,
    toast,
    tem: (rec, qtd) => (s.rec[rec] || 0) >= qtd,
    recompensar: (venc, aposta, rivalId) => {
      let txtAp = '';
      if (aposta && venc !== 'empate') {
        const q = aposta.qtd, ganhou = venc === 'eu';
        if (aposta.rec === 'gemas' && ui.gemasNuvem) {
          // gemas vivem no servidor: quem perde transfere para quem ganhou
          if (!ganhou) on.transferirGemas(rivalId, q).then(g => { s.rec.gemas = g; atualizarHUD(); }).catch(() => {});
          else setTimeout(atualizarGemas, 4000);
        } else s.rec[aposta.rec] = Math.max(0, (s.rec[aposta.rec] || 0) + (ganhou ? q : -q));
        txtAp = ` · ${ganhou ? '+' : '−'}${q} ${EMOJI[aposta.rec]} da aposta`;
      }
      s.trofeus = Math.max(0, (s.trofeus || 0) + (venc === 'eu' ? 30 : venc === 'ele' ? -15 : 5));
      const m = venc === 'eu' ? 150 * pf() : venc === 'empate' ? 30 * pf() : 0;
      const mortos = baixas(venc === 'ele' ? 0.25 : 0.1);
      if (mortos) txtAp += ` · ${mortos} tropas perdidas`;
      s.rec.moedas += m;
      salvar(); sincronizar(); atualizarHUD();
      return `${venc === 'eu' ? '+30' : venc === 'ele' ? '−15' : '+5'} troféus (total ${s.trofeus}) ${m ? `· +${fmt(m)} moedas` : ''}${txtAp}`;
    },
  });
}
function sheetRankingOnline() {
  const cats = [['prosperidade', 'Prosperidade'], ['riqueza', 'Riqueza'], ['seguranca', 'Segurança'], ['saude', 'Saúde'], ['vizinhos', 'Vizinhos']];
  const dados = (ui.rankDados || {})[ui.rankTab];
  let corpo;
  if (!dados || dados === 'carregando') corpo = '<p class="dica">Carregando…</p>';
  else if (dados === 'erro') corpo = '<p class="alerta-txt">Sem conexão com o servidor agora. Tente de novo em instantes.</p>';
  else if (!dados.length || (ui.rankTab === 'vizinhos' && !dados.length)) corpo = '<p class="dica">Ainda não há outras cidades. Mande o link do jogo para seus amigos!</p>';
  else corpo = `<ol class="rank">${dados.map((c, i) => {
    const eu = c.id === on.cidadeId;
    const val = ui.rankTab === 'vizinhos' ? `${ico('pop')} ${fmt(Number(c.pop) || 0)}` : Math.round(Number(c[ui.rankTab]) || 0);
    return `<li class="${eu ? 'eu' : 'clicavel'}" ${eu ? '' : `data-action="visitar" data-cid="${esc(c.id)}"`}>
      <span class="pos">${ui.rankTab === 'vizinhos' ? '⛵' : i + 1}</span>
      <span class="nm">${esc(c.nome)}<small>${esc(c.apelido)} · Prefeitura ${Number(c.nivel) || 1}${eu ? ' · você' : ''}</small></span><b>${val}</b></li>`;
  }).join('')}</ol>`;
  return `<h2>🏆 Ranking</h2><button class="btn vermelho" data-action="arena">⚔️ Arena ao vivo: desafiar outro capitão</button>
    <div class="seg tabs wrap">${cats.map(([k, n]) => `<button class="${ui.rankTab === k ? 'on' : ''}" data-action="rank" data-k="${k}">${n}</button>`).join('')}</div>
    <p class="dica">${EXP_RANK[ui.rankTab]}</p>${corpo}
    <p class="dica">Toque numa cidade para visitar. As notas são atualizadas a cada 30 s enquanto cada jogador joga.</p>`;
}

// estado de outro jogador: só aceita o que o jogo sabe desenhar
function sanitizar(e) {
  const num = (v, a, b, d = 0) => (Number.isFinite(Number(v)) ? clamp(Number(v), a, b) : d);
  const predios = (Array.isArray(e && e.predios) ? e.predios : []).filter(p => p && B[p.t]).slice(0, 400).map((p, i) => ({
    id: i + 1, t: p.t, x: num(p.x, 0, MAP - 1) | 0, y: num(p.y, 0, MAP - 1) | 0,
    nivel: num(p.nivel, 0, 3) | 0, estado: p.estado === 'obra' ? 'obra' : 'ok', estoque: 0, alvo: num(p.alvo, 1, 3, 1) | 0,
  }));
  if (!predios.some(p => p.t === 'prefeitura')) predios.push({ id: 999, t: 'prefeitura', x: 13, y: 13, nivel: 1, estado: 'ok', estoque: 0 });
  const lotes = {};
  for (const l of LOTES) if (e && e.lotes && e.lotes[l.id] && e.lotes[l.id].estado === 'aberto') lotes[l.id] = { estado: 'aberto' };
  return { ...novoJogo(), predios, lotes, pop: num(e && e.pop, 0, 1e6), copiaDeVisita: true };
}
async function visitar(id) {
  // um toque duplo abria duas visitas ao mesmo tempo, e a segunda guardava a cidade VISITADA
  // como se fosse a casa do jogador; ao voltar, ele ficava com a vila do vizinho
  if (!on.logado() || ui.navegando) return;
  ui.navegando = true;
  toast('⛵ Navegando até a cidade…');
  try {
    const c = await on.cidade(id);
    if (!c || !c.estado) return toast('Cidade não encontrada.', 'erro');
    if (!ui.visita) salvar();
    pararPosicionar();
    fecharSheet();
    if (!ui.minha) ui.minha = s; // a casa só é guardada uma vez, nunca a cidade de outro
    s = sanitizar(c.estado);
    ui.visita = { id: c.id, nome: c.nome, apelido: c.apelido };
    for (const q of ['#nav', '#top', '#inds']) $(q).hidden = true;
    $('#visita').hidden = false;
    $('#visita-nome').textContent = c.nome;
    $('#visita-dono').textContent = 'de ' + c.apelido;
    centrar(15, 15);
  } catch (e) {
    console.warn(e);
    toast('Não foi possível visitar agora.', 'erro');
  } finally { ui.navegando = false; }
}
function voltarParaCasa() {
  if (!ui.visita) return;
  if (ui.minha && !ui.minha.copiaDeVisita) s = ui.minha;
  else { try { s = JSON.parse(localStorage.getItem(SAVE_KEY)) || s; } catch (e) { /* mantém */ } } // segurança extra
  ui.minha = null; ui.visita = null;
  fecharSheet();
  for (const q of ['#nav', '#top', '#inds']) $(q).hidden = false;
  $('#visita').hidden = true;
  sim(0.001);
  centrar(15, 15);
  atualizarHUD();
}
function sheetNavio() {
  if (!ui.visita) return null;
  const meu = ui.minha;
  const temCais = meu.predios.some(p => p.t === 'cais' && p.estado === 'ok');
  const n = ui.navio || (ui.navio = { rec: 'madeira', qtd: 50 });
  const tem = Math.floor(meu.rec[n.rec] || 0);
  const restam = typeof ui.enviadosHoje === 'number' ? 5 - ui.enviadosHoje : null;
  const mot = !temCais ? 'Construa um Cais de pesca na sua cidade' : tem < n.qtd ? 'Você não tem o suficiente' : restam !== null && restam <= 0 ? 'Limite de 5 navios por dia' : null;
  return `<h2>⛵ Enviar navio</h2>
    <p class="sub">Para <b>${esc(ui.visita.nome)}</b>. O navio chega em 10 minutos.${restam !== null ? ` Você ainda pode enviar ${Math.max(0, restam)} hoje.` : ''}</p>
    <div class="seg tabs">${['madeira', 'peixe', 'moedas'].map(r => `<button class="${n.rec === r ? 'on' : ''}" data-action="navio-rec" data-r="${r}">${ico(r)} ${r[0].toUpperCase() + r.slice(1)}</button>`).join('')}</div>
    <div class="seg tabs">${[10, 50, 100, 200].map(q => `<button class="${n.qtd === q ? 'on' : ''}" data-action="navio-qtd" data-q="${q}">${q}</button>`).join('')}</div>
    <p class="dica">Você tem ${ico(n.rec)} ${fmt(tem)}.</p>
    <button class="btn azul" data-action="zarpar" ${mot ? 'disabled' : ''}>${mot || `Zarpar com ${n.qtd} ${n.rec}`}</button>`;
}
async function zarpar() {
  const n = ui.navio, meu = ui.minha;
  if (!ui.visita || !meu || (meu.rec[n.rec] || 0) < n.qtd) return;
  try {
    await on.enviar(ui.visita.id, n.rec, n.qtd);
    meu.rec[n.rec] -= n.qtd;
    ui.enviadosHoje = (ui.enviadosHoje || 0) + 1;
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(meu, (k, v) => (k === '_r' ? undefined : v))); } catch (e) { /* ignora */ }
    toast(`⛵ Navio partiu para ${ui.visita.nome} com ${n.qtd} ${n.rec}! Chega em 10 min.`, 'bom');
    fecharSheet();
  } catch (e) {
    toast(/limite/.test(e.message || '') ? 'Limite de 5 navios por dia atingido.' : 'O navio não conseguiu zarpar. Tente de novo.', 'erro');
  }
}
async function checarPresentes() {
  if (!on.logado() || !$("#codigo-modal").hidden) return;
  try {
    const lista = await on.resgatarPresentes();
    if (!lista.length) return;
    const casa = ui.minha || s, itens = [];
    let total = 0;
    for (const p of lista) {
      const r = p.recurso || 'gemas';
      if (r === 'gemas') { total += p.gemas; continue; }
      if (['moedas', 'madeira', 'peixe'].includes(r)) { registrarCreditos([{ chave: 'p:' + p.id, rec: r, qtd: p.gemas }]); itens.push(`${EMOJI[r]} +${fmt(p.gemas)}`); }
      if (r === 'prefeitura') {
        const pr = casa.predios.find(q => q.t === 'prefeitura'), nv = clamp(p.gemas, 1, B.prefeitura.niveis.length);
        if (pr && pr.nivel < nv) { pr.nivel = nv; pr.estado = 'ok'; delete pr.alvo; casa.pfPremiado = Math.max(casa.pfPremiado || 1, nv); }
        itens.push(`🏛️ Prefeitura nível ${nv}`);
      }
      if (r === 'construtores') { casa.construtores = Math.max(casa.construtores || 2, Math.min(5, p.gemas)); itens.push(`🔨 ${casa.construtores} construtores`); }
      if (r === 'terrenos') { for (const l of LOTES) if (!l.ilha) casa.lotes[l.id] = { estado: 'aberto' }; itens.push('🗺️ terrenos explorados'); }
    }
    if (total) {
      if (ui.gemasNuvem) casa.rec.gemas = await on.minhasGemas(); // o servidor já somou no saldo
      else registrarCreditos(lista.filter(p => (p.recurso || 'gemas') === 'gemas').map(p => ({ chave: 'p:' + p.id, rec: 'gemas', qtd: p.gemas })));
    }
    ui.premioExtra = itens.join(' · ');
    salvar();
    atualizarHUD();
    sincronizar();
    const fundador = lista.find(p => p.tipo === 'fundador');
    mostrarPremio(
      fundador ? '🏆 Você foi premiado!' : '🎁 Você recebeu um presente!',
      fundador ? 'Sua cidade é uma das 5 primeiras do Porto do Farol. Como fundador, você ganhou:' : lista.map(p => p.motivo).filter(Boolean).slice(0, 2).join(' · ') || 'Presente do criador do jogo.',
      total,
    );
  } catch (e) { console.warn(e); }
}
function mostrarPremio(titulo, texto, gemas) {
  $('#premio-titulo').textContent = titulo;
  $('#premio-texto').textContent = texto;
  $('#premio-gemas').innerHTML = (gemas ? `${ico('gemas')} ${fmt(gemas)} gemas` : '') + (ui.premioExtra ? `<small style="display:block;font-size:18px">${esc(ui.premioExtra)}</small>` : '');
  ui.premioExtra = '';
  $('#premio').hidden = false;
}

// ---------- instalar na tela inicial ----------
const INSTALADO = () => (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
const IOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function oferecerInstalacao(forcar = false) {
  if (INSTALADO()) return;
  if (!forcar) {
    try { if (Date.now() - Number(localStorage.getItem('portoDoFarol.instalarDispensado') || 0) < 3 * 86400e3) return; } catch (e) { /* ignora */ }
    if (!$('#entrada').hidden || !$('#premio').hidden) return; // não empilha janelas
  }
  $('#instalar-outro').hidden = true;
  if (ui.installEvt) {
    $('#instalar-android').hidden = false; $('#instalar-ios').hidden = true;
  } else if (IOS()) {
    $('#instalar-android').hidden = true; $('#instalar-ios').hidden = false;
  } else if (forcar) {
    $('#instalar-android').hidden = true; $('#instalar-ios').hidden = true;
    $('#instalar-outro').hidden = false;
  } else return;
  $('#instalar').hidden = false;
}

async function checarNavios() {
  if (!on.logado()) return;
  try {
    const chegaram = await on.receber();
    registrarCreditos(chegaram.map(e => ({ chave: 'n:' + e.id, rec: e.recurso, qtd: e.qtd })));
    for (const e of chegaram) {
      toast(`⛵ Navio de ${e.nomeDe} chegou: +${e.qtd} ${EMOJI[e.recurso]}!`, 'bom');
    }
    if (chegaram.length) salvar();
  } catch (e) { console.warn(e); }
}
function linhaNuvem() {
  const estado = JSON.parse(JSON.stringify({ ...s, lastReal: Date.now(), dispositivo: DISPOSITIVO }, (k, v) => (k === '_r' ? undefined : v)));
  const m = metricas(IND.map(([k]) => s.ind[k]), s.pop, st.rendaMin || 0);
  return {
    // só manda nome e capitão se este aparelho os conhece (nunca sobrescreve com o nome padrão)
    ...(s.nome && s.nome !== 'Porto do Farol' ? { nome: s.nome.slice(0, 24) } : {}),
    ...(s.apelido && s.apelido !== 'Intendente' ? { apelido: s.apelido.slice(0, 20) } : {}),
    estado,
    pop: Math.floor(s.pop), nivel: pf(),
    prosperidade: m.prosperidade, riqueza: m.riqueza, seguranca: m.seguranca, saude: m.saude,
  };
}
let sincronizando = false;
async function sincronizar() {
  if (!on.logado() || ui.visita || sincronizando || puxando || s.copiaDeVisita) return;
  sincronizando = true;
  try { salvar(); await on.salvar(linhaNuvem()); ui.nuvemOk = Date.now(); }
  catch (e) { console.warn('Falha ao salvar na nuvem', e); }
  finally { sincronizando = false; }
}
// ---------- conta: apelido + dia/mês de aniversário ----------
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const limpo = v => String(v || '').trim().replace(/\s+/g, ' ');
function prepararDatas() {
  const d = $('#in-dia'), m = $('#in-mes');
  if (d.options.length) return;
  d.innerHTML = '<option value="">Dia</option>' + Array.from({ length: 31 }, (_, i) => `<option value="${i + 1}">${i + 1}</option>`).join('');
  m.innerHTML = '<option value="">Mês</option>' + MESES.map((n, i) => `<option value="${i + 1}">${n}</option>`).join('');
}
// modo: 'fundar' (vila nova), 'proteger' (vila sem conta), 'entrar' (conta existente), 'recuperar' (esqueci a data)
function mostrarEntrada(modo) {
  prepararDatas();
  ui.enBase = on.logado() ? 'proteger' : 'fundar';
  if (!modo || modo === 'base') modo = ui.enBase;
  ui.enModo = modo;
  const fundar = modo === 'fundar', proteger = modo === 'proteger', entrar = modo === 'entrar', rec = modo === 'recuperar';
  $('#en-titulo').textContent = fundar ? 'Bem-vindo ao Porto do Farol!' : proteger ? 'Proteja sua vila' : rec ? 'Recuperar minha vila' : 'Entrar na minha vila';
  $('#en-sub').textContent = fundar ? 'Dê um nome ao seu porto. Ele vai aparecer no ranking e outros jogadores poderão visitá-lo e mandar navios.'
    : proteger ? 'Crie seu acesso para abrir esta mesma vila no app instalado, no navegador ou em outro celular, sem criar outra.'
    : rec ? 'Digite seu apelido, o código de recuperação e escolha uma nova data de aniversário para entrar.'
    : 'Digite o apelido e a data de aniversário que você usou ao proteger sua vila.';
  $('#en-aba-base').textContent = ui.enBase === 'fundar' ? 'Nova vila' : 'Esta vila';
  $('#en-aba-base').classList.toggle('on', fundar || proteger);
  $('#en-aba-entrar').classList.toggle('on', entrar || rec);
  $('#lb-cidade').hidden = !fundar;
  $('#lb-codigo').hidden = !rec;
  $('#ajuda-apelido').hidden = !(fundar || proteger);
  $('#lb-data').textContent = rec ? 'Nova data (dia e mês do seu aniversário)' : 'Dia e mês do seu aniversário';
  $('#ajuda-data').hidden = entrar;
  $('#bt-esqueci').hidden = !entrar;
  $('#bt-offline').hidden = !fundar;
  $('#bt-entrar').textContent = textoBotaoEntrada();
  if (fundar) $('#in-cidade').value = s.nome && s.nome !== 'Porto do Farol' ? s.nome : '';
  if (!$('#in-apelido').value) $('#in-apelido').value = s.apelido && s.apelido !== 'Intendente' ? s.apelido : '';
  $('#entrada-erro').textContent = '';
  $('#entrada').hidden = false;
}
const textoBotaoEntrada = () => ({ fundar: 'Fundar minha vila', proteger: 'Proteger minha vila', entrar: 'Entrar', recuperar: 'Recuperar e entrar' }[ui.enModo] || 'Continuar');

function erroAmigavel(e) {
  const msg = String((e && (e.message || e.msg)) || e || '');
  const cod = String((e && e.code) || '');
  if (/apelido_em_uso/.test(msg)) return 'Esse apelido já é de outra vila. Se a vila for sua, toque em "Já tenho uma vila".';
  if (/apelido_invalido/.test(msg)) return 'O apelido precisa ter de 2 a 20 letras.';
  if (/data_invalida/.test(msg)) return 'Essa data não existe. Confira o dia e o mês.';
  if (/ja_tem_conta/.test(msg)) return 'Esta vila já está protegida.';
  if (/anonymous/i.test(msg)) return 'O login sem e-mail está desligado no Supabase (Authentication → Sign In / Providers → Allow anonymous sign-ins).';
  if (/permission denied|42501|row-level security/i.test(msg + cod)) return 'O banco recusou o acesso. Rode de novo o arquivo supabase/schema.sql (versão atualizada) no SQL Editor.';
  if (/does not exist|PGRST20[0-9]|schema cache|42P01|42883/i.test(msg + cod)) return 'O banco está desatualizado. Rode o arquivo supabase/schema.sql no SQL Editor.';
  if (/fetch|network|load failed|sem conexão/i.test(msg)) return 'Sem conexão com o servidor. Verifique a internet e tente de novo.';
  return `Não foi possível agora. (detalhe: ${(cod ? cod + ' ' : '') + msg.slice(0, 140)})`;
}
function erroConta(r) {
  if (r.erro === 'nao_encontrado') return 'Não achei nenhuma vila protegida com esse apelido. Confira se digitou igual.';
  if (r.erro === 'bloqueado') {
    const ate = new Date(r.ate), hoje = ate.toDateString() === new Date().toDateString();
    const h = ate.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    return `Muitas tentativas erradas. Por segurança, esta vila só aceita uma nova tentativa ${hoje ? 'às ' + h : 'em ' + ate.toLocaleDateString('pt-BR') + ' às ' + h}.`;
  }
  const resto = Math.max(0, r.restantes ?? 0);
  const quem = r.erro === 'codigo' ? 'Código de recuperação errado.' : 'Data de aniversário errada.';
  return `${quem} ${resto === 1 ? 'Resta 1 tentativa' : `Restam ${resto} tentativas`} antes de bloquear por um tempo.`;
}

async function entrarOnline() {
  const erro = t => ($('#entrada-erro').textContent = t);
  const modo = ui.enModo || 'fundar';
  const nome = limpo($('#in-cidade').value);
  const apelido = limpo($('#in-apelido').value);
  const dia = Number($('#in-dia').value), mes = Number($('#in-mes').value);
  const codigo = limpo($('#in-codigo').value);
  if (modo === 'fundar' && (nome.length < 3 || nome.length > 24)) return erro('O nome da cidade precisa ter de 3 a 24 letras.');
  if (apelido.length < 2 || apelido.length > 20) return erro('O apelido precisa ter de 2 a 20 letras.');
  if (!dia || !mes) return erro('Escolha o dia e o mês do seu aniversário.');
  if (modo === 'recuperar' && codigo.replace(/[^a-z0-9]/gi, '').length < 8) return erro('Digite o código de recuperação completo (FAROL-XXXX-XXXX).');
  const bt = $('#bt-entrar');
  bt.disabled = true; bt.textContent = 'Aguarde…'; erro('');
  try {
    if (!on.disponivel()) throw new Error('sem conexão');
    if (modo === 'entrar' || modo === 'recuperar') {
      ui.pendente = { apelido, dia, mes, codigo: modo === 'recuperar' ? codigo : null };
      const r = await on.entrarConta(apelido, dia, mes, 'verificar', ui.pendente.codigo);
      if (!r || !r.ok) return erro(erroConta(r || {}));
      if (r.conflito) return mostrarEscolha(r);
      return await carregarDaConta(modo === 'recuperar' ? 'Vila recuperada! Use a nova data nas próximas vezes.' : null);
    }
    // fundar ou proteger
    await on.garantirSessao();
    if (!(await on.apelidoLivre(apelido))) return erro(erroAmigavel(new Error('apelido_em_uso')));
    if (modo === 'fundar') s.nome = nome;
    s.apelido = apelido; delete s.offline; salvar();
    await on.salvar(linhaNuvem()); // funda (se ainda não existe) ou atualiza a vila na nuvem
    const cod = await on.criarConta(apelido, dia, mes);
    $('#entrada').hidden = true;
    mostrarCodigo(cod); // presentes e navios aparecem depois que o jogador guardar o código
    toast(modo === 'fundar' ? `🏛️ ${s.nome} foi fundada! Agora você aparece no ranking.` : '🔑 Vila protegida! Entre nela em qualquer aparelho com seu apelido e aniversário.', 'bom');
  } catch (e) {
    console.warn(e);
    erro(erroAmigavel(e));
  } finally {
    bt.disabled = false; bt.textContent = textoBotaoEntrada();
  }
}
const nivelVila = c => (Number(c.pop) || 0) + (Number(c.nivel) || 1) * 50;
function mostrarEscolha(r) {
  const opc = [['conta', r.conta, 'Vila da sua conta'], ['aparelho', r.aparelho, 'Vila deste aparelho']];
  const melhor = nivelVila(r.conta) >= nivelVila(r.aparelho) ? 'conta' : 'aparelho';
  $('#escolha-lista').innerHTML = opc.map(([k, c, rot]) => {
    const quando = c.atualizado_em ? new Date(c.atualizado_em).toLocaleDateString('pt-BR') : '';
    return `<button class="btn ${k === melhor ? 'verde' : 'azul'}" data-action="escolher" data-acao="${k}">
      <span>${esc(c.nome)} ${k === melhor ? '<span class="selo">⭐ mais desenvolvida</span>' : ''}</span>
      <small>${rot} · 👥 ${fmt(c.pop || 0)} moradores · Prefeitura ${Number(c.nivel) || 1}${quando ? ' · salva em ' + quando : ''}</small></button>`;
  }).join('');
  $('#escolha-erro').textContent = '';
  $('#entrada').hidden = true;
  $('#escolha').hidden = false;
}
async function escolherVila(acao) {
  const p = ui.pendente;
  if (!p) return;
  $('#escolha-lista').querySelectorAll('button').forEach(b => { b.disabled = true; });
  try {
    const r = await on.entrarConta(p.apelido, p.dia, p.mes, acao, p.codigo);
    if (!r || !r.ok) { $('#escolha-erro').textContent = erroConta(r || {}); return; }
    $('#escolha').hidden = true;
    await carregarDaConta(acao === 'conta' ? 'A outra vila foi apagada. Agora só existe esta.' : 'Esta vila foi mantida na sua conta e a cópia foi apagada.');
  } catch (e) {
    console.warn(e);
    $('#escolha-erro').textContent = erroAmigavel(e);
  } finally {
    $('#escolha-lista').querySelectorAll('button').forEach(b => { b.disabled = false; });
  }
}
// troca a vila deste aparelho pela que está salva na conta
async function carregarDaConta(extra) {
  const c = await on.minhaCidade();
  if (c && c.estado) {
    s = c.estado;
    aplicarCreditos(s);
    progressoOffline();
    sim(0.001);
  }
  if (c) { s.nome = c.nome; s.apelido = c.apelido; }
  delete s.offline;
  ui.pendente = null;
  salvar();
  centrar(15, 15);
  fecharSheet();
  $('#entrada').hidden = true;
  $('#escolha').hidden = true;
  atualizarHUD();
  toast(`☁️ Bem-vindo de volta à ${s.nome}!${extra ? ' ' + extra : ''}`, 'bom');
  await depoisDeEntrar();
}
async function depoisDeEntrar() {
  await atualizarGemas();
  await checarPresentes();
  checarNavios();
  on.enviadosHoje().then(n => { ui.enviadosHoje = n; }).catch(() => {});
}
function mostrarCodigo(cod) {
  ui.codigo = cod;
  $('#codigo-txt').textContent = cod;
  $('#codigo-modal').hidden = false;
}
// Ao voltar para o app: se outro aparelho salvou depois, carrega a versão mais nova.
let puxando = false;
async function puxarNuvem() {
  if (!on.logado() || ui.visita || puxando) return;
  puxando = true;
  const base = ui.ocultoEm || s.lastReal || 0;
  try {
    const c = await on.minhaCidade();
    // só puxa se quem salvou foi OUTRO aparelho (a cópia deste aparelho nunca é mais nova que a local)
    if (c && c.estado && c.estado.dispositivo !== DISPOSITIVO && (c.estado.lastReal || 0) > base + 5000) {
      s = c.estado; s.nome = c.nome; s.apelido = c.apelido;
      aplicarCreditos(s);
      progressoOffline(); sim(0.001); salvar(); atualizarHUD();
      toast('☁️ Carreguei o progresso mais recente do seu outro aparelho.', 'bom');
    }
  } catch (e) { console.warn(e); } finally { puxando = false; }
}
async function iniciarOnline() {
  if (!(await on.iniciar())) return;
  if (on.usuario && !on.contaLida) {
    // servidor fora do ar agora: joga com o que está salvo e tenta de novo depois, sem pedir para fundar outra vila
    toast('Sem conexão com o servidor. Seu progresso fica salvo e sincroniza quando a conexão voltar.');
    const tentar = setInterval(async () => { if (await on.tentarLerConta()) { clearInterval(tentar); iniciarOnline(); } }, 30000);
    return;
  }
  if (on.logado()) {
    try {
      const c = await on.minhaCidade();
      if (c && c.estado && c.estado.dispositivo !== DISPOSITIVO && (c.estado.lastReal || 0) > (s.lastReal || 0) + 10000) {
        s = c.estado;
        aplicarCreditos(s);
        progressoOffline();
        sim(0.001);
        toast('☁️ Cidade carregada da nuvem.', 'bom');
      }
      if (c) { s.nome = c.nome; s.apelido = c.apelido; }
      await sincronizar();
    } catch (e) { console.warn(e); }
    if (!on.temConta) mostrarEntrada('proteger'); // vilas antigas: criar o acesso com apelido + aniversário
  } else if (!s.offline) {
    mostrarEntrada();
  }
  setInterval(sincronizar, 30000);
  setInterval(() => { checarNavios(); checarPresentes(); }, 60000);
  await atualizarGemas();
  checarNavios();
  await checarPresentes();
  setTimeout(() => oferecerInstalacao(), 2500);
  try { if (on.logado()) ui.enviadosHoje = await on.enviadosHoje(); } catch (e) { /* ignora */ }
}

function sheetLoja() {
  const hoje = new Date().toDateString();
  if (s.anuncios.dia !== hoje) s.anuncios = { dia: hoje, n: 0 };
  const custoC = 250 * (s.construtores - 1);
  return `<h2>💎 Loja</h2>
    <p class="aviso">🚧 A loja ainda não abriu: as compras serão liberadas em breve. Por enquanto, ganhe gemas com anúncios e presentes.</p>
    <div class="oferta"><b>Pacote do Intendente</b><small>500 💎 + skin exclusiva da Prefeitura · uma vez só</small><button class="btn embreve" data-action="em-breve">R$ 9,90 · em breve</button></div>
    <div class="grid">${PACOTES.map(p => `<div class="card"><div class="thumb">${ico('gemas') ? `<span class="gema-g">${ico('gemas')}</span>` : '💎'}</div><b>${p.gemas} gemas</b><small>${p.nome}${p.bonus ? ' · ' + p.bonus : ''}</small><button class="btn embreve" data-action="em-breve">${p.preco} · em breve</button></div>`).join('')}</div>
    <h3>Grátis</h3>
    <div class="oferta"><b>Assistir anúncio</b><small>+5 💎 · ${8 - s.anuncios.n} restantes hoje (simulado)</small>
      <button class="btn verde" data-action="anuncio" ${s.anuncios.n >= 8 ? 'disabled' : ''}>Assistir</button></div>
    <h3>Construtores</h3>
    <div class="oferta"><b>Contratar construtor nº ${s.construtores + 1}</b><small>Mais obras ao mesmo tempo</small>
      <button class="btn azul" data-action="construtor" ${s.construtores >= 5 || s.rec.gemas < custoC ? 'disabled' : ''}>${s.construtores >= 5 ? 'Máximo' : `${ico('gemas')} ${custoC}`}</button></div>
    <h3>Em breve</h3>
    <div class="oferta"><b>Passe de Inverno</b><small>40 níveis · skins e decorações exclusivas · R$ 27,90</small></div>
    <div class="oferta"><b>Clube do Prefeito</b><small>40 💎/dia, construtor extra, +20% armazém · R$ 19,90/mês</small></div>`;
}

// ---------- ações dos botões ----------
document.addEventListener('click', e => {
  const b = e.target.closest('[data-action]');
  if (!b || b.disabled) return;
  const a = b.dataset.action, id = Number(b.dataset.id);
  const p = s.predios.find(x => x.id === id);
  switch (a) {
    case 'construir': return abrirSheet('construir');
    case 'cidade': return abrirSheet('cidade');
    case 'arena': fecharSheet(); return abrirArena();
    case 'ranking': abrirSheet('ranking'); if (on.logado()) carregarRanking(ui.rankTab); return;
    case 'entrar': return entrarOnline();
    case 'en-modo': return mostrarEntrada(b.dataset.m);
    case 'escolher': return escolherVila(b.dataset.acao);
    case 'escolha-cancelar': $('#escolha').hidden = true; ui.pendente = null; return mostrarEntrada('entrar');
    case 'codigo-copiar':
      try { navigator.clipboard.writeText(ui.codigo || ''); toast('📋 Código copiado. Guarde num lugar seguro.', 'bom'); } catch (e) { toast('Não deu para copiar: tire um print da tela.'); }
      return;
    case 'codigo-ok': $('#codigo-modal').hidden = true; depoisDeEntrar().finally(() => setTimeout(() => oferecerInstalacao(), 800)); return;
    case 'ir-proteger': fecharSheet(); return mostrarEntrada('proteger');
    case 'offline': {
      const n = $('#in-cidade').value.trim().replace(/\s+/g, ' '), a = $('#in-apelido').value.trim().replace(/\s+/g, ' ');
      if (n.length >= 3) s.nome = n.slice(0, 24);
      if (a.length >= 2) s.apelido = a.slice(0, 20);
    }
      s.offline = true; salvar(); $('#entrada').hidden = true; toast('Jogando offline. Você pode entrar online depois em 🏛️ Cidade.'); setTimeout(() => oferecerInstalacao(), 1200); return;
    case 'evento': return decidirEvento(b.dataset.op);
    case 'treinar': treinar(b.dataset.t, Number(b.dataset.n)); break;
    case 'evento-depois': $('#evento').hidden = true; return;
    case 'politica': s.politica = b.dataset.p; toast('Política de imigração atualizada.', 'bom'); break;
    case 'premio-ok': $('#premio').hidden = true; setTimeout(() => oferecerInstalacao(), 800); return;
    case 'instalar-agora':
      if (ui.installEvt) { ui.installEvt.prompt(); ui.installEvt.userChoice.then(r => { if (r.outcome === 'accepted') toast('📲 Instalado! O ícone está na sua tela inicial.', 'bom'); }).catch(() => {}); ui.installEvt = null; }
      $('#instalar').hidden = true; return;
    case 'instalar-depois':
      try { localStorage.setItem('portoDoFarol.instalarDispensado', String(Date.now())); } catch (e) { /* ignora */ }
      $('#instalar').hidden = true; return;
    case 'como-instalar': fecharSheet(); return oferecerInstalacao(true);
    case 'em-breve': toast('🚧 As compras ainda não estão disponíveis. Em breve!'); return;
    case 'ir-online': fecharSheet(); return mostrarEntrada();
    case 'visitar': return visitar(b.dataset.cid);
    case 'voltar': return voltarParaCasa();
    case 'navio': return abrirSheet('navio');
    case 'navio-rec': ui.navio.rec = b.dataset.r; break;
    case 'navio-qtd': ui.navio.qtd = Number(b.dataset.q); break;
    case 'zarpar': return zarpar();
    case 'loja': return abrirSheet('loja');
    case 'close': return fecharSheet();
    case 'build': return comecarPosicionar(b.dataset.t);
    case 'place-ok':
      if (ui.placing && (ui.placing.mover ? moverPara(ui.placing.mover, ui.placing.x, ui.placing.y) : iniciarConstrucao(ui.placing.t, ui.placing.x, ui.placing.y))) pararPosicionar();
      return;
    case 'place-cancel': return pararPosicionar();
    case 'acelerar': if (p) acelerar(p); break;
    case 'acelerar-lote': { const l = s.lotes[b.dataset.id]; if (l) acelerar(l); break; }
    case 'coletar': if (p) coletar(p); break;
    case 'melhorar': if (p) melhorar(p); break;
    case 'mover': if (p) return comecarMover(p); break;
    case 'pre-demolir': ui.confirmar = id; break;
    case 'demolir': if (p) return demolir(p); break;
    case 'explorar': return explorar(LOTES.find(l => l.id === b.dataset.id));
    case 'aba-construir': ui.abaConstruir = b.dataset.k; break;
    case 'rank': ui.rankTab = b.dataset.k; if (on.logado()) return carregarRanking(ui.rankTab); break;
    case 'pre-reset': ui.confirmar = 'reset'; break;
    case 'reset': {
      const tinha = on.temConta;
      try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* ignora */ }
      on.sair().catch(() => {}).finally(() => { if (on.disponivel()) setTimeout(() => mostrarEntrada('fundar'), 300); });
      s = novoJogo(); equilibrar(); centrar(15, 15); fecharSheet();
      toast(tinha ? 'Nova cidade neste aparelho. A antiga continua salva na sua conta.' : 'Nova cidade fundada!', 'bom');
      return;
    }

    case 'anuncio':
      if (ui.gemasNuvem && on.logado()) {
        on.gemasAnuncio().then(g => { s.anuncios.n++; s.rec.gemas = g; toast('+5 💎 (anúncio simulado)', 'bom'); salvar(); renderSheet(); atualizarHUD(); })
          .catch(e => toast(/limite/.test(e.message || '') ? 'Você já viu os 8 anúncios de hoje.' : 'Sem conexão com o servidor.', 'erro'));
        return;
      }
      s.anuncios.n++; s.rec.gemas += 5; toast('+5 💎 (anúncio simulado)', 'bom'); break;
    case 'construtor': {
      const c = 250 * (s.construtores - 1);
      if (s.construtores >= 5) break;
      gastarGemas(c, 'construtor').then(ok => {
        if (!ok) return;
        s.construtores++;
        toast(`Novo construtor contratado! Agora são ${s.construtores}.`, 'bom');
        salvar(); renderSheet(); atualizarHUD();
      });
      return;
    }
  }
  salvar();
  renderSheet();
  atualizarHUD();
});
document.addEventListener('input', e => {
  if (e.target.id !== 'imp') return;
  s.imposto = Number(e.target.value) / 100;
  const pen = Math.max(0, (s.imposto - 0.10) * 150);
  $('#imp-v').textContent = Math.round(s.imposto * 100) + '%';
  $('#imp-e').textContent = pen ? `Felicidade −${Math.round(pen)}` : 'Até 10% não afeta a Felicidade';
});
document.addEventListener('change', e => { if (e.target.id === 'imp') salvar(); });
$('#sheet').addEventListener('pointerdown', () => { ui.pressionando = true; });
window.addEventListener('pointerup', () => { setTimeout(() => { ui.pressionando = false; }, 50); });
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); ui.installEvt = e; setTimeout(() => oferecerInstalacao(), 2000); });
window.addEventListener('appinstalled', () => { $('#instalar').hidden = true; });
window.addEventListener('resize', () => { resize(); limitarCam(); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { salvar(); ui.ocultoEm = s.lastReal; sincronizar(); }
  else { last = performance.now(); puxarNuvem().finally(async () => { await atualizarGemas(); checarNavios(); checarPresentes(); }); }
});

// ---------- laço principal ----------
let last = performance.now(), acc = 0, ultHUD = 0, ultSave = 0, ultSheet = 0;
function frame(now) {
  const real = Math.min(250, now - last); last = now;
  if (ui.visita) { render(now); requestAnimationFrame(frame); return; }
  const g = real; // tempo sempre em velocidade normal (saves antigos com 10× ou 60× são ignorados)
  s.clock += g; acc += g;
  atualizarMoradores(real / 1000);
  let passos = 0;
  while (acc >= 1000 && passos < 120) { sim(1); acc -= 1000; passos++; }
  if (passos >= 120) acc = 0;
  render(now);
  if (now - ultHUD > 250) { atualizarHUD(); ultHUD = now; }
  if (now - ultSheet > 1000 && ui.sheet && ui.sheet !== 'construir' && !ui.pressionando && document.activeElement?.id !== 'imp') { renderSheet(); ultSheet = now; }
  if (now - ultSave > 5000) { salvar(); ultSave = now; }
  requestAnimationFrame(frame);
}

// ---------- atualizações do app ----------
// Procura versão nova ao abrir e ao voltar para o app. Se chegar logo no início, recarrega sozinho;
// no meio do jogo, só avisa (para não interromper).
const abertoEm = Date.now();
function registrarAtualizacoes() {
  try {
    if (!('serviceWorker' in navigator) || !location.protocol.startsWith('http')) return;
    const tinhaControle = !!navigator.serviceWorker.controller;
    let recarregou = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!tinhaControle || recarregou) return;
      if (Date.now() - abertoEm < 20000) { recarregou = true; salvar(); location.reload(); }
      else toast('✨ Versão nova do jogo instalada! Feche e abra o app para ver as novidades.', 'bom');
    });
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then(reg => {
      reg.update().catch(() => {});
      document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
    }).catch(() => {});
  } catch (e) { /* sem SW */ }
}

async function iniciar() {
  resize();
  await carregarAssets();
  try { await Promise.race([document.fonts.load(`20px ${FONTE}`), new Promise(r => setTimeout(r, 1500))]); } catch (e) { /* segue com a fonte do sistema */ }
  carregar();
  sim(0.01);
  cam.z = clamp(W / (9 * TW), 0.6, 1.3);
  centrar(15, 15);
  atualizarHUD();
  $('#loading').remove();
  requestAnimationFrame(t => { last = t; frame(t); });
  ui.pronto = true; // a partir daqui podem surgir eventos marítimos
  if (s.evento) setTimeout(mostrarEvento, 1500);
  iniciarOnline();
  registrarAtualizacoes();
}
iniciar();
