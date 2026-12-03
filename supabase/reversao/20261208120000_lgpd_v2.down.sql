-- Reversão de 20261208120000_lgpd_v2.sql (S6, P89, T71). Design: docs/designs/lgpd-v2.md §9.
-- Duas formas, decididas aqui dentro:
--   completa: sem nenhum pedido registrado, volta ao estado anterior;
--   parcial: com pedido registrado, a prova fica (tabelas, guarda e leitura do admin) e só as
--   portas voltam a ser as de antes.
-- Nos dois casos: o ator_id já anulado não volta (é o objetivo) e os aceites da v2 ficam.
-- As funções originais vêm ANTES dos drops: plpgsql não rastreia dependência, e uma função
-- nova ficaria apontando para uma tabela apagada.

-- ── 1. As 5 portas voltam com o corpo integral de 20261204120000 e 20261206120000 ──
create or replace function public.pedir_exclusao(p_livro uuid) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  v_em timestamptz;
begin
  if not privado.eh_responsavel(p_livro) then
    raise exception 'so_responsavel';
  end if;
  update public.books
  set exclusao_pedida_em = coalesce(exclusao_pedida_em, now()),
      exclusao_pedida_por = case when exclusao_pedida_em is null then (select auth.uid()) else exclusao_pedida_por end,
      exclusao_origem = coalesce(exclusao_origem, 'app')
  where id = p_livro
  returning exclusao_pedida_em into v_em;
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
end $$;

create function public.admin_pedir_exclusao(p_livro uuid, p_admin uuid) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  v_em timestamptz;
begin
  update public.books
  set exclusao_pedida_em = coalesce(exclusao_pedida_em, now()),
      exclusao_pedida_por = case when exclusao_pedida_em is null then p_admin else exclusao_pedida_por end,
      exclusao_origem = 'admin'
  where id = p_livro
  returning exclusao_pedida_em into v_em;
  if v_em is null then
    raise exception 'livro_inexistente';
  end if;
  return v_em + make_interval(days => privado.dias_carencia_exclusao());
end $$;

create or replace function public.admin_cancelar_exclusao(p_livro uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.books set exclusao_pedida_em = null, exclusao_pedida_por = null, exclusao_origem = null
  where id = p_livro;
end $$;

create function public.admin_revogar_consentimento_autor(p_livro uuid, p_admin uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update public.books set autor_consentimento_em = null, autor_consentimento_versao = null,
    autor_consentimento_origem = null, autor_consentimento_revogado_em = now()
  where id = p_livro;
  if not found then return false; end if;
  insert into public.autor_consentimentos (book_id, tipo, origem, por)
  values (p_livro, 'revogado', 'admin', p_admin);
  return true;
end $$;

revoke all on function public.admin_pedir_exclusao(uuid, uuid) from public, anon, authenticated;
grant execute on function public.admin_pedir_exclusao(uuid, uuid) to service_role;
revoke all on function public.admin_revogar_consentimento_autor(uuid, uuid)
  from public, anon, authenticated, porta_autor;
grant execute on function public.admin_revogar_consentimento_autor(uuid, uuid) to service_role;

-- ── 2. Termos voltam à v1 ────────────────────────────────────────────────────
create or replace function privado.termos_versao() returns smallint
  language sql immutable set search_path = '' as $$ select 1::smallint $$;

-- ── 3. O que escreve sai sempre ──────────────────────────────────────────────
drop function public.admin_pedir_exclusao(uuid, uuid, timestamptz, text);
drop function public.admin_revogar_consentimento_autor(uuid, uuid, timestamptz, text);
drop function public.admin_registrar_pedido_titular(text, timestamptz, uuid, text, uuid);
drop function public.admin_responder_pedido_titular(uuid, text, uuid);
drop function public.servico_titular_exclusao_concluida(uuid);
drop function privado.titular_fechar_exclusao(uuid, text, uuid);
drop function public.servico_retencao();
drop function privado.anonimizar_eventos_sistema_dias();
drop index public.events_sistema_com_ator;

-- ── 4. Completa só sem pedido: a prova nunca é apagada por reversão ──────────
do $$
begin
  if exists (select 1 from public.titular_pedidos) then
    raise notice 'reversao_parcial: há pedidos do titular; tabelas e leitura do admin ficam';
    return;
  end if;
  drop function public.admin_pedidos_titular(boolean);
  drop table public.titular_respostas;
  drop table public.titular_pedidos;
  drop function privado.titular_imutavel();
  drop function privado.prazo_titular_dias();
  drop function privado.prazo_consumo_dias();
end $$;
