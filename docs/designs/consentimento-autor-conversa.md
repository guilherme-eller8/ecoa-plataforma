# Consentimento do próprio autor no modo conversa (S4)

Prompt S4 de `docs/prompts.md` (auditoria de 01/12/2026, controles C1, B4 e C3). Decisão já aprovada pelo Guilherme (01/12): **o autor dá um toque** antes da 1ª conversa.

## 1. Problema

Gravar conversando é o centro do produto (P2). Hoje, nesse modo, o autor não toca em nada: só o responsável confirma, uma vez por livro, que o autor sabe que a voz vai ser transcrita com IA fora do Brasil (P41). Voz de idoso é **dado sensível** (LGPD, art. 5º, II, e art. 11): a base é o consentimento **específico e destacado do titular**. O responsável não é o titular.

O link do autor (`/a/{token}`) já pede o consentimento do próprio autor (`autor_consentir`, versão 2, que cita a IA), e o banco recusa gravação sem ele (`sem_consentimento`). O modo conversa ficou de fora (`docs/designs/lgpd.md` §11.1).

Em produção hoje: 8 livros, só 2 com consentimento do autor (pelo link).

## 2. Escopo

**Entra:**

1. Tela "Passe o celular para {autor}" antes de gravar conversa, num livro sem consentimento do autor.
2. Banco: a origem do consentimento (`link_autor` ou `conversa`) e quem segurava o celular; função `autor_consentir_conversa`; a RLS recusa gravação de conversa sem consentimento do autor.
3. Revogação (B4): o efeito, escrito no roteiro.
4. Mensagem de criança (C3): a frase do consentimento da mensagem passa a incluir a declaração do adulto (versão 2).

**Fica fora (com motivo):**

- **Áudios enviados (upload e lote, WhatsApp do avô):** o autor não está junto quando o filho sobe o arquivo. Continua valendo a confirmação do responsável (P41). Risco residual, registrado como pergunta 2 da seção 9.
- **Gravar mais numa história** (`paraHistoria`): a história já existe; o livro que grava conversa já passou pela tela.
- **Histórias já gravadas sem o toque:** seguem (o responsável confirmou pela P41). Na próxima conversa, a tela aparece.

## 3. Tela (uma ação, régua do avô de 80 anos)

Em `/livro/{id}/historias/gravar`, se `livro.autorConsentiu` é falso, a `TelaGravarConversa` mostra antes de tudo (antes de escolher a pergunta):

```
Passe o celular para Jair                    ← font-livro, 36 px

Suas histórias vão virar um livro para a     ← font-livro, 24-28 px
sua família. Podemos guardar a sua voz e
escrever o texto com ajuda de inteligência
artificial?

[        Sim, pode guardar        ]          ← Botao tamanho="autor", largura total

Ainda não                                    ← link de texto, volta para Nova história
Como cuidamos dos seus dados                 ← LinkPrivacidade
```

- **A frase é a mesma do link do autor** (versão 2 de `CONSENTIMENTO_AUTOR_VERSAO`). Um texto só, uma versão só: o que o autor aceita é igual nos dois caminhos.
- O nome é o apelido do autor (`livro.autor`), como no resto do app.
- Tocou: a tela some e segue o fluxo de hoje (escolher a pergunta e gravar). Erro: frase curta (`Aviso`).
- Sem dica de primeira vez: o gesto é óbvio (um botão).
- Também aparece no caminho do convite (`?bemvindo=1`): o co-facilitador que acabou de entrar passa pela mesma tela.
- Livro somente leitura: a tela não aparece (vale o "somente leitura" de hoje).

## 4. Banco

### 4.1 SQL de subida (`20261206120000_consentimento_autor_conversa.sql`)

```sql
-- S4 (auditoria C1): consentimento do próprio autor também no modo conversa.

-- 1. Origem e quem segurava o celular. Os 2 livros que já têm consentimento vieram do link.
alter table public.books
  add column autor_consentimento_origem text
    check (autor_consentimento_origem in ('link_autor', 'conversa')),
  add column autor_consentimento_por uuid references auth.users (id) on delete set null;
update public.books set autor_consentimento_origem = 'link_autor'
  where autor_consentimento_em is not null;
alter table public.books
  add constraint books_consentimento_origem
    check ((autor_consentimento_em is null) = (autor_consentimento_origem is null)),
  add constraint books_consentimento_por_so_conversa
    check (autor_consentimento_por is null or autor_consentimento_origem = 'conversa');
-- Leitura pelos membros (a home e a tela de gravar mostram ou não o pedido).
grant select (autor_consentimento_origem) on public.books to authenticated;
-- A porta do autor grava a origem dela.
grant update (autor_consentimento_origem) on public.books to porta_autor;

-- 2. Versão do texto do autor espelhada (CONSENTIMENTO_AUTOR_VERSAO; config-banco.test.ts confere).
create function privado.consentimento_autor_versao() returns smallint
language sql immutable set search_path = '' as $$ select 2::smallint $$;

-- 3. O link do autor passa a gravar a origem. Mesma assinatura, mesmo dono (porta_autor).
create or replace function public.autor_consentir(p_token text, p_versao smallint) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_livro uuid;
begin
  select livro_id into v_livro from privado.acesso_do_autor(p_token);
  if v_livro is null or p_versao is null or p_versao not between 1 and 99 then return false; end if;
  update public.books set autor_consentimento_em = now(), autor_consentimento_versao = p_versao,
    autor_consentimento_origem = 'link_autor'
  where id = v_livro and autor_consentimento_em is null;
  return true;
end $$;

-- 4. Modo conversa: o autor toca no celular de um membro. Só membro, livro editável, versão
-- atual. O primeiro consentimento vale (o do link não é sobrescrito). true = consentido.
create function public.autor_consentir_conversa(p_livro uuid, p_versao smallint) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if p_versao is distinct from privado.consentimento_autor_versao() then
    raise exception 'dados_invalidos';
  end if;
  if not privado.eh_membro(p_livro) then raise exception 'sem_permissao'; end if;
  if not privado.livro_editavel(p_livro) then raise exception 'livro_fechado'; end if;
  update public.books set autor_consentimento_em = now(), autor_consentimento_versao = p_versao,
    autor_consentimento_origem = 'conversa', autor_consentimento_por = (select auth.uid())
  where id = p_livro and autor_consentimento_em is null;
  return true;
end $$;
revoke execute on function public.autor_consentir_conversa(uuid, smallint) from public, anon, porta_autor;
grant execute on function public.autor_consentir_conversa(uuid, smallint) to authenticated;
revoke execute on function privado.consentimento_autor_versao() from public;
grant execute on function privado.consentimento_autor_versao() to authenticated, service_role;

-- 5. Leitura para a RLS (security definer: o membro não lê books de outro livro, e a
-- política roda com o usuário corrente).
create function privado.autor_consentiu(p_book uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.books b where b.id = p_book and b.autor_consentimento_em is not null)
$$;
revoke execute on function privado.autor_consentiu(uuid) from public;
grant execute on function privado.autor_consentiu(uuid) to authenticated, service_role;

-- 6. Gravação de conversa só com o consentimento do autor (conferido no banco, não só na tela).
drop policy "membro cria com plano ativo" on public.recordings;
create policy "membro cria com plano ativo" on public.recordings for insert to authenticated
  with check (privado.eh_membro(book_id) and privado.livro_editavel(book_id)
              and upload = 'enviando' and origem in ('upload', 'lote', 'conversa')
              and (origem <> 'conversa' or privado.autor_consentiu(book_id))
              and (lote_id is null or (lote_total is not null and lote_ordem is not null
                                       and lote_ordem <= lote_total)));
```

### 4.2 SQL de reversão (`reversao/20261206120000_consentimento_autor_conversa.down.sql`)

```sql
-- Reversão: a política e o autor_consentir voltam como estavam. O consentimento dado pela
-- conversa continua em autor_consentimento_em (prova do sim); só a origem e o "por" somem.
drop policy "membro cria com plano ativo" on public.recordings;
create policy "membro cria com plano ativo" on public.recordings for insert to authenticated
  with check (privado.eh_membro(book_id) and privado.livro_editavel(book_id)
              and upload = 'enviando' and origem in ('upload', 'lote', 'conversa')
              and (lote_id is null or (lote_total is not null and lote_ordem is not null
                                       and lote_ordem <= lote_total)));
drop function privado.autor_consentiu(uuid);
drop function public.autor_consentir_conversa(uuid, smallint);
create or replace function public.autor_consentir(p_token text, p_versao smallint) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_livro uuid;
begin
  select livro_id into v_livro from privado.acesso_do_autor(p_token);
  if v_livro is null or p_versao is null or p_versao not between 1 and 99 then return false; end if;
  update public.books set autor_consentimento_em = now(), autor_consentimento_versao = p_versao
  where id = v_livro and autor_consentimento_em is null;
  return true;
end $$;
drop function privado.consentimento_autor_versao();
revoke update (autor_consentimento_origem) on public.books from porta_autor;
revoke select (autor_consentimento_origem) on public.books from authenticated;
alter table public.books
  drop constraint books_consentimento_por_so_conversa,
  drop constraint books_consentimento_origem,
  drop column autor_consentimento_por,
  drop column autor_consentimento_origem;
```

### 4.3 Por que assim

- **Uma coluna de consentimento só** (`autor_consentimento_em`), com origem: o link do autor e a conversa leem a mesma verdade. O autor que disse sim pelo link não vê a tela de novo, e vice-versa.
- **`autor_consentimento_por` só na conversa:** registra quem segurava o celular (prova de contexto), e some se a conta for apagada (`on delete set null`, como `ia_consentimento_por`).
- **A RLS confere** (`privado.autor_consentiu`): um cliente que pule a tela não cria gravação de conversa. Erro de RLS não tem código; por isso a ação `prepararAudios` confere antes e devolve a frase (seção 5).
- **Versão no banco** (`privado.consentimento_autor_versao()`), espelhada no `config-banco.test.ts`: a conversa não grava versão velha nem inventada. O link do autor continua aceitando 1 a 99 (sem mudar a regra que já existe).
- `autor_pagina` continua igual (lê `autor_consentimento_em`).

## 5. Código

| Arquivo | O que muda |
| --- | --- |
| `lib/livro/dados.ts`, `lib/livro/tipos.ts`, `lib/sessao.ts` | `LivroDaTela.autorConsentiu` (lido de `autor_consentimento_em`) |
| `app/livro/[id]/acoes.ts` | Ação nova `consentirAutorNaConversa(livroId)`: `paraEscrever`, `rpc("autor_consentir_conversa", { p_versao: CONSENTIMENTO_AUTOR_VERSAO })`, evento `autor_consentiu` com `papel` de quem segura e `detalhes: { origem: "conversa" }`, `atualizar(livroId)`. `prepararAudios` com `conversa` confere `autorConsentiu` antes e devolve "Falta o sim de {autor}. Volte e passe o celular." |
| `components/telas/tela-gravar-conversa.tsx` | Etapa `PasseOCelular` antes da escolha, quando `!livro.autorConsentiu && livro.podeEscrever` |
| `lib/livro/tipos.ts` (`AcoesAudios`) | `consentirAutor: () => Promise<Resposta>` |
| `lib/exemplos/` + styleguide | Telas `gravar-conversa-consentimento` e as atuais com `autorConsentiu: true` |
| `lib/erros-banco.ts` | Frases de `sem_permissao` e `livro_fechado` já existem; conferir |
| `components/telas/tela-mensagem.tsx`, `lib/config.ts` | C3: frase da mensagem com "Sou adulto, ou envio por uma criança com a permissão dos pais."; `CONSENTIMENTO_MENSAGEM_VERSAO = 2` (o banco aceita 1 a 99) |
| `rls.test.ts` | `autor_consentir_conversa` entra na lista de funções de `authenticated` |
| `docs/lgpd/roteiros.md` | Seção 5 (revogação) |

## 6. Revogação (B4)

O autor (ou alguém por ele) escreve para `privacidade@` dizendo que não quer mais. Efeito proposto:

1. **Parar na hora:** o admin troca o link do autor (o antigo para de funcionar) e limpa o consentimento no painel do Supabase (`autor_consentimento_em`, `_versao`, `_origem`, `_por` = null). A partir daí, nem o link nem a conversa gravam (o banco recusa), e a tela pede o sim de novo.
2. **O que já foi gravado:** revogar o consentimento não apaga o passado sozinho, mas a voz e o texto continuam sendo dado do autor e só se guardam com base legal. Proposta: tratar a revogação como **pedido de exclusão do livro** (P87, `/admin/exclusoes`, registrado pelo admin, com a carência de 7 dias e o aviso a todos os membros). Se a família quiser guardar o que já existe, só com um novo sim do autor.
3. Responder ao titular em até 15 dias com o que foi feito.

## 7. Testes

**Banco (PGlite, `supabase/tests/consentimento-autor.test.ts`):**

1. Membro consente pela conversa: grava data, versão 2, origem `conversa` e o `por`.
2. Membro de outro livro: `sem_permissao`; anon e `porta_autor`: sem permissão de executar.
3. Versão diferente da atual: `dados_invalidos`.
4. Livro com plano vencido: `livro_fechado`.
5. Livro que já consentiu pelo link: a conversa devolve `true` e não sobrescreve a origem nem a data.
6. Link do autor grava a origem `link_autor`.
7. Gravação `conversa` sem consentimento: a RLS recusa; com consentimento (pelo link ou pela conversa): passa. `upload` e `lote` sem consentimento continuam passando.
8. Constraints: origem sem data recusa; `por` com origem `link_autor` recusa.
9. Reversão roda e devolve a política antiga.

**Unidade:** `config-banco.test.ts` (versão espelhada); a ação `prepararAudios` recusa conversa sem consentimento (com o banco falso, se houver padrão; senão o teste do banco cobre).

**e2e (styleguide):** a tela aparece num livro sem consentimento (título, frase, botão); tocar segue para *Sobre o que vão conversar?*; com consentimento, a tela não aparece. Mensagem: a frase nova está no consentimento.

**Gate de design:** `taste:inspect` da tela nova em 390, 768 e 1440 px.

## 8. Aceite

Num livro novo, abro *Gravar conversa* no celular, vejo "Passe o celular para {autor}", o toque grava data, versão e origem, e a gravação começa. Num livro com consentimento pelo link, a tela não aparece.

## 9. Perguntas para o Guilherme

1. **Revogação = exclusão do livro (seção 6)?** Recomendo sim: é o único caminho limpo com dado sensível. A alternativa (manter o já gravado) exige outra base legal, que não temos.
2. **Áudios enviados (WhatsApp do avô) ficam com a confirmação do responsável?** Recomendo sim por agora, porque o autor não está junto. Fica registrado como risco na política v2 (S6), e a primeira conversa gravada pede o toque de qualquer jeito.
3. **Livros que já gravaram conversa sem o toque (6 em produção):** a tela aparece na próxima gravação, e as histórias antigas seguem. OK?

## 10. Decisão proposta

| # | Decisão |
| --- | --- |
| P88 | Modo conversa pede o sim do próprio autor uma vez por livro ("Passe o celular para {autor}"), com a mesma frase e versão do link do autor; o banco recusa gravação de conversa sem ele. Guarda a origem (`link_autor` ou `conversa`) e quem segurava o celular. Áudio enviado segue com a confirmação do responsável (P41). Revogar = parar na hora e tratar como pedido de exclusão (P87). Mensagem da família: a frase do consentimento inclui a declaração do adulto pela criança (versão 2) |
