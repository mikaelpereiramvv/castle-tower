-- =====================================================================
-- Porto do Farol — banco de dados do protótipo online (Supabase)
-- Como usar: Supabase → SQL Editor → New query → cole TUDO → Run.
-- Pode rodar de novo sem problema (o script é idempotente).
-- =====================================================================

-- Criptografia para guardar o PIN (aniversário) só como hash
create extension if not exists pgcrypto with schema extensions;

-- ---------- Cidades: uma por jogador ----------
create table if not exists public.cidades (
  id            uuid primary key default auth.uid(),
  nome          text not null check (char_length(nome) between 3 and 24),
  apelido       text not null check (char_length(apelido) between 2 and 20),
  estado        jsonb not null,
  pop           integer not null default 0 check (pop between 0 and 1000000),
  nivel         smallint not null default 1 check (nivel between 1 and 20),
  prosperidade  real not null default 0,
  riqueza       real not null default 0,
  seguranca     real not null default 0,
  saude         real not null default 0,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  constraint estado_tamanho check (pg_column_size(estado) < 300000)
);

-- A cidade não depende mais da conta anônima que a criou: ela pertence à conta
-- (apelido + aniversário) e pode ser aberta em vários aparelhos.
do $$
declare r record;
begin
  for r in select conname from pg_constraint
            where conrelid = 'public.cidades'::regclass and contype = 'f' and confrelid = 'auth.users'::regclass
  loop
    execute format('alter table public.cidades drop constraint %I', r.conname);
  end loop;
end $$;

-- ---------- Acessos: qual cidade cada aparelho (sessão) está jogando ----------
-- O PWA, o Safari e outro celular são sessões diferentes; todas podem apontar para a mesma cidade.
create table if not exists public.acessos (
  uid        uuid primary key references auth.users (id) on delete cascade,
  cidade_id  uuid not null references public.cidades (id) on delete cascade,
  criado_em  timestamptz not null default now()
);
create index if not exists acessos_cidade on public.acessos (cidade_id);
alter table public.acessos enable row level security;
grant select on public.acessos to authenticated;
drop policy if exists "jogador ve o proprio acesso" on public.acessos;
create policy "jogador ve o proprio acesso" on public.acessos
  for select to authenticated using (uid = (select auth.uid()));

-- Cidades que já existiam: o aparelho que criou continua com acesso
insert into public.acessos (uid, cidade_id)
select c.id, c.id from public.cidades c
 where exists (select 1 from auth.users u where u.id = c.id)
on conflict (uid) do nothing;

-- Cidade que este aparelho está jogando (ou null)
create or replace function public.minha_cidade()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select cidade_id from public.acessos where uid = auth.uid();
$$;
revoke all on function public.minha_cidade() from public, anon;
grant execute on function public.minha_cidade() to authenticated;

-- Ao fundar uma cidade, o aparelho que fundou ganha acesso a ela
create or replace function public.registrar_acesso()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null then
    insert into public.acessos (uid, cidade_id) values (auth.uid(), new.id)
    on conflict (uid) do update set cidade_id = excluded.cidade_id;
  end if;
  return new;
end;
$$;
revoke all on function public.registrar_acesso() from public, anon, authenticated;
drop trigger if exists registrar_acesso on public.cidades;
create trigger registrar_acesso
  after insert on public.cidades
  for each row execute function public.registrar_acesso();

create index if not exists cidades_prosperidade on public.cidades (prosperidade desc);
create index if not exists cidades_riqueza      on public.cidades (riqueza desc);
create index if not exists cidades_seguranca    on public.cidades (seguranca desc);
create index if not exists cidades_saude        on public.cidades (saude desc);
create index if not exists cidades_atualizado   on public.cidades (atualizado_em desc);

alter table public.cidades enable row level security;

-- Permissões básicas (projetos novos do Supabase podem não expor tabelas automaticamente).
-- Quem pode ver/alterar cada linha continua definido pelas políticas (RLS) abaixo.
grant usage on schema public to anon, authenticated;
grant select, insert, update on public.cidades to authenticated;

-- Qualquer jogador logado pode ver as cidades (ranking e visitas)
drop policy if exists "jogadores veem cidades" on public.cidades;
create policy "jogadores veem cidades" on public.cidades
  for select to authenticated using (true);

-- Cada aparelho só funda uma cidade se ainda não estiver jogando nenhuma (evita duplicadas)
drop policy if exists "jogador cria a propria cidade" on public.cidades;
create policy "jogador cria a propria cidade" on public.cidades
  for insert to authenticated
  with check (id = (select auth.uid()) and not exists (select 1 from public.acessos a where a.uid = (select auth.uid())));

-- E só altera a cidade que está jogando
drop policy if exists "jogador altera a propria cidade" on public.cidades;
create policy "jogador altera a propria cidade" on public.cidades
  for update to authenticated
  using (id = (select public.minha_cidade())) with check (id = (select public.minha_cidade()));

-- ---------- Navios: envio de recursos entre cidades ----------
create table if not exists public.envios (
  id         bigint generated always as identity primary key,
  de         uuid not null references public.cidades (id) on delete cascade,
  para       uuid not null references public.cidades (id) on delete cascade,
  recurso    text not null check (recurso in ('madeira', 'peixe', 'moedas')),
  qtd        integer not null check (qtd between 1 and 200),
  criado_em  timestamptz not null default now(),
  chega_em   timestamptz not null,
  recebido   boolean not null default false,
  constraint nao_envia_para_si check (de <> para)
);

create index if not exists envios_para on public.envios (para, recebido, chega_em);
create index if not exists envios_de   on public.envios (de, criado_em desc);

alter table public.envios enable row level security;
grant select on public.envios to authenticated;

-- Cada jogador vê só os navios que enviou ou que vai receber.
-- Não há política de insert/update: navios só são criados e recebidos pelas funções abaixo.
drop policy if exists "jogador ve seus navios" on public.envios;
create policy "jogador ve seus navios" on public.envios
  for select to authenticated
  using (de = (select public.minha_cidade()) or para = (select public.minha_cidade()));

-- Envia um navio: chega em 10 minutos, limite de 5 por dia por jogador
create or replace function public.enviar_navio(p_para uuid, p_recurso text, p_qtd integer)
returns public.envios
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_envio public.envios;
  v_hoje  integer;
  v_eu    uuid := public.minha_cidade();
begin
  if v_eu is null then
    raise exception 'não autenticado';
  end if;
  select count(*) into v_hoje
    from public.envios
   where de = v_eu and criado_em > now() - interval '1 day';
  if v_hoje >= 5 then
    raise exception 'limite de 5 navios por dia';
  end if;
  insert into public.envios (de, para, recurso, qtd, chega_em)
  values (v_eu, p_para, p_recurso, p_qtd, now() + interval '10 minutes')
  returning * into v_envio;
  return v_envio;
end;
$$;

-- Recebe os navios que já chegaram (cada navio só pode ser recebido uma vez)
create or replace function public.receber_navios()
returns setof public.envios
language sql
security definer
set search_path = ''
as $$
  update public.envios
     set recebido = true
   where para = public.minha_cidade() and recebido = false and chega_em <= now()
  returning *;
$$;

revoke all on function public.enviar_navio(uuid, text, integer) from public, anon;
revoke all on function public.receber_navios() from public, anon;
grant execute on function public.enviar_navio(uuid, text, integer) to authenticated;
grant execute on function public.receber_navios() to authenticated;

-- ---------- Presentes de gemas (fundadores e envios do criador do jogo) ----------
create table if not exists public.presentes (
  id            bigint generated always as identity primary key,
  para          uuid not null references public.cidades (id) on delete cascade,
  gemas         integer not null check (gemas between 1 and 100000),
  motivo        text not null default 'Presente do criador do jogo',
  tipo          text not null default 'presente' check (tipo in ('fundador', 'presente')),
  criado_em     timestamptz not null default now(),
  resgatado_em  timestamptz
);
create index if not exists presentes_para on public.presentes (para) where resgatado_em is null;
-- recurso do presente: gemas (saldo no servidor) ou algo que o jogo aplica na vila ao abrir
alter table public.presentes add column if not exists recurso text not null default 'gemas';
alter table public.presentes drop constraint if exists presentes_recurso_check;
alter table public.presentes add constraint presentes_recurso_check
  check (recurso in ('gemas', 'moedas', 'madeira', 'peixe', 'prefeitura', 'construtores', 'terrenos'));

-- Sem políticas: jogadores não leem nem escrevem direto; só resgatam pela função abaixo.
alter table public.presentes enable row level security;

-- As 5 primeiras cidades criadas ganham 1.000 gemas de fundador
create or replace function public.premiar_fundadores()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(424242); -- evita que 2 cadastros simultâneos passem do limite
  if (select count(*) from public.presentes where tipo = 'fundador') < 5 then
    insert into public.presentes (para, gemas, motivo, tipo)
    values (new.id, 1000, 'Você é um dos 5 primeiros fundadores do Porto do Farol!', 'fundador');
  end if;
  return new;
end;
$$;

drop trigger if exists premiar_fundadores on public.cidades;
create trigger premiar_fundadores
  after insert on public.cidades
  for each row execute function public.premiar_fundadores();

-- ---------- Carteira de gemas (o saldo vive no servidor) ----------
-- O jogador não consegue alterar o próprio saldo: só as funções abaixo mexem nele.
create table if not exists public.carteiras (
  cidade_id      uuid primary key references public.cidades (id) on delete cascade,
  gemas          integer not null default 60 check (gemas >= 0),
  atualizado_em  timestamptz not null default now()
);
alter table public.carteiras enable row level security;
revoke all on public.carteiras from anon, authenticated;

-- Extrato: toda entrada e saída de gemas fica registrada
create table if not exists public.gemas_extrato (
  id         bigint generated always as identity primary key,
  cidade_id  uuid not null references public.cidades (id) on delete cascade,
  qtd        integer not null,
  motivo     text not null,
  saldo      integer not null,
  criado_em  timestamptz not null default now()
);
create index if not exists gemas_extrato_cidade on public.gemas_extrato (cidade_id, criado_em desc);
alter table public.gemas_extrato enable row level security;
revoke all on public.gemas_extrato from anon, authenticated;

-- Vilas que já existiam: o saldo inicial é o que estava salvo na nuvem (até 100.000)
insert into public.carteiras (cidade_id, gemas)
select id,
       case when jsonb_typeof(estado -> 'rec' -> 'gemas') = 'number'
            then least(greatest(floor((estado -> 'rec' ->> 'gemas')::numeric), 0), 100000)::integer
            else 60 end
  from public.cidades
on conflict (cidade_id) do nothing;

-- Toda vila nova começa com 60 gemas
create or replace function public.criar_carteira()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.carteiras (cidade_id) values (new.id) on conflict (cidade_id) do nothing;
  return new;
end;
$$;
revoke all on function public.criar_carteira() from public, anon, authenticated;
drop trigger if exists criar_carteira on public.cidades;
create trigger criar_carteira
  after insert on public.cidades
  for each row execute function public.criar_carteira();

-- Uso interno: soma (ou subtrai) gemas e registra no extrato. Não pode deixar o saldo negativo.
create or replace function public.mover_gemas(p_cidade uuid, p_qtd integer, p_motivo text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_saldo integer;
begin
  if p_cidade is null then
    raise exception 'vila não encontrada';
  end if;
  insert into public.carteiras (cidade_id) values (p_cidade) on conflict (cidade_id) do nothing;
  update public.carteiras
     set gemas = gemas + p_qtd, atualizado_em = now()
   where cidade_id = p_cidade and gemas + p_qtd >= 0
  returning gemas into v_saldo;
  if v_saldo is null then
    raise exception 'gemas insuficientes';
  end if;
  insert into public.gemas_extrato (cidade_id, qtd, motivo, saldo) values (p_cidade, p_qtd, left(p_motivo, 80), v_saldo);
  return v_saldo;
end;
$$;
revoke all on function public.mover_gemas(uuid, integer, text) from public, anon, authenticated;

-- Saldo da minha vila
create or replace function public.minhas_gemas()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cidade uuid := public.minha_cidade();
  v_saldo  integer;
begin
  if v_cidade is null then
    raise exception 'vila não encontrada';
  end if;
  insert into public.carteiras (cidade_id) values (v_cidade) on conflict (cidade_id) do nothing;
  select gemas into v_saldo from public.carteiras where cidade_id = v_cidade;
  return v_saldo;
end;
$$;

-- Gastar gemas (acelerar obra, contratar construtor...). Devolve o novo saldo.
create or replace function public.gastar_gemas(p_qtd integer, p_motivo text default 'gasto')
returns integer
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_qtd is null or p_qtd < 1 or p_qtd > 100000 then
    raise exception 'quantidade inválida';
  end if;
  return public.mover_gemas(public.minha_cidade(), -p_qtd, 'gasto: ' || coalesce(p_motivo, ''));
end;
$$;

-- Anúncio recompensado: +5 gemas, até 8 por dia
create or replace function public.gemas_anuncio()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cidade uuid := public.minha_cidade();
  v_hoje   integer;
begin
  select count(*) into v_hoje from public.gemas_extrato
   where cidade_id = v_cidade and motivo = 'anúncio' and criado_em > now() - interval '1 day';
  if v_hoje >= 8 then
    raise exception 'limite de anúncios de hoje';
  end if;
  return public.mover_gemas(v_cidade, 5, 'anúncio');
end;
$$;

-- Prêmio por nível da Prefeitura: +20 gemas, uma única vez por nível (2 a 20)
create or replace function public.gemas_prefeitura(p_nivel integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cidade uuid := public.minha_cidade();
  v_saldo  integer;
begin
  if p_nivel between 2 and 20 and not exists (
    select 1 from public.gemas_extrato where cidade_id = v_cidade and motivo = 'prefeitura nível ' || p_nivel
  ) then
    return public.mover_gemas(v_cidade, 20, 'prefeitura nível ' || p_nivel);
  end if;
  return public.minhas_gemas();
end;
$$;

-- O jogo chama esta função para receber os presentes pendentes (cada um só uma vez).
-- As gemas entram direto na carteira do servidor.
drop function if exists public.resgatar_presentes();
create function public.resgatar_presentes()
returns setof public.presentes
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cidade uuid := public.minha_cidade();
  r public.presentes;
begin
  for r in
    update public.presentes
       set resgatado_em = now()
     where para = v_cidade and resgatado_em is null
    returning *
  loop
    if r.recurso = 'gemas' then
      perform public.mover_gemas(v_cidade, r.gemas, 'presente: ' || r.motivo);
    end if;
    return next r;
  end loop;
  return;
end;
$$;

-- Só para o criador do jogo, pelo SQL Editor: dar gemas a uma cidade (pelo nome ou pelo id)
create or replace function public.dar_gemas(p_cidade text, p_gemas integer, p_motivo text default 'Presente do criador do jogo')
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_n  integer;
  v_id text;
begin
  select count(*), min(id::text) into v_n, v_id
    from public.cidades
   where lower(nome) = lower(trim(p_cidade)) or id::text = trim(p_cidade);
  if v_n = 0 then
    raise exception 'Nenhuma cidade encontrada com o nome "%"', p_cidade;
  elsif v_n > 1 then
    raise exception 'Há % cidades com esse nome. Use o id da cidade no lugar do nome.', v_n;
  end if;
  insert into public.presentes (para, gemas, motivo) values (v_id::uuid, p_gemas, p_motivo);
  return format('%s gemas enviadas para %s. Chegam na próxima vez que o jogador abrir o jogo (ou em até 1 minuto, se estiver jogando).', p_gemas, p_cidade);
end;
$$;

-- Só para o criador do jogo: dar gemas a todas as cidades
create or replace function public.dar_gemas_todos(p_gemas integer, p_motivo text default 'Presente do criador do jogo')
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_n integer;
begin
  insert into public.presentes (para, gemas, motivo)
  select id, p_gemas, p_motivo from public.cidades;
  get diagnostics v_n = row_count;
  return format('%s gemas enviadas para %s cidades.', p_gemas, v_n);
end;
$$;

revoke all on function public.premiar_fundadores() from public, anon, authenticated;
revoke all on function public.resgatar_presentes() from public, anon;
grant execute on function public.resgatar_presentes() to authenticated;
revoke all on function public.minhas_gemas() from public, anon;
revoke all on function public.gastar_gemas(integer, text) from public, anon;
revoke all on function public.gemas_anuncio() from public, anon;
revoke all on function public.gemas_prefeitura(integer) from public, anon;
grant execute on function public.minhas_gemas() to authenticated;
grant execute on function public.gastar_gemas(integer, text) to authenticated;
grant execute on function public.gemas_anuncio() to authenticated;
grant execute on function public.gemas_prefeitura(integer) to authenticated;
-- dar_gemas e dar_gemas_todos ficam bloqueadas para os jogadores
revoke all on function public.dar_gemas(text, integer, text) from public, anon, authenticated;
revoke all on function public.dar_gemas_todos(integer, text) from public, anon, authenticated;

-- =====================================================================
-- ---------- Contas: apelido + dia/mês de aniversário ----------
-- Entrar na mesma vila pelo app instalado, pelo navegador ou em outro celular, sem e-mail.
-- O aniversário funciona como senha e fica guardado só como hash (ninguém consegue ler a data).
-- 5 erros seguidos bloqueiam a conta por 1 h; cada novo bloqueio dobra o tempo (2 h, 4 h, 8 h…).
-- =====================================================================
create table if not exists public.contas (
  cidade_id     uuid primary key references public.cidades (id) on delete cascade,
  apelido_chave text not null unique,
  pin_hash      text not null,
  rec_hash      text not null,
  tentativas    smallint not null default 0,
  bloqueios     smallint not null default 0,
  bloqueado_ate timestamptz,
  criado_em     timestamptz not null default now()
);
-- Sem políticas e sem permissões: só as funções abaixo leem e escrevem contas.
alter table public.contas enable row level security;
revoke all on public.contas from anon, authenticated;

-- "Capitã  Lia " e "capitã lia" são o mesmo apelido
create or replace function public.chave_apelido(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select lower(regexp_replace(btrim(coalesce(p, '')), '\s+', ' ', 'g'));
$$;

-- Dia e mês viram o PIN "DDMM" (aceita 29/02)
create or replace function public.pin_aniversario(p_dia integer, p_mes integer)
returns text
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_dia is null or p_mes is null or p_mes not between 1 and 12
     or p_dia not between 1 and (case when p_mes = 2 then 29 when p_mes in (4, 6, 9, 11) then 30 else 31 end) then
    raise exception 'data_invalida';
  end if;
  return lpad(p_dia::text, 2, '0') || lpad(p_mes::text, 2, '0');
end;
$$;

-- O apelido ainda não pertence a nenhuma conta (ou já é da minha)?
create or replace function public.apelido_livre(p_apelido text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (
    select 1 from public.contas
     where apelido_chave = public.chave_apelido(p_apelido)
       and cidade_id is distinct from public.minha_cidade()
  );
$$;

-- Qual cidade este aparelho joga e se ela já está protegida por uma conta
create or replace function public.minha_conta()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'cidade_id', public.minha_cidade(),
    'tem_conta', exists (select 1 from public.contas where cidade_id = public.minha_cidade())
  );
$$;

-- Protege a cidade deste aparelho com apelido + aniversário. Devolve o código de recuperação (uma vez só).
create or replace function public.criar_conta(p_apelido text, p_dia integer, p_mes integer)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cid   uuid := public.minha_cidade();
  v_chave text := public.chave_apelido(p_apelido);
  v_pin   text;
  v_cod   text := '';
  v_bytes bytea;
  v_alfa  text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  i       integer;
begin
  if v_cid is null then raise exception 'sem_cidade'; end if;
  if char_length(v_chave) not between 2 and 20 then raise exception 'apelido_invalido'; end if;
  if exists (select 1 from public.contas where cidade_id = v_cid) then raise exception 'ja_tem_conta'; end if;
  if exists (select 1 from public.contas where apelido_chave = v_chave) then raise exception 'apelido_em_uso'; end if;
  v_pin := public.pin_aniversario(p_dia, p_mes);
  v_bytes := extensions.gen_random_bytes(8);
  for i in 0..7 loop
    v_cod := v_cod || substr(v_alfa, (get_byte(v_bytes, i) % 32) + 1, 1);
  end loop;
  begin
    insert into public.contas (cidade_id, apelido_chave, pin_hash, rec_hash)
    values (v_cid, v_chave,
            extensions.crypt(v_pin, extensions.gen_salt('bf', 8)),
            extensions.crypt(v_cod, extensions.gen_salt('bf', 8)));
  exception when unique_violation then
    raise exception 'apelido_em_uso';
  end;
  update public.cidades set apelido = btrim(regexp_replace(p_apelido, '\s+', ' ', 'g')) where id = v_cid;
  return 'FAROL-' || substr(v_cod, 1, 4) || '-' || substr(v_cod, 5, 4);
end;
$$;

-- Entra numa conta já existente.
--   p_acao 'verificar': confere a data; se este aparelho já tinha outra vila sem conta, devolve as duas para o jogador escolher.
--   p_acao 'conta':     fica com a vila da conta e apaga a outra vila deste aparelho.
--   p_acao 'aparelho':  copia a vila deste aparelho para a conta e apaga a cópia (nunca ficam duas).
--   p_codigo:           código de recuperação; com ele, p_dia/p_mes passam a ser a NOVA data da conta.
create or replace function public.entrar_conta(p_apelido text, p_dia integer, p_mes integer,
                                               p_acao text default 'verificar', p_codigo text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_eu     uuid := auth.uid();
  v_conta  public.contas;
  v_pin    text;
  v_cod    text;
  v_rec    boolean := coalesce(btrim(p_codigo), '') <> '';
  v_ok     boolean;
  v_horas  integer;
  v_atual  uuid;
  v_alvo   uuid;
  v_resumo text := 'nome, apelido, pop, nivel, prosperidade, atualizado_em';
  r_conta  jsonb;
  r_atual  jsonb;
begin
  if v_eu is null then raise exception 'nao_autenticado'; end if;
  if p_acao not in ('verificar', 'conta', 'aparelho') then raise exception 'acao_invalida'; end if;
  v_pin := public.pin_aniversario(p_dia, p_mes);

  select * into v_conta from public.contas where apelido_chave = public.chave_apelido(p_apelido) for update;
  if not found then
    return jsonb_build_object('ok', false, 'erro', 'nao_encontrado');
  end if;
  if v_conta.bloqueado_ate is not null and v_conta.bloqueado_ate > now() then
    return jsonb_build_object('ok', false, 'erro', 'bloqueado', 'ate', v_conta.bloqueado_ate);
  end if;

  if v_rec then
    v_cod := upper(regexp_replace(p_codigo, '[^A-Za-z0-9]', '', 'g'));
    if left(v_cod, 5) = 'FAROL' then v_cod := substr(v_cod, 6); end if;
    v_ok := v_conta.rec_hash = extensions.crypt(v_cod, v_conta.rec_hash);
  else
    v_ok := v_conta.pin_hash = extensions.crypt(v_pin, v_conta.pin_hash);
  end if;

  if not v_ok then
    if v_conta.tentativas + 1 >= 5 then
      v_horas := power(2, least(v_conta.bloqueios, 8))::integer;
      update public.contas
         set tentativas = 0, bloqueios = bloqueios + 1, bloqueado_ate = now() + make_interval(hours => v_horas)
       where cidade_id = v_conta.cidade_id;
      return jsonb_build_object('ok', false, 'erro', 'bloqueado', 'ate', now() + make_interval(hours => v_horas));
    end if;
    update public.contas set tentativas = tentativas + 1 where cidade_id = v_conta.cidade_id;
    return jsonb_build_object('ok', false, 'erro', case when v_rec then 'codigo' else 'data' end,
                              'restantes', 4 - v_conta.tentativas);
  end if;

  -- acertou
  update public.contas
     set tentativas = 0, bloqueios = 0, bloqueado_ate = null,
         pin_hash = case when v_rec then extensions.crypt(v_pin, extensions.gen_salt('bf', 8)) else pin_hash end
   where cidade_id = v_conta.cidade_id;

  v_alvo  := v_conta.cidade_id;
  v_atual := public.minha_cidade();

  -- Este aparelho jogava outra vila que não tem conta? Então é uma duplicada: o jogador escolhe qual fica.
  if v_atual is not null and v_atual <> v_alvo
     and not exists (select 1 from public.contas where cidade_id = v_atual) then
    if p_acao = 'verificar' then
      execute format('select to_jsonb(c) from (select %s from public.cidades where id = $1) c', v_resumo) into r_conta using v_alvo;
      execute format('select to_jsonb(c) from (select %s from public.cidades where id = $1) c', v_resumo) into r_atual using v_atual;
      return jsonb_build_object('ok', true, 'conflito', true, 'conta', r_conta, 'aparelho', r_atual);
    end if;
    if p_acao = 'aparelho' then
      update public.cidades c
         set nome = a.nome, estado = a.estado, pop = a.pop, nivel = a.nivel, prosperidade = a.prosperidade,
             riqueza = a.riqueza, seguranca = a.seguranca, saude = a.saude, atualizado_em = now()
        from public.cidades a
       where c.id = v_alvo and a.id = v_atual;
    end if;
    -- presentes e navios pendentes da vila apagada passam para a vila que fica
    update public.presentes set para = v_alvo where para = v_atual;
    update public.envios set para = v_alvo where para = v_atual and de <> v_alvo;
    update public.envios set de = v_alvo where de = v_atual and para <> v_alvo;
    delete from public.cidades where id = v_atual;
  end if;

  insert into public.acessos (uid, cidade_id) values (v_eu, v_alvo)
  on conflict (uid) do update set cidade_id = excluded.cidade_id, criado_em = now();
  return jsonb_build_object('ok', true, 'conflito', false, 'cidade_id', v_alvo);
end;
$$;

-- Sair da conta só neste aparelho (a vila continua salva na conta)
create or replace function public.sair_deste_aparelho()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.acessos where uid = auth.uid();
$$;

revoke all on function public.chave_apelido(text) from public, anon, authenticated;
revoke all on function public.pin_aniversario(integer, integer) from public, anon, authenticated;
revoke all on function public.apelido_livre(text) from public, anon;
revoke all on function public.minha_conta() from public, anon;
revoke all on function public.criar_conta(text, integer, integer) from public, anon;
revoke all on function public.entrar_conta(text, integer, integer, text, text) from public, anon;
revoke all on function public.sair_deste_aparelho() from public, anon;
grant execute on function public.apelido_livre(text) to authenticated;
grant execute on function public.minha_conta() to authenticated;
grant execute on function public.criar_conta(text, integer, integer) to authenticated;
grant execute on function public.entrar_conta(text, integer, integer, text, text) to authenticated;
grant execute on function public.sair_deste_aparelho() to authenticated;

-- ---------- Proteção do nome da vila e do capitão ----------
-- Versões antigas do jogo (ainda em cache em alguns celulares) podiam sobrescrever
-- o nome com o padrão "Porto do Farol" / "Intendente". O banco agora ignora isso.
create or replace function public.proteger_nome()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.nome = 'Porto do Farol' and old.nome <> 'Porto do Farol' then new.nome := old.nome; end if;
  if new.apelido = 'Intendente' and old.apelido <> 'Intendente' then new.apelido := old.apelido; end if;
  return new;
end;
$$;
revoke all on function public.proteger_nome() from public, anon, authenticated;
drop trigger if exists proteger_nome on public.cidades;
create trigger proteger_nome
  before update on public.cidades
  for each row execute function public.proteger_nome();

-- ---------- Arena: quem perde um duelo com aposta em gemas transfere para quem ganhou ----------
create or replace function public.transferir_gemas(p_para uuid, p_qtd integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_de uuid := public.minha_cidade();
  v_saldo integer;
begin
  if p_qtd is null or p_qtd < 1 or p_qtd > 1000 then raise exception 'quantidade inválida'; end if;
  if p_para = v_de or not exists (select 1 from public.cidades where id = p_para) then raise exception 'vila inválida'; end if;
  v_saldo := public.mover_gemas(v_de, -p_qtd, 'arena: aposta perdida');
  perform public.mover_gemas(p_para, p_qtd, 'arena: aposta ganha');
  return v_saldo;
end;
$$;
revoke all on function public.transferir_gemas(uuid, integer) from public, anon;
grant execute on function public.transferir_gemas(uuid, integer) to authenticated;

-- ---------- Histórico das vilas (cópia de segurança automática) ----------
-- A cada salvamento, se a última cópia tiver mais de 30 minutos, guarda a versão ANTERIOR da vila.
-- Mantém as 60 cópias mais recentes de cada vila (cerca de 1 a 2 dias de jogo).
create table if not exists public.cidades_historico (
  id         bigint generated always as identity primary key,
  cidade_id  uuid not null references public.cidades (id) on delete cascade,
  nome       text, apelido text, pop integer, nivel smallint,
  estado     jsonb not null,
  salvo_em   timestamptz not null,
  criado_em  timestamptz not null default now()
);
create index if not exists cidades_historico_cidade on public.cidades_historico (cidade_id, criado_em desc);
alter table public.cidades_historico enable row level security;
revoke all on public.cidades_historico from anon, authenticated;

create or replace function public.guardar_historico()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.estado is distinct from old.estado and not exists (
    select 1 from public.cidades_historico where cidade_id = old.id and criado_em > now() - interval '30 minutes'
  ) then
    insert into public.cidades_historico (cidade_id, nome, apelido, pop, nivel, estado, salvo_em)
    values (old.id, old.nome, old.apelido, old.pop, old.nivel, old.estado, old.atualizado_em);
    delete from public.cidades_historico
     where cidade_id = old.id and id not in (
       select id from public.cidades_historico where cidade_id = old.id order by criado_em desc limit 60);
  end if;
  return new;
end;
$$;
revoke all on function public.guardar_historico() from public, anon, authenticated;
drop trigger if exists guardar_historico on public.cidades;
create trigger guardar_historico
  before update on public.cidades
  for each row execute function public.guardar_historico();

-- Só para o criador do jogo: devolve uma vila para uma cópia do histórico (o jogador vê ao reabrir o jogo)
create or replace function public.restaurar_vila(p_historico bigint)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare h public.cidades_historico;
begin
  select * into h from public.cidades_historico where id = p_historico;
  if h.id is null then raise exception 'cópia % não encontrada', p_historico; end if;
  update public.cidades
     set estado = jsonb_set(h.estado, '{lastReal}', to_jsonb((extract(epoch from now()) * 1000)::bigint))
                  || jsonb_build_object('dispositivo', 'restauracao'),
         pop = h.pop, nivel = h.nivel, atualizado_em = now()
   where id = h.cidade_id;
  return format('Vila %s restaurada para a versão de %s.', h.nome, to_char(h.salvo_em at time zone 'America/Maceio', 'DD/MM HH24:MI'));
end;
$$;
revoke all on function public.restaurar_vila(bigint) from public, anon, authenticated;

-- Só para o criador do jogo: dar recursos, nível da Prefeitura, construtores ou terrenos a uma vila.
-- Chegam como presente (com aviso) na próxima vez que o jogador abrir o jogo, mesmo se ele estiver jogando.
--   recurso: 'moedas' | 'madeira' | 'peixe' (soma a quantidade)
--            'prefeitura' (sobe a Prefeitura até o nível) | 'construtores' (até essa quantidade, máx. 5)
--            'terrenos' (abre os 3 terrenos da ilha principal; quantidade = 1)
create or replace function public.dar_recurso(p_cidade text, p_recurso text, p_qtd integer, p_motivo text default 'Presente do criador do jogo')
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_n integer;
  v_id text;
begin
  select count(*), min(id::text) into v_n, v_id from public.cidades
   where lower(nome) = lower(trim(p_cidade)) or id::text = trim(p_cidade);
  if v_n = 0 then raise exception 'Nenhuma cidade encontrada com o nome "%"', p_cidade;
  elsif v_n > 1 then raise exception 'Há % cidades com esse nome. Use o id da cidade.', v_n; end if;
  insert into public.presentes (para, gemas, motivo, recurso) values (v_id::uuid, p_qtd, p_motivo, p_recurso);
  return format('%s %s enviados para %s. Chegam em até 1 minuto, com aviso na tela.', p_qtd, p_recurso, p_cidade);
end;
$$;
revoke all on function public.dar_recurso(text, text, integer, text) from public, anon, authenticated;
