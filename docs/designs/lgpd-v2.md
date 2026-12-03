# Controlador, registro, RIPD e política v2 (S6)

Prompt S6 de `docs/prompts.md` (auditoria de 01/12/2026, controles A1 a A11, B6 e C7). Mexe em termos versionados, aceite e schema de retenção: EGM com 2 revisores, uma rodada (seção 14). **Rascunho para aprovação do Guilherme (03/12/2026).** Decisões propostas: P89 e T71 (seção 13).

Este documento não traz nenhum dado pessoal do controlador (o repositório é público). Nome completo, CPF e endereço entram só como variáveis da Vercel (seção 5).

## 1. Problema

- **A1, A2:** os termos publicados (v1) dizem "Ecoa Memórias", sem pessoa nem documento, e não nomeiam o encarregado. O Decreto 7.962/2013 (art. 2º) exige, em quem vende pela internet, nome, CPF ou CNPJ, endereço físico e eletrônico; a LGPD (art. 41) exige o encarregado com identidade e contato públicos.
- **A5:** a v1 lista finalidades sem a base legal de cada uma.
- **A7:** a v1 afirma "cláusulas-padrão da ANPD" e "não usados para treinar modelos" sem que nenhum contrato tenha sido conferido.
- **A8:** a v1 não tem prazo de guarda para tudo; `events` e `ai_usage` crescem para sempre.
- **B6:** pedido do titular que chega por e-mail não fica registrado em lugar nenhum; não há como provar que foi respondido em 15 dias.
- **A3, A4:** não existe registro das operações nem relatório de impacto (RIPD), e o tratamento é de alto risco (voz de idoso, conteúdo que pode revelar saúde e religião, IA fora do Brasil).
- **C7 e portão 1:** a v1 não fala do sim do autor (P88), do áudio enviado pelo filho, das vozes de terceiros nem da mensagem de criança.

## 2. Pré-requisitos (situação em 03/12)

| Pré-requisito | Situação | O que este design faz |
| --- | --- | --- |
| Controlador | **Guilherme, pessoa física** (T70). Nome e endereço informados; CPF não informado nesta sessão | Nome, CPF e endereço lidos de variáveis da Vercel, nunca do repositório (seção 5) |
| Encarregado | Guilherme | Nome = o do controlador |
| Caixa `privacidade@` | **Não conferida.** Nesta sessão não há DNS para testar; nenhum e-mail para `privacidade@` aparece no Gmail. O Guilherme informou o Gmail pessoal | Pergunta 2 (seção 12): recomendo `privacidade@` encaminhando para o Gmail |
| DPAs aceitos (S0 §7) | **Não conferidos** (checklist sem nenhum item marcado) | A v2 deixa de se apoiar em cláusulas-padrão: a transferência se apoia no art. 33, VIII e IX (seção 6.3). A sessão de construção confere, em cada página pública do operador, país, treino e prazo; o que não conferir não vai para o texto |
| Data da revisão jurídica | Não existe | Pergunta 1 (seção 12): publicar sem revisão, risco aceito e registrado, revisão com data marcada. Não escrevo uma data de revisão que não aconteceu |

## 3. Achados da exploração que mudam o texto do prompt

1. **O Supabase está no plano Free** (organização conferida pelo MCP). O plano Free não tem cópia diária do banco. A política não pode prometer "cópias do banco apagadas em X dias" como se existissem; diz "quando houver, até 7 dias" (o prazo do Pro, T39 manda migrar antes do 1º pagante). Risco à parte, fora do S6: **hoje o banco não tem backup nenhum**; o R2 (T65) copia só os arquivos. Vira linha no S0 §9.
2. **O projeto Supabase da landing (`ecoa-memorias`) está em `us-east-1`**, e a tabela `leads` guarda nome, WhatsApp, nome da capa (nome do autor, dado de terceiro), UTM e hash do IP. É transferência internacional que nenhuma política cobre hoje. Entra na v2 (seção 6.3) e na lista A11 (seção 10.3).
3. **Base da transferência internacional:** em vez de cláusulas-padrão que talvez não existam, a v2 usa o que já temos de pé: **consentimento específico e em destaque** (art. 33, VIII) para áudio e texto que vão à IA, que é exatamente o texto v3 do sim do autor ("IA de empresas fora do Brasil", P88) e o da mensagem; e **execução do contrato** (art. 33, IX c/c art. 7º, V) para hospedagem, fila, e-mail, login e cópia de segurança. Se um DPA trouxer as cláusulas da ANPD (Resolução CD/ANPD 19/2024), a sessão de construção acrescenta a frase para aquele operador.
4. **`qr_consultas` e `portas_consultas` já duram 2 h** (varredura `qr-contadores` e `portas-contadores`). Só entram na tabela de prazos.
5. **Marco Civil, art. 15 (guardar registros de acesso por 6 meses) vale para pessoa jurídica.** Como pessoa física, a Ecoa não tem essa obrigação; com o CNPJ, tem (e hoje os logs da Vercel duram de 1 h a 1 dia). Fica como gatilho no registro de operações, não como código agora.
6. **Ninguém lê `events` com mais de 30 dias** para decidir estado: os leitores são `lib/eventos.ts`, `lib/aderencia/dados.ts` (14 a 30 dias), `lib/evals/dados.ts` (30 dias, coorte de 4 semanas) e a rota de baixar. Um prazo de 13 meses não muda nenhuma tela. (A conferir pelo revisor de código.)
7. **`ai_usage` não tem guarda de imutabilidade** e é filha de `stories`/`recordings` (`on delete restrict` aponta dela para eles): apagar linhas dela é seguro.
8. **Prova de exclusão some hoje:** a execução apaga `events` do livro, e o pedido vive em colunas de `books`, que também some. A tabela de pedidos do titular (seção 8) passa a ser a prova, e por isso não tem `book_id` nem chave estrangeira.

## 4. Escopo

**Entra:**

1. Termos e política v2 (`lib/termos/v2.ts`), com controlador e encarregado vindos de variáveis, base legal por finalidade, operadores com país e base da transferência, prazos, e o que o portão 1 decidiu. `TERMOS_VERSAO = 2` e `privado.termos_versao()` = 2: todo mundo aceita de novo na próxima entrada (P85, tela `/aceitar` que já existe).
2. Retenção automática na varredura diária: `events` sem livro em 90 dias; `events` com livro e `ai_usage` em 13 meses (395 dias).
3. Registro de pedidos do titular (2 tabelas só insert), com prazo de 15 dias, ligado às portas que já existem (exclusão P87, revogação P88), e a tela `/admin/pedidos`.
4. `docs/lgpd/registro-de-operacoes.md`, `docs/lgpd/ripd.md` e `docs/lgpd/landing.md` (A11), sem dado pessoal.

**Não entra:**

- Apagar pagamentos depois de 5 anos (o primeiro vence em 2031; linha no registro de operações).
- AssemblyAI na política: não está ligado. Ligar exige v3.
- Backup do banco (achado 3.1): S0 §9.
- Guardar registros de acesso por 6 meses (achado 3.5): só com CNPJ.
- Código da landing (outro repositório): só a lista.

## 5. Controlador na página

`lib/termos/controlador.ts` deixa de ser constante e vira `controlador()`, lendo de `lib/env-controlador.ts` (zod, só servidor, sem `NEXT_PUBLIC_`):

| Variável | Exemplo de formato | Onde aparece |
| --- | --- | --- |
| `CONTROLADOR_NOME` | nome completo | `/termos` (Quem vende) e `/privacidade` (Controlador e encarregado) |
| `CONTROLADOR_CPF` | `000.000.000-00` (zod confere os dígitos verificadores) | só `/termos` (Decreto 7.962, art. 2º, I) |
| `CONTROLADOR_ENDERECO` | rua, número, bairro, cidade, UF | `/termos` e `/privacidade` |

E-mail do encarregado: constante `privacidade@ecoa-memorias.com.br` no código (pergunta 2).

- **Por que variável e não arquivo:** o repositório é público e o histórico do Git é para sempre. Se o Guilherme trocar o endereço de casa por um endereço comercial ou abrir CNPJ, a página muda e nada fica no histórico.
- **Sem as variáveis em produção (`VERCEL_ENV=production`), o build falha** com mensagem clara: melhor não publicar do que publicar termos sem identificação. Em preview e dev, a página mostra "(preenchido em produção)". O styleguide usa um controlador fictício.
- O texto versionado (`v2.ts`) não contém o controlador, como na v1: trocar endereço ou passar a CNPJ não muda o que a pessoa aceitou.
- Para o Guilherme saber: **o CPF e o endereço ficam públicos na página.** É a exigência do Decreto para vender como pessoa física. Para não expor a casa, há endereço comercial (escritório virtual, a partir de uns R$ 50 por mês) e, com CNPJ, aparece o CNPJ no lugar do CPF. Pergunta 3.

## 6. Texto v2

`lib/termos/v2.ts`, com o cabeçalho "Versão 2, {data}". A sessão de construção escreve o texto a partir desta estrutura, na régua do avô (frases curtas, sem juridiquês onde der). A v1 continua no arquivo dela, sem edição.

### 6.1 Termos (o que muda da v1)

- **Nova seção 1, "Quem vende":** nome, CPF, endereço e e-mail (do `controlador()`), mais "pessoa física até a abertura da empresa; quando houver CNPJ, esta página muda e avisamos".
- **"Direito de arrependimento":** o contato passa a ser o e-mail de privacidade nominal.
- **"O conteúdo é da família":** acrescenta "quem grava avisa as outras pessoas que falam na gravação" (vozes de terceiros).
- **"Lei e foro":** o foro do consumidor (CDC, art. 101, I), sem foro de eleição.
- O resto da v1 fica igual na substância.

### 6.2 Base legal por finalidade (A5)

| Finalidade | Dados | Base (LGPD) |
| --- | --- | --- |
| Criar a conta, o livro, convidar, montar e imprimir | e-mail, nome, papel, conteúdo do livro | Execução de contrato com o responsável (art. 7º, V) |
| Gravar, guardar e transcrever a voz do autor; escrever o texto com IA | voz, transcrição, texto (pode revelar saúde, religião e outros dados sensíveis) | Consentimento específico do autor (art. 11, I), dado pelo próprio autor no link ou no "Passe o celular" (P88), revogável a qualquer momento |
| Áudio já gravado que o responsável envia (WhatsApp, arquivo) | voz do autor | Confirmação do responsável de que o autor sabe e concorda (P41). **Risco assumido**: o autor não tocou em nada; a política diz isso com todas as letras e diz como o autor pede para apagar |
| Mensagens da família (`/m`) e causos (`/f`) | texto, voz, nome de quem envia | Consentimento de quem envia (art. 7º, I); mensagem com criança: declaração do pai, da mãe ou do responsável legal (art. 14, §1º) |
| Compra e cobrança | e-mail; nome e CPF só no Pix, que ficam no Asaas | Execução de contrato (art. 7º, V); o Asaas é controlador do pagamento |
| Guardar o pagamento por 5 anos | e-mail, valor, data | Obrigação legal (art. 7º, II): imposto de renda da pessoa física |
| Provar aceite e consentimento | versão, data, origem | Exercício regular de direitos e ônus da prova (art. 7º, VI; art. 8º, §2º) |
| Resumo semanal por e-mail | e-mail, números do livro | Legítimo interesse (art. 7º, IX), descadastro em 1 clique (P63) |
| Segurança: limite por rede, verificação de robô, registros de erro | hash da rede (sem IP), ids | Legítimo interesse (art. 7º, IX) |
| Medir qualidade e custo (evals, aderência, alertas ao admin) | só ids e números | Legítimo interesse (art. 7º, IX); abrir o texto de uma história pede consentimento do responsável, por livro (P68) |
| Cópia de segurança dos arquivos | os arquivos do livro | Execução de contrato (art. 7º, V): guardar o livro é o serviço |
| Lista de interesse do site (landing) | nome, WhatsApp, nome da capa, origem da visita | Procedimentos antes do contrato, a pedido de quem preencheu (art. 7º, V) |

### 6.3 Com quem compartilhamos (A7)

Tabela por operador, com o que recebe, o país e a base da transferência. Coluna "conferir" = o que a sessão de construção confirma na página pública do operador antes de escrever; o que não confirmar, sai do texto.

| Operador | Recebe | País | Base da transferência | Conferir |
| --- | --- | --- | --- | --- |
| Supabase (app) | banco e arquivos | Brasil (São Paulo) | sem transferência | — |
| Vercel | servidor do site (funções em São Paulo, `gru1`), registros de acesso | EUA (empresa), entrega pelo mundo | art. 33, IX | prazo dos registros |
| Anthropic | texto da transcrição | EUA | art. 33, VIII (consentimento) | não treina com dados da API; prazo de retenção |
| ElevenLabs | áudio das histórias e das mensagens | EUA (conferir se processa na UE) | art. 33, VIII | **se usa o áudio para treinar** e se há opção de não reter; se treinar por padrão, desligar antes de publicar ou dizer na política |
| Inngest | só ids e tempos (T36) | EUA | art. 33, IX | — |
| Resend | e-mail, assunto e corpo com link | EUA | art. 33, IX | prazo dos registros |
| Google | login (nome e e-mail da conta Google) | EUA | art. 33, IX | — |
| Cloudflare | cópia de segurança dos arquivos (R2, leste da América do Norte, T65); verificação de robô (Turnstile) | EUA | art. 33, IX | — |
| Asaas | nome, CPF e pagamento | Brasil | controlador próprio, sem transferência | — |
| Supabase (landing) | lista de interesse | EUA (`us-east-1`) | art. 33, IX | — |

Frase fixa: "A exclusão na Ecoa não alcança o que cada empresa guarda pelo prazo dela; o prazo de cada uma está no link ao lado do nome". Nada de "cláusulas-padrão da ANPD" sem o DPA que as traga.

### 6.4 Por quanto tempo guardamos (A8)

| Dado | Prazo |
| --- | --- |
| Conteúdo do livro (áudio, textos, fotos, mensagens, causos, QR) | Enquanto o livro existir. Plano vencido vira somente leitura e o QR continua (P4) |
| Exclusão por pedido | 7 dias de carência; banco na execução; arquivos em até 3 h; **cópias de segurança dos arquivos em até 31 dias** (T65); cópias do banco no Supabase, quando houver, em até 7 dias |
| Conta de quem ajuda | Enquanto for membro de algum livro; sem livro, apagada a pedido (roteiro 2) |
| Aceite dos termos e sim do autor | Enquanto a conta ou o livro existir (é a prova) |
| Pagamento | 5 anos depois do pagamento (fiscal), mesmo com o livro excluído |
| Compra não paga | 90 dias (`DIAS_RETENCAO_COMPRA`) |
| Registros de uso do livro (eventos, custo da IA) | 13 meses |
| Registros de sistema sem livro (erros, segurança) | 90 dias |
| Contadores por rede (QR e portas) | 2 horas |
| Pedidos do titular | Para sempre, sem dado pessoal (só tipo, datas e ids): é a prova de que respondemos |
| Lista de interesse do site | 12 meses sem compra (seção 10.3) |

### 6.5 O que o portão 1 decidiu (C7)

- **O sim do autor:** quem decide é ele, no link ou com o celular na mão ("Passe o celular"); dá para desistir a qualquer momento escrevendo para o encarregado; desistir para as gravações na hora e abre o pedido de exclusão do livro (P88, roteiro 5). Autor sem condição de decidir: curador ou procurador.
- **Áudio enviado pelo filho:** o responsável confirma que o autor sabe; dizer que isso é responsabilidade de quem envia.
- **Vozes de terceiros:** quem grava avisa quem mais fala; a pessoa pode pedir para cortar o trecho (pedido de correção).
- **Mensagem de criança:** só com a declaração do pai, da mãe ou do responsável.
- **Seus direitos:** os 9 do art. 18, o e-mail do encarregado, prazo de 15 dias, e o direito de reclamar na ANPD.

## 7. Retenção no banco (A8)

- `lib/config.ts`: `RETENCAO_EVENTOS_SISTEMA_DIAS = 90` e `RETENCAO_REGISTROS_DIAS = 395`, espelhadas em `privado.*()` e conferidas em `supabase/tests/config-banco.test.ts`.
- Função `servico_retencao()` (só `service_role`), chamada num passo novo `retencao` da varredura diária (`lib/inngest/funcoes.ts`), que devolve só as contagens.
- Não toca em `aceites`, `autor_consentimentos`, `payments`, `payment_attempts`, `titular_*`.

## 8. Pedidos do titular (B6)

**Duas tabelas só insert** (o prompt pede só insert; a resposta é uma linha nova, não um update):

- `titular_pedidos`: tipo (`acesso`, `correcao`, `exclusao`, `revogacao`, `portabilidade`), origem (`app`, `email`), `livro_id` opcional **sem chave estrangeira** (a prova sobrevive à exclusão; depois dela o id não aponta para dado nenhum), `chegou_em`, `registrado_por` (uuid sem chave estrangeira: `on delete set null` seria um update).
- `titular_respostas`: uma por pedido, com desfecho (`atendido`, `cancelado`, `recusado`), `respondido_em`, `respondido_por` (nulo quando o sistema fecha).
- Prazo: `chegou_em + PRAZO_TITULAR_DIAS` (15, art. 19, II), calculado na função de leitura, não guardado. Em destaque na lista: vence em até `ALERTA_TITULAR_DIAS` (3) ou já venceu.
- Guarda: gatilho `privado.titular_imutavel` recusa update, delete e truncate sempre, **inclusive com o GUC da exclusão**. É de propósito que a coluna se chama `livro_id`: a regra do `lgpd.test.ts` (guarda com `book_id` precisa da porta da exclusão) não se aplica, e o teste novo confere que a exclusão de um livro não apaga os pedidos dele.
- RLS ligada sem nenhuma política: só a chave secreta lê e escreve.

**Quem grava:**

| Momento | Pedido | Resposta |
| --- | --- | --- |
| Responsável pede exclusão no app (`pedir_exclusao`, só quando o pedido é novo) | `exclusao`, `app` | — |
| Responsável cancela (`cancelar_exclusao`) | — | `cancelado` |
| Admin registra exclusão (`admin_pedir_exclusao`, só quando é novo) | `exclusao`, `email` | — |
| Admin cancela (`admin_cancelar_exclusao`) | — | `cancelado` |
| Admin revoga o sim do autor (`admin_revogar_consentimento_autor`) | `revogacao`, `email` | `atendido` na hora |
| Livro apagado (`servico_excluir_livro` apaga a linha de `books`) | — | `atendido` para o pedido de exclusão aberto, por gatilho `after delete` em `books` (não reescrevo a função grande de exclusão) |
| Admin registra pedido por e-mail em `/admin/pedidos` (acesso, correção, portabilidade, exclusão de conta avulsa) | o tipo escolhido, `email` | quando o admin toca *Respondido* |

Exclusão de um livro inteiro continua em `/admin/exclusoes`; o formulário de `/admin/pedidos` diz isso numa linha e não oferece livro para `exclusao`.

**Tela `/admin/pedidos`** (`exigirAdmin()`, `components/telas/tela-admin-pedidos.tsx`, no styleguide):
- Lista dos abertos, ordenados pelo prazo; os que vencem em 3 dias ou já venceram em destaque com "vence em 2 dias" ou "venceu há 1 dia". Abaixo, os respondidos dos últimos 90 dias.
- Ação principal: *Registrar pedido* (tipo, dia em que chegou, livro opcional). Por pedido aberto: *Respondido* (atendido ou recusado).
- Estado vazio: "Nenhum pedido aberto." e o botão *Registrar pedido*.
- Link na home do admin, com a contagem dos que vencem em 3 dias.

## 9. SQL

Migration `supabase/migrations/20261208120000_lgpd_v2.sql`:

```sql
-- LGPD v2 (S6): versão 2 dos termos, retenção e pedidos do titular (P89, T71).
-- Design: docs/designs/lgpd-v2.md. Reversão: supabase/reversao/20261208120000_lgpd_v2.down.sql.

-- ── 1. Termos v2: todo mundo aceita de novo (P85) ─────────────────────────────
create or replace function privado.termos_versao() returns smallint
  language sql immutable set search_path = '' as $$ select 2::smallint $$;

-- ── 2. Retenção (A8) ─────────────────────────────────────────────────────────
create function privado.retencao_eventos_sistema_dias() returns integer
  language sql immutable set search_path = '' as $$ select 90 $$;
create function privado.retencao_registros_dias() returns integer
  language sql immutable set search_path = '' as $$ select 395 $$;

create function public.servico_retencao()
returns table (eventos_sistema integer, eventos_livro integer, uso_ia integer)
language plpgsql security definer set search_path = '' as $$
declare a integer; b integer; c integer;
begin
  delete from public.events where book_id is null
    and criado_em < now() - make_interval(days => privado.retencao_eventos_sistema_dias());
  get diagnostics a = row_count;
  delete from public.events where book_id is not null
    and criado_em < now() - make_interval(days => privado.retencao_registros_dias());
  get diagnostics b = row_count;
  delete from public.ai_usage
    where criado_em < now() - make_interval(days => privado.retencao_registros_dias());
  get diagnostics c = row_count;
  return query select a, b, c;
end $$;
revoke all on function public.servico_retencao() from public, anon, authenticated, porta_autor;
grant execute on function public.servico_retencao() to service_role;
create index events_sem_livro_data on public.events (criado_em) where book_id is null;
create index ai_usage_data on public.ai_usage (criado_em);

-- ── 3. Pedidos do titular (B6): só insert, sobrevivem à exclusão ──────────────
create function privado.prazo_titular_dias() returns integer
  language sql immutable set search_path = '' as $$ select 15 $$;

create table public.titular_pedidos (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('acesso', 'correcao', 'exclusao', 'revogacao', 'portabilidade')),
  origem text not null check (origem in ('app', 'email')),
  livro_id uuid,          -- sem FK: a prova fica depois que o livro some
  chegou_em timestamptz not null default now(),
  registrado_por uuid,    -- sem FK: "on delete set null" seria um update
  registrado_em timestamptz not null default now(),
  check (chegou_em <= registrado_em + interval '5 minutes')
);
create index titular_pedidos_livro on public.titular_pedidos (livro_id) where livro_id is not null;

create table public.titular_respostas (
  pedido_id uuid primary key references public.titular_pedidos (id) on delete restrict,
  desfecho text not null check (desfecho in ('atendido', 'cancelado', 'recusado')),
  respondido_em timestamptz not null default now(),
  respondido_por uuid     -- nulo quando o sistema fecha (exclusão executada)
);

alter table public.titular_pedidos enable row level security;
alter table public.titular_respostas enable row level security;
revoke all on public.titular_pedidos, public.titular_respostas
  from public, anon, authenticated, porta_autor;

create function privado.titular_imutavel() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'pedido_imutavel';
end $$;
create trigger titular_pedidos_imutavel before update or delete on public.titular_pedidos
  for each row execute function privado.titular_imutavel();
create trigger titular_pedidos_sem_truncate before truncate on public.titular_pedidos
  for each statement execute function privado.titular_imutavel();
create trigger titular_respostas_imutavel before update or delete on public.titular_respostas
  for each row execute function privado.titular_imutavel();
create trigger titular_respostas_sem_truncate before truncate on public.titular_respostas
  for each statement execute function privado.titular_imutavel();

-- Pedido aberto de exclusão de um livro (no máximo um por vez, garantido pelas funções).
create function privado.titular_exclusao_aberta(p_livro uuid) returns uuid
language sql stable set search_path = '' as $$
  select p.id from public.titular_pedidos p
  where p.livro_id = p_livro and p.tipo = 'exclusao'
    and not exists (select 1 from public.titular_respostas r where r.pedido_id = p.id)
  order by p.chegou_em desc limit 1
$$;

create function privado.titular_fechar_exclusao(p_livro uuid, p_desfecho text, p_por uuid)
returns void language sql set search_path = '' as $$
  insert into public.titular_respostas (pedido_id, desfecho, respondido_por)
  select privado.titular_exclusao_aberta(p_livro), p_desfecho, p_por
  where privado.titular_exclusao_aberta(p_livro) is not null
$$;

-- 3.1 Portas que já existem passam a registrar.
create or replace function public.pedir_exclusao(p_livro uuid) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  v_em timestamptz;
  v_novo boolean;
begin
  if not privado.eh_responsavel(p_livro) then
    raise exception 'so_responsavel';
  end if;
  select exclusao_pedida_em is null into v_novo from public.books where id = p_livro for update;
  update public.books
  set exclusao_pedida_em = coalesce(exclusao_pedida_em, now()),
      exclusao_pedida_por = case when exclusao_pedida_em is null then (select auth.uid()) else exclusao_pedida_por end,
      exclusao_origem = coalesce(exclusao_origem, 'app')
  where id = p_livro
  returning exclusao_pedida_em into v_em;
  if v_novo then
    insert into public.titular_pedidos (tipo, origem, livro_id, registrado_por)
    values ('exclusao', 'app', p_livro, (select auth.uid()));
  end if;
  return v_em + make_interval(days => privado.dias_carencia_exclusao());
end $$;

create or replace function public.cancelar_exclusao(p_livro uuid) returns void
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
  perform privado.titular_fechar_exclusao(p_livro, 'cancelado', (select auth.uid()));
end $$;

create or replace function public.admin_pedir_exclusao(p_livro uuid, p_admin uuid) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  v_em timestamptz;
  v_novo boolean;
begin
  select exclusao_pedida_em is null into v_novo from public.books where id = p_livro for update;
  update public.books
  set exclusao_pedida_em = coalesce(exclusao_pedida_em, now()),
      exclusao_pedida_por = case when exclusao_pedida_em is null then p_admin else exclusao_pedida_por end,
      exclusao_origem = 'admin'
  where id = p_livro
  returning exclusao_pedida_em into v_em;
  if v_em is null then
    raise exception 'livro_inexistente';
  end if;
  if v_novo then
    insert into public.titular_pedidos (tipo, origem, livro_id, registrado_por)
    values ('exclusao', 'email', p_livro, p_admin);
  end if;
  return v_em + make_interval(days => privado.dias_carencia_exclusao());
end $$;

create or replace function public.admin_cancelar_exclusao(p_livro uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.books set exclusao_pedida_em = null, exclusao_pedida_por = null, exclusao_origem = null
  where id = p_livro;
  perform privado.titular_fechar_exclusao(p_livro, 'cancelado', null);
end $$;

create or replace function public.admin_revogar_consentimento_autor(p_livro uuid, p_admin uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_pedido uuid;
begin
  update public.books set autor_consentimento_em = null, autor_consentimento_versao = null,
    autor_consentimento_origem = null, autor_consentimento_revogado_em = now()
  where id = p_livro;
  if not found then return false; end if;
  insert into public.autor_consentimentos (book_id, tipo, origem, por)
  values (p_livro, 'revogado', 'admin', p_admin);
  insert into public.titular_pedidos (tipo, origem, livro_id, registrado_por)
  values ('revogacao', 'email', p_livro, p_admin) returning id into v_pedido;
  insert into public.titular_respostas (pedido_id, desfecho, respondido_por)
  values (v_pedido, 'atendido', p_admin);
  return true;
end $$;
-- (grants das 5 funções acima ficam como estavam: create or replace mantém os privilégios)

-- 3.2 Livro apagado fecha o pedido de exclusão (sem reescrever servico_excluir_livro).
create function privado.titular_livro_apagado() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.titular_fechar_exclusao(old.id, 'atendido', null);
  return old;
end $$;
create trigger books_fecha_pedido_titular after delete on public.books
  for each row execute function privado.titular_livro_apagado();

-- 3.3 Admin (só a chave secreta; a ação confere exigirAdmin antes).
create function public.admin_registrar_pedido_titular(
  p_tipo text, p_chegou_em timestamptz, p_livro uuid, p_admin uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if p_tipo not in ('acesso', 'correcao', 'exclusao', 'portabilidade') then
    raise exception 'tipo_pedido_invalido';  -- revogação e exclusão de livro: /admin/exclusoes
  end if;
  if p_tipo = 'exclusao' and p_livro is not null then
    raise exception 'exclusao_pelo_painel';
  end if;
  if p_chegou_em > now() or p_chegou_em < now() - interval '60 days' then
    raise exception 'data_pedido_invalida';
  end if;
  insert into public.titular_pedidos (tipo, origem, livro_id, chegou_em, registrado_por)
  values (p_tipo, 'email', p_livro, p_chegou_em, p_admin) returning id into v_id;
  return v_id;
end $$;

create function public.admin_responder_pedido_titular(p_pedido uuid, p_desfecho text, p_admin uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_desfecho not in ('atendido', 'recusado') then
    raise exception 'desfecho_invalido';
  end if;
  insert into public.titular_respostas (pedido_id, desfecho, respondido_por)
  values (p_pedido, p_desfecho, p_admin);
exception when unique_violation then
  raise exception 'pedido_ja_respondido';
end $$;

create function public.admin_pedidos_titular()
returns table (id uuid, tipo text, origem text, livro_id uuid, chegou_em timestamptz,
               prazo_em timestamptz, desfecho text, respondido_em timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.id, p.tipo, p.origem, p.livro_id, p.chegou_em,
         p.chegou_em + make_interval(days => privado.prazo_titular_dias()),
         r.desfecho, r.respondido_em
  from public.titular_pedidos p
  left join public.titular_respostas r on r.pedido_id = p.id
  where r.pedido_id is null or r.respondido_em > now() - interval '90 days'
  order by (r.pedido_id is not null), p.chegou_em
$$;

revoke all on function public.admin_registrar_pedido_titular(text, timestamptz, uuid, uuid),
  public.admin_responder_pedido_titular(uuid, text, uuid), public.admin_pedidos_titular()
  from public, anon, authenticated, porta_autor;
grant execute on function public.admin_registrar_pedido_titular(text, timestamptz, uuid, uuid),
  public.admin_responder_pedido_titular(uuid, text, uuid), public.admin_pedidos_titular()
  to service_role;
```

Erros novos com frase em `lib/erros-banco.ts`: `pedido_imutavel`, `tipo_pedido_invalido`, `exclusao_pelo_painel`, `data_pedido_invalida`, `desfecho_invalido`, `pedido_ja_respondido`.

Reversão `supabase/reversao/20261208120000_lgpd_v2.down.sql`:

```sql
-- Trava se já houver pedido do titular registrado: apagar a prova não é reversão.
do $$ begin
  if exists (select 1 from public.titular_pedidos) then
    raise exception 'reversao_com_pedidos_do_titular';
  end if;
end $$;

drop trigger books_fecha_pedido_titular on public.books;
drop function privado.titular_livro_apagado();
drop function public.admin_pedidos_titular(), public.admin_responder_pedido_titular(uuid, text, uuid),
  public.admin_registrar_pedido_titular(text, timestamptz, uuid, uuid);
-- pedir_exclusao, cancelar_exclusao, admin_pedir_exclusao, admin_cancelar_exclusao e
-- admin_revogar_consentimento_autor voltam ao texto das migrations 20261204120000 e
-- 20261206120000 (copiado aqui por inteiro na construção).
drop function privado.titular_fechar_exclusao(uuid, text, uuid), privado.titular_exclusao_aberta(uuid);
drop table public.titular_respostas, public.titular_pedidos;
drop function privado.titular_imutavel(), privado.prazo_titular_dias();
drop index public.ai_usage_data, public.events_sem_livro_data;
drop function public.servico_retencao(), privado.retencao_registros_dias(),
  privado.retencao_eventos_sistema_dias();
create or replace function privado.termos_versao() returns smallint
  language sql immutable set search_path = '' as $$ select 1::smallint $$;
-- Aceites da v2 ficam (só insert): quem aceitou a v2 também já tinha aceitado a v1 ou aceita de novo.
```

## 10. Documentos (`docs/lgpd/`, sem dado pessoal)

### 10.1 `registro-de-operacoes.md` (A3, art. 37)

Uma tabela por operação: gravar e transcrever; escrever com IA; editar; mensagens e causos; montar e imprimir; QR; compra; resumo semanal; segurança (portas, Turnstile, limite por rede); evals e aderência; backup; exclusão e pedidos do titular; lista de interesse da landing. Colunas: finalidade, base legal, dados, titulares, operadores, retenção, transferência. Fecha com os gatilhos de revisão: CNPJ (Marco Civil art. 15, controlador PJ, v3), AssemblyAI ligado, operador novo, primeiro pagamento com 5 anos (2031).

### 10.2 `ripd.md` (A4, art. 38)

1. Descrição do tratamento e por que é de alto risco (voz de idoso, conteúdo sensível, IA fora do Brasil, titular que nem sempre usa o app).
2. Necessidade e proporcionalidade (o que não coletamos: IP puro, localização, documento do autor).
3. Riscos, com probabilidade e impacto: vazamento de áudio; link do autor encaminhado; família vê o que o autor não quis; IA inventa fato; operador retém ou treina; conta do admin tomada; perda de arquivos; robô na compra; exclusão por conta invadida; áudio enviado sem o autor saber.
4. Medidas já tomadas, citando decisão: T4, T5, T6, T25 (links e RLS), T36, T44, T64 (exclusão), T65 (backup), T66 (admin com segunda etapa), T67 (cabeçalhos), T68 e P88 (sim do autor), T69 (robôs), P68 (evals sem texto).
5. Riscos residuais e quem aceitou: áudio do filho sem o sim do autor (P41/P88); banco sem backup no plano Free; ElevenLabs e Anthropic retêm pelo prazo deles; publicação sem revisão jurídica (se a pergunta 1 for aprovada).

### 10.3 `landing.md` (A11): o que mudar na landing (`ecoa-memorias`, outro repositório)

Só a lista; o código é feito lá.

1. **Uma política só:** `/termos` e `/privacidade` da landing passam a redirecionar (308) para as do app. Nenhum texto jurídico próprio na landing.
2. **Aviso do formulário:** a frase ao lado do botão linka a política do app e grava em `leads.termos_versao` o número da versão do app ("2"), não a versão própria da landing.
3. **Identificação de quem vende** no rodapé (Decreto 7.962: a landing mostra preço e oferta): nome, CPF e endereço, das mesmas variáveis da Vercel (`CONTROLADOR_*`) no projeto da landing; e-mail do encarregado.
4. **`leads` nos EUA (`us-east-1`):** coberto pela v2 (seção 6.3). Alternativa, se preferir não ter isso na política: criar um projeto em São Paulo e migrar (hoje há 1 linha).
5. **Prazo dos leads:** apagar lead sem compra 12 meses depois de `created_at`; lead `pago`, 90 dias depois (o pagamento já está no app). Uma função agendada (pg_cron) ou um passo manual mensal anotado.
6. **`notes` (texto livre):** nunca escrever saúde, religião ou outro dado sensível do autor; só o andamento do contato.
7. **`capa_nome`** é o nome do autor (dado de terceiro): a frase do formulário diz que é para mostrar a capa e combinar o livro.
8. **Contato pelo WhatsApp:** dizer na mensagem como parar ("responda PARAR") e apagar o lead quando a pessoa pedir; o pedido entra em `/admin/pedidos` do app.
9. **Conferir medição na landing** (Vercel Analytics, pixel, cookies). Se houver pixel de anúncio ou cookie de terceiro, a v2 precisa citar; avisar antes da construção.
10. **Botão de compra** aponta para `/comprar` do app (P77, P83), para o aceite acontecer lá.

## 11. Código e ordem do deploy

- `lib/termos/v2.ts`, `VERSOES[2]`, `TERMOS_VERSAO = 2`; hash fixo em `versoes.test.ts`.
- `lib/env-controlador.ts` e `controlador()`; `/termos`, `/privacidade` e o styleguide passam a chamar a função.
- `lib/config.ts`: `RETENCAO_EVENTOS_SISTEMA_DIAS`, `RETENCAO_REGISTROS_DIAS`, `PRAZO_TITULAR_DIAS`, `ALERTA_TITULAR_DIAS`.
- Passo `retencao` em `lib/inngest/funcoes.ts`; `/admin/pedidos` (`page.tsx`, `acoes.ts`) e a tela; link na home do admin; `docs/mapa.md` (rota e padrão).

**Ordem** (lição do portão 1): (1) Guilherme põe `CONTROLADOR_*` na Vercel (Production e Preview); (2) migration num branch do Supabase, conferindo grants e o gatilho em `books` contra os papéis reais; (3) migration em produção e merge logo depois. Entre os dois, por alguns minutos, a compra e o convite recusam com `termos_versao_antiga` (o código manda 1 e o banco quer 2); com o Asaas ainda em sandbox, não há venda real perdida. (4) Só depois: chave de produção do Asaas (T70).

## 12. Perguntas para o Guilherme

1. **Revisão jurídica.** É um advogado de LGPD e consumidor ler termos, política e RIPD e conferir duas coisas: se cumprem a lei (LGPD, CDC, Decreto 7.962) e se o texto bate com o que o produto faz. Risco de publicar sem ela: probabilidade baixa nas primeiras semanas (ANPD e Procon agem por reclamação, e com dezenas de clientes isso é raro), mas o impacto cai no seu CPF, sem empresa no meio. O erro mais comum em texto feito sem advogado é prometer o que a operação não faz, e este S6 ataca isso. **Recomendo:** publicar a v2 sem revisão, registrar como risco aceito (P89) e marcar a revisão até 31/01/2027 ou antes da 50ª venda, o que vier primeiro (uma consulta de preço fechado). **Não escrevo a data de hoje como data de revisão**: seria registrar uma revisão que não aconteceu, e é isso que pesa contra você numa reclamação.
2. **E-mail do encarregado.** **Recomendo** `privacidade@ecoa-memorias.com.br` encaminhando para o seu Gmail (Cloudflare Email Routing ou ImprovMX, uns 10 minutos), e o teste de mandar um e-mail e ver chegar antes da construção. O Gmail pessoal na página funciona, mas mistura sua caixa com spam e fica preso a você se um dia houver sócio ou empresa. O DMARC (S0 §5) já manda relatórios para `privacidade@`.
3. **CPF e endereço na página.** O Decreto 7.962 exige os dois para vender como pessoa física. **Recomendo** publicar agora, lidos das variáveis da Vercel (nada no repositório) e, se a ideia de ter o endereço de casa no site incomodar, trocar por um endereço comercial antes do Natal. O CPF sai quando houver CNPJ.
4. **Prazos propostos:** registros de sistema 90 dias, registros de uso 13 meses, lead sem compra 12 meses. Ok?

## 13. Decisões propostas

- **P89** Termos e política v2: controlador pessoa física com nome, CPF e endereço de variáveis da Vercel (fora do repositório); encarregado com `privacidade@`; base legal por finalidade; transferência pelo art. 33, VIII (consentimento) e IX (contrato), sem citar cláusula que nenhum contrato traga; prazos por tipo de dado; publicada sem revisão jurídica, risco aceito, revisão até 31/01/2027 ou a 50ª venda.
- **T71** Retenção no banco (`servico_retencao` na varredura: eventos sem livro 90 dias, eventos com livro e `ai_usage` 395 dias) e pedidos do titular em `titular_pedidos` + `titular_respostas` (só insert, sem FK para o livro, imutáveis inclusive na exclusão), gravados pelas funções de exclusão e revogação e pelo gatilho de livro apagado; `/admin/pedidos` com prazo de 15 dias e destaque de 3.

## 14. Revisão (uma rodada, 2 revisores em Sonnet, 03/12/2026)

(preenchida depois da rodada)

## 15. Testes

- `versoes.test.ts`: hash da v2 fixo; a v1 continua com o hash dela.
- `lib/env-controlador.test.ts`: CPF com dígito errado recusa; produção sem variável lança; preview mostra o aviso.
- `supabase/tests/lgpd-v2.test.ts` (PGlite):
  - quem aceitou só a v1 não passa em `aceitar_termos`/`compra_criar` com 1 e passa com 2;
  - retenção apaga evento sem livro de 91 dias e mantém o de 89; apaga evento de livro e `ai_usage` de 396 dias e mantém os de 394; não toca `aceites`, `autor_consentimentos`, `payments`;
  - pedidos: update, delete e truncate recusam, inclusive com `ecoa.excluir_livro` setado; `pedir_exclusao` duas vezes grava um pedido só; cancelar grava `cancelado`; `servico_excluir_livro` fecha com `atendido` e o pedido continua lá depois do livro sumir; revogação grava pedido e resposta; resposta duplicada vira `pedido_ja_respondido`; `admin_pedidos_titular` devolve prazo = chegada + 15 dias;
  - `authenticated`, `anon` e `porta_autor` não leem nem escrevem `titular_*` nem executam as funções `admin_*`/`servico_retencao`.
- `config-banco.test.ts`: os 3 números espelhados. `rls.test.ts` e `lgpd.test.ts` atualizados (tabelas novas, gatilho em `books`).
- `lib/admin/pedidos.test.ts` (puro): "vence em N dias" e destaque.
- e2e: `/termos` e `/privacidade` mostram "Versão 2", controlador e tabelas; `/aceitar` aparece para quem tem só a v1; tela do admin no styleguide (lista, destaque, vazio). Gate de design na tela nova.

## 16. Aceite

`/privacidade` mostra a v2 com controlador, encarregado, base legal por finalidade, operadores com país e prazos; `/termos` mostra quem vende com CPF e endereço; ao entrar, quem aceitou a v1 vê a tela de aceite uma vez; o admin vê os pedidos do titular com o prazo de cada um; `registro-de-operacoes.md`, `ripd.md` e `landing.md` prontos para o advogado.
