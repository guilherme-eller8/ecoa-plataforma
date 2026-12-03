-- LGPD v2 (S6): versão 2 dos termos, retenção e pedidos do titular (P89, T71).
-- Design: docs/designs/lgpd-v2.md. Reversão: supabase/reversao/20261208120000_lgpd_v2.down.sql.

-- ── 1. Termos v2: todo mundo aceita de novo (P85) ─────────────────────────────
create or replace function privado.termos_versao() returns smallint
  language sql immutable set search_path = '' as $$ select 2::smallint $$;

-- ── 2. Registros para sempre, sem pessoa (A8): events sem livro perdem o ator ──
create function privado.anonimizar_eventos_sistema_dias() returns integer
  language sql immutable set search_path = '' as $$ select 90 $$;

create index events_sistema_com_ator on public.events (criado_em)
  where book_id is null and ator_id is not null;

-- Em blocos: a 1ª execução não pega o atraso inteiro numa transação só.
create function public.servico_retencao() returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  update public.events set ator_id = null where id in (
    select id from public.events
    where book_id is null and ator_id is not null
      and criado_em < now() - make_interval(days => privado.anonimizar_eventos_sistema_dias())
    limit 5000);
  get diagnostics n = row_count;
  return n;
end $$;

-- ── 3. Pedidos do titular (B6): só insert, sobrevivem à exclusão ──────────────
create function privado.prazo_titular_dias() returns integer
  language sql immutable set search_path = '' as $$ select 15 $$;
create function privado.prazo_consumo_dias() returns integer
  language sql immutable set search_path = '' as $$ select 5 $$;

create table public.titular_pedidos (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('acesso', 'correcao', 'exclusao', 'portabilidade',
    'informacao', 'revogacao', 'oposicao', 'arrependimento')),
  origem text not null check (origem in ('app', 'email')),
  livro_id uuid,          -- sem FK: a prova fica depois que o livro some
  chegou_em timestamptz not null default now(),
  verificacao text check (verificacao in ('dado_do_livro', 'responsavel', 'documento')),
  registrado_por uuid,    -- sem FK: "on delete set null" seria um update
  registrado_em timestamptz not null default now(),
  check (chegou_em <= registrado_em + interval '5 minutes'),
  check (origem <> 'email' or tipo not in ('exclusao', 'revogacao') or verificacao is not null)
);
create index titular_pedidos_livro on public.titular_pedidos (livro_id) where livro_id is not null;

create table public.titular_respostas (
  pedido_id uuid primary key references public.titular_pedidos (id) on delete restrict,
  desfecho text not null check (desfecho in ('atendido', 'cancelado', 'recusado')),
  respondido_em timestamptz not null default now(),
  respondido_por uuid     -- nulo quando o sistema fecha
);

alter table public.titular_pedidos enable row level security;
alter table public.titular_respostas enable row level security;
revoke all on public.titular_pedidos, public.titular_respostas
  from public, anon, authenticated, porta_autor, service_role;
grant select, insert on public.titular_pedidos, public.titular_respostas to service_role;

create function privado.titular_imutavel() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'pedido_imutavel';
end $$;
create trigger titular_pedidos_imutavel before update or delete on public.titular_pedidos
  for each row execute function privado.titular_imutavel();
create trigger titular_pedidos_sem_truncate before truncate on public.titular_pedidos
  for each statement execute function privado.titular_imutavel();
create trigger titular_respostas_imutavel before update or delete on public.titular_respostas
  for each row execute function privado.titular_imutavel();
create trigger titular_respostas_sem_truncate before truncate on public.titular_respostas
  for each statement execute function privado.titular_imutavel();

-- Fecha TODOS os pedidos de exclusão abertos do livro.
create function privado.titular_fechar_exclusao(p_livro uuid, p_desfecho text, p_por uuid)
returns integer language plpgsql set search_path = '' as $$
declare n integer;
begin
  insert into public.titular_respostas (pedido_id, desfecho, respondido_por)
  select p.id, p_desfecho, p_por from public.titular_pedidos p
  where p.livro_id = p_livro and p.tipo = 'exclusao'
    and not exists (select 1 from public.titular_respostas r where r.pedido_id = p.id);
  get diagnostics n = row_count;
  return n;
end $$;

-- Backfill: pedidos de exclusão já em curso no deploy.
insert into public.titular_pedidos (tipo, origem, livro_id, chegou_em, verificacao, registrado_por, registrado_em)
select 'exclusao', case b.exclusao_origem when 'admin' then 'email' else 'app' end, b.id,
       b.exclusao_pedida_em,
       case when b.exclusao_origem = 'admin' then 'dado_do_livro' end,
       b.exclusao_pedida_por, now()
from public.books b where b.exclusao_pedida_em is not null;

-- 3.1 Portas que já existem passam a registrar.
-- Mudança de comportamento: pedir_exclusao trava a linha do livro (for update) para decidir se é novo.
create or replace function public.pedir_exclusao(p_livro uuid) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  v_em timestamptz;
  v_novo boolean;
begin
  if not privado.eh_responsavel(p_livro) then
    raise exception 'so_responsavel';
  end if;
  select exclusao_pedida_em is null into v_novo from public.books where id = p_livro for update;
  update public.books
  set exclusao_pedida_em = coalesce(exclusao_pedida_em, now()),
      exclusao_pedida_por = case when exclusao_pedida_em is null then (select auth.uid()) else exclusao_pedida_por end,
      exclusao_origem = coalesce(exclusao_origem, 'app')
  where id = p_livro
  returning exclusao_pedida_em into v_em;
  if v_novo then
    insert into public.titular_pedidos (tipo, origem, livro_id, registrado_por)
    values ('exclusao', 'app', p_livro, (select auth.uid()));
  end if;
  return v_em + make_interval(days => privado.dias_carencia_exclusao());
end $$;

create or replace function public.cancelar_exclusao(p_livro uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not privado.eh_responsavel(p_livro) then
    raise exception 'so_responsavel';
  end if;
  if exists (select 1 from public.books where id = p_livro and exclusao_origem = 'admin') then
    raise exception 'exclusao_do_titular';
  end if;
  update public.books set exclusao_pedida_em = null, exclusao_pedida_por = null, exclusao_origem = null
  where id = p_livro;
  perform privado.titular_fechar_exclusao(p_livro, 'cancelado', (select auth.uid()));
end $$;

-- Assinatura nova (data de chegada e verificação): a antiga sai.
drop function public.admin_pedir_exclusao(uuid, uuid);
create function public.admin_pedir_exclusao(p_livro uuid, p_admin uuid,
  p_chegou_em timestamptz, p_verificacao text) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  v_em timestamptz;
begin
  if p_chegou_em > now() then
    raise exception 'data_pedido_invalida';
  end if;
  if p_verificacao is null then
    raise exception 'verificacao_obrigatoria';
  end if;
  update public.books
  set exclusao_pedida_em = coalesce(exclusao_pedida_em, now()),
      exclusao_pedida_por = case when exclusao_pedida_em is null then p_admin else exclusao_pedida_por end,
      exclusao_origem = 'admin'
  where id = p_livro
  returning exclusao_pedida_em into v_em;
  if v_em is null then
    raise exception 'livro_inexistente';
  end if;
  insert into public.titular_pedidos (tipo, origem, livro_id, chegou_em, verificacao, registrado_por)
  values ('exclusao', 'email', p_livro, p_chegou_em, p_verificacao, p_admin);
  return v_em + make_interval(days => privado.dias_carencia_exclusao());
end $$;

create or replace function public.admin_cancelar_exclusao(p_livro uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.books set exclusao_pedida_em = null, exclusao_pedida_por = null, exclusao_origem = null
  where id = p_livro;
  perform privado.titular_fechar_exclusao(p_livro, 'cancelado', null);
end $$;

drop function public.admin_revogar_consentimento_autor(uuid, uuid);
create function public.admin_revogar_consentimento_autor(p_livro uuid, p_admin uuid,
  p_chegou_em timestamptz, p_verificacao text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_pedido uuid;
begin
  if p_chegou_em > now() then
    raise exception 'data_pedido_invalida';
  end if;
  if p_verificacao is null then
    raise exception 'verificacao_obrigatoria';
  end if;
  -- Idempotente: já revogado (e sem sim novo depois) não grava de novo.
  update public.books set autor_consentimento_em = null, autor_consentimento_versao = null,
    autor_consentimento_origem = null, autor_consentimento_revogado_em = now()
  where id = p_livro
    and (autor_consentimento_revogado_em is null or autor_consentimento_em is not null);
  if not found then return false; end if;
  insert into public.autor_consentimentos (book_id, tipo, origem, por)
  values (p_livro, 'revogado', 'admin', p_admin);
  insert into public.titular_pedidos (tipo, origem, livro_id, chegou_em, verificacao, registrado_por)
  values ('revogacao', 'email', p_livro, p_chegou_em, p_verificacao, p_admin) returning id into v_pedido;
  insert into public.titular_respostas (pedido_id, desfecho, respondido_por)
  values (v_pedido, 'atendido', p_admin);
  return true;
end $$;

-- 3.2 Fim do job de exclusão (passo registrar): fecha como atendido.
create function public.servico_titular_exclusao_concluida(p_livro uuid) returns integer
language sql security definer set search_path = '' as $$
  select privado.titular_fechar_exclusao(p_livro, 'atendido', null)
$$;

-- 3.3 Admin (só a chave secreta; a ação confere exigirAdmin antes).
create function public.admin_registrar_pedido_titular(
  p_tipo text, p_chegou_em timestamptz, p_livro uuid, p_verificacao text, p_admin uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if p_tipo = 'revogacao' or (p_tipo = 'exclusao' and p_livro is not null) then
    raise exception 'pedido_pelo_painel_exclusoes';
  end if;
  if p_chegou_em > now() then
    raise exception 'data_pedido_invalida';
  end if;
  if p_tipo = 'exclusao' and p_verificacao is null then
    raise exception 'verificacao_obrigatoria';
  end if;
  insert into public.titular_pedidos (tipo, origem, livro_id, chegou_em, verificacao, registrado_por)
  values (p_tipo, 'email', p_livro, p_chegou_em, p_verificacao, p_admin) returning id into v_id;
  return v_id;
end $$;

create function public.admin_responder_pedido_titular(p_pedido uuid, p_desfecho text, p_admin uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_desfecho not in ('atendido', 'recusado') then
    raise exception 'desfecho_invalido';
  end if;
  if exists (select 1 from public.titular_pedidos
             where id = p_pedido and tipo = 'exclusao' and livro_id is not null) then
    raise exception 'exclusao_fecha_sozinha';
  end if;
  insert into public.titular_respostas (pedido_id, desfecho, respondido_por)
  values (p_pedido, p_desfecho, p_admin);
exception
  when unique_violation then raise exception 'pedido_ja_respondido';
  when foreign_key_violation then raise exception 'pedido_inexistente';
end $$;

create function public.admin_pedidos_titular(p_todos boolean default false)
returns table (id uuid, tipo text, origem text, livro_id uuid, chegou_em timestamptz,
               prazo_em timestamptz, desfecho text, respondido_em timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.id, p.tipo, p.origem, p.livro_id, p.chegou_em,
         p.chegou_em + make_interval(days => case p.tipo when 'arrependimento'
           then privado.prazo_consumo_dias() else privado.prazo_titular_dias() end),
         r.desfecho, r.respondido_em
  from public.titular_pedidos p
  left join public.titular_respostas r on r.pedido_id = p.id
  where p_todos or r.pedido_id is null or r.respondido_em > now() - interval '90 days'
  order by (r.pedido_id is not null), p.chegou_em
$$;

-- ── 4. Privilégios ───────────────────────────────────────────────────────────
revoke all on function privado.anonimizar_eventos_sistema_dias(),
  privado.prazo_titular_dias(), privado.prazo_consumo_dias(), privado.titular_imutavel(),
  privado.titular_fechar_exclusao(uuid, text, uuid)
  from public, anon, authenticated, porta_autor;
revoke all on function public.servico_retencao(), public.servico_titular_exclusao_concluida(uuid),
  public.admin_pedir_exclusao(uuid, uuid, timestamptz, text),
  public.admin_revogar_consentimento_autor(uuid, uuid, timestamptz, text),
  public.admin_registrar_pedido_titular(text, timestamptz, uuid, text, uuid),
  public.admin_responder_pedido_titular(uuid, text, uuid), public.admin_pedidos_titular(boolean)
  from public, anon, authenticated, porta_autor;
grant execute on function public.servico_retencao(), public.servico_titular_exclusao_concluida(uuid),
  public.admin_pedir_exclusao(uuid, uuid, timestamptz, text),
  public.admin_revogar_consentimento_autor(uuid, uuid, timestamptz, text),
  public.admin_registrar_pedido_titular(text, timestamptz, uuid, text, uuid),
  public.admin_responder_pedido_titular(uuid, text, uuid), public.admin_pedidos_titular(boolean)
  to service_role;
-- pedir_exclusao, cancelar_exclusao e admin_cancelar_exclusao: create or replace mantém os grants.
