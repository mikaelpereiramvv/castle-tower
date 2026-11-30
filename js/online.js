// Conexão com o Supabase: conta, cidade na nuvem, ranking, visitas e navios.
// A chave "publishable" é pública por natureza; a segurança vem das regras (RLS) no banco.

const SUPABASE_URL = 'https://rrrfdwtdlygfandtcncs.supabase.co';
const SUPABASE_KEY = 'sb_publishable_vGcqqgvTpRZ7zzR6hSYyJw_x4csISB9';

let sb = null;
export let usuario = null;

export function disponivel() { return !!sb; }
export function logado() { return !!(sb && usuario); }

export async function iniciar() {
  try {
    if (!window.supabase || !window.supabase.createClient) return false;
    sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'portoDoFarol.auth' },
    });
    const { data } = await sb.auth.getSession();
    usuario = data.session ? data.session.user : null;
    sb.auth.onAuthStateChange((_ev, sessao) => { usuario = sessao ? sessao.user : null; });
    return true;
  } catch (e) {
    console.warn('Supabase indisponível', e);
    sb = null;
    return false;
  }
}

// Conta sem e-mail (login anônimo): o jogador só escolhe o nome da cidade.
export async function entrar(nome, apelido) {
  const { data, error } = await sb.auth.signInAnonymously({ options: { data: { nome, apelido } } });
  if (error) throw error;
  usuario = data.user;
  return usuario;
}

export async function sair() { if (sb) await sb.auth.signOut(); usuario = null; }

export async function minhaCidade() {
  const { data, error } = await sb.from('cidades').select('nome, apelido, estado, atualizado_em').eq('id', usuario.id).maybeSingle();
  if (error) throw error;
  return data;
}

export async function salvar(linha) {
  const { error } = await sb.from('cidades').upsert({ id: usuario.id, ...linha, atualizado_em: new Date().toISOString() });
  if (error) throw error;
}

const CAMPOS = 'id, nome, apelido, pop, nivel, prosperidade, riqueza, seguranca, saude, atualizado_em';

export async function ranking(cat) {
  const { data, error } = await sb.from('cidades').select(CAMPOS).order(cat, { ascending: false }).limit(50);
  if (error) throw error;
  return data || [];
}

export async function vizinhos() {
  const { data, error } = await sb.from('cidades').select(CAMPOS).neq('id', usuario.id).order('atualizado_em', { ascending: false }).limit(30);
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
  const { count, error } = await sb.from('envios').select('id', { count: 'exact', head: true }).eq('de', usuario.id).gt('criado_em', desde);
  if (error) throw error;
  return count || 0;
}

// Presentes de gemas pendentes (fundador ou enviados pelo criador do jogo)
export async function resgatarPresentes() {
  const { data, error } = await sb.rpc('resgatar_presentes');
  if (error) throw error;
  return data || [];
}
