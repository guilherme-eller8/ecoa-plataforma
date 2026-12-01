-- S1 (auditoria de 01/12/2026, L4): lista os arquivos do Storage para a cópia no Cloudflare R2.
-- Só leitura, só a chave secreta (o job de backup no Inngest). Ordem estável (bucket, nome)
-- para paginar por chave: a API corta cada pedido em max_rows.
create function public.servico_objetos_para_copia(p_bucket text, p_nome text, p_limite integer)
returns table (bucket text, nome text, tamanho bigint, atualizado_em timestamptz)
language sql stable security definer set search_path = '' as $$
  select o.bucket_id::text, o.name::text,
         coalesce((o.metadata ->> 'size')::bigint, 0),
         coalesce(o.updated_at, o.created_at)
  from storage.objects o
  where o.bucket_id in ('audios', 'acervo', 'causos', 'mensagens', 'exportacoes', 'qr')
    and (o.bucket_id, o.name) > (coalesce(p_bucket, ''), coalesce(p_nome, ''))
  order by o.bucket_id, o.name
  limit least(greatest(p_limite, 1), 1000)
$$;

revoke execute on function public.servico_objetos_para_copia(text, text, integer)
  from public, anon, authenticated;
grant execute on function public.servico_objetos_para_copia(text, text, integer) to service_role;
