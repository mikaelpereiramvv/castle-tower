// Arena: duelo ao vivo entre ilhas (Supabase Realtime, sem servidor próprio).
// Lobby com presença -> desafio -> sala privada -> rodadas de 10 s -> resultado.
// Os dois aparelhos calculam o mesmo resultado (mesmas jogadas + sorteio com a mesma semente).
// Ainda sem proteção contra trapaça: cada aparelho informa a própria força.

const RODADA_S = 10, VIDA_BASE = 100, CAIU_S = 15;
const RECURSOS = { moedas: '🪙 Moedas', gemas: '💎 Gemas', madeira: '🪵 Madeira', peixe: '🐟 Peixe' };
const VALORES = [0, 50, 100, 250, 500, 1000];
const apostaTxt = a => (a && a.qtd ? `${a.qtd} ${RECURSOS[a.rec]}` : 'sem aposta');
const JOGADAS = {
  atacar: { nome: 'Atacar', emoji: '⚔️', img: 'arena_atacar' },
  flechas: { nome: 'Flechas', emoji: '🏹', img: 'arena_flechas' },
  defender: { nome: 'Defender', emoji: '🛡️', img: 'arena_defender' },
  canhoes: { nome: 'Canhões', emoji: '💣', img: 'arena_canhoes' },
};

let C;                 // contexto do jogo: { sb, eu, forca, recompensar, toast }
let lobby = null, duelo = null, timer = null;
const $ = q => document.querySelector(q);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// sorteio igual nos dois aparelhos
function sorte(semente) {
  let h = 2166136261;
  for (const ch of semente) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 1000) / 1000;
}

function montarTela() {
  if ($('#arena')) return;
  const d = document.createElement('div');
  d.id = 'arena'; d.hidden = true;
  d.innerHTML = `<div id="arena-campo" hidden></div><div class="arena-caixa">
    <button class="fechar" id="arena-sair" aria-label="Sair">✕</button>
    <div id="arena-corpo"></div></div>`;
  document.body.appendChild(d);
  d.addEventListener('click', e => {
    const b = e.target.closest('[data-arena]');
    if (e.target.id === 'arena-sair') return fechar();
    if (!b || b.disabled) return;
    const a = b.dataset.arena;
    if (a === 'desafiar') desafiar(b.dataset.id);
    if (a === 'aceitar') aceitar();
    if (a === 'recusar') { enviarLobby('resposta', { para: lobby.convite.de.id, ok: false }); lobby.convite = null; telaLobby(); }
    if (a === 'jogada') jogar(b.dataset.j);
    if (a === 'ap-rec') { lobby.aposta.rec = b.dataset.v; telaLobby(); }
    if (a === 'ap-qtd') { lobby.aposta.qtd = Number(b.dataset.v); telaLobby(); }
    if (a === 'voltar') { sairDuelo(); $('#arena').classList.remove('em-duelo'); desenharCampo(null); telaLobby(); }
  });
}

export async function abrir(ctx) {
  C = ctx;
  montarTela();
  $('#arena').hidden = false;
  corpo('<h2>⚔️ Arena</h2><p class="sub">Entrando no porto da arena…</p>');
  if (lobby) return telaLobby();
  const sb = C.sb;
  lobby = { canal: sb.channel('arena-lobby', { config: { presence: { key: C.eu.id } } }), gente: {}, convite: null, esperando: null, aposta: { rec: 'moedas', qtd: 100 } };
  lobby.canal
    .on('presence', { event: 'sync' }, () => {
      const st = lobby.canal.presenceState(); lobby.gente = {};
      for (const k in st) if (k !== C.eu.id && st[k][0]) lobby.gente[k] = st[k][0];
      if (!duelo) telaLobby();
    })
    .on('broadcast', { event: 'desafio' }, ({ payload }) => {
      if (payload.para !== C.eu.id) return;
      if (duelo || lobby.convite) return enviarLobby('resposta', { para: payload.de.id, ok: false, ocupado: true });
      lobby.convite = payload; telaLobby();
      try { navigator.vibrate && navigator.vibrate(200); } catch (e) { /* ignora */ }
    })
    .on('broadcast', { event: 'resposta' }, ({ payload }) => {
      if (payload.para !== C.eu.id || !lobby.esperando) return;
      const sala = lobby.esperando; lobby.esperando = null;
      if (!payload.ok) { C.toast(payload.ocupado ? 'Esse capitão já está em outra luta.' : 'O desafio foi recusado.'); return telaLobby(); }
      entrarDuelo(sala.sala, sala.rival, payload.forca, true, sala.aposta);
    })
    .subscribe(async st => {
      if (st === 'SUBSCRIBED') await lobby.canal.track({ ...C.eu, forca: C.forca(), livre: true });
      else if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT') corpo('<h2>⚔️ Arena</h2><p class="alerta-txt">Sem conexão com a arena agora. Tente de novo em instantes.</p>');
    });
}

function fechar() {
  sairDuelo(true);
  $('#arena').classList.remove('em-duelo'); $('#arena-campo').hidden = true;
  if (lobby) { lobby.canal.untrack(); C.sb.removeChannel(lobby.canal); lobby = null; }
  $('#arena').hidden = true;
}
const corpo = html => { $('#arena-corpo').innerHTML = html; };
const enviarLobby = (event, payload) => lobby && lobby.canal.send({ type: 'broadcast', event, payload });
const forcaTxt = f => `⚔️ ${f.ataque} · 🏹 ${f.flechas || 0} · 🛡️ ${f.defesa} · 💣 ${f.canhoes ? 'sim' : 'não'} · ❤️ ${f.vida}`;

function telaLobby() {
  if (!lobby || duelo) return;
  const f = C.forca();
  let html = `<h2>⚔️ Arena ao vivo</h2><p class="sub">Desafie outro capitão que esteja online agora. Cada rodada tem ${RODADA_S} segundos.</p>
    <p class="arena-eu"><b>${esc(C.eu.nome)}</b><br><small>${forcaTxt(f)}</small></p>`;
  const ap = lobby.aposta, falta = ap.qtd && !C.tem(ap.rec, ap.qtd);
  html += `<div class="arena-eu"><b><img class="ico" src="assets/icone_aposta.png" alt=""> Prêmio do duelo</b><small>O vencedor leva o valor apostado pelos dois.</small>
    <div class="seg tabs wrap">${Object.entries(RECURSOS).map(([k, n]) => `<button class="${ap.rec === k ? 'on' : ''}" data-arena="ap-rec" data-v="${k}">${n}</button>`).join('')}</div>
    <div class="seg tabs wrap">${VALORES.map(v => `<button class="${ap.qtd === v ? 'on' : ''}" data-arena="ap-qtd" data-v="${v}">${v || 'Nada'}</button>`).join('')}</div>
    ${falta ? '<small class="erro">Você não tem esse valor.</small>' : ''}</div>`;
  if (lobby.convite) {
    const d = lobby.convite.de, ca = lobby.convite.aposta, naoTem = ca && ca.qtd && !C.tem(ca.rec, ca.qtd);
    html += `<div class="arena-convite"><b>⚔️ ${esc(d.apelido)} (${esc(d.nome)}) desafiou você!</b><small>${forcaTxt(lobby.convite.forca)}</small>
      <small><b>Aposta: ${esc(apostaTxt(ca))}</b>${naoTem ? ' · você não tem esse valor' : ''}</small>
      <div class="arena-2"><button class="btn verde" data-arena="aceitar" ${naoTem ? 'disabled' : ''}>Aceitar</button><button class="btn vermelho" data-arena="recusar">Recusar</button></div></div>`;
  }
  if (lobby.esperando) html += `<p class="dica">Esperando ${esc(lobby.esperando.rival.apelido)} responder…</p>`;
  const lista = Object.values(lobby.gente);
  html += lista.length
    ? `<ol class="rank">${lista.map(g => `<li><span class="pos">⛵</span><span class="nm">${esc(g.nome)}<small>${esc(g.apelido)} · ${forcaTxt(g.forca || {})}</small></span>
        <button class="btn" style="width:auto;margin:0" data-arena="desafiar" data-id="${esc(g.id)}" ${!g.livre || lobby.esperando || falta ? 'disabled' : ''}>${g.livre ? 'Desafiar' : 'Lutando'}</button></li>`).join('')}</ol>`
    : '<p class="dica">Nenhum outro capitão na arena agora. Chame alguém para abrir a Arena ao mesmo tempo que você!</p>';
  corpo(html);
}

function desafiar(id) {
  const rival = lobby.gente[id];
  if (!rival) return;
  const sala = `duelo-${C.eu.id.slice(0, 8)}-${id.slice(0, 8)}-${Date.now().toString(36)}`;
  const aposta = { ...lobby.aposta };
  lobby.esperando = { sala, rival, aposta };
  enviarLobby('desafio', { para: id, de: C.eu, forca: C.forca(), sala, aposta });
  telaLobby();
  setTimeout(() => { if (lobby && lobby.esperando && lobby.esperando.sala === sala) { lobby.esperando = null; C.toast('Sem resposta ao desafio.'); telaLobby(); } }, 30000);
}
function aceitar() {
  const c = lobby.convite; lobby.convite = null;
  enviarLobby('resposta', { para: c.de.id, ok: true, forca: C.forca() });
  entrarDuelo(c.sala, c.de, c.forca, false, c.aposta);
}

// ---------- duelo ----------
function entrarDuelo(sala, rival, forcaRival, souA, aposta) {
  const eu = C.forca();
  duelo = {
    sala, rival, souA, aposta: aposta && aposta.qtd ? aposta : null, r: 1, fim: false, ultimoSinal: Date.now(),
    vida: { eu: eu.vida, ele: forcaRival.vida }, max: { eu: eu.vida, ele: forcaRival.vida },
    forca: { eu, ele: forcaRival }, jogadas: {}, log: [], recarga: { eu: 0, ele: 0 },
  };
  lobby.canal.track({ ...C.eu, forca: eu, livre: false });
  $('#arena').classList.add('em-duelo');
  setTimeout(() => desenharCampo(null), 0);
  duelo.canal = C.sb.channel(sala, { config: { presence: { key: C.eu.id }, broadcast: { self: false } } });
  duelo.canal
    .on('broadcast', { event: 'jogada' }, ({ payload }) => {
      if (!duelo || payload.r !== duelo.r) return;
      duelo.jogadas[payload.r] = { ...(duelo.jogadas[payload.r] || {}), ele: payload.j };
      duelo.ultimoSinal = Date.now(); tentarResolver();
    })
    .on('broadcast', { event: 'oi' }, () => { if (duelo) duelo.ultimoSinal = Date.now(); })
    .on('presence', { event: 'leave' }, ({ key }) => { if (duelo && key === rival.id) setTimeout(checarQueda, CAIU_S * 1000); })
    .subscribe(async st => { if (st === 'SUBSCRIBED') { await duelo.canal.track({ id: C.eu.id }); novaRodada(); } });
  timer = setInterval(tick, 250);
}
function novaRodada() {
  if (!duelo || duelo.fim) return;
  duelo.prazo = Date.now() + RODADA_S * 1000;
  telaDuelo();
}
function jogar(j) {
  if (!duelo || duelo.fim) return;
  const r = duelo.r, atual = duelo.jogadas[r] || {};
  if (atual.eu) return;
  if (j === 'canhoes' && (!duelo.forca.eu.canhoes || duelo.recarga.eu > 0)) return;
  if (j === 'flechas' && !duelo.forca.eu.flechas) return;
  duelo.jogadas[r] = { ...atual, eu: j };
  duelo.canal.send({ type: 'broadcast', event: 'jogada', payload: { r, j } });
  telaDuelo(); tentarResolver();
}
function tick() {
  if (!duelo || duelo.fim) return;
  if (Date.now() % 3000 < 260) duelo.canal.send({ type: 'broadcast', event: 'oi', payload: {} });
  const restam = Math.max(0, Math.ceil((duelo.prazo - Date.now()) / 1000));
  const el = $('#arena-tempo'); if (el) el.textContent = restam + 's';
  const j = duelo.jogadas[duelo.r] || {};
  if (Date.now() > duelo.prazo && !j.eu) jogar('defender');                 // quem não escolhe, defende
  if (Date.now() > duelo.prazo + 5000 && j.eu && !j.ele) { duelo.jogadas[duelo.r].ele = 'defender'; tentarResolver(); }
  checarQueda();
}
function checarQueda() {
  if (duelo && !duelo.fim && Date.now() - duelo.ultimoSinal > CAIU_S * 1000) terminar('eu', 'O rival caiu da conexão.');
}
function tentarResolver() {
  const r = duelo.r, j = duelo.jogadas[r];
  if (!j || !j.eu || !j.ele) return telaDuelo();
  // mesma ordem nos dois aparelhos: A e B
  const lado = duelo.souA ? { A: 'eu', B: 'ele' } : { A: 'ele', B: 'eu' };
  const dano = {};
  for (const [quem, outro] of [['eu', 'ele'], ['ele', 'eu']]) {
    const f = duelo.forca[quem], jo = j[quem], def = j[outro] === 'defender';
    const s = sorte(`${duelo.sala}:${r}:${quem === lado.A ? 'A' : 'B'}`);
    let d = 0;
    if (jo === 'atacar') d = f.ataque * (0.8 + 0.4 * s);
    if (jo === 'canhoes') d = f.ataque * 1.8 * (0.7 + 0.6 * s);
    if (def && jo !== 'flechas') d *= Math.max(0.25, 1 - duelo.forca[outro].defesa / 100);
    if (jo === 'flechas') d = (f.flechas || 0) * 1.2 * (0.8 + 0.4 * s); // flechas passam por cima da defesa
    dano[outro] = Math.round(d);
  }
  for (const q of ['eu', 'ele']) {
    if (j[q] === 'defender') duelo.vida[q] = Math.min(duelo.max[q], duelo.vida[q] + 4);
    duelo.recarga[q] = j[q] === 'canhoes' ? 2 : Math.max(0, duelo.recarga[q] - 1);
    duelo.vida[q] = Math.max(0, duelo.vida[q] - (dano[q] || 0));
  }
  desenharCampo(j);
  duelo.log.unshift(`Rodada ${r}: você ${JOGADAS[j.eu].emoji} ${dano.ele || 0} de dano · ${esc(duelo.rival.apelido)} ${JOGADAS[j.ele].emoji} ${dano.eu || 0}`);
  const fimEu = duelo.vida.eu <= 0, fimEle = duelo.vida.ele <= 0;
  if (fimEu || fimEle || r >= 12) {
    const venc = fimEu && fimEle ? 'empate' : fimEle ? 'eu' : fimEu ? 'ele'
      : duelo.vida.eu / duelo.max.eu > duelo.vida.ele / duelo.max.ele ? 'eu' : duelo.vida.eu / duelo.max.eu < duelo.vida.ele / duelo.max.ele ? 'ele' : 'empate';
    return terminar(venc);
  }
  duelo.r++;
  setTimeout(novaRodada, 1200);
  telaDuelo(true);
}
function terminar(venc, motivo = '') {
  duelo.fim = true;
  clearInterval(timer);
  const premio = C.recompensar(venc, duelo.aposta, duelo.rival.id);
  const titulo = venc === 'eu' ? '<img class="ico" style="width:32px;height:32px" src="assets/icone_trofeu_arena.png" alt=""> Vitória!' : venc === 'ele' ? '💀 Derrota' : '🤝 Empate';
  corpo(`<h2>${titulo}</h2><p class="sub">${motivo}</p><p class="arena-premio">${premio}</p>
    <ol class="arena-log">${duelo.log.slice(0, 6).map(l => `<li>${l}</li>`).join('')}</ol>
    <button class="btn" data-arena="voltar">Voltar ao porto da arena</button>`);
}
function sairDuelo(fechando) {
  clearInterval(timer);
  if (duelo) {
    if (!duelo.fim) C.recompensar('ele', duelo.aposta, duelo.rival.id); // quem foge perde a aposta
    C.sb.removeChannel(duelo.canal); duelo = null;
  }
  if (lobby && !fechando) lobby.canal.track({ ...C.eu, forca: C.forca(), livre: true });
}

// ---------- campo de batalha (tropas sobre a praça) ----------
const TIPOS = [['soldado', '🗡️'], ['arqueiro', '🏹'], ['mosqueteiro', '🔫']];
function exercito(f) {
  const tr = (f && f.tropas) || {};
  let lista = TIPOS.filter(([k]) => tr[k] > 0).map(([k, e]) => ({ k, e, n: tr[k] }));
  if (!lista.length) lista = [{ k: 'soldado', e: '🗡️', n: 0, milicia: true }]; // sem tropas: milícia da vila
  return lista;
}
function ladoHtml(q) {
  return exercito(duelo.forca[q]).map((t, i) => {
    const vis = Math.max(1, Math.min(4, Math.ceil(t.n / 3)));
    const figs = Array.from({ length: vis }, () => `<span class="tropa"><img src="assets/tropa_${t.k}.png" alt="" onerror="this.nextElementSibling.hidden=false;this.remove()"><i hidden>${t.e}</i></span>`).join('');
    return `<div class="fileira" style="--i:${i}">${figs}<b>${t.milicia ? 'milícia' : '×' + t.n}</b></div>`;
  }).join('');
}
function desenharCampo(j) {
  const c = $('#arena-campo');
  if (!duelo) { c.hidden = true; return; }
  c.hidden = false;
  const fx = (q, jo) => !jo ? '' : jo === 'atacar' ? 'avanca' : jo === 'defender' ? 'escudo' : jo === 'flechas' ? 'atira' : 'canhao';
  c.innerHTML = `<div class="exercito eu ${fx('eu', j && j.eu)}">${ladoHtml('eu')}</div>
    <div class="exercito ele ${fx('ele', j && j.ele)}">${ladoHtml('ele')}</div>
    ${j && (j.eu === 'flechas' || j.eu === 'canhoes') ? `<span class="tiro vai">${j.eu === 'flechas' ? '➶➶➶' : '💥'}</span>` : ''}
    ${j && (j.ele === 'flechas' || j.ele === 'canhoes') ? `<span class="tiro volta">${j.ele === 'flechas' ? '➶➶➶' : '💥'}</span>` : ''}`;
}

function barra(q) {
  const v = duelo.vida[q], m = duelo.max[q];
  return `<div class="arena-vida"><i style="width:${(v / m) * 100}%"></i><span>❤️ ${v}/${m}</span></div>`;
}
function telaDuelo(resolveu) {
  if (!duelo || duelo.fim) return;
  const j = duelo.jogadas[duelo.r] || {}, f = duelo.forca.eu;
  const botao = k => {
    const J = JOGADAS[k], off = !!j.eu || (k === 'canhoes' && (!f.canhoes || duelo.recarga.eu > 0)) || (k === 'flechas' && !f.flechas);
    const extra = k === 'canhoes' ? (!f.canhoes ? 'precisa de Bateria' : duelo.recarga.eu ? `recarregando (${duelo.recarga.eu})` : 'dano alto')
      : k === 'flechas' ? (f.flechas ? 'ignora a defesa' : 'treine arqueiros') : k === 'defender' ? 'reduz o dano' : 'soldados';
    return `<button class="btn ${j.eu === k ? 'verde' : ''}" data-arena="jogada" data-j="${k}" ${off ? 'disabled' : ''}>
      <img class="arena-ico" src="assets/${J.img}.png" alt="" onerror="this.remove()">${J.emoji} ${J.nome}<small>${extra}</small></button>`;
  };
  corpo(`<div class="arena-palco">
      <div class="arena-lado"><b>${esc(C.eu.nome)}</b>${barra('eu')}</div>
      <div class="arena-vs"><small>💰 ${esc(apostaTxt(duelo.aposta))}</small>VS<br><span id="arena-tempo">${RODADA_S}s</span><small>Rodada ${duelo.r}</small></div>
      <div class="arena-lado dir"><b>${esc(duelo.rival.nome)}</b>${barra('ele')}</div>
    </div>
    <p class="dica">${j.eu ? (j.ele ? 'Resolvendo…' : `Você escolheu ${JOGADAS[j.eu].nome}. Esperando ${esc(duelo.rival.apelido)}…`) : 'Escolha sua jogada!'}</p>
    <div class="arena-2">${['atacar', 'flechas', 'defender', 'canhoes'].map(botao).join('')}</div>
    <ol class="arena-log ${resolveu ? 'novo' : ''}">${duelo.log.slice(0, 2).map(l => `<li>${l}</li>`).join('')}</ol>`);
}
