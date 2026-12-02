-- S4 (auditoria de 01/12/2026, C1 e B4; P88, T68): o sim do próprio autor também no modo
-- conversa, com histórico só de inserção, versão atual exigida e revogação que não apaga a prova.
-- Design aprovado: docs/designs/consentimento-autor-conversa.md.

-- ── 1. Versão atual do texto do autor ──────────────────────────────────────
-- Espelha CONSENTIMENTO_AUTOR_VERSAO (config-banco.test.ts). A política de recordings chama
-- com o papel de quem grava: authenticated executa (é uma constante).
create function privado.consentimento_autor_versao() returns smallint
language sql immutable set search_path = '' as $$ select 3::smallint $$;
revoke execute on function privado.consentimento_autor_versao() from public;
grant execute on function privado.consentimento_autor_versao()
  to authenticated, porta_autor, service_role;

-- ── 2. Estado atual em books ───────────────────────────────────────────────
alter table public.books
  add column autor_consentimento_origem text
    check (autor_consentimento_origem in ('link_autor', 'conversa')),
  add column autor_consentimento_revogado_em timestamptz;
update public.books set autor_consentimento_origem = 'link_autor'
  where autor_consentimento_em is not null;
alter table public.books
  add constraint books_consentimento_origem
    check ((autor_consentimento_em is null) = (autor_consentimento_origem is null)),
  add constraint books_consentimento_revogado_sem_sim
    check (autor_consentimento_revogado_em is null or autor_consentimento_em is null);
-- A porta do autor lê a versão e grava a origem; o link novo (depois de uma revogação) reabre.
grant select (autor_consentimento_versao, autor_consentimento_revogado_em),
  update (autor_consentimento_origem, autor_consentimento_revogado_em)
  on public.books to porta_autor;

-- ── 3. Histórico só de inserção ────────────────────────────────────────────
-- A prova de cada sim e de cada revogação. Nunca se edita; só sai com o livro, na exclusão
-- por pedido (P87): a cascata passa pela guarda com o GUC ecoa.excluir_livro.
create table public.autor_consentimentos (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references public.books (id) on delete cascade,
  tipo text not null check (tipo in ('sim', 'revogado')),
  versao smallint check (versao between 1 and 99),
  texto_sha256 text check (texto_sha256 ~ '^[0-9a-f]{64}$'),
  origem text not null check (origem in ('link_autor', 'conversa', 'admin')),
  por uuid references auth.users (id) on delete set null, -- quem segurava o celular / o admin
  autor_nome text check (char_length(autor_nome) <= 120), -- como o livro chamava o autor
  criado_em timestamptz not null default now(),
  constraint consentimento_sim_completo
    check (tipo <> 'sim' or (versao is not null and texto_sha256 is not null))
);
create index autor_consentimentos_livro on public.autor_consentimentos (book_id, criado_em);
alter table public.autor_consentimentos enable row level security;
revoke all on public.autor_consentimentos from public, anon, authenticated, porta_autor;
grant all on public.autor_consentimentos to service_role;
grant select on public.autor_consentimentos to authenticated;
grant insert (book_id, tipo, versao, texto_sha256, origem, autor_nome)
  on public.autor_consentimentos to porta_autor;
create policy "membro lê o histórico do livro" on public.autor_consentimentos
  for select to authenticated using (privado.eh_membro(book_id));
create policy "porta do autor registra o sim" on public.autor_consentimentos
  for insert to porta_autor with check (tipo = 'sim' and origem = 'link_autor');
create trigger autor_consentimentos_so_insert before update or delete on public.autor_consentimentos
  for each row execute function privado.so_insert();

-- Os 2 sins que já existiam vieram do link (v1 sem IA, v2 com IA). Hash do texto daquela versão
-- (lib/autor/consentimento.ts; o teste confere que é o mesmo).
insert into public.autor_consentimentos (book_id, tipo, versao, texto_sha256, origem, autor_nome, criado_em)
select b.id, 'sim', b.autor_consentimento_versao,
  case b.autor_consentimento_versao
    when 1 then 'f3d482f331b07d0de7b643124d133c552fdd81f5d6e5d68502ffa23d85cafbf3'
    when 2 then 'f15344176a1bcc273c8f5a63e43c4fb3d9b5c7282271307bffd866bde1869de2'
  end,
  'link_autor', coalesce(b.autor_apelido, b.autor_nome), b.autor_consentimento_em
from public.books b
where b.autor_consentimento_em is not null and b.autor_consentimento_versao in (1, 2);

-- ── 4. Link do autor: versão atual, origem e histórico ─────────────────────
-- Assinatura nova (com o hash do texto). Dono porta_autor, como as outras funções do token.
drop function public.autor_consentir(text, smallint);
create function public.autor_consentir(p_token text, p_versao smallint, p_texto_sha256 text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_livro uuid; v_nome text;
begin
  select livro_id into v_livro from privado.acesso_do_autor(p_token);
  if v_livro is null or p_versao is distinct from privado.consentimento_autor_versao()
     or p_texto_sha256 is null or p_texto_sha256 !~ '^[0-9a-f]{64}$' then
    return false;
  end if;
  -- O link vale depois de uma revogação: só existe se o admin trocou o link depois de falar
  -- com o autor (o antigo parou na hora da revogação).
  update public.books set autor_consentimento_em = now(), autor_consentimento_versao = p_versao,
    autor_consentimento_origem = 'link_autor', autor_consentimento_revogado_em = null
  where id = v_livro
    and (autor_consentimento_versao is null or autor_consentimento_versao < p_versao)
  returning coalesce(autor_apelido, autor_nome) into v_nome;
  if found then
    insert into public.autor_consentimentos (book_id, tipo, versao, texto_sha256, origem, autor_nome)
    values (v_livro, 'sim', p_versao, p_texto_sha256, 'link_autor', left(v_nome, 120));
  end if;
  return true;
end $$;
-- O novo dono precisa de CREATE no schema só durante a troca (a migration 114 tirou de propósito).
grant create on schema public to porta_autor;
alter function public.autor_consentir(text, smallint, text) owner to porta_autor;
revoke create on schema public from porta_autor;
revoke all on function public.autor_consentir(text, smallint, text) from public, authenticated;
grant execute on function public.autor_consentir(text, smallint, text) to anon;

-- ── 5. As outras portas do link leem a versão, não só a data ────────────────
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

-- ── 6. Conversa: o autor toca no celular de um membro ──────────────────────
-- 'novo' | 'ja_tinha'. Nome fora de autor_% (o teste lista só as funções da porta_autor).
create function public.consentir_pelo_autor(p_livro uuid, p_versao smallint, p_texto_sha256 text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_nome text; v_revogado timestamptz;
begin
  if p_versao is distinct from privado.consentimento_autor_versao()
     or p_texto_sha256 is null or p_texto_sha256 !~ '^[0-9a-f]{64}$' then
    raise exception 'dados_invalidos';
  end if;
  if not privado.eh_membro(p_livro) then raise exception 'sem_permissao'; end if;
  if not privado.livro_editavel(p_livro) then raise exception 'livro_fechado'; end if;
  select autor_consentimento_revogado_em into v_revogado from public.books
  where id = p_livro for update;
  if v_revogado is not null then raise exception 'autor_revogou'; end if;
  update public.books set autor_consentimento_em = now(), autor_consentimento_versao = p_versao,
    autor_consentimento_origem = 'conversa'
  where id = p_livro
    and (autor_consentimento_versao is null or autor_consentimento_versao < p_versao)
  returning coalesce(autor_apelido, autor_nome) into v_nome;
  if not found then return 'ja_tinha'; end if;
  insert into public.autor_consentimentos (book_id, tipo, versao, texto_sha256, origem, por, autor_nome)
  values (p_livro, 'sim', p_versao, p_texto_sha256, 'conversa', (select auth.uid()), left(v_nome, 120));
  return 'novo';
end $$;
revoke all on function public.consentir_pelo_autor(uuid, smallint, text) from public, anon, porta_autor;
grant execute on function public.consentir_pelo_autor(uuid, smallint, text) to authenticated;

-- ── 7. Revogação (só o admin, pela chave secreta) ──────────────────────────
-- Para de gravar na hora, guarda a prova e bloqueia o sim pela conversa. O pedido de
-- exclusão (P87) é registrado à parte (docs/lgpd/roteiros.md §5).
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
revoke all on function public.admin_revogar_consentimento_autor(uuid, uuid)
  from public, anon, authenticated, porta_autor;
grant execute on function public.admin_revogar_consentimento_autor(uuid, uuid) to service_role;

-- ── 8. Gravação de conversa só com o sim na versão atual ────────────────────
-- No banco, não só na tela. O membro já lê books do próprio livro: sem função definer.
drop policy "membro cria com plano ativo" on public.recordings;
create policy "membro cria com plano ativo" on public.recordings for insert to authenticated
  with check (privado.eh_membro(book_id) and privado.livro_editavel(book_id)
              and upload = 'enviando' and origem in ('upload', 'lote', 'conversa')
              and (origem <> 'conversa' or exists (
                select 1 from public.books b where b.id = book_id
                  and b.autor_consentimento_versao >= privado.consentimento_autor_versao()))
              and (lote_id is null or (lote_total is not null and lote_ordem is not null
                                       and lote_ordem <= lote_total)));
