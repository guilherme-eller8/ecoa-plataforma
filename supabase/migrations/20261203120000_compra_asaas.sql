-- Compra do plano pelo Asaas (P83, P84, T60).

-- Tira o Mercado Pago (20261130120000 e 20261201120000), aplicado em produção em 22/11 e nunca
-- usado: payments tem 0 linhas.
drop function public.compras_para_conferir();
drop function public.admin_listar_compras();
drop function public.compra_marcar_acesso(uuid);
drop function public.compra_registrar(uuid, text, text, integer, text, integer, uuid, text);
drop function public.compra_guardar_preferencia(uuid, text, text);
drop function public.compra_criar(text);
drop function privado.email_canonico(text);
drop function privado.minutos_compra_aberta();
drop function privado.max_compras_por_email_dia();
drop function privado.duracao_plano_meses();
drop function privado.preco_plano_centavos();
drop table public.payments;
drop type public.pagamento_estado;

-- Daqui para baixo, o Asaas.

create type public.pagamento_estado as enum
  ('criado', 'pendente', 'aprovado', 'recusado', 'retido', 'estornado');

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  tipo text not null default 'plano' check (tipo in ('plano')),
  ambiente text not null check (ambiente in ('sandbox', 'producao')),
  email text not null check (email = lower(btrim(email)) and length(email) between 3 and 254),
  dono_hash text not null check (length(dono_hash) = 64),
  valor_centavos integer not null check (valor_centavos > 0),
  estado public.pagamento_estado not null default 'criado',
  asaas_cliente_id text,
  asaas_pix_id text,
  asaas_pix_expira_em timestamptz,
  asaas_checkout_id text,
  asaas_checkout_expira_em timestamptz,
  asaas_ref text unique,
  meio text check (meio in ('pix', 'cartao')),
  parcelas smallint check (parcelas between 1 and 12),
  book_id uuid unique references public.books (id) on delete set null,
  alertas text[] not null default '{}',
  alertas_enviados text[] not null default '{}',
  acesso_tentativas smallint not null default 0,
  acesso_enviado_em timestamptz,
  consultado_em timestamptz,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  aprovado_em timestamptz
);
create index payments_email_criado_em on public.payments (email, criado_em desc);
create index payments_estado_criado_em on public.payments (ambiente, estado, criado_em desc);

-- Toda cobrança criada no Asaas, para um Pix cancelado mas pago (ou um Checkout antigo) ainda
-- achar a compra.
create table public.payment_attempts (
  asaas_id text primary key,
  compra_id uuid not null references public.payments (id) on delete cascade,
  tipo text not null check (tipo in ('pix', 'checkout')),
  expira_em timestamptz not null,
  criado_em timestamptz not null default now()
);
create index payment_attempts_compra on public.payment_attempts (compra_id);
create index payment_attempts_criado_em on public.payment_attempts (criado_em);

-- Sem política: anon e authenticated não leem nem escrevem. Só a chave secreta (T60).
alter table public.payments enable row level security;
alter table public.payment_attempts enable row level security;
revoke all on table public.payments, public.payment_attempts from anon, authenticated;

-- Números de lib/config.ts conferidos no banco.
create function privado.preco_plano_centavos() returns integer language sql immutable set search_path = '' as $$ select 46700 $$;
create function privado.duracao_plano_meses() returns integer language sql immutable set search_path = '' as $$ select 12 $$;
create function privado.max_compras_por_email_dia() returns integer language sql immutable set search_path = '' as $$ select 5 $$;
create function privado.max_cobrancas_hora() returns integer language sql immutable set search_path = '' as $$ select 30 $$;
create function privado.max_tentativas_acesso() returns integer language sql immutable set search_path = '' as $$ select 6 $$;
create function privado.dias_retencao_compra() returns integer language sql immutable set search_path = '' as $$ select 90 $$;

-- E-mail para o teto: no Gmail, sem pontos e sem +algo.
create function privado.email_canonico(p_email text) returns text
language sql immutable set search_path = '' as $$
  select case
    when split_part(p_email, '@', 2) in ('gmail.com', 'googlemail.com')
      then replace(split_part(split_part(p_email, '@', 1), '+', 1), '.', '') || '@gmail.com'
    else split_part(split_part(p_email, '@', 1), '+', 1) || '@' || split_part(p_email, '@', 2)
  end
$$;

revoke all on function
  privado.preco_plano_centavos(), privado.duracao_plano_meses(),
  privado.max_compras_por_email_dia(), privado.max_cobrancas_hora(),
  privado.max_tentativas_acesso(), privado.dias_retencao_compra(),
  privado.email_canonico(text)
  from public, anon, authenticated;

create function public.compra_criar(p_email text, p_dono_hash text, p_ambiente text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  insert into public.payments (email, dono_hash, ambiente, valor_centavos)
  values (lower(btrim(p_email)), p_dono_hash, p_ambiente, privado.preco_plano_centavos())
  returning payments.id into v_id;
  return v_id;
end $$;

-- Antes de falar com o Asaas: teto por e-mail (só compras com cobrança) e teto global por hora.
create function public.compra_pode_cobrar(p_compra uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_email text;
  v_canonico text;
begin
  select email into v_email from public.payments where id = p_compra;
  if not found then
    raise exception 'compra_inexistente';
  end if;
  v_canonico := privado.email_canonico(v_email);
  perform pg_advisory_xact_lock(hashtext('compra:' || v_canonico));

  if (select count(*) from public.payment_attempts a
      where a.criado_em > now() - interval '1 hour') >= privado.max_cobrancas_hora() then
    raise exception 'compra_teto_global';
  end if;

  if (select count(distinct p.id) from public.payments p
      join public.payment_attempts a on a.compra_id = p.id
      where p.id <> p_compra
        and privado.email_canonico(p.email) = v_canonico
        and a.criado_em > now() - interval '24 hours')
     >= privado.max_compras_por_email_dia() then
    raise exception 'compra_teto_email';
  end if;
end $$;

-- Registra a cobrança criada no Asaas e a torna a ativa da compra.
create function public.compra_guardar_tentativa(
  p_compra uuid, p_tipo text, p_asaas_id text, p_cliente text, p_expira_em timestamptz
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.payment_attempts (asaas_id, compra_id, tipo, expira_em)
  values (p_asaas_id, p_compra, p_tipo, p_expira_em)
  on conflict (asaas_id) do nothing;

  if p_tipo = 'pix' then
    update public.payments
    set asaas_cliente_id = p_cliente, asaas_pix_id = p_asaas_id, asaas_pix_expira_em = p_expira_em,
        asaas_checkout_id = null, asaas_checkout_expira_em = null, atualizado_em = now(),
        estado = case when estado = 'recusado' then 'criado'::public.pagamento_estado else estado end
    where id = p_compra and estado in ('criado', 'recusado');
  elsif p_tipo = 'checkout' then
    update public.payments
    set asaas_cliente_id = coalesce(p_cliente, asaas_cliente_id),
        asaas_checkout_id = p_asaas_id, asaas_checkout_expira_em = p_expira_em,
        asaas_pix_id = null, asaas_pix_expira_em = null, atualizado_em = now(),
        estado = case when estado = 'recusado' then 'criado'::public.pagamento_estado else estado end
    where id = p_compra and estado in ('criado', 'recusado');
  else
    raise exception 'compra_acao_invalida';
  end if;
end $$;

-- Freio das consultas à API: no máximo 1 a cada p_segundos por compra.
create function public.compra_pode_consultar(p_compra uuid, p_segundos integer)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update public.payments set consultado_em = now()
  where id = p_compra
    and (consultado_em is null or consultado_em < now() - make_interval(secs => p_segundos));
  return found;
end $$;

-- Uma porta para todos os estados. p_acao: aprovar | pendente | recusado | estorno | reter.
-- p_ref: id do parcelamento ou do pagamento no Asaas. Devolve o livro, se a compra o criou agora
-- (novo) e o alerta, se ele é novo. O alerta fica em `alertas` e só vai para `alertas_enviados`
-- quando o e-mail sai (compra_marcar_alerta).
create function public.compra_registrar(
  p_compra uuid,
  p_ref text,
  p_acao text,
  p_valor_centavos integer,
  p_meio text,
  p_parcelas integer,
  p_responsavel uuid,
  p_alerta text default null
)
returns table (book_id uuid, novo boolean, alerta text)
language plpgsql security definer set search_path = '' as $$
declare
  v public.payments%rowtype;
  v_livro uuid;
  v_alerta text;
  v_outro_ref boolean;
begin
  select * into v from public.payments where id = p_compra for update;
  if not found then
    raise exception 'compra_inexistente';
  end if;
  -- Pagamento de outro ref numa compra que já tem o seu (o duplicado).
  v_outro_ref := v.asaas_ref is not null and v.asaas_ref is distinct from p_ref;

  if p_acao = 'aprovar' then
    if v.estado in ('retido', 'estornado') then
      v_alerta := case when v_outro_ref then 'pagamento_duplicado' end;
    elsif v.book_id is not null then
      v_alerta := case when v_outro_ref then 'pagamento_duplicado' end;
    elsif p_valor_centavos is distinct from v.valor_centavos then
      update public.payments set estado = 'retido', asaas_ref = p_ref, atualizado_em = now()
      where id = p_compra;
      v_alerta := 'valor_diferente';
    else
      if p_responsavel is null then
        raise exception 'compra_sem_responsavel';
      end if;
      if p_meio not in ('pix', 'cartao') or p_parcelas not between 1 and 12 then
        raise exception 'compra_acao_invalida';
      end if;
      -- A mesma regra do admin: uma só forma de criar livro com plano.
      v_livro := public.admin_ativar_plano(p_responsavel, null, privado.duracao_plano_meses());
      update public.payments
      set estado = 'aprovado', asaas_ref = p_ref, meio = p_meio, parcelas = p_parcelas,
          book_id = v_livro, aprovado_em = now(), atualizado_em = now()
      where id = p_compra;
      if exists (select 1 from public.payments p
                 where p.email = v.email and p.id <> p_compra and p.estado = 'aprovado'
                   and p.aprovado_em > now() - interval '24 hours') then
        v_alerta := 'segunda_compra_24h';
      end if;
      if v_alerta is not null and not v_alerta = any (v.alertas) then
        update public.payments set alertas = alertas || v_alerta where id = p_compra;
      else
        v_alerta := null;
      end if;
      return query select v_livro, true, v_alerta;
      return;
    end if;

  elsif p_acao in ('estorno', 'reter') then
    if p_acao = 'reter' and p_alerta is null then
      raise exception 'compra_acao_invalida';
    end if;
    if v_outro_ref then
      -- Estorno ou contestação do pagamento duplicado: avisa, não mexe na compra.
      v_alerta := coalesce(p_alerta, 'estorno') || '_outro_pagamento';
    elsif v.estado not in ('retido', 'estornado') then
      update public.payments
      set estado = case when p_acao = 'estorno' then 'estornado' else 'retido' end::public.pagamento_estado,
          asaas_ref = coalesce(v.asaas_ref, p_ref), atualizado_em = now()
      where id = p_compra;
      v_alerta := coalesce(p_alerta, 'estorno');
    else
      v_alerta := p_alerta;
    end if;

  elsif p_acao = 'pendente' then
    if v.estado in ('criado', 'recusado') then
      update public.payments set estado = 'pendente', atualizado_em = now() where id = p_compra;
    end if;

  elsif p_acao = 'recusado' then
    if v.estado in ('criado', 'pendente') then
      update public.payments set estado = 'recusado', atualizado_em = now() where id = p_compra;
    end if;

  else
    raise exception 'compra_acao_invalida';
  end if;

  if v_alerta is not null and not v_alerta = any (v.alertas) then
    update public.payments set alertas = alertas || v_alerta where id = p_compra;
  else
    v_alerta := null;
  end if;
  return query select v.book_id, false, v_alerta;
end $$;

create function public.compra_marcar_alerta(p_compra uuid, p_alerta text)
returns void language sql security definer set search_path = '' as $$
  update public.payments set alertas_enviados = alertas_enviados || p_alerta
  where id = p_compra and p_alerta = any (alertas) and not p_alerta = any (alertas_enviados)
$$;

-- Conta uma tentativa de enviar o acesso. Devolve 'acesso_falhou' (registrado como alerta) na
-- última; depois dela, falso em `pode`, e só o admin reenvia.
create function public.compra_tentar_acesso(p_compra uuid)
returns table (pode boolean, alerta text)
language plpgsql security definer set search_path = '' as $$
declare
  v_n smallint;
begin
  update public.payments set acesso_tentativas = acesso_tentativas + 1
  where id = p_compra and acesso_enviado_em is null
    and acesso_tentativas < privado.max_tentativas_acesso()
  returning acesso_tentativas into v_n;
  if not found then
    return query select false, null::text;
    return;
  end if;
  if v_n = privado.max_tentativas_acesso() then
    update public.payments set alertas = alertas || 'acesso_falhou'::text
    where id = p_compra and not 'acesso_falhou' = any (alertas);
    return query select true, 'acesso_falhou'::text;
    return;
  end if;
  return query select true, null::text;
end $$;

create function public.compra_marcar_acesso(p_compra uuid)
returns void language sql security definer set search_path = '' as $$
  update public.payments set acesso_enviado_em = now()
  where id = p_compra and acesso_enviado_em is null
$$;

create function public.admin_listar_compras()
returns table (
  id uuid, criado_em timestamptz, ambiente text, email text, valor_centavos integer, meio text,
  parcelas smallint, estado public.pagamento_estado, alertas text[], alertas_enviados text[],
  acesso_enviado_em timestamptz, acesso_tentativas smallint, book_id uuid, asaas_id text
)
language sql stable security definer set search_path = '' as $$
  select id, criado_em, ambiente, email, valor_centavos, meio, parcelas, estado, alertas,
         alertas_enviados, acesso_enviado_em, acesso_tentativas, book_id,
         coalesce(asaas_ref, asaas_pix_id, asaas_checkout_id)
  from public.payments order by criado_em desc limit 30
$$;

create function public.compras_para_conferir(p_ambiente text)
returns table (id uuid, estado public.pagamento_estado)
language sql stable security definer set search_path = '' as $$
  select p.id, p.estado from public.payments p
  where p.ambiente = p_ambiente
    and (
      (p.estado in ('criado', 'pendente', 'recusado')
       and exists (select 1 from public.payment_attempts a where a.compra_id = p.id)
       and p.criado_em between now() - interval '72 hours' and now() - interval '5 minutes')
      or (p.estado = 'aprovado' and p.acesso_enviado_em is null
          and p.acesso_tentativas < privado.max_tentativas_acesso())
      or not (p.alertas <@ p.alertas_enviados)
    )
  order by p.consultado_em nulls first, p.criado_em
  limit 100
$$;

-- LGPD: compra que não virou pagamento não guarda o e-mail para sempre (varredura diária).
create function public.servico_apagar_compras_vencidas()
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_n integer;
begin
  delete from public.payments p
  where p.book_id is null and p.estado in ('criado', 'pendente', 'recusado')
    and (p.criado_em < now() - make_interval(days => privado.dias_retencao_compra())
         or (p.criado_em < now() - interval '1 day'
             and not exists (select 1 from public.payment_attempts a where a.compra_id = p.id)));
  get diagnostics v_n = row_count;
  return v_n;
end $$;

revoke all on function
  public.compra_criar(text, text, text),
  public.compra_pode_cobrar(uuid),
  public.compra_guardar_tentativa(uuid, text, text, text, timestamptz),
  public.compra_pode_consultar(uuid, integer),
  public.compra_registrar(uuid, text, text, integer, text, integer, uuid, text),
  public.compra_marcar_alerta(uuid, text),
  public.compra_tentar_acesso(uuid),
  public.compra_marcar_acesso(uuid),
  public.admin_listar_compras(),
  public.compras_para_conferir(text),
  public.servico_apagar_compras_vencidas()
  from public, anon, authenticated;
grant execute on function
  public.compra_criar(text, text, text),
  public.compra_pode_cobrar(uuid),
  public.compra_guardar_tentativa(uuid, text, text, text, timestamptz),
  public.compra_pode_consultar(uuid, integer),
  public.compra_registrar(uuid, text, text, integer, text, integer, uuid, text),
  public.compra_marcar_alerta(uuid, text),
  public.compra_tentar_acesso(uuid),
  public.compra_marcar_acesso(uuid),
  public.admin_listar_compras(),
  public.compras_para_conferir(text),
  public.servico_apagar_compras_vencidas()
  to service_role;
