# Firewall da Vercel (S5, O5, T69)

Regras próprias do projeto no firewall da Vercel, aplicadas **pelo painel** (resposta 5 do design `docs/designs/portas-robo.md`). O app já se defende sozinho (Turnstile, limite por rede no banco, tetos de cobrança); o firewall corta o volume bruto antes de chegar às funções.

Se o plano Hobby não oferecer alguma regra (o rate limit, por exemplo), anote aqui e ela entra na lista do T39 (Pro antes do 1º pagante).

## 0. Antes: as chaves do Turnstile e o CAPTCHA do Supabase (seção 8 do design)

Ordem: migration (já aplicada em 02/12) → chaves → merge → CAPTCHA do Supabase → firewall.

1. **Widget.** dash.cloudflare.com → **Turnstile** → **Add widget**. Nome `ecoa`. Hostnames: `app.ecoa-memorias.com.br` e `vercel.app` (cobre os endereços do Preview). Modo **Managed**. **Create**. Copie a *Site Key* e a *Secret Key*.
2. **Vercel.** Projeto → **Settings** → **Environment Variables**: `TURNSTILE_SITE_KEY` e `TURNSTILE_SECRET_KEY`, marcadas em **Production** e **Preview** (nunca com `NEXT_PUBLIC_`). Sem elas, a compra e o link por e-mail ficam fechados (entrar com o Google continua).
3. **Merge** e, no celular: uma compra de teste e um link por e-mail pelo `/entrar`.
4. **Supabase.** Projeto → **Authentication** → **Attack Protection** (ou *Bot and Abuse Protection*) → **Enable CAPTCHA protection** → provedor **Turnstile** → a mesma *Secret Key* → **Save**. Na hora:
   - link por e-mail no celular, que tem de chegar;
   - sem token, o Supabase tem de recusar (troque `REF` e `CHAVE_PUBLICAVEL`):

     ```bash
     curl -s -X POST "https://REF.supabase.co/auth/v1/otp" -H "apikey: CHAVE_PUBLICAVEL" -H "Content-Type: application/json" -d '{"email":"teste@exemplo.com","create_user":false}'
     ```

     Esperado: erro com `captcha` na mensagem.
   - Se o link falhar no celular, **desligue o CAPTCHA** (é um interruptor) e avise o Claude. O único chamador afetado é `signInWithOtp` em `lib/entrar/link.ts`; Google e o código do admin não passam por ele.

## 1. Criar as 3 regras

**Aplicadas em 03/12/2026** pela API da Vercel (`PATCH /v1/security/firewall/config`, versão 6), com um token de 1 dia. Na mesma hora saiu a regra antiga `limite compra` (de 30/11: 10 POSTs por 60 s em tudo que começa com `/comprar`), que derrubaria a tela do Pix. O `curl` de um ambiente na nuvem recebe o desafio da Vercel (`x-vercel-mitigated: challenge`) em qualquer pedido: confira a seção 2 de um computador comum.


No painel: projeto **ecoa-plataforma** → **Firewall** → **Configure** → **+ New Rule**. Para cada regra: nome, condições em **If**, ação em **Then**, **Save Rule**. No fim, **Review Changes** → **Publish** (nada vale antes de publicar).

### Regra 1. Rate limit das portas de entrada

- **Nome:** `portas-entrada-rate-limit`
- **If** (tudo no mesmo grupo, ligado por **and**):
  - `Request Method` · `Equals` · `POST`
  - `Request Path` · `Equals` · `/comprar`
- **or** (novo grupo):
  - `Request Method` · `Equals` · `POST`
  - `Request Path` · `Equals` · `/entrar`
- **or** (novo grupo):
  - `Request Method` · `Equals` · `POST`
  - `Request Path` · `Starts with` · `/convite/`
- **Then:** `Rate Limit` · `Fixed Window` · **60 s** · **30 requests** · chave **IP** · ao exceder: `Rate Limit` (429) por **1 minute**.

Nunca use `Starts with /comprar`: a tela do Pix (`/comprar/{compra}`) consulta o estado a cada 4 s, e o rate limit derrubaria quem está pagando.

### Regra 2. Métodos que o app não usa

- **Nome:** `metodos-nao-usados`
- **If** (um grupo):
  - `Request Method` · `Is any of` · `PUT`, `PATCH`, `DELETE`, `TRACE`, `CONNECT`
  - `Request Path` · `Does not equal` · `/api/inngest` (o Inngest sincroniza com PUT)
- **Then:** `Deny`

### Regra 3. Aviso do Asaas só por POST

- **Nome:** `asaas-so-post`
- **If** (um grupo):
  - `Request Path` · `Equals` · `/api/asaas`
  - `Request Method` · `Does not equal` · `POST`
- **Then:** `Deny`

`/api/asaas` não ganha rate limit: os avisos vêm todos dos mesmos IPs do Asaas, e um 429 pausa a fila dele em 15 falhas (T60).

## 2. Conferir depois de publicar

Troque `APP` pelo domínio do app. Cada linha mostra só o código HTTP.

```bash
curl -s -o /dev/null -w "%{http_code}\n" -X DELETE https://APP/entrar
```

Esperado: `403` (regra 2).

```bash
curl -s -o /dev/null -w "%{http_code}\n" -X GET https://APP/api/asaas
```

Esperado: `403` (regra 3).

```bash
curl -s -o /dev/null -w "%{http_code}\n" -X PUT https://APP/api/inngest
```

Esperado: **não** `403` (o Inngest continua sincronizando).

```bash
for i in $(seq 1 35); do curl -s -o /dev/null -w "%{http_code} " -X POST https://APP/entrar; done; echo
```

Esperado: os primeiros respondem o código do Next, e a partir do 31º, `429` (regra 1). Espere 1 minuto antes de usar o `/entrar` da mesma rede.

No celular: abra a tela do Pix de uma compra de teste em 2 abas e deixe 2 minutos. Nenhuma das duas pode mostrar erro (a regra 1 não pega `/comprar/{compra}`).

## 3. Roteiro de ataque

Sinal: `/admin/erros` com muitos **Robôs barrados hoje** ou **Limites por rede hoje**, o e-mail do teto global de cobranças, ou o gráfico de requisições do Firewall subindo do nada.

1. **Olhe antes de agir.** Firewall → **Traffic**: qual caminho, quais IPs, qual país. Se for um IP ou uma faixa só, **IP Blocking** resolve sem incomodar ninguém.
2. **Attack Challenge Mode só por poucas horas.** Ele desafia todo navegador: a avó em `/m`, `/f` e `/a` vê a página de verificação. Antes de ligar:
   - crie uma regra `Bypass` para `Request Path` · `Starts with` · `/api/asaas` e outra para `/api/inngest` (senão o aviso do Asaas falha, a fila dele pausa em 15 falhas, e o Inngest para de chamar o app);
   - confira na documentação da Vercel, **na hora**, se a regra `Bypass` vale durante o Attack Challenge Mode (o comportamento muda; a página é "Attack Challenge Mode" em vercel.com/docs). Se não valer, não ligue: aperte a regra 1 (por exemplo, 10 por 60 s) e bloqueie os IPs.
3. **Ligar:** Firewall → **Attack Challenge Mode** → duração de 1 hora. Pela linha de comando: `vercel firewall attack-mode enable --yes` (1 hora por padrão).
4. **Durante:** uma compra de teste e um aviso do Asaas no sandbox (Asaas → Integrações → Webhooks → reenviar um evento) para confirmar que passam.
5. **Depois:** `/admin/erros` de novo, e desligar (`vercel firewall attack-mode disable --yes`, ou o interruptor no painel). Remova as regras de bypass se elas não forem mais necessárias.

## 4. Risco aceito: o disjuntor

O teto global de 30 cobranças por hora (`MAX_COBRANCAS_HORA`) protege a conta do Asaas, mas é um DoS barato para quem paga por desafios resolvidos: 30 cobranças travam a venda de todos por uma hora. O que reage é o alerta diário (`teto_global`) mais o Attack Challenge Mode. Um segundo ataque no mesmo dia não gera e-mail novo, mas aparece em `/admin/erros`. Revisitar o teto com venda real (seção 10 do design).
