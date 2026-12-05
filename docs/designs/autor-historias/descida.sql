-- Reversão de 20261209120000_autor_historias.sql. As versões com origem 'autor' e as gravações
-- de complemento ficam (só insert); nada de dado é apagado.

drop function public.autor_corrigir_paragrafo(text, uuid, integer, text, text);
drop function public.autor_historia(text, uuid);
drop function public.autor_historias(text);
drop function public.autor_preparar_gravacao(text, uuid, uuid, text, bigint, integer, uuid);

grant create on schema public to porta_autor;

-- autor_pagina e autor_preparar_gravacao de 20261206120000, iguais.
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
    'perguntas', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'tipo', p.tipo, 'texto', p.texto,
        'foto', f.caminho, 'sugestao_nome', p.sugestao_nome, 'sugestao_audio', p.sugestao_audio_caminho)
        order by p.enviada_em desc, p.ordem)
      from public.prompts p left join public.photos f on f.book_id = p.book_id and f.id = p.photo_id
      where p.book_id = v_livro and p.estado = 'enviada'), '[]'::jsonb));
end $$;

create function public.autor_preparar_gravacao(
  p_token text, p_id uuid, p_prompt uuid, p_ext text, p_tamanho_bytes bigint, p_duracao_s integer
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_acesso uuid; v_livro uuid; v_caminho text; v record;
begin
  select acesso_id, livro_id into v_acesso, v_livro from privado.acesso_do_autor(p_token);
  if v_livro is null then raise exception 'link_invalido'; end if;
  if p_id is null or p_ext is null or p_ext not in ('webm', 'm4a')
     or p_duracao_s is null or p_duracao_s not between 1 and privado.max_gravacao_s() + 60
     or p_tamanho_bytes is null or p_tamanho_bytes not between 1 and privado.max_audio_bytes()
     or p_tamanho_bytes > p_duracao_s::bigint * 20000 + 65536 then   -- até 160 kbps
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
    select 1 from public.prompts where book_id = v_livro and id = p_prompt and estado = 'enviada') then
    raise exception 'pergunta_invalida';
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
    tamanho_bytes, duracao_s, author_access_id, criado_por)
  values (p_id, v_livro, (case when p_prompt is null then 'livre' else 'autor' end)::public.recording_origem,
    p_prompt, 'gravacao.' || p_ext, v_caminho,
    case p_ext when 'm4a' then 'audio/mp4' else 'audio/webm' end,
    p_tamanho_bytes, p_duracao_s, v_acesso, null);
  return jsonb_build_object('id', p_id, 'caminho', v_caminho, 'recebida', false);
exception when unique_violation then
  raise exception 'dados_invalidos';
end $$;
alter function public.autor_preparar_gravacao(text, uuid, uuid, text, bigint, integer) owner to porta_autor;
revoke create on schema public from porta_autor;
revoke all on function public.autor_preparar_gravacao(text, uuid, uuid, text, bigint, integer)
  from public, anon, authenticated;
grant execute on function public.autor_preparar_gravacao(text, uuid, uuid, text, bigint, integer) to anon;

-- Complemento
drop policy "porta do autor acrescenta só em história pronta" on public.recordings;
revoke select (para_historia), insert (para_historia) on public.recordings from porta_autor;

-- Auxiliares e tetos
revoke execute on function privado.guardar_versao(uuid), privado.conteudo_valido(jsonb),
  privado.max_paragrafos(), privado.max_letras_paragrafo() from porta_autor;
drop function privado.autor_pode_complementar(uuid, integer);
drop function privado.autor_situacao(uuid);
drop function privado.autor_texto(uuid);

-- Histórias
drop policy "porta do autor corrige" on public.stories;
drop policy "porta do autor" on public.stories;
revoke select (id, book_id, titulo, ano, estado, texto, texto_marcacoes, texto_rev, arquivada_em, criado_em),
  update (texto, texto_marcacoes, texto_rev, texto_por, texto_origem, texto_em, revisada_em, revisada_por)
  on public.stories from porta_autor;

-- Perguntas
revoke select (banco_id) on public.prompts from porta_autor;
drop policy "porta do autor" on public.prompts;
create policy "porta do autor" on public.prompts for select to porta_autor
  using (book_id = privado.livro_do_autor_atual() and estado = 'enviada');

drop index public.story_versions_autor_dia;
drop function privado.carencia_trava_s();
drop function privado.max_complementos_autor_dia();
drop function privado.max_correcoes_autor_historia_dia();
drop function privado.max_correcoes_autor_livro_dia();
