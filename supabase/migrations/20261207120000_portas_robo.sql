-- S5 (auditoria de 01/12/2026, J2 e J3): limite por rede nas portas públicas que só o servidor
-- alcança, e tetos de cobrança com reserva. A chave de rede é calculada no servidor (HMAC do IP
-- com QR_REDE_SEGREDO e a data, T44); o IP nunca chega ao banco.

-- ── 1. Números (espelham lib/config.ts; supabase/tests/config-banco.test.ts confere) ──
create function privado.max_compras_por_rede_hora() returns integer
language sql immutable set search_path = '' as $$ select 10 $$;
create function privado.max_cobrancas_por_rede_hora() returns integer
language sql immutable set search_path = '' as $$ select 20 $$;
create function privado.max_links_entrada_por_rede_hora() returns integer
language sql immutable set search_path = '' as $$ select 20 $$;
create function privado.max_mensagens_por_rede_hora() returns integer
language sql immutable set search_path = '' as $$ select 30 $$;
create function privado.max_cobrancas_por_compra() returns integer
language sql immutable set search_path = '' as $$ select 6 $$;

-- 'robo' só conta desafios recusados (teto 0: nunca "passa"; o 1º da hora avisa).
create function privado.teto_da_porta(p_porta text) returns integer
language sql immutable set search_path = '' as $$
  select case p_porta
    when 'compra' then privado.max_compras_por_rede_hora()
    when 'cobranca' then privado.max_cobrancas_por_rede_hora()
    when 'entrar' then privado.max_links_entrada_por_rede_hora()
    when 'mensagem' then privado.max_mensagens_por_rede_hora()
    when 'robo' then 0
  end
$$;

-- ── 2. Contador por porta, rede e hora (janela fixa) ──────────────────────
create table public.portas_consultas (
  porta text not null check (porta in ('compra', 'cobranca', 'entrar', 'mensagem', 'robo')),
  chave text not null check (chave ~ '^[0-9a-f]{64}$'),
  janela timestamptz not null,
  n integer not null default 1 check (n >= 1),
  primary key (porta, chave, janela)
);
create index portas_consultas_janela on public.portas_consultas (janela);
alter table public.portas_consultas enable row level security;
-- Sem política e sem grant: só as funções abaixo (security definer) leem e escrevem.
revoke all on public.portas_consultas from public, anon, authenticated, porta_autor, service_role;

-- Conta 1 pedido. passa: dentro do teto. avisar: o 1º pedido acima do teto nesta hora (o servidor
-- grava 1 evento por rede, porta e hora, nunca 1 por pedido).
create function public.servico_porta_contar(p_porta text, p_chave text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_teto integer := privado.teto_da_porta(p_porta);
  v_n integer;
begin
  if v_teto is null then
    raise exception 'porta_invalida';
  end if;
  insert into public.portas_consultas as c (porta, chave, janela)
  values (p_porta, p_chave, date_trunc('hour', now()))
  on conflict (porta, chave, janela) do update set n = c.n + 1
  returning c.n into v_n;
  return jsonb_build_object('passa', v_n <= v_teto, 'avisar', v_n = v_teto + 1);
end $$;

-- Limpeza na varredura (mesmo critério de qr_consultas).
create function public.servico_portas_limpar() returns integer
language sql volatile security definer set search_path = '' as $$
  with apagadas as (
    delete from public.portas_consultas where janela < now() - interval '2 hours' returning 1
  )
  select count(*)::integer from apagadas
$$;

-- ── 3. Reserva de cobrança: os tetos contam o que foi reservado, não o que o Asaas devolveu ──
create table public.compra_reservas (
  id bigint generated always as identity primary key,
  compra_id uuid not null references public.payments (id) on delete cascade,
  criado_em timestamptz not null default now()
);
create index compra_reservas_compra on public.compra_reservas (compra_id);
create index compra_reservas_criado_em on public.compra_reservas (criado_em);
alter table public.compra_reservas enable row level security;
revoke all on public.compra_reservas from public, anon, authenticated, porta_autor, service_role;

-- O histórico de hoje vira reserva (o teto global e o por compra não recomeçam do zero).
insert into public.compra_reservas (compra_id, criado_em)
select compra_id, criado_em from public.payment_attempts;

-- Mesma assinatura e grants da 20261203120000. Trava a compra, o e-mail e o teto global (sempre
-- nesta ordem), confere os 3 tetos e reserva a vaga. Falha do Asaas depois não devolve a vaga.
create or replace function public.compra_pode_cobrar(p_compra uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_email text;
  v_canonico text;
begin
  select email into v_email from public.payments where id = p_compra for update;
  if not found then
    raise exception 'compra_inexistente';
  end if;
  v_canonico := privado.email_canonico(v_email);
  perform pg_advisory_xact_lock(hashtext('compra:' || v_canonico));
  perform pg_advisory_xact_lock(hashtext('compra:teto_global'));

  if (select count(*) from public.compra_reservas r
      where r.criado_em > now() - interval '1 hour') >= privado.max_cobrancas_hora() then
    raise exception 'compra_teto_global';
  end if;

  if (select count(*) from public.compra_reservas r where r.compra_id = p_compra)
     >= privado.max_cobrancas_por_compra() then
    raise exception 'compra_teto_compra';
  end if;

  if (select count(distinct p.id) from public.payments p
      join public.compra_reservas r on r.compra_id = p.id
      where p.id <> p_compra
        and privado.email_canonico(p.email) = v_canonico
        and r.criado_em > now() - interval '24 hours')
     >= privado.max_compras_por_email_dia() then
    raise exception 'compra_teto_email';
  end if;

  insert into public.compra_reservas (compra_id) values (p_compra);
end $$;

-- O aparelho só volta para a própria compra se ela ainda pode cobrar.
create function public.compra_cobrancas_restantes(p_compra uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select greatest(privado.max_cobrancas_por_compra()
    - (select count(*)::integer from public.compra_reservas r where r.compra_id = p_compra), 0)
$$;

-- ── 4. Permissões (conferidas contra os papéis reais depois de aplicar: seção 8, passo 1) ──
revoke all on function
  privado.max_compras_por_rede_hora(), privado.max_cobrancas_por_rede_hora(),
  privado.max_links_entrada_por_rede_hora(), privado.max_mensagens_por_rede_hora(),
  privado.max_cobrancas_por_compra(), privado.teto_da_porta(text)
  from public, anon, authenticated, porta_autor;
revoke all on function
  public.servico_porta_contar(text, text), public.servico_portas_limpar(),
  public.compra_cobrancas_restantes(uuid)
  from public, anon, authenticated, porta_autor;
grant execute on function
  public.servico_porta_contar(text, text), public.servico_portas_limpar(),
  public.compra_cobrancas_restantes(uuid)
  to service_role;
-- compra_pode_cobrar: create or replace mantém dono e grants da 20261203120000 (só service_role).
