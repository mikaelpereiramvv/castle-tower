// Conexão com o Supabase: conta, cidade na nuvem, ranking, visitas e navios.
// A chave "publishable" é pública por natureza; a segurança vem das regras (RLS) no banco.

const SUPABASE_URL = 'https://rrrfdwtdlygfandtcncs.supabase.co';
const SUPABASE_KEY = 'sb_publishable_vGcqqgvTpRZ7zzR6hSYyJw_x4csISB9';

let sb = null;
export let usuario = null;   // sessão deste aparelho (anônima)
export let cidadeId = null;  // cidade que este aparelho joga
export let temConta = false; // a cidade já está protegida por apelido + aniversário?
export let contaLida = false; // conseguimos confirmar no servidor qual vila este aparelho joga?

export function disponivel() { return !!sb; }
export function logado() { return !!(sb && usuario && cidadeId); }

async function lerConta() {
  if (!usuario) { cidadeId = null; temConta = false; contaLida = true; return; }
  const { data, error } = await sb.rpc('minha_conta');
  if (error) throw error;
  contaLida = true;
  cidadeId = (data && data.cidade_id) || null;
  temConta = !!(data && data.tem_conta);
}

export async function iniciar() {
  try {
    if (!window.supabase || !window.supabase.createClient) return false;
    sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'portoDoFarol.auth' },
    });
    const { data } = await sb.auth.getSession();
    usuario = data.session ? data.session.user : null;
    sb.auth.onAuthStateChange((_ev, sessao) => { usuario = sessao ? sessao.user : null; });
    // uma falha de rede aqui NÃO pode parecer "aparelho sem vila" (isso criava portos duplicados)
    for (let i = 0; i < 3 && !contaLida; i++) {
      try { await lerConta(); } catch (e) { console.warn('Não foi possível ler a conta', e); await new Promise(r => setTimeout(r, 1000 * (i + 1))); }
    }
    return true;
  } catch (e) {
    console.warn('Supabase indisponível', e);
    sb = null;
    return false;
  }
}

// Sessão anônima deste aparelho. A vila em si fica ligada à conta (apelido + aniversário).
export async function garantirSessao() {
  if (usuario) return usuario;
  const { data, error } = await sb.auth.signInAnonymously();
  if (error) throw error;
  usuario = data.user;
  await lerConta();
  return usuario;
}

export async function tentarLerConta() {
  try { await lerConta(); } catch (e) { /* tenta de novo depois */ }
  return contaLida;
}

// Sai só neste aparelho: a vila continua salva na conta.
export async function sair() {
  if (!sb) return;
  try { if (usuario) await sb.rpc('sair_deste_aparelho'); } catch (e) { /* ignora */ }
  await sb.auth.signOut();
  usuario = null; cidadeId = null; temConta = false;
}

export async function minhaCidade() {
  if (!cidadeId) return null;
  const { data, error } = await sb.from('cidades').select('nome, apelido, estado, atualizado_em').eq('id', cidadeId).maybeSingle();
  if (error) throw error;
  return data;
}

export async function salvar(linha) {
  const agora = new Date().toISOString();
  if (cidadeId) {
    const { error } = await sb.from('cidades').update({ ...linha, atualizado_em: agora }).eq('id', cidadeId);
    if (error) throw error;
    return;
  }
  // primeira vez: funda a cidade (o banco recusa se este aparelho já joga outra)
  if (!contaLida && !(await tentarLerConta())) throw new Error('sem conexão: não foi possível confirmar a conta');
  if (cidadeId) return salvar(linha);
  if (!linha.nome || !linha.apelido) throw new Error('nome da vila ausente');
  const { error } = await sb.from('cidades').insert({ id: usuario.id, ...linha, atualizado_em: agora });
  if (error) throw error;
  cidadeId = usuario.id;
}

export async function apelidoLivre(apelido) {
  const { data, error } = await sb.rpc('apelido_livre', { p_apelido: apelido });
  if (error) throw error;
  return !!data;
}

// Protege a vila deste aparelho. Devolve o código de recuperação (mostrado uma vez só).
export async function criarConta(apelido, dia, mes) {
  const { data, error } = await sb.rpc('criar_conta', { p_apelido: apelido, p_dia: dia, p_mes: mes });
  if (error) throw error;
  temConta = true;
  return data;
}

// acao: 'verificar' | 'conta' | 'aparelho'. Com codigo, dia/mes viram a nova data.
export async function entrarConta(apelido, dia, mes, acao = 'verificar', codigo = null) {
  await garantirSessao();
  const { data, error } = await sb.rpc('entrar_conta', { p_apelido: apelido, p_dia: dia, p_mes: mes, p_acao: acao, p_codigo: codigo });
  if (error) throw error;
  if (data && data.ok && !data.conflito) { cidadeId = data.cidade_id; temConta = true; }
  return data;
}

const CAMPOS = 'id, nome, apelido, pop, nivel, prosperidade, riqueza, seguranca, saude, atualizado_em';

export async function ranking(cat) {
  const { data, error } = await sb.from('cidades').select(CAMPOS).order(cat, { ascending: false }).limit(50);
  if (error) throw error;
  return data || [];
}

export async function vizinhos() {
  const { data, error } = await sb.from('cidades').select(CAMPOS).neq('id', cidadeId || usuario.id).order('atualizado_em', { ascending: false }).limit(30);
  if (error) throw error;
  return data || [];
}

export async function cidade(id) {
  const { data, error } = await sb.from('cidades').select('id, nome, apelido, estado').eq('id', id).maybeSingle();
  if (error) throw error;
  return data;
}

export async function enviar(para, recurso, qtd) {
  const { data, error } = await sb.rpc('enviar_navio', { p_para: para, p_recurso: recurso, p_qtd: qtd });
  if (error) throw error;
  return data;
}

// Navios que já chegaram, com o nome da cidade que enviou
export async function receber() {
  const { data, error } = await sb.rpc('receber_navios');
  if (error) throw error;
  const lista = data || [];
  if (!lista.length) return [];
  const ids = [...new Set(lista.map(e => e.de))];
  const { data: nomes } = await sb.from('cidades').select('id, nome').in('id', ids);
  const mapa = Object.fromEntries((nomes || []).map(c => [c.id, c.nome]));
  return lista.map(e => ({ ...e, nomeDe: mapa[e.de] || 'uma cidade vizinha' }));
}

// Navios que eu enviei hoje (para mostrar quantos ainda posso mandar)
export async function enviadosHoje() {
  const desde = new Date(Date.now() - 86400e3).toISOString();
  const { count, error } = await sb.from('envios').select('id', { count: 'exact', head: true }).eq('de', cidadeId).gt('criado_em', desde);
  if (error) throw error;
  return count || 0;
}

// Presentes de gemas pendentes (fundador ou enviados pelo criador do jogo)
export async function resgatarPresentes() {
  const { data, error } = await sb.rpc('resgatar_presentes');
  if (error) throw error;
  return data || [];
}

// ---------- Gemas: o saldo fica no servidor ----------
async function rpcNumero(nome, args) {
  const { data, error } = await sb.rpc(nome, args);
  if (error) throw error;
  if (data === null || data === undefined || !Number.isFinite(Number(data))) throw new Error('resposta inválida de ' + nome);
  return Number(data);
}
export const minhasGemas = () => rpcNumero('minhas_gemas');
export const gastarGemas = (qtd, motivo) => rpcNumero('gastar_gemas', { p_qtd: qtd, p_motivo: motivo });
export const gemasAnuncio = () => rpcNumero('gemas_anuncio');
export const gemasPrefeitura = nivel => rpcNumero('gemas_prefeitura', { p_nivel: nivel });

export const cliente = () => sb;
export const transferirGemas = (para, qtd) => rpcNumero('transferir_gemas', { p_para: para, p_qtd: qtd });
