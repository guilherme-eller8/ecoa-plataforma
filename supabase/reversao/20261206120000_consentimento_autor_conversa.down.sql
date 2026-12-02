-- Reversão de 20261206120000_consentimento_autor_conversa.sql.
-- Trava com dado: um sim dado pela conversa, um sim v3 pelo link ou uma revogação só existem no
-- histórico novo, e a reversão apagaria a prova. Forçar: set ecoa.reversao_destrutiva = 'sim'.
do $$
begin
  if coalesce(current_setting('ecoa.reversao_destrutiva', true), '') <> 'sim' and exists (
       select 1 from public.autor_consentimentos
       where origem in ('conversa', 'admin') or versao >= 3) then
    raise exception 'reversao_com_consentimentos';
  end if;
end $$;

-- A política volta como a da divisão (20261117). Se a divisão já foi revertida antes (teste
-- de reversão fora de ordem), as colunas do lote não existem e ela fica como a de 20261114.
drop policy "membro cria com plano ativo" on public.recordings;
do $$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public'
               and table_name = 'recordings' and column_name = 'lote_total') then
    create policy "membro cria com plano ativo" on public.recordings for insert to authenticated
      with check (privado.eh_membro(book_id) and privado.livro_editavel(book_id)
                  and upload = 'enviando' and origem in ('upload', 'lote', 'conversa')
                  and (lote_id is null or (lote_total is not null and lote_ordem is not null
                                           and lote_ordem <= lote_total)));
  else
    create policy "membro cria com plano ativo" on public.recordings for insert to authenticated
      with check (privado.eh_membro(book_id) and privado.livro_editavel(book_id)
                  and upload = 'enviando' and origem in ('upload', 'lote', 'conversa'));
  end if;
end $$;

drop function public.admin_revogar_consentimento_autor(uuid, uuid);
drop function public.consentir_pelo_autor(uuid, smallint, text);

-- As portas do link voltam a olhar só a data.
create or replace function public.autor_pagina(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_livro uuid; b record;
begin
  select livro_id into v_livro from privado.acesso_do_autor(p_token);
  if v_livro is null then return null; end if;
  select autor_nome, autor_apelido, autor_consentimento_em into b from public.books where id = v_livro;
  return jsonb_build_object(
    'nome', coalesce(b.autor_apelido, b.autor_nome),
    'consentiu', b.autor_consentimento_em is not null,
    'aberto', privado.livro_editavel(v_livro),
    'perguntas', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'tipo', p.tipo, 'texto', p.texto,
        'foto', f.caminho, 'sugestao_nome', p.sugestao_nome, 'sugestao_audio', p.sugestao_audio_caminho)
        order by p.enviada_em desc, p.ordem)
      from public.prompts p left join public.photos f on f.book_id = p.book_id and f.id = p.photo_id
      where p.book_id = v_livro and p.estado = 'enviada'), '[]'::jsonb));
end $$;

create or replace function public.autor_preparar_gravacao(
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
  if not exists (select 1 from public.books where id = v_livro and autor_consentimento_em is not null) then
    raise exception 'sem_consentimento';
  end if;
  if not privado.livro_editavel(v_livro) then raise exception 'livro_fechado'; end if;

  perform pg_advisory_xact_lock(hashtextextended('gravacoes_autor:' || v_livro::text, 0));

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

drop function public.autor_consentir(text, smallint, text);
create function public.autor_consentir(p_token text, p_versao smallint) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_livro uuid;
begin
  select livro_id into v_livro from privado.acesso_do_autor(p_token);
  if v_livro is null or p_versao is null or p_versao not between 1 and 99 then return false; end if;
  update public.books set autor_consentimento_em = now(), autor_consentimento_versao = p_versao
  where id = v_livro and autor_consentimento_em is null;
  return true;
end $$;
grant create on schema public to porta_autor;
alter function public.autor_consentir(text, smallint) owner to porta_autor;
revoke create on schema public from porta_autor;
revoke all on function public.autor_consentir(text, smallint) from public, authenticated;
grant execute on function public.autor_consentir(text, smallint) to anon;

drop table public.autor_consentimentos;

revoke select (autor_consentimento_versao, autor_consentimento_revogado_em),
  update (autor_consentimento_origem, autor_consentimento_revogado_em)
  on public.books from porta_autor;
alter table public.books
  drop constraint books_consentimento_revogado_sem_sim,
  drop constraint books_consentimento_origem,
  drop column autor_consentimento_revogado_em,
  drop column autor_consentimento_origem;

drop function privado.consentimento_autor_versao();
