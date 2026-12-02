-- Reversão de 20261207120000_portas_robo.sql. Sem trava: os contadores e as reservas são
-- descartáveis (a contagem volta a ser payment_attempts).
-- compra_pode_cobrar volta ao corpo da 20261203120000 (conta payment_attempts, sem reserva).
create or replace function public.compra_pode_cobrar(p_compra uuid)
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

drop function public.compra_cobrancas_restantes(uuid);
drop table public.compra_reservas;
drop function public.servico_portas_limpar();
drop function public.servico_porta_contar(text, text);
drop table public.portas_consultas;
drop function privado.teto_da_porta(text);
drop function privado.max_cobrancas_por_compra();
drop function privado.max_mensagens_por_rede_hora();
drop function privado.max_links_entrada_por_rede_hora();
drop function privado.max_cobrancas_por_rede_hora();
drop function privado.max_compras_por_rede_hora();
