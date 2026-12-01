-- LGPD: aceite dos termos, baixar tudo e exclusão por pedido (P85, P86, P87, T62, T63, T64).
-- Design: docs/designs/lgpd.md. Reversão: supabase/reversao/20261204120000_lgpd.down.sql.
-- RASCUNHO: fica em docs/designs/lgpd/ até a aprovação; a sessão 2 move para supabase/migrations/.

-- ── 1. Versão dos documentos (espelho de TERMOS_VERSAO em lib/config.ts) ─────
create function privado.termos_versao() returns smallint
  language sql immutable set search_path = '' as $$ select 1::smallint $$;
create function privado.dias_carencia_exclusao() returns integer
  language sql immutable set search_path = '' as $$ select 7 $$;

-- ── 2. Aceite (T62): uma linha por pessoa e versão; só insert ──────────────
create table public.aceites (
  user_id uuid not null references auth.users (id) on delete cascade,
  versao smallint not null check (versao between 1 and 99),
  origem text not null check (origem in ('compra', 'convite', 'entrada')),
  aceito_em timestamptz not null default now(),
  primary key (user_id, versao)
);
alter table public.aceites enable row level security;
revoke all on public.aceites from public, anon, authenticated, porta_autor, service_role;
grant select on public.aceites to authenticated;
grant select, insert on public.aceites to service_role;
create policy "lê os próprios" on public.aceites for select to authenticated
  using (user_id = (select auth.uid()));

-- A compra guarda a versão aceita antes de pagar (o comprador ainda não tem conta).
alter table public.payments
  add column termos_versao smallint check (termos_versao is null or termos_versao between 1 and 99);

drop function public.compra_criar(text, text, text);
create function public.compra_criar(p_email text, p_dono_hash text, p_ambiente text, p_termos_versao smallint)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if p_termos_versao is distinct from privado.termos_versao() then
    raise exception 'termos_versao_antiga';
  end if;
  insert into public.payments (email, dono_hash, ambiente, valor_centavos, termos_versao)
  values (lower(btrim(p_email)), p_dono_hash, p_ambiente, privado.preco_plano_centavos(), p_termos_versao)
  returning payments.id into v_id;
  return v_id;
end $$;

-- Compra aprovada: o aceite passa para a conta do responsável. Idempotente.
create function public.servico_aceite_da_compra(p_compra uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.aceites (user_id, versao, origem)
  select m.user_id, p.termos_versao, 'compra'
  from public.payments p
  join public.book_members m on m.book_id = p.book_id and m.papel = 'responsavel'
  where p.id = p_compra and p.estado = 'aprovado' and p.termos_versao is not null
  on conflict do nothing;
end $$;

-- Convite aceito ou 1ª entrada depois de uma versão nova: só a versão atual.
create function public.aceitar_termos(p_versao smallint, p_origem text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then
    raise exception 'sem_sessao';
  end if;
  if p_versao is distinct from privado.termos_versao() then
    raise exception 'termos_versao_antiga';
  end if;
  if p_origem is null or p_origem not in ('convite', 'entrada') then
    raise exception 'termos_origem_invalida';
  end if;
  insert into public.aceites (user_id, versao, origem)
  values ((select auth.uid()), p_versao, p_origem)
  on conflict do nothing;
end $$;

-- ── 3. Baixar tudo (P86, T63): a lista dos arquivos, só para o responsável ──
-- Os caminhos de todos os buckets começam por livros/{livro}/ (CHECK de cada tabela).
-- O recorte do QR (bucket qr) é derivado do áudio original e fica de fora.
create function public.pacote_arquivos(p_livro uuid)
returns table (bucket text, caminho text, bytes bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not privado.eh_responsavel(p_livro) then
    raise exception 'so_responsavel';
  end if;
  return query
  select o.bucket_id::text, o.name::text, coalesce((o.metadata ->> 'size')::bigint, 0)
  from storage.objects o
  where o.bucket_id in ('audios', 'acervo', 'causos', 'mensagens', 'exportacoes')
    and o.name like 'livros/' || p_livro::text || '/%'
  order by o.bucket_id, o.name;
end $$;

-- ── 4. Exclusão por pedido (P87, T64) ───────────────────────────────────────
alter table public.books
  add column exclusao_pedida_em timestamptz,
  add column exclusao_pedida_por uuid references auth.users (id) on delete set null;

-- Código de QR de livro excluído: nunca volta a ser sorteado; o player diz "removido".
-- Sem livro nem história: só o código e a data.
create table public.qr_codigos_extintos (
  codigo text primary key check (codigo ~ '^[2-9A-HJKMNP-Z]{8}$'),
  extinto_em timestamptz not null default now()
);
alter table public.qr_codigos_extintos enable row level security;
revoke all on public.qr_codigos_extintos from public, anon, authenticated, porta_autor, service_role;
grant select on public.qr_codigos_extintos to service_role;

-- Liga as guardas "nada se apaga" só dentro de servico_excluir_livro, para aquele livro
-- (o mesmo padrão de ecoa.apagar_mensagem). O GUC é local à transação. Fica executável por
-- todos os papéis: as guardas rodam com o papel de quem apaga (service_role, authenticated...).
create function privado.excluindo(p_book uuid) returns boolean
language sql stable set search_path = '' as $$
  select p_book is not null
     and coalesce(current_setting('ecoa.excluir_livro', true), '') = p_book::text
$$;

create or replace function privado.so_insert() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' and tg_level = 'ROW' and privado.excluindo(old.book_id) then
    return old;
  end if;
  -- Gatilho por comando não vê a linha: basta a exclusão em curso (a função só apaga aquele livro).
  if tg_op = 'DELETE' and tg_level = 'STATEMENT'
     and coalesce(current_setting('ecoa.excluir_livro', true), '') <> '' then
    return null;
  end if;
  raise exception 'versao_imutavel';
end $$;

create or replace function privado.qr_imutavel() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' and privado.excluindo(old.book_id) then
    return old;
  end if;
  if tg_op = 'UPDATE'
     and new.codigo = old.codigo and new.book_id = old.book_id
     and new.story_id is not distinct from old.story_id
     and new.message_id is not distinct from old.message_id
     and new.criado_em = old.criado_em
     and (new.criado_por is not distinct from old.criado_por or new.criado_por is null) then
    return new;
  end if;
  raise exception 'qr_imutavel';
end $$;

-- book_exports e family_messages: a guarda de hoje, com a porta da exclusão no apagar.
create or replace function privado.export_imutavel() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' and privado.excluindo(old.book_id) then
    return old;
  end if;
  if tg_op = 'UPDATE'
     and new.id = old.id and new.book_id = old.book_id and new.versao = old.versao
     and new.conteudo = old.conteudo and new.qr_esperados = old.qr_esperados and new.criado_em = old.criado_em
     and (new.publicado_por is not distinct from old.publicado_por or new.publicado_por is null) then
    if old.estado = 'gerando' then return new; end if;
    -- Pronta ou falhou: só o publicado_por pode virar nulo (usuário apagado).
    if row(new.estado, new.espec, new.paginas, new.lombada_mm, new.pasta, new.miolo_bytes, new.capa_bytes,
           new.erro, new.terminado_em)
       is not distinct from
       row(old.estado, old.espec, old.paginas, old.lombada_mm, old.pasta, old.miolo_bytes, old.capa_bytes,
           old.erro, old.terminado_em) then
      return new;
    end if;
  end if;
  raise exception 'export_imutavel';
end $$;

create or replace function privado.mensagem_regras() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if old.estado = 'rascunho'
       or coalesce(current_setting('ecoa.apagar_mensagem', true), '') = old.id::text
       or privado.excluindo(old.book_id) then
      return old;
    end if;
    raise exception 'mensagem_imutavel';
  end if;
  if new.id <> old.id or new.book_id <> old.book_id or new.access_id <> old.access_id
     or new.aparelho_hash <> old.aparelho_hash or new.nome <> old.nome or new.relacao <> old.relacao
     or new.criado_em <> old.criado_em or new.consentimento_em <> old.consentimento_em
     or new.consentimento_versao <> old.consentimento_versao
     or new.audio_caminho is distinct from old.audio_caminho
     or new.foto_caminho is distinct from old.foto_caminho
     or (old.audio_recebido_em is not null and new.audio_recebido_em is distinct from old.audio_recebido_em)
     or (old.duracao_s is not null and new.duracao_s is distinct from old.duracao_s)
     or (old.audio_recusado and not new.audio_recusado)
     or (old.foto_recebida_em is not null and new.foto_recebida_em is distinct from old.foto_recebida_em)
     or (old.transcricao is not null and new.transcricao is distinct from old.transcricao)
     or (old.texto_enviado is not null and new.texto_enviado is distinct from old.texto_enviado)
     or (old.enviada_em is not null and new.enviada_em is distinct from old.enviada_em)
     or (old.estado <> 'rascunho' and new.estado = 'rascunho')
     -- Depois de enviada, nada do envio muda (foto atrasada não entra; áudio não é recusado depois).
     or (old.estado <> 'rascunho' and (new.foto_recebida_em is distinct from old.foto_recebida_em
         or new.audio_recusado <> old.audio_recusado)) then
    raise exception 'mensagem_imutavel';
  end if;
  return new;
end $$;

-- O sorteio pula os códigos extintos.
create or replace function privado.qr_sortear_codigo() returns text
language plpgsql volatile set search_path = '' as $$
declare
  a constant text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  b bytea;
  v integer;
  c text;
begin
  loop
    c := '';
    b := uuid_send(gen_random_uuid());
    for i in 0..15 loop
      continue when i in (6, 8);  -- bits fixos de versão e variante do uuid v4
      v := get_byte(b, i);
      continue when v >= 248;     -- 248 = 8 × 31
      c := c || substr(a, (v % 31) + 1, 1);
      exit when length(c) = 8;
    end loop;
    if length(c) = 8 and not exists (select 1 from public.qr_codigos_extintos x where x.codigo = c) then
      return c;
    end if;
  end loop;
end $$;

-- O player diz "removido" para o código de um livro excluído.
create or replace function public.servico_ouvir_qr(p_codigo text, p_chave text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_10min timestamptz := date_bin('10 minutes', now(), timestamptz '2026-01-01');
  v_min timestamptz := date_trunc('minute', now());
  v_global constant text := repeat('0', 64);
  v_achou boolean := false;
  q record;
  s record;
begin
  if p_chave is null or p_chave !~ '^[0-9a-f]{64}$' or p_chave = v_global then
    raise exception 'chave_invalida';
  end if;
  if coalesce((select n from public.qr_consultas
               where chave = p_chave and tipo = 'erro' and janela = v_10min), 0) >= privado.qr_erros_por_chave()
     or coalesce((select n from public.qr_consultas
                  where chave = v_global and tipo = 'erro' and janela = v_10min), 0) >= privado.qr_erros_global() then
    return jsonb_build_object('estado', 'limite');
  end if;

  if p_codigo is not null and p_codigo ~ '^[2-9A-HJKMNP-Z]{8}$' then
    select * into q from public.qr_codes x where x.codigo = p_codigo;
    v_achou := found;
  end if;
  -- Livro excluído por pedido (P87): o código existiu e não toca mais. Não conta como erro.
  if not v_achou and exists (select 1 from public.qr_codigos_extintos x where x.codigo = p_codigo) then
    return jsonb_build_object('estado', 'removido');
  end if;
  if not v_achou then
    perform privado.qr_contar(p_chave, 'erro', v_10min);
    perform privado.qr_contar(v_global, 'erro', v_10min);
    return jsonb_build_object('estado', 'nao_encontrado');
  end if;

  if privado.qr_contar(p_chave, 'acerto', v_min) > privado.qr_acertos_por_minuto() then
    return jsonb_build_object('estado', 'limite');
  end if;
  if q.desativado_em is not null then return jsonb_build_object('estado', 'desativado'); end if;
  -- Mensagem arquivada (spam, pedido de quem enviou): para de tocar já; desarquivar volta.
  if q.message_id is not null and (select f.estado from public.family_messages f where f.id = q.message_id)
                                  is distinct from 'enviada' then
    return jsonb_build_object('estado', 'desativado');
  end if;
  if q.audio_caminho is null
     or q.audio_fonte is distinct from privado.fonte_audio_do_qr(q.story_id, q.message_id) then
    return jsonb_build_object('estado', 'preparando', 'pedir_audio', privado.qr_reservar_audio(q.codigo));
  end if;

  if q.message_id is not null then
    select f.nome, f.relacao into s from public.family_messages f where f.id = q.message_id;
    return jsonb_build_object('estado', 'ok', 'tipo', 'mensagem', 'nome', s.nome, 'relacao', s.relacao,
      'audio_caminho', q.audio_caminho);
  end if;
  select st.titulo, st.ano into s from public.stories st where st.id = q.story_id;
  return jsonb_build_object('estado', 'ok', 'tipo', 'historia', 'titulo', s.titulo, 'ano', s.ano,
    'audio_caminho', q.audio_caminho);
end $$;

-- Pedido do responsável (ou do admin, para o autor que escreveu ao encarregado).
create function public.pedir_exclusao(p_livro uuid) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  v_em timestamptz;
begin
  if not privado.eh_responsavel(p_livro) then
    raise exception 'so_responsavel';
  end if;
  update public.books set exclusao_pedida_em = coalesce(exclusao_pedida_em, now()),
                          exclusao_pedida_por = coalesce(exclusao_pedida_por, (select auth.uid()))
  where id = p_livro
  returning exclusao_pedida_em into v_em;
  return v_em + make_interval(days => privado.dias_carencia_exclusao());
end $$;

create function public.cancelar_exclusao(p_livro uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not privado.eh_responsavel(p_livro) then
    raise exception 'so_responsavel';
  end if;
  update public.books set exclusao_pedida_em = null, exclusao_pedida_por = null where id = p_livro;
end $$;

create function public.admin_pedir_exclusao(p_livro uuid) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  v_em timestamptz;
begin
  update public.books set exclusao_pedida_em = coalesce(exclusao_pedida_em, now())
  where id = p_livro
  returning exclusao_pedida_em into v_em;
  if v_em is null then
    raise exception 'livro_inexistente';
  end if;
  return v_em + make_interval(days => privado.dias_carencia_exclusao());
end $$;

create function public.admin_pedidos_exclusao()
returns table (livro uuid, pedida_em timestamptz, pode_em timestamptz)
language sql stable security definer set search_path = '' as $$
  select b.id, b.exclusao_pedida_em,
         b.exclusao_pedida_em + make_interval(days => privado.dias_carencia_exclusao())
  from public.books b
  where b.exclusao_pedida_em is not null
  order by b.exclusao_pedida_em
$$;

-- Lista de objetos do livro num bucket, para o servidor apagar pela API do Storage
-- (o Supabase não deixa apagar storage.objects por SQL).
create function public.servico_objetos_do_livro(p_livro uuid, p_bucket text, p_limite integer)
returns setof text
language plpgsql stable security definer set search_path = '' as $$
begin
  return query
  select o.name::text from storage.objects o
  where o.bucket_id = p_bucket and o.name like 'livros/' || p_livro::text || '/%'
  order by o.name
  limit least(greatest(p_limite, 1), 1000);
end $$;

-- Apaga as linhas do livro numa transação. Só depois da carência. Devolve as contas que ficaram
-- sem livro nenhum (e não são admin), para o servidor apagar no Auth.
-- Fica: payments (obrigação fiscal; book_id vira nulo) e o código do QR em qr_codigos_extintos.
create function public.servico_excluir_livro(p_livro uuid) returns uuid[]
language plpgsql security definer set search_path = '' as $$
declare
  v_pedida timestamptz;
  v_contas uuid[];
begin
  select exclusao_pedida_em into v_pedida from public.books where id = p_livro for update;
  if not found then
    return '{}';  -- já excluído: repetir não é erro (passo do Inngest)
  end if;
  if v_pedida is null then
    raise exception 'exclusao_nao_pedida';
  end if;
  if v_pedida > now() - make_interval(days => privado.dias_carencia_exclusao()) then
    raise exception 'exclusao_em_carencia';
  end if;

  perform set_config('ecoa.excluir_livro', p_livro::text, true);

  select coalesce(array_agg(m.user_id), '{}') into v_contas
  from public.book_members m
  join auth.users u on u.id = m.user_id
  where m.book_id = p_livro
    and coalesce(u.raw_app_meta_data ->> 'role', '') <> 'admin'
    and not exists (select 1 from public.book_members o where o.user_id = m.user_id and o.book_id <> p_livro);

  insert into public.qr_codigos_extintos (codigo)
  select q.codigo from public.qr_codes q where q.book_id = p_livro
  on conflict do nothing;

  -- Das folhas para a raiz (as chaves com RESTRICT não esperam o fim do comando).
  delete from public.qr_codes where book_id = p_livro;
  delete from public.book_exports where book_id = p_livro;
  delete from public.story_versions where book_id = p_livro;
  delete from public.story_proposals where book_id = p_livro;
  delete from public.book_context where book_id = p_livro;
  delete from public.glossary_entries where book_id = p_livro;
  delete from public.ai_usage where book_id = p_livro;
  delete from public.transcripts where book_id = p_livro;
  delete from public.story_recordings where book_id = p_livro;
  delete from public.recordings where book_id = p_livro;
  update public.stories set divisao_de = null where book_id = p_livro and divisao_de is not null;
  delete from public.stories where book_id = p_livro;
  delete from public.family_messages where book_id = p_livro;
  delete from public.events where book_id = p_livro;
  delete from public.books where id = p_livro;  -- o resto sai em cascata

  return v_contas;
end $$;

-- ── 5. Permissões ───────────────────────────────────────────────────────────
revoke all on function
  privado.termos_versao(), privado.dias_carencia_exclusao(),
  public.compra_criar(text, text, text, smallint),
  public.servico_aceite_da_compra(uuid),
  public.aceitar_termos(smallint, text),
  public.pacote_arquivos(uuid),
  public.pedir_exclusao(uuid),
  public.cancelar_exclusao(uuid),
  public.admin_pedir_exclusao(uuid),
  public.admin_pedidos_exclusao(),
  public.servico_objetos_do_livro(uuid, text, integer),
  public.servico_excluir_livro(uuid)
  from public, anon, authenticated;
grant execute on function privado.excluindo(uuid) to service_role, authenticated, porta_autor;
grant execute on function
  public.aceitar_termos(smallint, text),
  public.pacote_arquivos(uuid),
  public.pedir_exclusao(uuid),
  public.cancelar_exclusao(uuid)
  to authenticated;
grant execute on function
  privado.termos_versao(), privado.dias_carencia_exclusao(),
  public.compra_criar(text, text, text, smallint),
  public.servico_aceite_da_compra(uuid),
  public.admin_pedir_exclusao(uuid),
  public.admin_pedidos_exclusao(),
  public.servico_objetos_do_livro(uuid, text, integer),
  public.servico_excluir_livro(uuid)
  to service_role;
