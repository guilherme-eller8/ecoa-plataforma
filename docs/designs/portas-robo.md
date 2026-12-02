# Compra e portas públicas à prova de robô (S5)

Prompt S5 de `docs/prompts.md` (auditoria de 01/12/2026, controles J2, J3 e O5). Mexe em schema e em portas sem login: EGM com 2 revisores, uma rodada (seção 11). **Rascunho: aguarda a aprovação do Guilherme.**

## 1. Problema

- **J3, compra sem desafio:** `/comprar` cria compras sem prova de que é gente. O único freio contra abuso é o teto global de 30 cobranças por hora (`MAX_COBRANCAS_HORA`), que vale para todas as compras juntas. Um script que cria 30 cobranças trava a venda de todo mundo por uma hora. Hoje a porta está fechada (Asaas em sandbox, só e-mails de teste); ela abre no dia do CNPJ.
- **J3, uma compra cobra sem fim:** depois de criada, uma compra pode alternar Pix e cartão indefinidamente (`gerarPix` e `pagarComCartao`). Cada troca cria uma cobrança no Asaas. Só o teto global segura.
- **J2, nenhuma porta pública conta por rede:** `/entrar` (link por e-mail), `/comprar`, `/m`, `/f` e `/a` têm tetos por livro, por link ou por e-mail, mas nenhum por rede. Só o player do QR conta por rede (T44).
- **O5, firewall:** o projeto não tem nenhuma regra própria no firewall da Vercel.

## 2. O que muda em relação ao texto do prompt (achados da exploração)

1. **O link por e-mail é conferido pelo próprio Supabase, não por nós.** `signInWithOtp` usa a chave publicável. Um robô chama `/auth/v1/otp` direto no Supabase e pula qualquer Turnstile que esteja só na nossa ação. O único jeito de fechar essa porta é ligar o **CAPTCHA nativo do Supabase Auth** (que aceita Turnstile). Nesse caso, quem confere o token é o Supabase, porque o token só pode ser usado uma vez. Consequência: o convite pelo nome (`receberLinkDoConvite`, P81), que também pede link por e-mail, ganha o mesmo widget invisível.
2. **`/f` e `/a` não ganham limite por rede no app.** As funções delas (`familia_*`, `autor_*`) são chamadas com a chave publicável e também respondem direto no Supabase. Um contador alimentado pelo nosso servidor seria teatro: o robô fala com o banco e pula o servidor. Essas portas continuam protegidas pelo que já existe (token de 128 bits, tetos por link e por livro, T38 para a IA). O limite por rede vale só onde o servidor é o único caminho: compra, cobrança, link de entrada e `/m` (T48: só chave secreta).
3. **`/api/asaas` não ganha rate limit.** Todos os avisos vêm dos mesmos IPs do Asaas. Um limite por IP devolveria 429 ao próprio Asaas, e a fila de avisos pausa em 15 falhas (T60). Ali, só o bloqueio de método (aceita apenas POST). O token `asaas-access-token` já autentica o aviso.
4. **Teto por compra.** Para que um Turnstile resolvido não renda cobranças sem fim, cada compra tem no máximo 6 cobranças (Pix ou Checkout). Com isso, o desafio uma vez só, na criação, basta: a página da compra não precisa de outro widget.

## 3. Escopo

**Entra:**

1. Turnstile em modo "managed" com aparência `interaction-only` (só aparece se a Cloudflare desconfiar) em `/comprar` (nós conferimos), `/entrar` e no botão *Receber link por e-mail* do convite (o Supabase confere).
2. Limite por rede no banco, sem IP: compra criada, cobrança, link de entrada e mensagem `/m`.
3. Teto de 6 cobranças por compra (`compra_pode_cobrar`).
4. Teto global de 30 cobranças por hora como disjuntor: o alerta passa de 1 por hora para 1 por dia, e a frase continua "tente de novo em alguns minutos".
5. CSP com a origem do Turnstile.
6. Firewall da Vercel: 3 regras e um roteiro de ataque em `docs/seguranca/firewall.md`.
7. Eventos `porta_bloqueada_robo` e `porta_limite_rede`, com a contagem do dia em `/admin/erros`.

**Não entra:**

- Desafio em `/a`, `/f`, `/m` e `/ouvir` (régua do avô de 80 anos).
- Limite por rede em `/f` e `/a` (item 2.2).
- Vercel BotID (seção 10).
- Alerta de cartões recusados em série (teste de cartão roubado): o teste acontece na página do Asaas, que tem antifraude próprio. Pergunta 4 da seção 9.

## 4. Telas

Nenhuma tela nova. Mudam três formulários:

| Tela | O que muda |
| --- | --- |
| `/comprar` | Widget invisível dentro do formulário, antes do *Continuar*. |
| `/entrar` (link por e-mail) | Widget invisível no formulário do e-mail. *Entrar com Google* não muda. |
| `/convite/[token]` | Widget invisível junto de *Receber link por e-mail*. |

Comportamento comum (`components/ui/turnstile.tsx`):

- O script (`challenges.cloudflare.com/turnstile/v0/api.js?render=explicit`) só carrega nessas 3 telas.
- O token vai num campo escondido `cf-turnstile-response`.
- O botão **não** fica desabilitado esperando o token: quem digita o e-mail leva mais tempo do que o widget leva para responder.
- Se o envio sair sem token, a frase é "Espere um instante e toque de novo." Depois de qualquer resposta do servidor, o widget é reiniciado, porque cada token vale uma vez só.
- Se a Cloudflare pedir interação, a caixa aparece acima do botão, com o texto da própria Cloudflare em português (`language: "pt-BR"`).

Frases novas, curtas e sem dizer o porquê:

- Desafio recusado: "Não deu certo agora. Tente de novo."
- Limite por rede: "Muitos pedidos daqui agora. Tente de novo em alguns minutos."
- Teto por compra: "Esta compra chegou ao limite de tentativas. Comece outra."

## 5. Banco

### 5.1 SQL de subida (`supabase/migrations/20261207120000_portas_robo.sql`)

```sql
-- S5 (auditoria de 01/12/2026, J2 e J3): limite por rede nas portas públicas que só o servidor
-- alcança, e teto de cobranças por compra. A chave de rede é calculada no servidor (HMAC do IP
-- com QR_REDE_SEGREDO e a data, T44); o IP nunca chega ao banco.

-- ── 1. Números (espelham lib/config.ts; supabase/tests/config-banco.test.ts confere) ──
create function privado.max_por_rede_hora(p_porta text) returns integer
language sql immutable set search_path = '' as $$
  select case p_porta
    when 'compra' then 5      -- MAX_COMPRAS_POR_REDE_HORA
    when 'cobranca' then 10   -- MAX_COBRANCAS_POR_REDE_HORA
    when 'entrar' then 10     -- MAX_LINKS_ENTRADA_POR_REDE_HORA
    when 'mensagem' then 30   -- MAX_MENSAGENS_POR_REDE_HORA
  end
$$;
create function privado.max_cobrancas_por_compra() returns integer
language sql immutable set search_path = '' as $$ select 6 $$;  -- MAX_COBRANCAS_POR_COMPRA

-- ── 2. Contador por porta, rede e hora (janela fixa) ──────────────────────
create table public.portas_consultas (
  porta text not null check (porta in ('compra', 'cobranca', 'entrar', 'mensagem')),
  chave text not null check (chave ~ '^[0-9a-f]{64}$'),
  janela timestamptz not null,
  n integer not null default 1 check (n >= 1),
  primary key (porta, chave, janela)
);
create index portas_consultas_janela on public.portas_consultas (janela);
alter table public.portas_consultas enable row level security;
-- Sem política e sem grant: só as funções abaixo (security definer) leem e escrevem.
revoke all on public.portas_consultas from public, anon, authenticated, porta_autor, service_role;

-- Conta 1 pedido e diz se ele passa. Acima do teto a linha para em teto + 1 (não cresce sem fim).
create function public.servico_porta_contar(p_porta text, p_chave text)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare
  v_teto integer := privado.max_por_rede_hora(p_porta);
  v_n integer;
begin
  if v_teto is null then
    raise exception 'porta_invalida';
  end if;
  insert into public.portas_consultas as c (porta, chave, janela)
  values (p_porta, p_chave, date_trunc('hour', now()))
  on conflict (porta, chave, janela) do update set n = least(c.n + 1, v_teto + 1)
  returning c.n into v_n;
  return v_n <= v_teto;
end $$;

-- Limpeza na varredura (mesmo critério de qr_consultas).
create function public.servico_portas_limpar() returns integer
language sql volatile security definer set search_path = '' as $$
  with apagadas as (
    delete from public.portas_consultas where janela < now() - interval '2 hours' returning 1
  )
  select count(*)::integer from apagadas
$$;

-- ── 3. Teto de cobranças por compra (o resto da função igual à 20261203120000) ──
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

  if (select count(*) from public.payment_attempts a where a.compra_id = p_compra)
     >= privado.max_cobrancas_por_compra() then
    raise exception 'compra_teto_compra';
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

-- ── 4. Permissões (conferir contra os papéis reais antes de aplicar: lição do portão 1) ──
revoke all on function
  privado.max_por_rede_hora(text), privado.max_cobrancas_por_compra()
  from public, anon, authenticated, porta_autor;
revoke all on function
  public.servico_porta_contar(text, text), public.servico_portas_limpar()
  from public, anon, authenticated, porta_autor;
grant execute on function
  public.servico_porta_contar(text, text), public.servico_portas_limpar()
  to service_role;
-- compra_pode_cobrar: create or replace mantém dono e grants da 20261203120000 (só service_role).
```

### 5.2 SQL de reversão (`supabase/reversao/20261207120000_portas_robo.down.sql`)

```sql
-- compra_pode_cobrar volta ao corpo da 20261203120000 (sem o teto por compra).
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

drop function public.servico_portas_limpar();
drop function public.servico_porta_contar(text, text);
drop table public.portas_consultas;
drop function privado.max_cobrancas_por_compra();
drop function privado.max_por_rede_hora(text);
```

### 5.3 Por que assim

- **Uma tabela e uma função para as 4 portas.** As funções que já existem (`compra_criar`, `servico_mensagem_criar`) não mudam de assinatura. O servidor chama `servico_porta_contar` antes delas. Menos `drop`/`create`, menos grant para errar.
- **Contar antes de agir, sem desfazer.** Um pedido que bate no limite conta. Um pedido que passa e depois falha (e-mail inválido, Asaas fora) também conta. Isso é aceitável porque os tetos ficam bem acima do uso de gente.
- **Janela fixa de 1 hora**, como em `qr_consultas`. Na virada da hora, alguém pode fazer até 2 vezes o teto em poucos minutos, o que não muda a ordem de grandeza.
- **A chave de rede muda à meia-noite UTC** (21h em Brasília), porque inclui a data (T44). Nesse horário o contador recomeça. Também é aceitável.
- **Sem `book_id`**: a tabela não entra na exclusão (P87), no pacote (P86) nem no backup. Ela não guarda dado pessoal: o HMAC com a data não volta ao IP.
- **Turnstile antes do contador.** O robô que falha no desafio não gasta o limite da rede, o que protege a família que divide a mesma rede (CGNAT da operadora).

## 6. Código

**Novos:**

- `lib/seguranca/turnstile.ts` (puro, `fetch` injetado). `conferirTurnstile({ token, acao, segredo, hosts })` devolve `ok | recusado | indisponivel`.
  - POST em `challenges.cloudflare.com/turnstile/v0/siteverify` com `secret`, `response` e `idempotency_key`, sem o IP.
  - `AbortSignal.timeout(5000)`.
  - `ok` só com `success`, `action` igual à pedida e `hostname` na lista de hosts. No modo de teste, `hostname` não é conferido.
  - `success: false` (inclusive `timeout-or-duplicate`) é `recusado`. Falha de rede, 5xx ou JSON inválido é `indisponivel`.
- `lib/env-turnstile.ts`:
  - Produção (`VERCEL_ENV=production`) com `TURNSTILE_SITE_KEY` e `TURNSTILE_SECRET_KEY`: modo `real`.
  - Produção sem as chaves: `fechado`.
  - Fora de produção, sem as chaves: modo `teste`, com as chaves públicas de teste da Cloudflare (`1x00000000000000000000AA` e `1x0000000000000000000000000000000AA`). Elas sempre passam e nunca chegam à produção.
  - O e2e usa a chave de teste que sempre recusa (`2x…`) para conferir a frase.
- `lib/seguranca/limite-rede.ts`. `contarNaPorta(porta)` lê `headers()`, calcula `chaveDeRede` e chama `servico_porta_contar` pela chave secreta.
  - Sem IP em produção: não conta (senão todo mundo cairia no mesmo balde "sem-ip") e grava `erro_servidor` com a rota.
  - Falha do banco: deixa passar e grava `erro_servidor`. Os outros tetos continuam valendo.
- `components/ui/turnstile.tsx`: o widget da seção 4. A site key chega por prop do componente de servidor, sem `NEXT_PUBLIC_`.

**Mudam:**

- `lib/qr/rede.ts`: `chaveDeRede(ip, segredo, agora, dominio = "qr-rede")`. As portas usam `dominio = "porta-rede"`, para que a mesma rede não tenha a mesma chave no QR e na compra.
- `app/comprar/acoes.ts` (`iniciarCompra`): a ordem passa a ser:
  1. env e e-mail;
  2. Turnstile (`fechado` → "A compra abre em breve." mais 1 alerta por dia ao admin; `recusado` → evento e frase; `indisponivel` → pergunta 2);
  3. reaproveitar a compra do cookie;
  4. `contarNaPorta("compra")`;
  5. `compra_criar`.
- `app/comprar/[compra]/acoes.ts` (`podeCobrar`): `contarNaPorta("cobranca")` antes de `compra_pode_cobrar`. O alerta do `compra_teto_global` passa da chave `teto_global:{hora}` para `teto_global:{dia}` (1 por dia). `compra_teto_compra` ganha frase em `lib/erros-banco.ts`, assim como `porta_invalida`.
- `lib/entrar/link.ts`: `enviarLinkDeEntrada(email, captchaToken)` passa `options.captchaToken`. `error.code === "captcha_failed"` grava `porta_bloqueada_robo`. O token vai mesmo com o CAPTCHA desligado no Supabase, que o ignora. Isso permite ligar o CAPTCHA depois do deploy (seção 8).
- `app/entrar/acoes.ts` (`pedirLink`): `contarNaPorta("entrar")` antes de enviar. Acima do limite, a frase do limite (não revela se o e-mail tem livro).
- `app/convite/acoes.ts` (`receberLinkDoConvite`): recebe o token do widget e o repassa; `contarNaPorta("entrar")`.
- `app/m/[token]/acoes.ts`: `contarNaPorta("mensagem")` antes de `servico_mensagem_criar` (só na criação do rascunho).
- `lib/seguranca/cabecalhos.ts`: `https://challenges.cloudflare.com` em `script-src` e `frame-src`, nos dois casos (com e sem prévia). `connect-src` só se o ensaio no deploy de prévia mostrar violação.
- `lib/inngest/funcoes.ts` (varredura): chama `servico_portas_limpar` ao lado de `servico_qr_limpar_consultas`.
- `lib/config.ts`: os 5 números novos da seção 5.1.
- `lib/eventos-acoes.ts`: as 2 ações abaixo, com papel `sistema` e livro `null`.
  - `porta_bloqueada_robo`, com detalhes `{ porta: "comprar" | "entrar" | "convite", tipo: "recusado" | "indisponivel" }`.
  - `porta_limite_rede`, com detalhes `{ porta }`.
  - Nunca IP, chave de rede nem e-mail.
- `lib/aderencia/erros.ts` e `/admin/erros`: uma linha "Robôs barrados hoje" e outra "Limites por rede hoje", com a contagem por porta.

**Nome do evento:** o prompt dizia `compra_bloqueada_robo`. Proponho `porta_bloqueada_robo` porque o mesmo evento vale para `/entrar` e para o convite.

## 7. Firewall da Vercel (O5)

A ferramenta da Vercel nesta sessão **não tem acesso ao firewall** (404 "Seawall Config not found", com a orientação de reconectar a integração). Na construção, ou o Guilherme reconecta o MCP da Vercel com permissão de firewall, ou aplica as regras pelo painel seguindo `docs/seguranca/firewall.md` (pergunta 5).

Regras propostas, em ordem de valor. Se o Hobby permitir só algumas, o restante vai para a lista do T39 (Pro antes do 1º pagante):

| # | Regra | Condição | Ação |
| --- | --- | --- | --- |
| 1 | Rate limit das portas de entrada | método POST e caminho começa com `/comprar`, `/entrar` ou `/convite` | 20 pedidos por 60 s por IP → 429 por 10 min |
| 2 | Métodos que o app não usa | método em PUT, PATCH, DELETE, TRACE ou CONNECT e caminho diferente de `/api/inngest` (o Inngest usa PUT para sincronizar) | negar |
| 3 | Aviso do Asaas | caminho `/api/asaas` e método diferente de POST | negar |

`firewall.md` também traz o roteiro de ataque: ligar o *Attack Challenge Mode* (existe em todos os planos), conferir `/admin/erros`, desligar depois. E traz como conferir cada regra com `curl`, sem gerar 429 em quem usa.

## 8. Ordem do deploy (lição do portão 1)

1. Conferir os grants do SQL contra os papéis reais (`anon`, `authenticated`, `porta_autor`, `service_role`) num branch do Supabase ou com `has_function_privilege` em produção, depois de aplicar. Aplicar a migration: ela só acrescenta, e `compra_pode_cobrar` mantém a assinatura. O código antigo continua funcionando.
2. O Guilherme cria o widget e põe as duas chaves nas variáveis de **Production** da Vercel. Sem elas, o merge fecha a compra (hoje já está restrita aos e-mails de teste).
3. Merge. Depois do deploy: compra de teste no celular e link por e-mail no celular.
4. O Guilherme liga o CAPTCHA no Supabase Auth (Turnstile, a mesma chave secreta). Na hora, o link por e-mail é testado de novo. Se falhar, basta desligar o CAPTCHA: a reversão é um interruptor.
5. Regras do firewall (seção 7).

## 9. Perguntas para o Guilherme

1. **Números por rede e por hora:**

   | Porta | Teto |
   | --- | --- |
   | Compra criada | 5 |
   | Cobrança | 10 |
   | Link de entrada | 10 |
   | Mensagem `/m` | 30 (ceia com a família toda numa só Wi-Fi) |

   Por compra, 6 cobranças. O teto global continua em 30 por hora (a seção 10 explica por que não subir). Aprova?
2. **Cloudflare fora do ar na hora da compra (`indisponivel`):** proponho deixar passar, com evento, mantendo o limite por rede, o teto por compra e o teto global. A alternativa é recusar e perder a venda enquanto a Cloudflare estiver fora. Recusa sempre vale para token inválido ou repetido.
3. **CAPTCHA nativo do Supabase para o link por e-mail:** fecha a porta direta (item 2.1), mas põe o widget invisível também no convite e exige um passo seu no painel do Supabase. Aprova?
4. **Alerta de cartões recusados em série** (mais de 10 recusas numa hora → e-mail ao admin, 1 por dia): entra agora ou fica para depois? Proponho depois. O antifraude é do Asaas, e o alerta não bloqueia nada.
5. **Firewall:** você reconecta o MCP da Vercel com permissão de firewall (eu aplico e confiro), ou aplica pelo painel seguindo o `firewall.md`?

## 10. Alternativas consideradas

- **Turnstile só na nossa ação, também no link por e-mail:** pulável pela chamada direta ao Supabase (item 2.1).
- **Vercel BotID** (invisível, sem domínio de terceiros na CSP): o modo básico é gratuito, mas a análise profunda é paga e só existe no Pro. Ele não serve ao Supabase Auth, que aceita só Turnstile ou hCaptcha. Teríamos dois mecanismos.
- **Desafio também na página da compra** (Pix e cartão): o teto de 6 por compra resolve sem outro widget.
- **Subir o teto global para 60:** quem passa pelo Turnstile em massa paga centavos por mil desafios. Dobrar o teto só dobra um custo que já é baixo, e o teto é o que protege a conta do Asaas. O que destrava a venda num ataque é o alerta diário mais o *Attack Challenge Mode*. Revisitar com venda real.
- **Contador por rede dentro de `compra_criar` e de `compra_pode_cobrar`** (passando a chave): mais seguro contra esquecimento, mas muda a assinatura de 3 funções em uso. O servidor já é o único caminho dessas funções (só `service_role`).
- **IP puro com TTL curto:** dado pessoal no banco (LGPD). O HMAC com a data basta.

## 11. Revisão

(preenchida depois da rodada dos 2 revisores)

## 12. Testes

- `lib/seguranca/turnstile.test.ts`: aceita; recusa; `timeout-or-duplicate` vira recusado; `action` errada; `hostname` errado (modo real); 5xx e timeout viram `indisponivel`; o IP nunca vai no corpo.
- `lib/env-turnstile.test.ts`: produção sem chave fica fechada; fora de produção usa as chaves de teste; produção nunca usa as de teste.
- `supabase/tests/portas-robo.test.ts` (PGlite):
  - o 6º pedido de compra da mesma rede recusa;
  - outra rede passa;
  - a hora seguinte passa;
  - `n` para em teto + 1;
  - porta inválida dá erro;
  - a limpeza apaga só o que tem mais de 2 h;
  - a 7ª cobrança da mesma compra dá `compra_teto_compra`;
  - `anon`, `authenticated` e `porta_autor` não executam nem leem (com a ressalva do PGlite: os grants são conferidos também em produção, seção 8).
- `rls.test.ts` e `config-banco.test.ts`: tabela nova com RLS; os 5 números espelhados.
- `lib/seguranca/cabecalhos.test.ts`: a origem do Turnstile só em `script-src` e `frame-src`, e nenhum curinga.
- Testes de compra que já existem (`compra.test.ts`, `processar.test.ts`) continuam passando.
- e2e (styleguide): `/comprar` com a chave de teste que passa chega à compra; com a que recusa, mostra a frase. O e2e de cabeçalhos continua verde.

## 13. Aceite

- Em produção (sandbox do Asaas, e-mails de teste): 6 compras seguidas do mesmo celular na mesma Wi-Fi. A 6ª mostra "Muitos pedidos daqui agora". Do 4G, a compra passa na hora.
- O teste do PGlite cobre o caso do script: 50 seguidas, recusa a partir da 6ª.
- No celular, uma compra de verdade passa sem nenhuma caixa visível.
- O link por e-mail funciona com o CAPTCHA do Supabase ligado. Um `curl` direto em `/auth/v1/otp`, sem token, é recusado.
- `/a`, `/f` e `/m` abrem e gravam exatamente como antes, sem passo a mais.
- `/admin/erros` mostra as duas contagens do dia.
