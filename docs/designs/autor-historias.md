# Link do autor: todas as perguntas da lista, histórias, correção e complemento

Pedido do Guilherme em 05/12/2026, a partir do que **Luciano, um autor real**, disse depois de usar o link. Toca P37 e P55 (substitui as duas em parte) e mexe em RLS e no link sem login: EGM com 2 revisores (T28). **Rascunho, aguardando aprovação.**

## 1. Problema e evidência

O que Luciano pediu:

1. Ver no link **todas as perguntas que a família escolheu**, para gravar no tempo dele, sem esperar alguém mandar uma por uma.
2. Na história que já virou texto, poder **complementar** (mais detalhes, mais conteúdo).
3. Ver no link as histórias que **viraram texto** (retorno na hora) e poder **corrigir ou melhorar**.

O banco de produção (05/12): **nenhuma gravação pelo link do autor desde o começo**, com 25 aberturas em 5 livros. Nesses livros, o autor via de 0 a 3 perguntas; 128 estavam paradas em `para_enviar` (um livro com 71 perguntas mostrava 1). O autor abre o link e não encontra quase nada para responder.

**Hipótese:** com a lista inteira e o retorno do texto, o autor grava sozinho.
**Métrica:** pelo menos 1 gravação pelo link (`recordings.author_access_id is not null`) em 7 dias no livro do Luciano, e em pelo menos mais 1 livro em 14 dias.
**Critério de morte:** zero gravações pelo link em 14 dias. Aí *Minhas histórias* sai do link (a rota só some; nada a desfazer no banco além da reversão) e o modo conversa fica como único caminho.

## 2. Escopo

**Entra:**

1. **Perguntas (substitui P37):** o link mostra a lista *Para perguntar* inteira (`para_enviar` e `enviada`), agrupada por fase da vida como em *Gravar conversa* (P80). As enviadas vêm primeiro, como "Para você agora". Respondidas e puladas não aparecem. *Enviar ao autor* continua, como um lembrete pelo WhatsApp de uma pergunta.
2. **Minhas histórias (substitui P55 em parte):** lista das histórias do livro. Pronta: título, ano e texto. Em andamento: "Escrevendo…", com a tela relendo a cada 8 s enquanto houver alguma.
3. **Corrigir:** o autor toca num parágrafo, corrige o texto e salva. Vira uma versão com origem `autor`, e o parágrafo fica travado como editado à mão (T12).
4. **Complementar (autor):** "Complementar esta história" grava até 30 min (P53), e o áudio segue o caminho de *Gravar mais*: proposta da IA (P50) que **a família aceita** no editor. Enquanto isso, o autor vê "Seu complemento está com a família para conferir".
5. **Complementar (família):** o editor ganha o botão **Complementar história**, visível sempre que a história está pronta e a IA está liberada. Hoje *Acrescentar áudio* é um link pequeno que só aparece durante a edição. Abre a mesma folha (gravar ou subir áudio).
6. **IA corrige pelo áudio:** o prompt `integrar` passa a aceitar correção de fato dita no áudio novo (nome, ano, lugar), trocando o parágrafo com `substituir`, como já faz para acrescentar detalhe.

**Fica fora (com motivo):**

- **Ouvir a voz no link do autor:** exige abrir para o token a leitura de `qr_codes` ou de gravações de outros membros. A voz já toca pelo QR e pelo `/o`. Entra se Luciano pedir.
- **Autor aceitar a própria proposta da IA:** precisaria de diferença, trava e `aplicar_proposta` sem login. A família confere, como em P50.
- **Apagar parágrafo, mudar título ou ano pelo link:** só correção de texto de um parágrafo existente.
- **Mensagens da família (P21, T5):** continuam fora. Nada nesta mudança dá ao token acesso a `family_messages`, `causos`, `polls` ou `poll_votes`.

## 3. Telas (link do autor)

Régua do autor (`tela-autor.tsx`): texto 20 px ou mais, alvo de 56 px, uma ação principal por tela.

**Início `/a/{token}`** (já existe): a ação principal continua sendo gravar. Com 1 ou mais histórias, aparece embaixo um botão secundário **Minhas histórias (N)**. A lista de perguntas passa a vir em tópicos por fase (o mesmo `TopicoDePerguntas` de *Gravar conversa*, extraído para `components/autor/`). As enviadas vêm num bloco aberto no topo, "Para você agora", e com até 8 perguntas no total todos os tópicos vêm abertos (P80).

**Lista `/a/{token}/historias`:** cartões com título e ano (Newsreader). Em andamento: "Escrevendo…". Estado vazio: "Suas histórias aparecem aqui depois que você gravar." + botão **Gravar uma história**.

**História `/a/{token}/historias/{id}`:**
- Texto em Newsreader 20 px, parágrafo por parágrafo. Dica de primeira vez (1 linha): "Toque num parágrafo para corrigir."
- Tocar num parágrafo abre uma folha com o parágrafo num campo de texto grande, **Salvar** (principal) e **Cancelar**.
- Ação principal da tela: **Complementar esta história**, que abre o gravador (`/a/{token}/historias/{id}/complementar`), o mesmo componente `Gravar` com o teto de 30 min.
- Com proposta da IA pendente (`gerando` ou `pronta`): a faixa "Seu complemento está com a família para conferir." e o botão continua ativo (a nova cobre a anterior, como hoje).
- Alguém da família editando: no lugar da folha, "{nome} está mexendo nesta história agora. Tente daqui a pouco."
- Livro fechado (plano vencido, P4): só leitura, sem botões.

**Depois de enviar uma gravação** (já existe "Recebido"): acrescenta o link **Ver minhas histórias**.

## 4. Tela da família

`tela-editor.tsx`: o link *Acrescentar áudio* vira o botão secundário **Complementar história**, com ícone de microfone, logo abaixo do texto. Aparece com `ia` (consentimento de IA) e história pronta, **sem exigir a trava de edição**: `acrescentar_audio` não usa a trava. A folha passa a se chamar *Complementar história*, com o texto "Grave ou suba um áudio com mais detalhes ou uma correção. A IA junta ao texto e você confere antes de entrar."

A proposta vinda do autor aparece no editor como qualquer proposta de áudio. `pedida_por` fica nulo, e a tela mostra "{autor} complementou" quando a gravação coberta tem `author_access_id` (lido pelo servidor do membro, que já lê `recordings`).

## 5. Banco

Migration `20261209120000_autor_historias.sql`. Reversão em `supabase/reversao/20261209120000_autor_historias.down.sql`.

Tudo pelo padrão T29: funções com dono `porta_autor`, livro fixado por `privado.acesso_do_autor`, políticas de `porta_autor` só no livro do token, colunas concedidas uma a uma.

### 5.1 Subida

```sql
-- Link do autor: lista inteira, histórias, correção e complemento (P90 a P93).
-- Design: docs/designs/autor-historias.md.

-- ── 1. Teto de correções do autor ─────────────────────────────────────────────
create function privado.max_correcoes_autor_por_dia() returns integer
language sql immutable set search_path = '' as $$ select 100 $$;

-- ── 2. Perguntas: a lista inteira (P90 substitui P37) ─────────────────────────
drop policy "porta do autor" on public.prompts;
create policy "porta do autor" on public.prompts for select to porta_autor
  using (book_id = privado.livro_do_autor_atual() and estado in ('para_enviar', 'enviada'));
grant select (banco_id) on public.prompts to porta_autor;

-- ── 3. Histórias: o que o autor lê e o que ele escreve ───────────────────────
grant select (id, book_id, titulo, ano, estado, texto, texto_marcacoes, texto_rev, versao_rev,
  texto_por, texto_origem, divisao, arquivada_em, criado_em),
  update (texto, texto_marcacoes, texto_rev, versao_rev, texto_por, texto_origem, texto_em)
  on public.stories to porta_autor;
create policy "porta do autor" on public.stories for select to porta_autor
  using (book_id = privado.livro_do_autor_atual());
create policy "porta do autor corrige" on public.stories for update to porta_autor
  using (book_id = privado.livro_do_autor_atual() and estado = 'pronta' and arquivada_em is null)
  with check (book_id = privado.livro_do_autor_atual());

grant select (story_id, book_id, nome, expira_em) on public.edit_locks to porta_autor;
create policy "porta do autor" on public.edit_locks for select to porta_autor
  using (book_id = privado.livro_do_autor_atual());

grant select (story_id, book_id, tipo, estado) on public.story_proposals to porta_autor;
create policy "porta do autor" on public.story_proposals for select to porta_autor
  using (book_id = privado.livro_do_autor_atual());

-- Só para contar o teto de correções (nenhum conteúdo).
grant select (story_id, book_id, origem, criado_em) on public.story_versions to porta_autor;
create policy "porta do autor" on public.story_versions for select to porta_autor
  using (book_id = privado.livro_do_autor_atual());

grant execute on function privado.guardar_versao(uuid), privado.conteudo_valido(jsonb),
  privado.marcacoes_validas(jsonb), privado.max_letras_paragrafo(),
  privado.max_correcoes_autor_por_dia(), privado.max_audio_extra_s() to porta_autor;

-- ── 4. Complemento: gravação do autor presa a uma história pronta ────────────
grant select (para_historia), insert (para_historia) on public.recordings to porta_autor;
create policy "acrescenta só em história pronta" on public.recordings as restrictive
  for insert to porta_autor
  with check (para_historia is null or exists (
    select 1 from public.stories s
    where s.id = recordings.para_historia and s.book_id = recordings.book_id
      and s.estado = 'pronta' and s.arquivada_em is null));

-- ── 5. Portas ────────────────────────────────────────────────────────────────
grant create on schema public to porta_autor;

-- autor_pagina: corpo de 20261206120000 com 2 mudanças (estado e banco_id, ordem).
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
      select jsonb_agg(jsonb_build_object('id', p.id, 'tipo', p.tipo, 'texto', p.texto,
        'foto', f.caminho, 'sugestao_nome', p.sugestao_nome, 'sugestao_audio', p.sugestao_audio_caminho,
        'enviada', p.estado = 'enviada', 'banco_id', p.banco_id)
        order by (p.estado = 'enviada') desc, p.enviada_em desc nulls last, p.ordem)
      from public.prompts p left join public.photos f on f.book_id = p.book_id and f.id = p.photo_id
      where p.book_id = v_livro and p.estado in ('para_enviar', 'enviada')), '[]'::jsonb));
end $$;

-- Lista das histórias. 'escrevendo' cobre todo estado antes de pronta (ouvindo, escrevendo,
-- dividindo, separar). Falhou e arquivada não aparecem.
create function public.autor_historias(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_livro uuid;
begin
  select livro_id into v_livro from privado.acesso_do_autor(p_token);
  if v_livro is null then return null; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', s.id, 'titulo', s.titulo, 'ano', s.ano,
      'estado', case when s.estado = 'pronta' then 'pronta' else 'escrevendo' end)
      order by s.criado_em desc)
    from public.stories s
    where s.book_id = v_livro and s.arquivada_em is null and s.estado <> 'falhou'
    limit 200), '[]'::jsonb);
end $$;

-- Uma história: só id e texto de cada parágrafo (sem fontes nem marcações).
create function public.autor_historia(p_token text, p_story uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_livro uuid; s record; v_ocupada text;
begin
  select livro_id into v_livro from privado.acesso_do_autor(p_token);
  if v_livro is null then return null; end if;
  select x.id, x.titulo, x.ano, x.estado, x.texto, x.texto_rev into s from public.stories x
  where x.id = p_story and x.book_id = v_livro and x.arquivada_em is null and x.estado <> 'falhou';
  if not found then return jsonb_build_object('existe', false); end if;
  select l.nome into v_ocupada from public.edit_locks l
  where l.story_id = p_story and l.expira_em > now();
  return jsonb_build_object('existe', true, 'id', s.id, 'titulo', s.titulo, 'ano', s.ano,
    'estado', case when s.estado = 'pronta' then 'pronta' else 'escrevendo' end,
    'rev', s.texto_rev,
    'paragrafos', case when s.estado = 'pronta' and s.texto is not null then (
      select coalesce(jsonb_agg(jsonb_build_object('id', p ->> 'id', 'texto', p ->> 'texto')
        order by n), '[]'::jsonb)
      from jsonb_array_elements(s.texto -> 'paragrafos') with ordinality as t(p, n)) else '[]'::jsonb end,
    'ocupada', v_ocupada,
    'complemento', exists (select 1 from public.story_proposals pr where pr.story_id = p_story
                             and pr.tipo = 'audio' and pr.estado in ('gerando', 'pronta')),
    'aberto', privado.livro_editavel(v_livro));
end $$;

-- Corrige o texto de um parágrafo. Devolve o texto_rev novo. Uma correção = uma versão
-- com origem 'autor'; o parágrafo fica editado (travado para a IA, T12). Os grifos do
-- parágrafo saem (as posições não valem mais).
create function public.autor_corrigir_paragrafo(p_token text, p_story uuid, p_rev integer,
  p_paragrafo text, p_texto text)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_livro uuid; s record; v_idx integer; v_texto text := btrim(coalesce(p_texto, ''));
  v_novo jsonb;
begin
  select livro_id into v_livro from privado.acesso_do_autor(p_token);
  if v_livro is null then raise exception 'link_invalido'; end if;
  if p_story is null or p_rev is null or p_paragrafo is null
     or char_length(v_texto) not between 1 and privado.max_letras_paragrafo() then
    raise exception 'dados_invalidos';
  end if;
  if not privado.livro_editavel(v_livro) then raise exception 'livro_fechado'; end if;
  select x.id, x.texto, x.texto_rev, x.texto_marcacoes into s from public.stories x
  where x.id = p_story and x.book_id = v_livro and x.estado = 'pronta' and x.arquivada_em is null
  for update;
  if not found or s.texto is null then raise exception 'historia_indisponivel'; end if;
  if exists (select 1 from public.edit_locks l where l.story_id = p_story and l.expira_em > now()) then
    raise exception 'trava_de_outro';
  end if;
  if s.texto_rev <> p_rev then raise exception 'texto_desatualizado'; end if;
  if (select count(*) from public.story_versions v where v.book_id = v_livro and v.origem = 'autor'
      and v.criado_em > now() - interval '1 day') >= privado.max_correcoes_autor_por_dia() then
    raise exception 'limite_correcoes';
  end if;
  select (n - 1)::integer into v_idx
  from jsonb_array_elements(s.texto -> 'paragrafos') with ordinality as t(p, n)
  where p ->> 'id' = p_paragrafo;
  if v_idx is null then raise exception 'dados_invalidos'; end if;
  if (s.texto -> 'paragrafos' -> v_idx ->> 'texto') = v_texto then return s.texto_rev; end if;
  v_novo := jsonb_set(s.texto, array['paragrafos', v_idx::text],
    (s.texto -> 'paragrafos' -> v_idx) || jsonb_build_object('texto', v_texto, 'editado', true));
  if not privado.conteudo_valido(v_novo) then raise exception 'dados_invalidos'; end if;
  -- Sessão de membro ainda não guardada vira versão antes.
  perform privado.guardar_versao(p_story);
  update public.stories set
    texto = v_novo,
    texto_marcacoes = coalesce((select jsonb_agg(m) from jsonb_array_elements(s.texto_marcacoes) m
                                where (m ->> 'paragrafo')::integer is distinct from v_idx + 1), '[]'::jsonb),
    texto_rev = texto_rev + 1, texto_por = null, texto_origem = 'autor', texto_em = now()
  where id = p_story;
  perform privado.guardar_versao(p_story);
  return s.texto_rev + 1;
end $$;

-- autor_preparar_gravacao: corpo de 20261206120000 com 3 mudanças: p_para_historia,
-- pergunta em para_enviar ou enviada (P90) e o teto de 30 min do complemento (P53).
drop function public.autor_preparar_gravacao(text, uuid, uuid, text, bigint, integer);
create function public.autor_preparar_gravacao(
  p_token text, p_id uuid, p_prompt uuid, p_ext text, p_tamanho_bytes bigint, p_duracao_s integer,
  p_para_historia uuid default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
-- (corpo igual ao atual, com:)
--   if p_para_historia is not null and (p_prompt is not null or p_duracao_s > privado.max_audio_extra_s()
--      or not exists (select 1 from public.stories s where s.id = p_para_historia and s.book_id = v_livro
--                       and s.estado = 'pronta' and s.arquivada_em is null)) then
--     raise exception 'historia_indisponivel';
--   end if;
--   ... estado in ('para_enviar', 'enviada') na conferência da pergunta;
--   ... insert com para_historia = p_para_historia (origem 'livre' quando há para_historia).
$$;

alter function public.autor_pagina(text) owner to porta_autor;
alter function public.autor_historias(text) owner to porta_autor;
alter function public.autor_historia(text, uuid) owner to porta_autor;
alter function public.autor_corrigir_paragrafo(text, uuid, integer, text, text) owner to porta_autor;
alter function public.autor_preparar_gravacao(text, uuid, uuid, text, bigint, integer, uuid) owner to porta_autor;
revoke create on schema public from porta_autor;

revoke all on function public.autor_historias(text), public.autor_historia(text, uuid),
  public.autor_corrigir_paragrafo(text, uuid, integer, text, text),
  public.autor_preparar_gravacao(text, uuid, uuid, text, bigint, integer, uuid) from public, authenticated;
grant execute on function public.autor_historias(text), public.autor_historia(text, uuid),
  public.autor_corrigir_paragrafo(text, uuid, integer, text, text),
  public.autor_preparar_gravacao(text, uuid, uuid, text, bigint, integer, uuid) to anon;
```

`servico_confirmar_audio` já marca `respondida` a partir de `para_enviar` ou `enviada`: não muda. O pipeline já desvia `para_historia` para `acrescentar_audio`: não muda.

### 5.2 Reversão

```sql
drop function public.autor_corrigir_paragrafo(text, uuid, integer, text, text);
drop function public.autor_historia(text, uuid);
drop function public.autor_historias(text);
drop function public.autor_preparar_gravacao(text, uuid, uuid, text, bigint, integer, uuid);
-- recria autor_preparar_gravacao(…6 args) e autor_pagina com o corpo de 20261206120000, dono porta_autor, grant a anon.
drop policy "acrescenta só em história pronta" on public.recordings;  -- a de porta_autor
revoke select (para_historia), insert (para_historia) on public.recordings from porta_autor;
drop policy "porta do autor" on public.story_versions;
drop policy "porta do autor" on public.story_proposals;
drop policy "porta do autor" on public.edit_locks;
drop policy "porta do autor corrige" on public.stories;
drop policy "porta do autor" on public.stories;
revoke select, update on public.stories, public.edit_locks, public.story_proposals, public.story_versions from porta_autor;
revoke execute on function privado.guardar_versao(uuid), privado.conteudo_valido(jsonb),
  privado.marcacoes_validas(jsonb), privado.max_letras_paragrafo(), privado.max_audio_extra_s() from porta_autor;
revoke select (banco_id) on public.prompts from porta_autor;
drop policy "porta do autor" on public.prompts;
create policy "porta do autor" on public.prompts for select to porta_autor
  using (book_id = privado.livro_do_autor_atual() and estado = 'enviada');
drop function privado.max_correcoes_autor_por_dia();
```

As versões gravadas com origem `autor` ficam (só insert); a reversão não mexe em dados.

## 6. Código

- `lib/autor/historias.ts` (servidor): `historiasDoAutor(token)` e `historiaDoAutor(token, id)`, pelo `clienteAnonimo().rpc`, validadas por zod em `lib/autor/tipos.ts`.
- `app/a/[token]/acoes.ts`: `corrigirParagrafo` (zod: id de parágrafo `^[a-z0-9-]{1,40}$`, texto até `MAX_LETRAS_PARAGRAFO`) e `preparar` com `paraHistoria` opcional. Eventos `autor_corrigiu` e `autor_complementou` (só ids) em `lib/eventos-acoes.ts`.
- Páginas `app/a/[token]/historias/page.tsx`, `[historiaId]/page.tsx` e `[historiaId]/complementar/page.tsx`; telas `components/telas/tela-autor-historias.tsx` e `tela-autor-historia.tsx`; exemplos no styleguide.
- `lib/config.ts`: `MAX_CORRECOES_AUTOR_POR_DIA = 100`, espelhado em `supabase/tests/config-banco.test.ts`.
- `lib/erros-banco.ts`: frases para `historia_indisponivel` (se ainda não houver), `limite_correcoes` e `trava_de_outro` no contexto do autor.
- `lib/ai/prompts/integrar.md`: 1 linha nova (seção 2, item 6).
- Editor (seção 4).

## 7. Testes

- `autor-isolamento.test.ts`: o token lê `para_enviar` e `enviada`, não lê respondida e pulada; não lê histórias, travas, propostas nem versões de outro livro; continua sem ler `family_messages`, `causos`, `polls` e `poll_votes` (o teste já lista as funções de `porta_autor`).
- Novo `supabase/tests/autor-historias.test.ts`: corrigir cria uma versão `autor`, trava o parágrafo, tira só os grifos dele; recusa rev velho, trava ativa de membro, história arquivada, de outro livro, livro fechado, texto vazio ou longo e o 101º do dia; complemento só em história pronta do livro, até 30 min, sem pergunta junto; `autor_historia` não devolve fontes nem marcações.
- `rotas-autor.test.ts`: as rotas novas sob `/a/` ficam sem sessão e sem cache.
- e2e (styleguide): lista vazia, lista com uma história escrevendo, história com a folha de correção, aviso de complemento pendente.

## 8. Riscos

- **Pergunta que o filho queria fazer ao vivo** (P33): agora o autor pode responder antes. O que a família quer guardar fica em *Sugestões* ou como pulada.
- **Lista longa** (71 perguntas): os tópicos por fase fecham acima de 8, como em *Gravar conversa*.
- **Autor apaga sem querer o conteúdo de um parágrafo:** cada correção é uma versão; a família restaura em *Versões*.
- **A família não vê o complemento do autor**, porque a proposta só aparece ao abrir a história. A home já mostra a história; aviso por e-mail fica para depois, se o Luciano complementar e ninguém aceitar em 3 dias.

## 9. Perguntas para o Guilherme

1. O autor **corrige direto** (vira versão, a família vê em *Versões*) ou a correção vira sugestão que a família aceita? Proposta: direto, porque a história é dele.
2. O complemento do autor espera a família aceitar (proposta, P50), como proposto?
3. Corrigir uma história já marcada como revisada (P48) **mantém** a marca? Proposta: mantém.
