-- Link do autor: lista inteira, histórias, correção e complemento (P90 a P93).
-- Design: docs/designs/autor-historias.md. Reversão: supabase/reversao/20261209120000_autor_historias.down.sql.
--
-- Padrão T29: as portas autor_* têm dono porta_autor e fixam o livro do token (ecoa.livro).
-- O que precisa de outras tabelas (texto da versão, trava, propostas, contagens) passa por
-- auxiliares de dono postgres, executáveis só por porta_autor, que também filtram pelo livro
-- fixado: porta_autor não ganha nenhum privilégio em edit_locks, story_proposals nem
-- story_versions.

-- ── 1. Tetos ─────────────────────────────────────────────────────────────────
create function privado.max_correcoes_autor_livro_dia() returns integer
language sql immutable set search_path = '' as $$ select 100 $$;  -- MAX_CORRECOES_AUTOR_LIVRO_DIA
create function privado.max_correcoes_autor_historia_dia() returns integer
language sql immutable set search_path = '' as $$ select 20 $$;   -- MAX_CORRECOES_AUTOR_HISTORIA_DIA
create function privado.max_complementos_autor_dia() returns integer
language sql immutable set search_path = '' as $$ select 3 $$;    -- MAX_COMPLEMENTOS_AUTOR_DIA
create function privado.carencia_trava_s() returns integer
language sql immutable set search_path = '' as $$ select 180 $$;  -- CARENCIA_TRAVA_AUTOR_S
revoke all on function privado.max_correcoes_autor_livro_dia(), privado.max_correcoes_autor_historia_dia(),
  privado.max_complementos_autor_dia(), privado.carencia_trava_s() from public;

create index story_versions_autor_dia on public.story_versions (book_id, criado_em) where origem = 'autor';

-- ── 2. Perguntas: a lista inteira (P90 substitui P37) ─────────────────────────
drop policy "porta do autor" on public.prompts;
create policy "porta do autor" on public.prompts for select to porta_autor
  using (book_id = privado.livro_do_autor_atual() and estado in ('para_enviar', 'enviada'));
grant select (banco_id) on public.prompts to porta_autor;

-- ── 3. Histórias: colunas que o autor lê e as que a correção escreve ─────────
grant select (id, book_id, titulo, ano, estado, texto, texto_marcacoes, texto_rev, arquivada_em, criado_em),
  update (texto, texto_marcacoes, texto_rev, texto_por, texto_origem, texto_em, revisada_em, revisada_por)
  on public.stories to porta_autor;
create policy "porta do autor" on public.stories for select to porta_autor
  using (book_id = privado.livro_do_autor_atual());
create policy "porta do autor corrige" on public.stories for update to porta_autor
  using (book_id = privado.livro_do_autor_atual() and estado = 'pronta' and arquivada_em is null)
  with check (book_id = privado.livro_do_autor_atual());

-- ── 4. Auxiliares (dono postgres, só porta_autor executa, só o livro do token) ─
-- Texto atual normalizado: o de stories ou, se ninguém editou (texto null), o da última versão
-- com o título e o ano de stories (P46), como aplicar_proposta. Parágrafos com id e editado.
create function privado.autor_texto(p_story uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare s record; v_base jsonb; v_marcas jsonb;
begin
  select x.titulo, x.ano, x.texto, x.texto_marcacoes into s from public.stories x
  where x.id = p_story and x.book_id = privado.livro_do_autor_atual();
  if not found then return null; end if;
  if s.texto is not null then
    v_base := s.texto; v_marcas := s.texto_marcacoes;
  else
    select v.conteudo, v.marcacoes into v_base, v_marcas from public.story_versions v
    where v.story_id = p_story order by v.numero desc limit 1;
    if v_base is null then return null; end if;
    v_base := v_base - 'ano' || jsonb_build_object('titulo', coalesce(s.titulo, v_base ->> 'titulo', ''))
              || case when s.ano is null then '{}'::jsonb else jsonb_build_object('ano', s.ano) end;
  end if;
  return jsonb_build_object(
    'conteudo', (v_base - 'paragrafos') || jsonb_build_object('paragrafos', privado.paragrafos_atuais(p_story)),
    'marcacoes', coalesce(v_marcas, '[]'::jsonb));
end $$;

-- Situação da história para o autor: quem edita, complemento pendente e correções do dia.
create function privado.autor_situacao(p_story uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_livro uuid := privado.livro_do_autor_atual(); v_nome text; v_recente boolean;
begin
  if not exists (select 1 from public.stories s where s.id = p_story and s.book_id = v_livro) then
    return null;
  end if;
  select l.nome, l.expira_em > now() - make_interval(secs => privado.carencia_trava_s())
    into v_nome, v_recente
  from public.edit_locks l where l.story_id = p_story;
  return jsonb_build_object(
    'ocupada', case when coalesce(v_recente, false) then v_nome end,
    'complemento', exists (select 1 from public.story_proposals p where p.story_id = p_story
                             and p.tipo = 'audio' and p.estado in ('gerando', 'pronta'))
                   or exists (select 1 from public.recordings r where r.book_id = v_livro
                                and r.para_historia = p_story and r.criado_em > now() - interval '1 day'
                                and not exists (select 1 from public.story_recordings sr
                                                where sr.recording_id = r.id)),
    'correcoes_livro', (select count(*) from public.story_versions v where v.book_id = v_livro
                          and v.origem = 'autor' and v.criado_em > now() - interval '1 day'),
    'correcoes_historia', (select count(*) from public.story_versions v where v.book_id = v_livro
                             and v.story_id = p_story and v.origem = 'autor'
                             and v.criado_em > now() - interval '1 day'));
end $$;

-- Pode complementar? null = sim; senão o código do erro. As mesmas contas de acrescentar_audio,
-- feitas antes de o autor gravar (lá elas falhariam em silêncio).
create function privado.autor_pode_complementar(p_story uuid, p_duracao_s integer) returns text
language plpgsql stable security definer set search_path = '' as $$
declare v_livro uuid := privado.livro_do_autor_atual();
begin
  if not exists (select 1 from public.stories s where s.id = p_story and s.book_id = v_livro
                   and s.estado = 'pronta' and s.arquivada_em is null) then
    return 'historia_indisponivel';
  end if;
  if not exists (select 1 from public.books b where b.id = v_livro
                   and b.ia_consentimento_versao >= privado.consentimento_ia_versao()) then
    return 'sem_consentimento_ia';
  end if;
  if (privado.autor_situacao(p_story) ->> 'complemento')::boolean then return 'complemento_pendente'; end if;
  if p_duracao_s > privado.max_audio_extra_s()
     or privado.fala_da_historia_s(p_story) + p_duracao_s > privado.max_fala_historia_s()
     or (select count(*) from public.story_recordings sr where sr.story_id = p_story)
        >= privado.max_audios_historia() then
    return 'complemento_longo';
  end if;
  if (select count(*) from public.recordings r where r.book_id = v_livro and r.author_access_id is not null
      and r.para_historia is not null and r.criado_em > now() - interval '1 day')
     >= privado.max_complementos_autor_dia() then
    return 'limite_gravacoes';
  end if;
  return null;
end $$;

revoke all on function privado.autor_texto(uuid), privado.autor_situacao(uuid),
  privado.autor_pode_complementar(uuid, integer) from public, anon, authenticated, service_role;
grant execute on function privado.autor_texto(uuid), privado.autor_situacao(uuid),
  privado.autor_pode_complementar(uuid, integer), privado.guardar_versao(uuid),
  privado.conteudo_valido(jsonb), privado.max_paragrafos(), privado.max_letras_paragrafo(), privado.max_correcoes_autor_livro_dia(),
  privado.max_correcoes_autor_historia_dia() to porta_autor;

-- ── 5. Complemento: gravação do autor presa a uma história pronta ────────────
grant select (para_historia), insert (para_historia) on public.recordings to porta_autor;
create policy "porta do autor acrescenta só em história pronta" on public.recordings as restrictive
  for insert to porta_autor
  with check (para_historia is null or exists (
    select 1 from public.stories s
    where s.id = recordings.para_historia and s.book_id = recordings.book_id
      and s.estado = 'pronta' and s.arquivada_em is null));

-- ── 6. Portas ────────────────────────────────────────────────────────────────
grant create on schema public to porta_autor;

-- Corpo de 20261206120000 com 4 mudanças: lista em para_enviar e enviada (enviadas primeiro),
-- banco_id para os tópicos, sugestão (nome e áudio) só na enviada, e a contagem de histórias.
create or replace function public.autor_pagina(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_livro uuid; b record;
begin
  select livro_id into v_livro from privado.acesso_do_autor(p_token);
  if v_livro is null then return null; end if;
  select autor_nome, autor_apelido, autor_consentimento_versao into b from public.books where id = v_livro;
  return jsonb_build_object(
    'nome', coalesce(b.autor_apelido, b.autor_nome),
    'consentiu', coalesce(b.autor_consentimento_versao >= privado.consentimento_autor_versao(), false),
    'aberto', privado.livro_editavel(v_livro),
    'historias', (select count(*) from public.stories s where s.book_id = v_livro
                    and s.arquivada_em is null and s.estado <> 'falhou'),
    'perguntas', coalesce((
      select jsonb_agg(jsonb_build_object('id', q.id, 'tipo', q.tipo, 'texto', q.texto,
        'foto', q.foto, 'sugestao_nome', q.sugestao_nome, 'sugestao_audio', q.sugestao_audio,
        'enviada', q.enviada, 'banco_id', q.banco_id) order by q.n)
      from (
        select p.id, p.tipo, p.texto, f.caminho as foto, p.banco_id, p.estado = 'enviada' as enviada,
          case when p.estado = 'enviada' then p.sugestao_nome end as sugestao_nome,
          case when p.estado = 'enviada' then p.sugestao_audio_caminho end as sugestao_audio,
          row_number() over (order by (p.estado = 'enviada') desc, p.enviada_em desc nulls last,
                             p.ordem, p.id) as n
        from public.prompts p left join public.photos f on f.book_id = p.book_id and f.id = p.photo_id
        where p.book_id = v_livro and p.estado in ('para_enviar', 'enviada')
        order by n limit 300) q), '[]'::jsonb));
end $$;

-- Lista das histórias. 'escrevendo' = todo estado antes de pronta (ouvindo, escrevendo,
-- dividindo, separar). Falhou e arquivada não aparecem. null = link inválido.
create function public.autor_historias(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_livro uuid;
begin
  select livro_id into v_livro from privado.acesso_do_autor(p_token);
  if v_livro is null then return null; end if;
  if not exists (select 1 from public.books where id = v_livro
                   and autor_consentimento_versao >= privado.consentimento_autor_versao()) then
    raise exception 'sem_consentimento';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', h.id, 'titulo', h.titulo, 'ano', h.ano,
      'estado', case when h.estado = 'pronta' then 'pronta' else 'escrevendo' end) order by h.criado_em desc)
    from (select s.id, s.titulo, s.ano, s.estado, s.criado_em from public.stories s
          where s.book_id = v_livro and s.arquivada_em is null and s.estado <> 'falhou'
          order by s.criado_em desc limit 200) h), '[]'::jsonb);
end $$;

-- Uma história: só id e texto de cada parágrafo (sem fontes nem grifos). Outro livro e
-- inexistente dão a mesma resposta.
create function public.autor_historia(p_token text, p_story uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_livro uuid; s record; v_texto jsonb; v_sit jsonb;
begin
  select livro_id into v_livro from privado.acesso_do_autor(p_token);
  if v_livro is null then return null; end if;
  if not exists (select 1 from public.books where id = v_livro
                   and autor_consentimento_versao >= privado.consentimento_autor_versao()) then
    raise exception 'sem_consentimento';
  end if;
  select x.id, x.titulo, x.ano, x.estado, x.texto_rev into s from public.stories x
  where x.id = p_story and x.book_id = v_livro and x.arquivada_em is null and x.estado <> 'falhou';
  if not found then return jsonb_build_object('existe', false); end if;
  if s.estado = 'pronta' then
    v_texto := privado.autor_texto(p_story) -> 'conteudo';
    v_sit := privado.autor_situacao(p_story);
  end if;
  return jsonb_build_object('existe', true, 'id', s.id,
    'titulo', coalesce(s.titulo, v_texto ->> 'titulo'), 'ano', coalesce(s.ano::text, v_texto ->> 'ano'),
    'estado', case when s.estado = 'pronta' then 'pronta' else 'escrevendo' end,
    'rev', s.texto_rev,
    'paragrafos', coalesce((
      select jsonb_agg(jsonb_build_object('id', p ->> 'id', 'texto', p ->> 'texto') order by n)
      from jsonb_array_elements(v_texto -> 'paragrafos') with ordinality as t(p, n)), '[]'::jsonb),
    'ocupada', v_sit ->> 'ocupada',
    'complemento', coalesce((v_sit ->> 'complemento')::boolean, false),
    'aberto', privado.livro_editavel(v_livro));
end $$;

-- Corrige o texto de um parágrafo; devolve o texto_rev novo. Uma correção = uma versão com
-- origem 'autor'; o parágrafo fica editado (travado para a IA, T12); os grifos dele saem;
-- a marca de revisada sai (a família confere de novo antes de imprimir, P48 e P67).
create function public.autor_corrigir_paragrafo(p_token text, p_story uuid, p_rev integer,
  p_paragrafo text, p_texto text)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_livro uuid; s record; v_atual jsonb; v_idx integer; v_novo jsonb; v_sit jsonb;
  v_texto text;
begin
  select livro_id into v_livro from privado.acesso_do_autor(p_token);
  if v_livro is null then raise exception 'link_invalido'; end if;
  -- Sem caracteres de controle nem de direção do texto; forma NFC.
  v_texto := btrim(regexp_replace(normalize(coalesce(p_texto, ''), NFC),
    '[\x01-\x08\x0B\x0C\x0E-\x1F\x7F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]', '', 'g'));
  if p_story is null or p_rev is null or p_paragrafo is null or p_paragrafo !~ '^[a-z0-9-]{1,40}$'
     or char_length(v_texto) not between 1 and privado.max_letras_paragrafo() then
    raise exception 'dados_invalidos';
  end if;
  if not exists (select 1 from public.books where id = v_livro
                   and autor_consentimento_versao >= privado.consentimento_autor_versao()) then
    raise exception 'sem_consentimento';
  end if;
  if not privado.livro_editavel(v_livro) then raise exception 'livro_fechado'; end if;
  select x.id, x.texto, x.texto_rev into s from public.stories x
  where x.id = p_story and x.book_id = v_livro and x.estado = 'pronta' and x.arquivada_em is null
  for update;
  if not found then raise exception 'historia_indisponivel'; end if;
  v_sit := privado.autor_situacao(p_story);
  if v_sit ->> 'ocupada' is not null then raise exception 'historia_ocupada'; end if;
  if s.texto_rev <> p_rev then raise exception 'texto_desatualizado'; end if;
  if (v_sit ->> 'correcoes_livro')::integer >= privado.max_correcoes_autor_livro_dia()
     or (v_sit ->> 'correcoes_historia')::integer >= privado.max_correcoes_autor_historia_dia() then
    raise exception 'limite_correcoes';
  end if;
  v_atual := privado.autor_texto(p_story);
  if v_atual is null then raise exception 'historia_indisponivel'; end if;
  select (n - 1)::integer into v_idx
  from jsonb_array_elements(v_atual -> 'conteudo' -> 'paragrafos') with ordinality as t(p, n)
  where p ->> 'id' = p_paragrafo;
  if v_idx is null then raise exception 'texto_desatualizado'; end if;
  if v_atual -> 'conteudo' -> 'paragrafos' -> v_idx ->> 'texto' = v_texto then return s.texto_rev; end if;
  v_novo := jsonb_set(v_atual -> 'conteudo', array['paragrafos', v_idx::text],
    (v_atual -> 'conteudo' -> 'paragrafos' -> v_idx) || jsonb_build_object('texto', v_texto, 'editado', true));
  if not privado.conteudo_valido(v_novo) then
    if octet_length(v_novo::text) > 400000 then raise exception 'texto_grande'; end if;
    raise exception 'dados_invalidos';
  end if;
  -- Sessão de membro ainda não guardada vira versão antes.
  perform privado.guardar_versao(p_story);
  update public.stories set
    texto = v_novo,
    texto_marcacoes = coalesce((select jsonb_agg(m) from jsonb_array_elements(v_atual -> 'marcacoes') m
                                where m ->> 'paragrafo' is distinct from (v_idx + 1)::text), '[]'::jsonb),
    texto_rev = texto_rev + 1, texto_por = null, texto_origem = 'autor', texto_em = now(),
    revisada_em = null, revisada_por = null
  where id = p_story;
  perform privado.guardar_versao(p_story);
  return s.texto_rev + 1;
end $$;

-- Corpo de 20261206120000 com 3 mudanças: p_para_historia (complemento), pergunta em
-- para_enviar ou enviada (P90) e o insert com para_historia.
drop function public.autor_preparar_gravacao(text, uuid, uuid, text, bigint, integer);
create function public.autor_preparar_gravacao(
  p_token text, p_id uuid, p_prompt uuid, p_ext text, p_tamanho_bytes bigint, p_duracao_s integer,
  p_para_historia uuid default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_acesso uuid; v_livro uuid; v_caminho text; v record; v_motivo text;
begin
  select acesso_id, livro_id into v_acesso, v_livro from privado.acesso_do_autor(p_token);
  if v_livro is null then raise exception 'link_invalido'; end if;
  if p_id is null or p_ext is null or p_ext not in ('webm', 'm4a')
     or p_duracao_s is null or p_duracao_s not between 1 and privado.max_gravacao_s() + 60
     or p_tamanho_bytes is null or p_tamanho_bytes not between 1 and privado.max_audio_bytes()
     or p_tamanho_bytes > p_duracao_s::bigint * 20000 + 65536   -- até 160 kbps
     or (p_para_historia is not null and p_prompt is not null) then
    raise exception 'dados_invalidos';
  end if;
  if not exists (select 1 from public.books where id = v_livro
                   and autor_consentimento_versao >= privado.consentimento_autor_versao()) then
    raise exception 'sem_consentimento';
  end if;
  if not privado.livro_editavel(v_livro) then raise exception 'livro_fechado'; end if;

  -- Uma fila por livro: a busca, os tetos e o insert não correm em paralelo.
  perform pg_advisory_xact_lock(hashtextextended('gravacoes_autor:' || v_livro::text, 0));

  -- A política só mostra gravações do autor deste livro; um id de outro livro não aparece
  -- aqui e cai no unique_violation do insert, tratado no fim.
  select r.upload, r.caminho, r.criado_em into v from public.recordings r
  where r.id = p_id and r.book_id = v_livro and r.author_access_id is not null;
  if found then
    if v.upload = 'recebido' then
      return jsonb_build_object('id', p_id, 'caminho', v.caminho, 'recebida', true);
    end if;
    if v.criado_em <= now() - interval '7 days' then raise exception 'gravacao_expirada'; end if;
    return jsonb_build_object('id', p_id, 'caminho', v.caminho, 'recebida', false);
  end if;

  if p_prompt is not null and not exists (
    select 1 from public.prompts where book_id = v_livro and id = p_prompt
      and estado in ('para_enviar', 'enviada')) then
    raise exception 'pergunta_invalida';
  end if;
  if p_para_historia is not null then
    v_motivo := privado.autor_pode_complementar(p_para_historia, p_duracao_s);
    if v_motivo is not null then raise exception '%', v_motivo; end if;
  end if;
  if (select count(*) from public.recordings r where r.book_id = v_livro and r.author_access_id is not null
      and r.criado_em > now() - interval '1 day') >= privado.max_gravacoes_autor_por_dia()
     or (select coalesce(sum(r.tamanho_bytes), 0) from public.recordings r where r.book_id = v_livro
      and r.author_access_id is not null and r.criado_em > now() - interval '1 day')
        + p_tamanho_bytes > privado.max_bytes_autor_por_dia()
     or (select count(*) from public.recordings r where r.book_id = v_livro and r.author_access_id is not null
      and r.upload = 'enviando' and r.criado_em > now() - interval '7 days') >= 5 then
    raise exception 'limite_gravacoes';
  end if;

  v_caminho := 'livros/' || v_livro::text || '/audios/' || p_id::text || '.' || p_ext;
  insert into public.recordings (id, book_id, origem, prompt_id, nome_arquivo, caminho, content_type,
    tamanho_bytes, duracao_s, author_access_id, criado_por, para_historia)
  values (p_id, v_livro, (case when p_prompt is null then 'livre' else 'autor' end)::public.recording_origem,
    p_prompt, 'gravacao.' || p_ext, v_caminho,
    case p_ext when 'm4a' then 'audio/mp4' else 'audio/webm' end,
    p_tamanho_bytes, p_duracao_s, v_acesso, null, p_para_historia);
  return jsonb_build_object('id', p_id, 'caminho', v_caminho, 'recebida', false);
exception when unique_violation then
  raise exception 'dados_invalidos';
end $$;

alter function public.autor_historias(text) owner to porta_autor;
alter function public.autor_historia(text, uuid) owner to porta_autor;
alter function public.autor_corrigir_paragrafo(text, uuid, integer, text, text) owner to porta_autor;
alter function public.autor_preparar_gravacao(text, uuid, uuid, text, bigint, integer, uuid) owner to porta_autor;
revoke create on schema public from porta_autor;

revoke all on function public.autor_historias(text), public.autor_historia(text, uuid),
  public.autor_corrigir_paragrafo(text, uuid, integer, text, text),
  public.autor_preparar_gravacao(text, uuid, uuid, text, bigint, integer, uuid)
  from public, anon, authenticated;
grant execute on function public.autor_historias(text), public.autor_historia(text, uuid),
  public.autor_corrigir_paragrafo(text, uuid, integer, text, text),
  public.autor_preparar_gravacao(text, uuid, uuid, text, bigint, integer, uuid) to anon;
