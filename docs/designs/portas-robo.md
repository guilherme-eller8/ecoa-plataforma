# Compra e portas públicas à prova de robô (S5)

Prompt S5 de `docs/prompts.md` (auditoria de 01/12/2026, controles J2, J3 e O5). Mexe em schema e em portas sem login: EGM com 2 revisores, uma rodada (seção 11). **Aprovado pelo Guilherme em 02/12/2026** (seção 9: sim para 1, 2 e 3; 4 fica para depois; 5 pelo painel). Decisão T69.

## 1. Problema

- **J3, compra sem desafio:** `/comprar` cria compras sem prova de que é gente. O único freio é o teto global de 30 cobranças por hora (`MAX_COBRANCAS_HORA`), que vale para todas as compras juntas: um script que cria 30 cobranças trava a venda de todo mundo por uma hora. Hoje a porta está fechada (Asaas em sandbox, só e-mails de teste); ela abre no dia do CNPJ.
- **J3, uma compra cobra sem fim e os tetos não reservam:** uma compra pode alternar Pix e cartão sem limite, e cada troca cria uma cobrança no Asaas. Pior: `compra_pode_cobrar` só **confere**; a linha que conta (`payment_attempts`) nasce depois da chamada ao Asaas. Pedidos em paralelo leem a mesma contagem e todos passam, então o teto global vira sugestão.
- **J3, cancela antes de conferir:** `gerarPix` e `pagarComCartao` cancelam o Pix ou o Checkout ativo **antes** de `podeCobrar` (`app/comprar/[compra]/acoes.ts:117-122` e `:172-181`). Se o teto recusa, a compra fica sem cobrança ativa, e quem estava pagando o Pix no app do banco paga uma cobrança cancelada.
- **J2, nenhuma porta pública conta por rede:** `/entrar` (link por e-mail), `/comprar`, `/m`, `/f` e `/a` têm tetos por livro, por link ou por e-mail, mas nenhum por rede. Hoje só o player do QR (T44) e o `/o` (`lib/compartilhar/servidor.ts:55`) contam por rede.
- **O5, firewall:** o projeto não tem nenhuma regra própria no firewall da Vercel.

## 2. Achados da exploração que mudam o texto do prompt

1. **O link por e-mail é pulável direto no Supabase.** `signInWithOtp` usa a chave publicável. Um robô chama `/auth/v1/otp` direto e pula qualquer desafio que esteja só na nossa ação. Quem fecha essa porta é o **CAPTCHA nativo do Supabase Auth** (aceita Turnstile). Como cada token vale uma vez, `/entrar` e o convite levam **dois widgets invisíveis**: um token nós conferimos (para mostrar a frase e só então contar a rede), o outro vai ao Supabase.
2. **`/f` e `/a` não ganham limite por rede no app.** As funções delas (`familia_*`, `autor_*`) respondem direto no Supabase com a chave publicável. Um contador alimentado pelo nosso servidor seria teatro: o robô fala com o banco e pula o servidor. Essas portas seguem protegidas pelo que já existe: token de 128 bits, tetos por link e por livro, e T38 para a IA. O limite por rede vale só onde o servidor é o único caminho: compra, cobrança, link de entrada e `/m` (T48: só a chave secreta).
3. **`/api/asaas` não ganha rate limit.** Todos os avisos vêm dos mesmos IPs do Asaas. Um limite por IP devolveria 429 ao próprio Asaas, e a fila pausa em 15 falhas (T60). Ali, só o bloqueio de método (aceita apenas POST); o token `asaas-access-token` já autentica o aviso.
4. **Teto por compra, com reserva.** Um Turnstile resolvido não pode render cobranças sem fim. Cada compra tem no máximo 6 cobranças, e o banco **reserva** a vaga na mesma transação que confere os tetos. Com isso, um desafio só, na criação da compra, basta, e a página da compra não precisa de outro widget.
5. **Preview e produção usam o mesmo projeto Supabase** (`docs/setup/supabase-google-resend.md`). Ligado o CAPTCHA no Auth, o link por e-mail só funciona onde houver a chave real do Turnstile. O Preview recebe as chaves reais (com o host do preview no widget). Em dev local, entrar é pelo Google.

## 3. Escopo

**Entra:**

1. Turnstile em modo "managed", aparência `interaction-only` (só aparece se a Cloudflare desconfiar):
   - `/comprar`: 1 widget, nós conferimos;
   - `/entrar` (link por e-mail) e *Receber link por e-mail* do convite: 2 widgets, um conferido por nós e outro pelo Supabase.
2. Limite por rede no banco, sem IP: compra criada, cobrança, link de entrada e mensagem `/m`.
3. `compra_pode_cobrar` com reserva: tetos global, por compra (6) e por e-mail atômicos; conferir e reservar **antes** de cancelar a cobrança ativa.
4. Teto global de 30 por hora como disjuntor: alerta 1 por dia; frase "tente de novo em alguns minutos" mantida.
5. CSP com a origem do Turnstile.
6. Firewall da Vercel: 3 regras e um roteiro de ataque em `docs/seguranca/firewall.md`.
7. Eventos `porta_bloqueada_robo` e `porta_limite_rede`, no máximo 1 por rede, porta e hora, com a contagem do dia em `/admin/erros`.

**Não entra:**

- Desafio em `/a`, `/f`, `/m` e `/ouvir` (régua do avô de 80 anos).
- Limite por rede em `/f` e `/a` (item 2.2).
- Segundo balde por /48 no IPv6 (seção 10).
- Vercel BotID (seção 10).
- Alerta de cartões recusados em série (pergunta 4).

## 4. Telas

Nenhuma tela nova. Mudam três formulários:

| Tela | O que muda |
| --- | --- |
| `/comprar` (`components/telas/tela-comprar.tsx`) | 1 widget invisível dentro do formulário do e-mail. |
| `/entrar` (`app/entrar/entrar-cliente.tsx`, `components/telas/tela-entrar.tsx`) | 2 widgets invisíveis no formulário do link por e-mail. *Entrar com Google* não muda. |
| `/convite/[token]` (`convite-cliente.tsx`, `components/telas/tela-convite.tsx`) | 2 widgets invisíveis junto de *Receber link por e-mail*. |

Comportamento comum (`components/ui/turnstile.tsx`):

- O script `challenges.cloudflare.com/turnstile/v0/api.js?render=explicit` carrega só nessas telas.
- Os tokens vão em campos escondidos: `cf-turnstile-response` (nosso) e `cf-turnstile-auth` (do Supabase), por `response-field-name`.
- `language: "pt-BR"`.
- O botão **não** espera o token: quem digita o e-mail leva mais tempo do que o widget leva para responder. Envio sem token recebe "Espere um instante e toque de novo."
- Depois de qualquer resposta do servidor, os widgets são reiniciados, porque cada token vale uma vez.
- Se a Cloudflare pedir interação, a caixa dela aparece acima do botão.
- A site key chega por prop **opcional**: sem ela (vitrine do styleguide, e2e), o componente não desenha nada.

Frases novas (curtas, sem dizer o porquê), em `lib/seguranca/frases.ts`:

| Caso | Frase |
| --- | --- |
| Desafio recusado | "Não deu certo agora. Tente de novo." |
| Limite por rede | "Muitos pedidos daqui agora. Tente de novo mais tarde." |
| Teto por compra (`compra_teto_compra`, em `lib/erros-banco.ts`) | "Esta compra chegou ao limite de tentativas. Comece outra." |

## 5. Banco

### 5.1 SQL de subida (`supabase/migrations/20261207120000_portas_robo.sql`)

```sql
-- S5 (auditoria de 01/12/2026, J2 e J3): limite por rede nas portas públicas que só o servidor
-- alcança, e tetos de cobrança com reserva. A chave de rede é calculada no servidor (HMAC do IP
-- com QR_REDE_SEGREDO e a data, T44); o IP nunca chega ao banco.

-- ── 1. Números (espelham lib/config.ts; supabase/tests/config-banco.test.ts confere) ──
create function privado.max_compras_por_rede_hora() returns integer
language sql immutable set search_path = '' as $$ select 10 $$;
create function privado.max_cobrancas_por_rede_hora() returns integer
language sql immutable set search_path = '' as $$ select 20 $$;
create function privado.max_links_entrada_por_rede_hora() returns integer
language sql immutable set search_path = '' as $$ select 20 $$;
create function privado.max_mensagens_por_rede_hora() returns integer
language sql immutable set search_path = '' as $$ select 30 $$;
create function privado.max_cobrancas_por_compra() returns integer
language sql immutable set search_path = '' as $$ select 6 $$;

-- 'robo' só conta desafios recusados (teto 0: nunca "passa"; o 1º da hora avisa).
create function privado.teto_da_porta(p_porta text) returns integer
language sql immutable set search_path = '' as $$
  select case p_porta
    when 'compra' then privado.max_compras_por_rede_hora()
    when 'cobranca' then privado.max_cobrancas_por_rede_hora()
    when 'entrar' then privado.max_links_entrada_por_rede_hora()
    when 'mensagem' then privado.max_mensagens_por_rede_hora()
    when 'robo' then 0
  end
$$;

-- ── 2. Contador por porta, rede e hora (janela fixa) ──────────────────────
create table public.portas_consultas (
  porta text not null check (porta in ('compra', 'cobranca', 'entrar', 'mensagem', 'robo')),
  chave text not null check (chave ~ '^[0-9a-f]{64}$'),
  janela timestamptz not null,
  n integer not null default 1 check (n >= 1),
  primary key (porta, chave, janela)
);
create index portas_consultas_janela on public.portas_consultas (janela);
alter table public.portas_consultas enable row level security;
-- Sem política e sem grant: só as funções abaixo (security definer) leem e escrevem.
revoke all on public.portas_consultas from public, anon, authenticated, porta_autor, service_role;

-- Conta 1 pedido. passa: dentro do teto. avisar: o 1º pedido acima do teto nesta hora (o servidor
-- grava 1 evento por rede, porta e hora, nunca 1 por pedido).
create function public.servico_porta_contar(p_porta text, p_chave text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_teto integer := privado.teto_da_porta(p_porta);
  v_n integer;
begin
  if v_teto is null then
    raise exception 'porta_invalida';
  end if;
  insert into public.portas_consultas as c (porta, chave, janela)
  values (p_porta, p_chave, date_trunc('hour', now()))
  on conflict (porta, chave, janela) do update set n = c.n + 1
  returning c.n into v_n;
  return jsonb_build_object('passa', v_n <= v_teto, 'avisar', v_n = v_teto + 1);
end $$;

-- Limpeza na varredura (mesmo critério de qr_consultas).
create function public.servico_portas_limpar() returns integer
language sql volatile security definer set search_path = '' as $$
  with apagadas as (
    delete from public.portas_consultas where janela < now() - interval '2 hours' returning 1
  )
  select count(*)::integer from apagadas
$$;

-- ── 3. Reserva de cobrança: os tetos contam o que foi reservado, não o que o Asaas devolveu ──
create table public.compra_reservas (
  id bigint generated always as identity primary key,
  compra_id uuid not null references public.payments (id) on delete cascade,
  criado_em timestamptz not null default now()
);
create index compra_reservas_compra on public.compra_reservas (compra_id);
create index compra_reservas_criado_em on public.compra_reservas (criado_em);
alter table public.compra_reservas enable row level security;
revoke all on public.compra_reservas from public, anon, authenticated, porta_autor, service_role;

-- O histórico de hoje vira reserva (o teto global e o por compra não recomeçam do zero).
insert into public.compra_reservas (compra_id, criado_em)
select compra_id, criado_em from public.payment_attempts;

-- Mesma assinatura e grants da 20261203120000. Trava a compra, o e-mail e o teto global (sempre
-- nesta ordem), confere os 3 tetos e reserva a vaga. Falha do Asaas depois não devolve a vaga.
create or replace function public.compra_pode_cobrar(p_compra uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_email text;
  v_canonico text;
begin
  select email into v_email from public.payments where id = p_compra for update;
  if not found then
    raise exception 'compra_inexistente';
  end if;
  v_canonico := privado.email_canonico(v_email);
  perform pg_advisory_xact_lock(hashtext('compra:' || v_canonico));
  perform pg_advisory_xact_lock(hashtext('compra:teto_global'));

  if (select count(*) from public.compra_reservas r
      where r.criado_em > now() - interval '1 hour') >= privado.max_cobrancas_hora() then
    raise exception 'compra_teto_global';
  end if;

  if (select count(*) from public.compra_reservas r where r.compra_id = p_compra)
     >= privado.max_cobrancas_por_compra() then
    raise exception 'compra_teto_compra';
  end if;

  if (select count(distinct p.id) from public.payments p
      join public.compra_reservas r on r.compra_id = p.id
      where p.id <> p_compra
        and privado.email_canonico(p.email) = v_canonico
        and r.criado_em > now() - interval '24 hours')
     >= privado.max_compras_por_email_dia() then
    raise exception 'compra_teto_email';
  end if;

  insert into public.compra_reservas (compra_id) values (p_compra);
end $$;

-- O aparelho só volta para a própria compra se ela ainda pode cobrar.
create function public.compra_cobrancas_restantes(p_compra uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select greatest(privado.max_cobrancas_por_compra()
    - (select count(*)::integer from public.compra_reservas r where r.compra_id = p_compra), 0)
$$;

-- ── 4. Permissões (conferidas contra os papéis reais depois de aplicar: seção 8, passo 1) ──
revoke all on function
  privado.max_compras_por_rede_hora(), privado.max_cobrancas_por_rede_hora(),
  privado.max_links_entrada_por_rede_hora(), privado.max_mensagens_por_rede_hora(),
  privado.max_cobrancas_por_compra(), privado.teto_da_porta(text)
  from public, anon, authenticated, porta_autor;
revoke all on function
  public.servico_porta_contar(text, text), public.servico_portas_limpar(),
  public.compra_cobrancas_restantes(uuid)
  from public, anon, authenticated, porta_autor;
grant execute on function
  public.servico_porta_contar(text, text), public.servico_portas_limpar(),
  public.compra_cobrancas_restantes(uuid)
  to service_role;
-- compra_pode_cobrar: create or replace mantém dono e grants da 20261203120000 (só service_role).
```

### 5.2 SQL de reversão (`supabase/reversao/20261207120000_portas_robo.down.sql`)

```sql
-- compra_pode_cobrar volta ao corpo da 20261203120000 (conta payment_attempts, sem reserva).
create or replace function public.compra_pode_cobrar(p_compra uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_email text;
  v_canonico text;
begin
  select email into v_email from public.payments where id = p_compra;
  if not found then
    raise exception 'compra_inexistente';
  end if;
  v_canonico := privado.email_canonico(v_email);
  perform pg_advisory_xact_lock(hashtext('compra:' || v_canonico));

  if (select count(*) from public.payment_attempts a
      where a.criado_em > now() - interval '1 hour') >= privado.max_cobrancas_hora() then
    raise exception 'compra_teto_global';
  end if;

  if (select count(distinct p.id) from public.payments p
      join public.payment_attempts a on a.compra_id = p.id
      where p.id <> p_compra
        and privado.email_canonico(p.email) = v_canonico
        and a.criado_em > now() - interval '24 hours')
     >= privado.max_compras_por_email_dia() then
    raise exception 'compra_teto_email';
  end if;
end $$;

drop function public.compra_cobrancas_restantes(uuid);
drop table public.compra_reservas;
drop function public.servico_portas_limpar();
drop function public.servico_porta_contar(text, text);
drop table public.portas_consultas;
drop function privado.teto_da_porta(text);
drop function privado.max_cobrancas_por_compra();
drop function privado.max_mensagens_por_rede_hora();
drop function privado.max_links_entrada_por_rede_hora();
drop function privado.max_cobrancas_por_rede_hora();
drop function privado.max_compras_por_rede_hora();
```

### 5.3 Por que assim

- **Uma tabela e uma função para as portas.** `compra_criar` e `servico_mensagem_criar` não mudam de assinatura; o servidor chama `servico_porta_contar` antes delas. São menos `drop`/`create` e menos grant para errar.
- **Reserva em vez de contagem do que voltou do Asaas.** A trava da linha da compra (`for update`), a do e-mail e a global (`compra:teto_global`, sempre nesta ordem, sem risco de deadlock) seguram pedidos em paralelo até a reserva entrar. O volume é pequeno (dezenas por dia), então serializar não pesa.
- **Falha do Asaas gasta a vaga.** Devolver pediria um passo a mais com seus próprios erros. Com 6 vagas por compra e uma compra nova sempre possível, perder uma vaga numa falha rara é aceitável.
- **Contar antes de agir, sem desfazer.** O servidor conta depois das validações locais (e-mail válido, token e cookie do `/m`). Assim, erro de digitação não gasta o limite.
- **Janela fixa de 1 hora e chave que muda às 21h de Brasília** (a data entra no HMAC, T44): perto da virada, alguém consegue até o dobro do teto. A ordem de grandeza não muda.
- **Sem `book_id`:** as tabelas novas não entram no pacote (P86) nem no backup. `compra_reservas` sai junto com a compra pela retenção (`on delete cascade`). A chave de rede é **pseudonimizada** (HMAC com segredo), retida por 2 h, sem ligação a livro, pessoa ou e-mail.

## 6. Código

### Novos

**`lib/seguranca/turnstile.ts`** (puro, `fetch` injetado). `conferirTurnstile({ token, acao, segredo, hosts, modo })` devolve `ok | recusado | indisponivel | mal_configurado`:

- POST em `challenges.cloudflare.com/turnstile/v0/siteverify` com `secret`, `response` e `idempotency_key`. O IP não vai.
- `AbortSignal.timeout(5000)`.
- `ok` só com `success`, `action` igual à pedida e `hostname` na lista `hosts`. A lista é o host de `urlDoApp()` mais `VERCEL_BRANCH_URL`/`VERCEL_URL` no Preview. No modo de teste, o hostname não é conferido.
- `recusado`: `success: false` com `invalid-input-response` ou `timeout-or-duplicate`, `action` errada, ou `hostname` errado.
- `mal_configurado`: `invalid-input-secret`, `missing-input-secret` ou `bad-request`. É erro nosso, não do robô.
- `indisponivel`: rede, 5xx ou JSON inválido.

**`lib/env-turnstile.ts`:**

- Com `TURNSTILE_SITE_KEY` e `TURNSTILE_SECRET_KEY`: modo `real`, em qualquer ambiente.
- Sem as chaves e com `TURNSTILE_MODO=teste` e `VERCEL_ENV !== "production"`: modo `teste`, com as chaves públicas de teste da Cloudflare (`1x00000000000000000000AA` e `1x0000000000000000000000000000000AA`).
- Qualquer outro caso sem chave: `fechado`. A ausência de configuração nunca vira porta aberta.

**`lib/seguranca/limite-rede.ts`.** `contarNaPorta(porta)` devolve `{ passa }`:

- Reaproveita `ipDaRequisicao` (`x-real-ip`, nunca o `x-forwarded-for` do cliente) e `segredoDaRede` (`lib/env-qr.ts`). Chama `chaveDeRede(ip, segredo, agora, "porta-rede")` e `servico_porta_contar` pela chave secreta.
- Com `avisar`, grava `porta_limite_rede` ou, para a porta `robo`, `porta_bloqueada_robo`.
- **Sem IP em produção:** não conta (senão todo mundo cairia no mesmo balde "sem-ip") e grava `erro_servidor`.
- **Erro do banco** (inclusive grant errado): deixa passar e grava `erro_servidor`. Os outros tetos seguem valendo, e o alerta da seção 6 (`alertas.ts`) avisa.

**`lib/seguranca/frases.ts`:** as frases da seção 4.

**`components/ui/turnstile.tsx`:** o widget da seção 4 (`quantos: 1 | 2`).

**`docs/seguranca/firewall.md`:** regras, roteiro de ataque e conferência (seção 7).

### Mudam

**`lib/qr/rede.ts`:** `chaveDeRede(ip, segredo, agora, dominio = "qr-rede")`. Os 3 chamadores de hoje (QR e `/o`) seguem com o padrão e as chaves deles não mudam.

**`lib/config.ts`:** os 5 números da seção 5.1 (`MAX_COMPRAS_POR_REDE_HORA`, `MAX_COBRANCAS_POR_REDE_HORA`, `MAX_LINKS_ENTRADA_POR_REDE_HORA`, `MAX_MENSAGENS_POR_REDE_HORA`, `MAX_COBRANCAS_POR_COMPRA`), com o comentário "espelhado no banco".

**`app/comprar/acoes.ts` (`iniciarCompra`), nesta ordem:**

1. Env e e-mail.
2. Turnstile:
   - `fechado` ou `mal_configurado`: "A compra abre em breve." e 1 alerta por dia ao admin.
   - `recusado`: `contarNaPorta("robo")` e a frase.
   - `indisponivel`: pergunta 2.
3. Reaproveitar a compra do cookie, só se `compra_cobrancas_restantes > 0` (sem isso, "comece outra" voltaria para a compra esgotada).
4. `contarNaPorta("compra")`.
5. `compra_criar`.

**`app/comprar/[compra]/acoes.ts`:**

- `podeCobrar` passa a chamar `contarNaPorta("cobranca")` e depois `compra_pode_cobrar`. É um ponto só para `gerarPix` e `pagarComCartao`.
- Nos dois, `podeCobrar` sobe para **antes** de cancelar o Pix ou o Checkout ativo. Se o teto recusa, a cobrança que existe continua valendo.
- Alerta do teto global: `referencia` e `chave` passam de hora para dia (`teto_global:{AAAA-MM-DD}`).

**`lib/pagamento/estado.ts`:** `FRASE_DO_ALERTA.teto_global` vira "O teto de cobranças por hora foi atingido hoje. Novas compras esperam a hora seguinte."

**`lib/erros-banco.ts`:** uma chave para `compra_teto_compra` (frase da seção 4) e uma para `porta_invalida` ("Não deu certo agora. Tente de novo.").

**`lib/pedir-link.ts` (`prepararPedidoDeLink`):** passa a ler também os 2 campos do Turnstile e devolve `{ email, tokenNosso, tokenAuth, resultado }`.

**`app/entrar/acoes.ts` (`pedirLink`):**

1. E-mail.
2. `conferirTurnstile(tokenNosso, "entrar")`; se recusado, `contarNaPorta("robo")` e a frase.
3. `contarNaPorta("entrar")`.
4. `enviarLinkDeEntrada(email, tokenAuth)`.

A resposta de sucesso continua igual para qualquer e-mail.

**`app/convite/acoes.ts`:** `receberLinkDoConvite(token, dados: FormData)`, com a mesma sequência de `pedirLink`. O chamador em `app/convite/[token]/` passa o formulário.

**`lib/entrar/link.ts`:**

- `enviarLinkDeEntrada(email, captchaToken)` passa `options.captchaToken`.
- `error.code === "captcha_failed"` entra na exceção do filtro e grava `porta_bloqueada_robo` dentro do `after()`, em vez do `console.error` genérico.
- Com o nosso token conferido antes, esse caso fica raro. Se acontecer, a pessoa não sabe: a resposta já saiu, e é o preço de não revelar quem tem conta.

**`app/m/[token]/acoes.ts`:** `contarNaPorta("mensagem")` depois das validações locais (linha 80) e antes de `servico_mensagem_criar` (linha 82).

**`lib/seguranca/cabecalhos.ts`:**

- `script-src` ganha `https://challenges.cloudflare.com`.
- `frame-src` troca `'none'` por `https://challenges.cloudflare.com` (mais `vercel.live` na prévia).
- Comentário do arquivo atualizado (S3 e S5).
- `connect-src` muda só se o ensaio no Preview mostrar violação.

**`lib/inngest/funcoes.ts` (varredura):** `servico_portas_limpar` ao lado de `servico_qr_limpar_consultas`.

**`lib/eventos-acoes.ts`:** duas ações com comentário de detalhes, papel `sistema` e livro `null`, nunca IP, chave de rede nem e-mail:

- `porta_bloqueada_robo` — `{ porta: "comprar" | "entrar" | "convite", tipo: "recusado" | "indisponivel" | "supabase" }`;
- `porta_limite_rede` — `{ porta }`.

**`lib/aderencia/erros.ts`:** `portasBarradasHoje(eventos)`, pura, conta por ação e porta.

**`lib/aderencia/dados.ts`:** consulta **própria** para as 2 ações de hoje, fora do limite de 2.000 de `carregarErros`. `/admin/erros` mostra "Robôs barrados hoje" e "Limites por rede hoje".

**`lib/evals/alertas.ts`:** condição nova `limite_rede_falhou` (`erro_servidor` com rota `limite-rede` hoje), 1 alerta por dia.

**`lib/supabase/tipos.ts`, `.env.example`:** as 3 funções novas e as 3 variáveis (`TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`, `TURNSTILE_MODO`).

O prompt pedia o evento `compra_bloqueada_robo`. Proponho `porta_bloqueada_robo`, porque o mesmo evento vale para `/entrar` e para o convite.

## 7. Firewall da Vercel (O5)

A ferramenta da Vercel nesta sessão **não tem acesso ao firewall** (404 "Seawall Config not found", com a orientação de reconectar a integração). Ver pergunta 5. O que o Hobby não permitir vai para a lista do T39 (Pro antes do 1º pagante).

| # | Regra | Condição | Ação |
| --- | --- | --- | --- |
| 1 | Rate limit das portas de entrada | método POST e caminho **igual** a `/comprar` ou `/entrar`, ou começando com `/convite/` (nunca `/comprar/{compra}`, onde a tela de espera consulta a cada 4 s) | 30 pedidos por 60 s por IP → 429 por 60 s |
| 2 | Métodos que o app não usa | método em PUT, PATCH, DELETE, TRACE ou CONNECT e caminho diferente de `/api/inngest` (o Inngest usa PUT para sincronizar) | negar |
| 3 | Aviso do Asaas | caminho `/api/asaas` e método diferente de POST | negar |

`firewall.md` traz:

- **Roteiro de ataque:**
  - O *Attack Challenge Mode* desafia todo navegador. A avó em `/m`, `/f` e `/a` vê a página de verificação, então ele fica ligado só por poucas horas.
  - Antes de ligar, regras de bypass para `/api/asaas` e `/api/inngest` (senão o aviso do Asaas falha e a fila pausa em 15 falhas), conferidas na documentação da Vercel na hora de escrever.
  - Depois: conferir `/admin/erros` e desligar.
- **Conferência:** cada regra conferida com `curl` (método negado → 403) e a regra 1 com 2 abas na tela do Pix sem 429.
- **O disjuntor como risco aceito:** o teto global segue sendo um DoS barato para quem paga por desafios resolvidos. O que reage é o alerta diário mais o Attack Challenge Mode. Um segundo ataque no mesmo dia não gera e-mail novo, mas aparece em `/admin/erros`.

## 8. Ordem do deploy (lição do portão 1)

1. **Migration.** Aplicar: ela só acrescenta, e `compra_pode_cobrar` mantém a assinatura. O código antigo continua funcionando (a reserva também vale para ele). Logo depois, em produção:
   - `has_function_privilege('service_role', …, 'execute')` verdadeiro para as 3 funções novas, e falso para `anon`, `authenticated` e `porta_autor`;
   - `has_table_privilege` falso para os 4 papéis nas 2 tabelas;
   - dono `postgres` das funções e tabelas novas.
2. **Chaves.** O Guilherme cria o widget (hosts: o domínio do app e o do Preview) e põe as 2 chaves em **Production e Preview** na Vercel. Sem elas, o merge fecha a compra (hoje já restrita aos e-mails de teste).
3. **Merge.** Depois do deploy, no celular: uma compra de teste e um link por e-mail.
4. **CAPTCHA no Supabase.** O Guilherme liga o CAPTCHA no Supabase Auth (Turnstile, a mesma chave secreta). Na hora:
   - link por e-mail no celular, que tem de funcionar;
   - `curl` sem token em `/auth/v1/otp`, que tem de ser recusado.

   Se o link falhar, desligar o CAPTCHA: a reversão é um interruptor. O único chamador de Auth que o CAPTCHA afeta é `signInWithOtp` (`lib/entrar/link.ts`, conferido por grep): Google e MFA não passam por ele.
5. **Firewall** (seção 7).

## 9. Perguntas para o Guilherme

1. **Números por rede e por hora.** Subi a pedido do revisor, pelo CGNAT das operadoras móveis:

   | Porta | Teto |
   | --- | --- |
   | Compra criada | 10 |
   | Cobrança | 20 |
   | Link de entrada | 20 |
   | Mensagem `/m` | 30 (ceia com a família toda numa só Wi-Fi) |

   Por compra, 6 cobranças. O teto global continua em 30 por hora (seção 10). Aprova? Com isso, o aceite vira "barrado na 11ª".
2. **Cloudflare fora do ar na hora da compra (`indisponivel`):** proponho deixar passar, com evento, mantendo o limite por rede, o teto por compra e o global. A alternativa é recusar e perder a venda enquanto a Cloudflare estiver fora. Token inválido ou repetido sempre recusa, e segredo errado fecha a compra com alerta.
3. **CAPTCHA nativo do Supabase para o link por e-mail:** fecha a porta direta (item 2.1). O preço:
   - 2 widgets invisíveis em `/entrar` e no convite;
   - chaves reais também no Preview;
   - link por e-mail fora do ar em dev local (entra-se pelo Google);
   - um passo seu no painel do Supabase.

   Aprova?
4. **Alerta de cartões recusados em série** (mais de 10 recusas numa hora → e-mail ao admin, 1 por dia): entra agora ou fica para depois? Proponho depois. O teste de cartão roubado acontece na página do Asaas, que tem antifraude próprio. O alerta não bloqueia nada.
5. **Firewall:** você reconecta o MCP da Vercel com permissão de firewall (eu aplico e confiro), ou aplica pelo painel seguindo o `firewall.md`?

**Respostas (02/12/2026):** 1 sim; 2 sim; 3 sim; 4 depois; 5 pelo painel (o `firewall.md` vira passo a passo de cliques, e a construção confere cada regra com `curl` depois).

## 10. Alternativas consideradas

- **Turnstile só na nossa ação, também no link:** pulável pela chamada direta ao Supabase (item 2.1).
- **Só o CAPTCHA do Supabase no link, 1 widget:** o Supabase confere dentro do `after()`, depois da resposta. Quem falha veria "o link chega em instantes" e nada chegaria. E a rede seria contada antes do desafio, então um robô gastaria o limite da família na mesma rede.
- **Vercel BotID** (invisível, sem domínio de terceiros na CSP): a análise profunda é paga e só existe no Pro. Ele não serve ao Supabase Auth, que aceita só Turnstile ou hCaptcha, e teríamos dois mecanismos.
- **Desafio também na página da compra** (Pix e cartão): o teto de 6 por compra, com reserva, resolve sem outro widget.
- **Subir o teto global para 60:** quem passa pelo Turnstile em massa paga centavos por mil desafios. Dobrar o teto só dobra um custo que já é baixo, e o teto é o que protege a conta do Asaas. Revisitar com venda real.
- **Segundo balde por /48 no IPv6:** um robô com um /48 tem 65 mil chaves de /64, mas cada compra ainda passa pelo Turnstile e pelos tetos global e por compra. Fica como risco aceito.
- **Contador por rede dentro de `compra_criar`** (passando a chave): muda a assinatura de funções em uso, sem ganho, porque elas já são só da chave secreta.
- **IP puro com TTL curto:** dado pessoal sem pseudônimo no banco (LGPD).

## 11. Revisão (uma rodada, 2 revisores em Sonnet, 02/12/2026)

`egm:egm-design` (segurança, 12 achados) e `egm:egm-codebase-details` (precisão, 12 achados). Todos tratados.

| Achado | O que mudou |
| --- | --- |
| Tetos "confere e depois age", sem reserva: pedidos em paralelo passam todos (design 1, alta) | `compra_reservas` + trava da compra e global; a reserva entra na mesma transação (5.1, 5.3) |
| Teto conferido depois de cancelar o Pix ativo (design 2, alta; confirmado em `[compra]/acoes.ts:117-122` e `:172-181`) | `podeCobrar` antes de qualquer cancelamento (6) |
| Rate limit em `/comprar*` derruba a tela de espera, que consulta a cada 4 s (design 3, alta) | Regra 1 só em `/comprar` exato, `/entrar` e `/convite/`, com 30/60 s e bloqueio de 60 s (7) |
| `/entrar`: contador antes do desafio, e falha do CAPTCHA invisível porque está no `after()` (design 4, alta; código 1, alta) | 2 widgets: nós conferimos um token antes de contar; o outro vai ao Supabase (2.1, 6, 10) |
| Eventos sem teto: um robô enche `events` e empurra as falhas reais para fora do painel (código 2, alta) | `avisar` só no 1º pedido acima do teto por rede, porta e hora; consulta própria no painel (5.1, 6) |
| Tetos baixos para CGNAT; contagem de pedido que falha em validação (design 5) | Tetos subiram (pergunta 1); contar só depois das validações locais (5.3, 6) |
| "Comece outra" voltava para a compra esgotada pelo cookie (design 6) | `compra_cobrancas_restantes` no reaproveitamento (5.1, 6) |
| CAPTCHA do Supabase vale para o projeto inteiro, e o Preview usa o mesmo projeto (design 7) | Chaves reais no Preview, dev local pelo Google, inventário de chamadores (2.5, 8) |
| Modo de teste como padrão fora de produção (design 8) | Só com `TURNSTILE_MODO=teste` e fora de produção; o resto sem chave fecha (6) |
| Grant errado vira fail-open silencioso; segredo errado tratado como robô (design 9) | Alerta `limite_rede_falhou`; `mal_configurado` fecha com alerta; `has_function_privilege` no deploy (6, 8) |
| Attack Challenge Mode desafia o Asaas, o Inngest e a avó (design 10) | Bypass e prazo curto no roteiro do `firewall.md` (7) |
| "Não guarda dado pessoal" forte demais; /48 contornável (design 11) | Frase trocada por "pseudonimizada, 2 h"; /48 como risco aceito (5.3, 10) |
| E-mail de terceiro recebendo cobrança do Asaas (design 12) | Conferido: `criarCliente` já usa `notificationDisabled: true` (`lib/pagamento/asaas.ts:163`), e o cliente do Checkout é desligado no 1º pagamento (T61). Sem mudança |
| Painel: filtro de `carregarErros`, `dados.ts`, página e teste (código 3) | Listados em 6 e 12 |
| `config-banco.test.ts` só aceita funções sem argumento (código 4) | 4 funções `privado.max_*` sem argumento (5.1) |
| Listas de `rls.test.ts` (código 5) | Nomeadas em 12 |
| Reaproveitar `ipDaRequisicao` e `segredoDaRede`; teste da chave por domínio; `/o` também conta por rede (código 6) | 1, 6 e 12 |
| `pedir-link.ts`, chamador do convite, prop opcional para a vitrine (código 7) | 4 e 6 |
| Posição exata no `/m` (código 8) | Linha 80, antes do RPC da 82 (6) |
| `referencia`, `FRASE_DO_ALERTA` e ponto único em `podeCobrar` (código 9) | 6 |
| Onde moram as frases (código 10) | `lib/seguranca/frases.ts` e `lib/erros-banco.ts` (4) |
| `frame-src` troca `'none'`, não acrescenta (código 11) | 6 e teste em 12 |
| `tipos.ts`, `.env.example`, `firewall.md` novo (código 12) | 6 |

## 12. Testes

**`lib/seguranca/turnstile.test.ts`:**

- aceita;
- `timeout-or-duplicate` vira recusado;
- `action` errada vira recusado;
- `hostname` errado (modo real) vira recusado;
- `invalid-input-secret` vira `mal_configurado`;
- 5xx e timeout viram `indisponivel`;
- o IP nunca vai no corpo.

**`lib/env-turnstile.test.ts`:**

- sem chave e sem `TURNSTILE_MODO` fica fechado em qualquer ambiente;
- `TURNSTILE_MODO=teste` em produção fica fechado;
- com chave, modo `real`.

**`lib/seguranca/limite-rede.test.ts`:**

- sem IP em produção, não conta e grava `erro_servidor`;
- erro do banco deixa passar e grava `erro_servidor`;
- `avisar` grava o evento uma vez.

**`lib/qr/qr.test.ts`:** a chave com `"porta-rede"` difere da chave do QR para o mesmo IP; as chaves do QR não mudam.

**`supabase/tests/portas-robo.test.ts` (PGlite):**

- 50 pedidos de compra da mesma rede: passam 10, recusa da 11ª em diante;
- `avisar` só no 11º;
- outra rede passa;
- a hora seguinte passa;
- porta inválida dá erro;
- a limpeza apaga só o que tem mais de 2 h;
- a 7ª reserva da mesma compra dá `compra_teto_compra`;
- `compra_cobrancas_restantes` chega a 0;
- teto global por reservas;
- `compra_pode_cobrar` em 2 conexões ao mesmo tempo não passa do teto, se o PGlite permitir. Senão, o teste confere que a reserva entra na mesma chamada que confere;
- a reversão aplica e volta.

**Listas que ganham linhas:**

- `supabase/tests/rls.test.ts`: `portas_consultas` e `compra_reservas` na lista "anon não tem acesso a nenhuma tabela" (`:275-291`); `servico_porta_contar`, `servico_portas_limpar` e `compra_cobrancas_restantes` na lista "só a chave secreta" (`:301-323`).
- `supabase/tests/config-banco.test.ts`: as 5 entradas novas no `it.each`.

**Outros:**

- `lib/seguranca/cabecalhos.test.ts`: a origem do Turnstile só em `script-src` e `frame-src`; `'none'` nunca junto de uma origem; nenhum curinga.
- `lib/pedir-link.test.ts`: lê os 2 tokens.
- `lib/aderencia/erros.test.ts`: `portasBarradasHoje`.
- `compra.test.ts` e `processar.test.ts` seguem passando.
- **e2e (styleguide, `TURNSTILE_MODO=teste`):**
  - `/comprar` com a chave de teste que passa chega à compra;
  - com a que recusa, mostra a frase;
  - o e2e de cabeçalhos segue verde.

## 13. Aceite

- **Produção** (sandbox do Asaas, e-mails de teste):
  - 11 compras seguidas do mesmo celular na mesma Wi-Fi: a 11ª mostra "Muitos pedidos daqui agora";
  - do 4G, passa na hora;
  - a 7ª troca entre Pix e cartão na mesma compra mostra o limite, e o Pix anterior continua valendo.
- **PGlite:** cobre o script de 50 seguidas.
- **No celular:** uma compra de verdade passa sem nenhuma caixa visível. Com o CAPTCHA do Supabase ligado, o link por e-mail chega, e um `curl` direto em `/auth/v1/otp` sem token é recusado.
- **Sem passo a mais:** `/a`, `/f` e `/m` abrem e gravam exatamente como antes.
- **Admin:** `/admin/erros` mostra as duas contagens do dia.
