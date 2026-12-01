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

-- Compatível com o app antigo durante o deploy: sem a versão, a compra nasce sem aceite
-- (a pessoa aceita em /aceitar na 1ª entrada). Com a versão, só a atual.
drop function public.compra_criar(text, text, text);
create function public.compra_criar(p_email text, p_dono_hash text, p_ambiente text,
                                    p_termos_versao smallint default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if p_termos_versao is not null and p_termos_versao <> privado.termos_versao() then
    raise exception 'termos_versao_antiga';
  end if;
  insert into public.payments (email, dono_hash, ambiente, valor_centavos, termos_versao)
  values (lower(btrim(p_email)), p_dono_hash, p_ambiente, privado.preco_plano_centavos(), p_termos_versao)
  returning payments.id into v_id;
  return v_id;
end $$;

-- compra_registrar: igual à de 20261203120000, com o aceite e o livro excluído (acima).
create or replace function public.compra_registrar(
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
    -- Aprovada cujo livro foi excluído por pedido (P87): book_id virou nulo; não cria outro.
    elsif v.book_id is not null or v.estado = 'aprovado' then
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
      -- O aceite feito antes de pagar passa para a conta, na mesma transação do livro (T62).
      if v.termos_versao is not null then
        insert into public.aceites (user_id, versao, origem)
        values (p_responsavel, v.termos_versao, 'compra')
        on conflict do nothing;
      end if;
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

-- ── 3. Baixar tudo (P86, T63): os arquivos que o banco reconhece, só para o responsável ──
-- Mensagem em rascunho (não enviada), causo sem áudio recebido e upload pela metade ficam de
-- fora. O recorte do QR (bucket qr) é derivado; os PDFs publicados saem pelo link da versão.
create function public.pacote_arquivos(p_livro uuid)
returns table (bucket text, caminho text, tipo text, dono uuid, criado_em timestamptz, bytes bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not privado.eh_responsavel(p_livro) then
    raise exception 'so_responsavel';
  end if;
  return query
  with arquivos (bucket, caminho, tipo, dono, criado_em) as (
    select 'audios', r.caminho, 'gravacao', r.id, r.criado_em
      from public.recordings r where r.book_id = p_livro
    union all
    select 'acervo', f.caminho, 'foto', f.id, f.criado_em
      from public.photos f where f.book_id = p_livro
    union all
    select 'causos', c.audio_caminho, 'causo', c.id, c.criado_em
      from public.causos c where c.book_id = p_livro and c.audio_recebido_em is not null
    union all
    select 'mensagens', m.audio_caminho, 'mensagem_audio', m.id, m.criado_em
      from public.family_messages m
      where m.book_id = p_livro and m.estado <> 'rascunho' and m.audio_caminho is not null
    union all
    select 'mensagens', m.foto_caminho, 'mensagem_foto', m.id, m.criado_em
      from public.family_messages m
      where m.book_id = p_livro and m.estado <> 'rascunho' and m.foto_caminho is not null
  )
  select a.bucket, a.caminho, a.tipo, a.dono, a.criado_em, (o.metadata ->> 'size')::bigint
  from arquivos a
  join storage.objects o on o.bucket_id = a.bucket and o.name = a.caminho
  where coalesce((o.metadata ->> 'size')::bigint, 0) > 0
  order by a.bucket, a.caminho;
end $$;

-- ── 4. Exclusão por pedido (P87, T64) ───────────────────────────────────────
alter table public.books
  add column exclusao_pedida_em timestamptz,
  add column exclusao_pedida_por uuid references auth.users (id) on delete set null,
  add column exclusao_origem text check (exclusao_origem in ('app', 'admin')),
  add constraint books_exclusao_completa
    check ((exclusao_pedida_em is null) = (exclusao_origem is null));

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
  -- Gatilhos por linha (transcripts). Os por comando são de TRUNCATE e continuam recusando.
  if tg_op = 'DELETE' and tg_level = 'ROW' and privado.excluindo(old.book_id) then
    return old;
  end if;
  raise exception 'versao_imutavel';
end $$;

-- story_versions e story_proposals têm guardas próprias: a mesma porta, o resto igual.
create or replace function privado.versao_imutavel() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' and privado.excluindo(old.book_id) then
    return old;
  end if;
  if tg_op = 'UPDATE' and new.criado_por is null
     and (to_jsonb(new) - 'criado_por') = (to_jsonb(old) - 'criado_por') then
    return new;
  end if;
  raise exception 'versao_imutavel';
end $$;

create or replace function privado.proposta_imutavel() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' and privado.excluindo(old.book_id) then
    return old;
  end if;
  if tg_op = 'DELETE' then raise exception 'versao_imutavel'; end if;
  if old.estado::text in ('aplicada', 'descartada', 'falhou')
     and (to_jsonb(new) - array['pedida_por', 'decidida_por'])
         <> (to_jsonb(old) - array['pedida_por', 'decidida_por']) then
    raise exception 'versao_imutavel';
  end if;
  return new;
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

-- O sorteio é o mesmo; só descarta código extinto.
create or replace function privado.qr_sortear_codigo() returns text
language plpgsql volatile set search_path = '' as $$
declare
  a constant text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  b bytea;
  v integer;
  c text := '';
begin
  loop
    b := uuid_send(gen_random_uuid());
    for i in 0..15 loop
      continue when i in (6, 8);  -- bits fixos de versão e variante do uuid v4
      v := get_byte(b, i);
      continue when v >= 248;     -- 248 = 8 × 31
      c := c || substr(a, (v % 31) + 1, 1);
      if length(c) = 8 then
        -- Código de livro excluído nunca volta (P87): descarta e segue sorteando.
        if not exists (select 1 from public.qr_codigos_extintos x where x.codigo = c) then
          return c;
        end if;
        c := '';
      end if;
    end loop;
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
    if privado.qr_contar(p_chave, 'acerto', v_min) > privado.qr_acertos_por_minuto() then
      return jsonb_build_object('estado', 'limite');
    end if;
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

-- Pedido do responsável no app. Repetir não muda a data.
create function public.pedir_exclusao(p_livro uuid) returns timestamptz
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

-- O responsável desiste do que ele pediu. Pedido de titular registrado pelo admin só o admin cancela.
create function public.cancelar_exclusao(p_livro uuid) returns void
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

-- Pedido que chegou ao encarregado (autor, titular). Grava qual admin registrou.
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

create function public.admin_cancelar_exclusao(p_livro uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.books set exclusao_pedida_em = null, exclusao_pedida_por = null, exclusao_origem = null
  where id = p_livro;
end $$;

create function public.admin_pedidos_exclusao()
returns table (livro uuid, origem text, pedida_em timestamptz, pode_em timestamptz)
language sql stable security definer set search_path = '' as $$
  select b.id, b.exclusao_origem, b.exclusao_pedida_em,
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

-- Contas que só têm este livro e não são admin. Lidas no 1º passo, antes de apagar.
create function public.servico_contas_do_livro(p_livro uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(m.user_id), '{}')
  from public.book_members m
  join auth.users u on u.id = m.user_id
  where m.book_id = p_livro
    and coalesce(u.raw_app_meta_data ->> 'role', '') <> 'admin'
    and not exists (select 1 from public.book_members o where o.user_id = m.user_id and o.book_id <> p_livro)
$$;

-- Conferência na hora de apagar a conta: entre o banco e o Auth a pessoa pode ter aceitado
-- um convite ou comprado outro livro.
create function public.servico_conta_sem_livro(p_usuario uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.book_members m where m.user_id = p_usuario)
     and not exists (select 1 from public.book_invites i
                     join auth.users u on lower(u.email) = lower(i.email)
                     where u.id = p_usuario and i.aceito_em is null and i.revogado_em is null
                       and i.expira_em > now())
     and coalesce((select u.raw_app_meta_data ->> 'role' from auth.users u where u.id = p_usuario), '') <> 'admin'
$$;

-- Prefixos livros/{id}/ sem livro no banco (upload que chegou depois da exclusão, job em voo).
-- A varredura diária apaga.
create function public.servico_prefixos_orfaos(p_bucket text, p_limite integer)
returns setof uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  return query
  select distinct split_part(o.name, '/', 2)::uuid
  from storage.objects o
  where o.bucket_id = p_bucket
    and o.name ~ '^livros/[0-9a-f-]{36}/'
    and o.created_at < now() - interval '1 day'
    and not exists (select 1 from public.books b where b.id::text = split_part(o.name, '/', 2))
  limit least(greatest(p_limite, 1), 100);
end $$;

-- Apaga as linhas do livro numa transação. Só com pedido e depois da carência.
-- Devolve false se o livro já não existe (repetição do passo do Inngest).
-- Fica: payments (obrigação fiscal; book_id vira nulo) e o código do QR em qr_codigos_extintos.
create function public.servico_excluir_livro(p_livro uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_pedida timestamptz;
begin
  select exclusao_pedida_em into v_pedida from public.books where id = p_livro for update;
  if not found then
    return false;
  end if;
  if v_pedida is null then
    raise exception 'exclusao_nao_pedida';
  end if;
  if v_pedida > now() - make_interval(days => privado.dias_carencia_exclusao()) then
    raise exception 'exclusao_em_carencia';
  end if;

  perform set_config('ecoa.excluir_livro', p_livro::text, true);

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

  perform set_config('ecoa.excluir_livro', '', true);
  return true;
end $$;

-- ── 5. Permissões ───────────────────────────────────────────────────────────
-- As guardas rodam com o papel de quem apaga.
grant execute on function privado.excluindo(uuid) to service_role, authenticated, porta_autor;
revoke all on function
  privado.termos_versao(), privado.dias_carencia_exclusao(),
  public.compra_criar(text, text, text, smallint),
  public.compra_registrar(uuid, text, text, integer, text, integer, uuid, text),
  public.aceitar_termos(smallint, text),
  public.pacote_arquivos(uuid),
  public.pedir_exclusao(uuid),
  public.cancelar_exclusao(uuid),
  public.admin_pedir_exclusao(uuid, uuid),
  public.admin_cancelar_exclusao(uuid),
  public.admin_pedidos_exclusao(),
  public.servico_contas_do_livro(uuid),
  public.servico_conta_sem_livro(uuid),
  public.servico_prefixos_orfaos(text, integer),
  public.servico_objetos_do_livro(uuid, text, integer),
  public.servico_excluir_livro(uuid)
  from public, anon, authenticated;
grant execute on function
  public.aceitar_termos(smallint, text),
  public.pacote_arquivos(uuid),
  public.pedir_exclusao(uuid),
  public.cancelar_exclusao(uuid)
  to authenticated;
grant execute on function
  privado.termos_versao(), privado.dias_carencia_exclusao(),
  public.compra_criar(text, text, text, smallint),
  public.compra_registrar(uuid, text, text, integer, text, integer, uuid, text),
  public.admin_pedir_exclusao(uuid, uuid),
  public.admin_cancelar_exclusao(uuid),
  public.admin_pedidos_exclusao(),
  public.servico_contas_do_livro(uuid),
  public.servico_conta_sem_livro(uuid),
  public.servico_prefixos_orfaos(text, integer),
  public.servico_objetos_do_livro(uuid, text, integer),
  public.servico_excluir_livro(uuid)
  to service_role;
