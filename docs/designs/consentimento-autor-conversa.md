# Consentimento do próprio autor no modo conversa (S4)

Prompt S4 de `docs/prompts.md` (auditoria de 01/12/2026, controles C1, B4 e C3). Decisão já aprovada pelo Guilherme (01/12): **o autor dá um toque** antes da 1ª conversa. Revisado por 2 revisores (seção 11). **Aprovado pelo Guilherme em 01/12/2026, com sim para as 4 perguntas da seção 9.**

## 1. Problema

Gravar conversando é o centro do produto (P2). Hoje, nesse modo, o autor não toca em nada: só o responsável confirma, uma vez por livro, que o autor sabe que a voz vai ser transcrita com IA fora do Brasil (P41). Voz de idoso é **dado sensível** (LGPD art. 5º, II, e art. 11), e a transferência para fora do país pede consentimento específico e destacado (art. 33, VIII). O titular é o autor, não o responsável.

O link do autor (`/a/{token}`) já pede o sim do próprio autor (`autor_consentir`), e o banco recusa gravação sem ele. O modo conversa ficou de fora (`docs/designs/lgpd.md` §11.1).

Em produção hoje: 8 livros, 2 com o sim do autor pelo link, **um deles na versão 1, que não cita a IA**.

## 2. Escopo

**Entra:**

1. Texto do consentimento do autor na **versão 3**, igual nos dois caminhos (link e conversa), dizendo o que falta hoje: fora do Brasil, quem ouve e lê, e que dá para desistir.
2. Tela "Passe o celular para {autor}" antes de **gravar conversa** e de **gravar mais numa história** (os dois gravam com `origem = 'conversa'`), num livro sem o sim atual.
3. Banco: histórico só de inserção (`autor_consentimentos`) com versão, hash do texto, origem, quem segurava o celular e o nome do autor no momento; estado atual em `books`; a RLS recusa gravação de conversa sem o sim **na versão atual**; o link do autor passa a exigir a versão atual.
4. Revogação (B4): função do admin que registra a revogação sem apagar a prova e bloqueia um novo sim pela conversa.
5. Mensagem de criança (C3): a frase do consentimento da mensagem ganha a declaração do adulto pela criança (versão 2).

**Fica fora (com motivo):**

- **Áudios enviados (upload e lote, WhatsApp do avô):** o autor não está junto quando o filho sobe o arquivo. Continua valendo a confirmação do responsável (P41). Os revisores mostraram que um membro pode rotular uma conversa como `upload` pela API e escapar da exigência. Isso é **risco residual aceito**: o gate é um fluxo de consentimento de produto, não uma barreira contra um familiar mal-intencionado, que já tem o áudio do avô no celular. Fica registrado na política v2 (S6) e na pergunta 2 da seção 9.
- **Capacidade do autor** (demência): consentimento por representante legal entra no roteiro (seção 6), sem tela.
- **Vozes de terceiros na conversa** (o próprio familiar, outros na mesa): fica no texto da política v2 (S6).

## 3. Telas

### 3.1 Pedido de consentimento (um componente, dois lugares)

`PedidoDeConsentimentoAutor` (`components/autor/pedido-consentimento.tsx`) substitui o bloco que hoje está dentro de `PrimeiraAbertura` (`tela-autor.tsx`) e é usado também na conversa. Um texto só, numa constante (`FRASE_CONSENTIMENTO_AUTOR` em `lib/autor/consentimento.ts`, ao lado da versão), com o hash conferido em teste (como `lib/termos/versoes.test.ts`): mudou a frase, falha o teste até subir a versão.

**Texto v3** (régua do avô: frases curtas, `text-ui-20` como na tela do autor hoje):

> Suas histórias vão virar um livro para a sua família.
> Podemos guardar a sua voz e escrever o texto com ajuda de inteligência artificial, de empresas fora do Brasil?
> Só quem faz o livro com você ouve e lê. Você pode desistir quando quiser.

Botão `tamanho="autor"`: **Sim, pode guardar**. Embaixo: `LinkPrivacidade`.

### 3.2 Na conversa: "Passe o celular"

Em `/livro/{id}/historias/gravar` e em `/livro/{id}/historias/{historiaId}/gravar` (Gravar mais), se `livro.podeEscrever` e `!livro.autorConsentiu`, a tela mostra **antes de qualquer outra coisa** (também com `?pergunta=` já escolhida, achado 12 do revisor):

```
Passe o celular para Jair          ← font-livro, título
[PedidoDeConsentimentoAutor]
Ainda não                          ← link de texto, volta
```

- Tocou: grava o sim e segue o fluxo de hoje. Erro: `Aviso` com frase curta.
- Também aparece no caminho do convite (`?bemvindo=1`).
- Livro com o sim revogado: a tela diz "{autor} pediu para parar de gravar. Fale com a Ecoa." e não oferece o botão (o novo sim só vem pelo link novo do autor, seção 6).
- Sem dica de primeira vez: o gesto é um botão.

### 3.3 Link do autor

`PrimeiraAbertura` passa a usar o mesmo componente. O autor que só tem o sim da v1 ou da v2 vê o pedido de novo uma vez (são 2 livros).

## 4. Banco

### 4.1 SQL de subida (`supabase/migrations/20261206120000_consentimento_autor_conversa.sql`)

```sql
-- S4 (auditoria C1, B4): sim do próprio autor também no modo conversa, com histórico.

-- 1. Versão atual do texto do autor (CONSENTIMENTO_AUTOR_VERSAO; config-banco.test.ts confere).
-- A RLS de recordings chama, então authenticated executa (é uma constante).
create function privado.consentimento_autor_versao() returns smallint
language sql immutable set search_path = '' as $$ select 3::smallint $$;
revoke execute on function privado.consentimento_autor_versao() from public;
grant execute on function privado.consentimento_autor_versao() to authenticated, porta_autor, service_role;

-- 2. Estado atual em books: origem do sim e revogação. A data e a versão já existem.
alter table public.books
  add column autor_consentimento_origem text
    check (autor_consentimento_origem in ('link_autor', 'conversa')),
  add column autor_consentimento_revogado_em timestamptz;
update public.books set autor_consentimento_origem = 'link_autor'
  where autor_consentimento_em is not null;
alter table public.books
  add constraint books_consentimento_origem
    check ((autor_consentimento_em is null) = (autor_consentimento_origem is null));
grant update (autor_consentimento_origem) on public.books to porta_autor;

-- 3. Histórico só de inserção: a prova de cada sim e de cada revogação. Nunca se edita nem
-- se apaga por ação comum (a exclusão do livro, P87, leva junto pelo GUC de exclusão).
create table public.autor_consentimentos (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references public.books (id) on delete restrict,
  tipo text not null check (tipo in ('sim', 'revogado')),
  versao smallint check (versao between 1 and 99),
  texto_sha256 text check (texto_sha256 ~ '^[0-9a-f]{64}$'),
  origem text not null check (origem in ('link_autor', 'conversa', 'admin')),
  por uuid references auth.users (id) on delete set null,   -- quem segurava o celular / o admin
  autor_nome text check (char_length(autor_nome) <= 120),    -- como o livro chamava o autor
  criado_em timestamptz not null default now(),
  constraint consentimento_sim_completo check (tipo <> 'sim' or (versao is not null and texto_sha256 is not null))
);
create index autor_consentimentos_livro on public.autor_consentimentos (book_id, criado_em);
alter table public.autor_consentimentos enable row level security;
revoke all on public.autor_consentimentos from public, anon, authenticated, porta_autor;
grant all on public.autor_consentimentos to service_role;
grant select on public.autor_consentimentos to authenticated;
create policy "membro lê o histórico do livro" on public.autor_consentimentos
  for select to authenticated using (privado.eh_membro(book_id));
-- Só insert, pelas funções abaixo; update e delete travados (com a porta da exclusão P87).
create trigger autor_consentimentos_so_insert before update or delete on public.autor_consentimentos
  for each row execute function privado.so_insert();

-- 4. Link do autor: exige a versão atual e grava a origem e o histórico. Mesma assinatura,
-- mesmo dono (porta_autor), agora com o hash do texto vindo do servidor.
drop function public.autor_consentir(text, smallint);
create function public.autor_consentir(p_token text, p_versao smallint, p_texto_sha256 text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_livro uuid; v_nome text;
begin
  select livro_id into v_livro from privado.acesso_do_autor(p_token);
  if v_livro is null or p_versao is distinct from privado.consentimento_autor_versao()
     or p_texto_sha256 !~ '^[0-9a-f]{64}$' then return false; end if;
  update public.books set autor_consentimento_em = now(), autor_consentimento_versao = p_versao,
    autor_consentimento_origem = 'link_autor', autor_consentimento_revogado_em = null
  where id = v_livro and (autor_consentimento_versao is null or autor_consentimento_versao < p_versao)
  returning coalesce(autor_apelido, autor_nome) into v_nome;
  if found then
    insert into public.autor_consentimentos (book_id, tipo, versao, texto_sha256, origem, autor_nome)
    values (v_livro, 'sim', p_versao, p_texto_sha256, 'link_autor', v_nome);
  end if;
  return true;
end $$;
-- (o link novo, trocado pelo admin depois de uma revogação, é o único caminho que limpa revogado_em)

-- 5. Conversa: o autor toca no celular de um membro. 'novo' | 'ja_tinha'.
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
  select autor_consentimento_revogado_em into v_revogado from public.books where id = p_livro for update;
  if v_revogado is not null then raise exception 'autor_revogou'; end if;
  update public.books set autor_consentimento_em = now(), autor_consentimento_versao = p_versao,
    autor_consentimento_origem = 'conversa'
  where id = p_livro and (autor_consentimento_versao is null or autor_consentimento_versao < p_versao)
  returning coalesce(autor_apelido, autor_nome) into v_nome;
  if not found then return 'ja_tinha'; end if;
  insert into public.autor_consentimentos (book_id, tipo, versao, texto_sha256, origem, por, autor_nome)
  values (p_livro, 'sim', p_versao, p_texto_sha256, 'conversa', (select auth.uid()), v_nome);
  return 'novo';
end $$;
revoke execute on function public.consentir_pelo_autor(uuid, smallint, text) from public, anon, porta_autor;
grant execute on function public.consentir_pelo_autor(uuid, smallint, text) to authenticated;

-- 6. Revogação (só o admin, pela chave secreta): para de gravar, guarda a prova, bloqueia o
-- novo sim pela conversa. O pedido de exclusão (P87) é registrado à parte, pelo roteiro.
create function public.admin_revogar_consentimento_autor(p_livro uuid, p_admin uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update public.books set autor_consentimento_em = null, autor_consentimento_versao = null,
    autor_consentimento_origem = null, autor_consentimento_revogado_em = now()
  where id = p_livro;
  if not found then return false; end if;
  insert into public.autor_consentimentos (book_id, tipo, origem, por) values (p_livro, 'revogado', 'admin', p_admin);
  return true;
end $$;
revoke execute on function public.admin_revogar_consentimento_autor(uuid, uuid) from public, anon, authenticated, porta_autor;
grant execute on function public.admin_revogar_consentimento_autor(uuid, uuid) to service_role;

-- 7. Gravação de conversa só com o sim na versão atual (no banco, não só na tela). O membro já
-- lê books do próprio livro (política "membro lê o livro"): sem função security definer.
drop policy "membro cria com plano ativo" on public.recordings;
create policy "membro cria com plano ativo" on public.recordings for insert to authenticated
  with check (privado.eh_membro(book_id) and privado.livro_editavel(book_id)
              and upload = 'enviando' and origem in ('upload', 'lote', 'conversa')
              and (origem <> 'conversa' or exists (
                select 1 from public.books b where b.id = book_id
                  and b.autor_consentimento_versao >= privado.consentimento_autor_versao()))
              and (lote_id is null or (lote_total is not null and lote_ordem is not null
                                       and lote_ordem <= lote_total)));

-- 8. As funções do link do autor que liam "consentiu" passam a exigir a versão atual
-- (autor_pagina devolve 'consentiu' false para v1/v2; autor_preparar_gravacao recusa com
-- 'sem_consentimento'). Recriadas iguais, só com essa troca (corpo completo na migration).
```

A migration também:

- recria `autor_pagina` e `autor_preparar_gravacao` com `autor_consentimento_versao >= privado.consentimento_autor_versao()` no lugar de `autor_consentimento_em is not null` (mesmo dono `porta_autor`; o `postgres` já tem `set role` nela pela migration 114);
- põe a porta da exclusão em `autor_consentimentos` (a guarda `so_insert` cede a `privado.excluindo(old.book_id)`, como as outras; `lgpd.test.ts` confere todas as guardas);
- copia os 2 sins existentes para o histórico (`tipo 'sim'`, origem `link_autor`, `texto_sha256` do texto da versão deles, guardado em `lib/autor/consentimento.ts`).

### 4.2 SQL de reversão (`supabase/reversao/20261206120000_consentimento_autor_conversa.down.sql`)

Segue o padrão da LGPD: **trava com dado**. Com qualquer linha em `autor_consentimentos` criada por esta migration (origem `conversa` ou `admin`), a reversão para com `reversao_com_consentimentos`. Forçar: `set ecoa.reversao_destrutiva = 'sim'`. Sem dado novo, ela devolve a política, `autor_consentir(text, smallint)`, `autor_pagina` e `autor_preparar_gravacao` como estavam, apaga as funções novas, a tabela e as duas colunas, e revoga o `update` de `porta_autor`.

### 4.3 Por que assim

- **Histórico só de inserção** (achado 1): cada sim guarda versão, hash do texto exato, origem, quem segurava o celular e o nome do autor naquele dia. A revogação é uma linha nova, não um apagar. É **prova de contexto, não do ato**: o banco não sabe quem tocou. Por isso também guarda quem segurava o celular, e o doc da política v2 diz isso.
- **Evento na mesma transação** (achado 1): a linha do histórico é gravada pela função, não por `after()`. O evento `autor_consentiu` continua em `events` (aderência), com `detalhes: { origem }`.
- **Versão na RLS** (achado 4): um sim antigo (v1, sem IA) não libera a conversa.
- **Revogado bloqueia o sim pela conversa** (achado 2): o membro que o autor quis barrar não recria o sim. Só o link novo do autor, que o admin manda depois de falar com ele, limpa a revogação.
- **Sem função security definer na política** (achados 7 e 5): a política lê `books`, que o membro já lê. Nada vira oráculo.
- **Nome `consentir_pelo_autor`** (achado 3 do 2º revisor): fora do filtro `autor_%`, que lista só as funções de `porta_autor`.

## 5. Código

| Arquivo | O que muda |
| --- | --- |
| `lib/autor/consentimento.ts` (novo) | `FRASE_CONSENTIMENTO_AUTOR` (v3), os hashes das versões 1 a 3, `hashDaFrase()`; teste fixa o hash (mudou o texto sem subir a versão, falha) |
| `lib/config.ts` | `CONSENTIMENTO_AUTOR_VERSAO = 3` (espelhado); `CONSENTIMENTO_MENSAGEM_VERSAO = 2` |
| `components/autor/pedido-consentimento.tsx` (novo) | Texto, botão e `LinkPrivacidade`; usado por `PrimeiraAbertura` e pela conversa |
| `app/a/[token]/acoes.ts` | `consentir` manda a versão e o hash |
| `lib/sessao.ts` | `LivroDoMembro` e o `select` com `autor_consentimento_versao` e `autor_consentimento_revogado_em` |
| `lib/livro/tipos.ts`, `lib/livro/dados.ts` | `LivroDaTela.autorConsentiu` (versão >= atual) e `autorRevogou`; `LIVRO_JAIR` (`lib/exemplos/prompt4.ts`) com `autorConsentiu: true` |
| `lib/livro/tipos.ts` | `AcoesConsentimentoAutor = { consentirAutor }`, separado de `AcoesAudios` |
| `app/livro/[id]/acoes.ts` | `consentirAutor(livroId)`: `paraEscrever`, `rpc("consentir_pelo_autor", { p_livro, p_versao, p_texto_sha256 })`, evento `autor_consentiu` com `detalhes: { origem: "conversa" }` só quando `novo`, `atualizar`. `prepararAudios`: para **toda** `origem = "conversa"` (inclui `paraHistoria.gravado`), confere a versão em `c.livro` e devolve "Falta o sim de {autor}. Abra Gravar conversa e passe o celular." |
| `components/telas/tela-gravar-conversa.tsx`, `tela-gravar-mais.tsx` | Etapa "Passe o celular" antes de tudo (também com pergunta já escolhida) |
| `lib/erros-banco.ts` | `autor_revogou` |
| `lib/supabase/tipos.ts` | Colunas novas de `books`, a tabela e as 3 funções |
| `lib/pacote/dados.ts` | O pacote do titular leva o histórico (data, versão, origem) |
| `components/telas/tela-mensagem.tsx` | C3: a frase ganha, depois de "Autorizo…", "Se a mensagem tem uma criança, sou o pai, a mãe ou o responsável, ou tenho a permissão deles." (o regex do e2e continua batendo) |
| styleguide | `gravar-conversa-consentimento`, `gravar-conversa-revogado` em `lib/styleguide.ts`, `vitrine.tsx` e `scripts/inspecionar-telas.mjs` |
| `docs/lgpd/roteiros.md` | Seção 5 (revogação e representante legal) |

## 6. Revogação (B4)

O autor, ou alguém por ele, escreve para `privacidade@`:

1. **Confirmar quem é** (roteiro §1.1).
2. **Parar na hora:** `/admin/exclusoes` ganha *Autor pediu para parar* → `admin_revogar_consentimento_autor`. O admin troca o link do autor (o antigo para). Daí em diante nem o link nem a conversa gravam, e a conversa mostra "pediu para parar". A prova do sim antigo fica no histórico.
3. **O que já foi gravado:** a voz e o texto continuam sendo dado do autor, e guardar exige base legal. Revogar = registrar também o **pedido de exclusão do livro** (P87, pelo admin, com carência de 7 dias e aviso a todos os membros). Se o autor mudar de ideia, ele dá o sim de novo pelo link novo, e o admin cancela a exclusão.
4. **Autor sem condição de decidir** (demência): o sim e a revogação vêm do representante legal (curador ou procurador), por e-mail, com documento; o admin registra e anota no roteiro.
5. Responder ao titular em até 15 dias.

Partes que já estavam `enviando` (janela de 24 h) podem terminar de subir; a exclusão leva tudo junto. Fica anotado como aceito.

## 7. Testes

**Banco (`supabase/tests/consentimento-autor.test.ts`):**

1. Membro consente pela conversa: grava a versão 3, a origem `conversa` e uma linha no histórico com `por` e o nome do autor; devolve `novo`. Repetir devolve `ja_tinha` sem linha nova.
2. Membro de outro livro: `sem_permissao`. Anon e `porta_autor` não executam.
3. Versão diferente de 3 ou hash inválido: `dados_invalidos`.
4. Plano vencido: `livro_fechado`.
5. Revogado: `autor_revogou`; o link novo do autor consente e limpa a revogação.
6. Link do autor com a versão 2: `false`, nada muda. Com a versão 3: origem `link_autor` e histórico.
7. Gravação `conversa` com sim v2: a RLS recusa. Com v3 (link ou conversa): passa. `upload` e `lote` sem sim continuam passando.
8. Histórico: update e delete recusados; a exclusão do livro (GUC) leva junto.
9. `autor_pagina` devolve `consentiu: false` com v2; `autor_preparar_gravacao` recusa com `sem_consentimento`.
10. Reversão trava com histórico novo; sem ele, roda e devolve a política antiga.

**Listas existentes:** `audios.test.ts` (o caso de conversa ganha o sim no `beforeAll` e o caso negativo); `autor-isolamento.test.ts` (privilégio de coluna `books.autor_consentimento_origem:UPDATE` de `porta_autor`); `rls.test.ts` (`consentir_pelo_autor` e `privado.consentimento_autor_versao` em `authenticated`); `config-banco.test.ts` (`consentimento_autor_versao`); `lgpd.test.ts` (a guarda nova aparece na varredura de gatilhos).

**Unidade:** hash fixo de cada versão do texto.

**e2e (styleguide):** pedido aparece num livro sem o sim (título, frase, botão) e tocar segue para *Sobre o que vão conversar?*; com pergunta já escolhida, o pedido aparece antes; revogado mostra a frase sem botão; mensagem com a frase nova.

**Gate de design:** `taste:inspect` das 2 telas novas em 390, 768 e 1440 px.

## 8. Aceite

Num livro novo, abro *Gravar conversa* no celular, vejo "Passe o celular para {autor}", o toque grava a versão 3 e uma linha no histórico, e a gravação começa. Num livro com o sim v3 pelo link, a tela não aparece. Num livro revogado, não há botão.

## 9. Perguntas para o Guilherme

1. **Revogar = parar na hora + pedido de exclusão do livro (seção 6)?** Recomendo sim: é o único caminho limpo com dado sensível.
2. **Áudios enviados (WhatsApp do avô) ficam só com a confirmação do responsável (P41)?** Recomendo sim por agora, com o risco escrito na política v2. A alternativa (exigir o toque também para enviar áudio) trava o caso "o avô mandou um áudio no grupo" até a próxima visita.
3. **Os 2 livros com o sim antigo (v1 e v2) pedem o sim de novo** na próxima abertura do link ou na próxima conversa. OK?
4. **Texto v3 (seção 3.1)**: aprova as três frases?

## 10. Decisões propostas

| # | Decisão |
| --- | --- |
| P88 | Modo conversa (e Gravar mais) pede o sim do próprio autor uma vez por livro ("Passe o celular para {autor}"), com o mesmo texto e versão do link do autor (v3: IA fora do Brasil, quem ouve e lê, pode desistir). Áudio enviado segue com a confirmação do responsável (P41), risco escrito na política. Revogar = parar na hora (o sim pela conversa fica bloqueado; só o link novo do autor reabre) e pedido de exclusão do livro (P87). Mensagem da família: a frase inclui a declaração do adulto pela criança (v2) |
| T68 | `autor_consentimentos` só insert (versão, hash do texto, origem, quem segurava, nome do autor; revogação é linha nova); estado atual em `books` (versão, origem, `revogado_em`); a RLS de `recordings` exige versão atual para `conversa`, sem função security definer; `consentir_pelo_autor` devolve `novo`/`ja_tinha`; `autor_consentir` e as funções do link exigem a versão atual; reversão trava com histórico |

## 11. Revisão (uma rodada, 2 revisores em Sonnet, 01/12/2026)

`egm:egm-design` (segurança e LGPD) e `egm:egm-codebase-details`, com escopo fechado. 24 achados.

| Achado | Gravidade | O que mudou |
| --- | --- | --- |
| O toque não prova que foi o autor; o banco guardava só um número de versão; evento por `after()` podia se perder | alta | Histórico só de inserção com hash do texto, quem segurava e nome do autor, gravado na função; o doc diz que é prova de contexto |
| Revogação zerava a prova, e qualquer membro recriava o sim | alta | `admin_revogar_consentimento_autor` grava linha nova; `revogado_em` bloqueia o sim pela conversa |
| "Gravar mais" grava como `conversa`: a RLS quebraria esse caminho e o doc dizia o contrário | alta (os dois) | Pedido também em Gravar mais; pré-checagem para toda `conversa` |
| Rótulo `upload` escapa da exigência | alta | Risco residual aceito e escrito (seção 2), pergunta 2 |
| RLS e backfill ignoravam a versão; o link aceita qualquer versão de 1 a 99 (há 1 livro com v1) | alta | RLS exige a versão atual; o link também; os 2 livros pedem de novo |
| Chamada do RPC sem `p_livro`; `prepararAudios` não tem `LivroDaTela` | alta | Chamada certa; lê de `c.livro` (`LivroDoMembro`) |
| Testes que quebram (`audios`, `autor-isolamento`, `rls`, `config-banco`) | alta | Seção 7, listas existentes; função renomeada para `consentir_pelo_autor` |
| Texto sem "fora do Brasil", quem acessa, como desistir | média | Texto v3 |
| `privado.autor_consentiu` security definer virava oráculo e era desnecessária | média (os dois) | Removida: a política lê `books` direto |
| Espelho de versão com grant sem necessidade | média | Mantido o grant: agora a política (que roda como `authenticated`) chama |
| Tipos, `LivroDoMembro`, `LIVRO_JAIR`, `AcoesAudios`, styleguide e inspetor esquecidos | média | Tabela da seção 5 completa; `AcoesConsentimentoAutor` separado; `LIVRO_JAIR` com `true` |
| Frase e botão duplicados entre o link e a conversa | média | `PedidoDeConsentimentoAutor` e a constante com hash |
| Conversa em andamento e partes offline presas no celular depois do deploy | média | A conversa mostra o pedido; com o sim, as partes sobem. Partes `enviando` na revogação: aceito, a exclusão leva |
| Reversão perdia a origem | média | Reversão trava com dado (padrão da LGPD) |
| Capacidade do autor, criança, terceiros na gravação | média | Representante legal no roteiro; frase da criança com o responsável; terceiros na política v2 |
| `grant select (coluna)` inútil; `true` sem dizer se mudou; nome do autor pode mudar; pacote do titular; caminho da reversão; regex do e2e da mensagem | baixa | Grant removido; `novo`/`ja_tinha`; nome guardado no histórico; pacote leva o histórico; caminho `supabase/reversao/`; a frase da criança entra depois de "Autorizo…" |
