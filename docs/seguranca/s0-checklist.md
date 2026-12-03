# S0: portas de configuração (sem código)

Auditoria de 01/12/2026, prompt S0 de `docs/prompts.md`. Cada linha diz onde clicar, o valor exato e por que importa. Os ids entre colchetes são os controles da auditoria. **Prazo: até 20/12.** Nenhum valor secreto entra aqui: o repositório é público.

Ordem: de cima para baixo. As 4 primeiras seções fecham os 2 críticos que não dependem de código (backup do banco e contas-mestras).

## Já feito pelo Claude (01/12)

- [x] `.github/dependabot.yml`: PRs semanais de atualização, agrupando minor e patch; `next`, `sharp`, `react` e `client-zip` ficam fixos e só sobem por prompt [N3].
- [x] Conferido: Preview da Vercel atrás de login, inclusive o `*.vercel.app` de produção (`ssoProtection: all_except_custom_domains`) [O6].
- [x] Conferido: organização do Supabase no plano Free, 0 fator de MFA em produção, 1 admin.

## 1. Conta Google do fundador (recupera todas as outras) [Q1]

- [ ] **myaccount.google.com → Segurança → Chaves de acesso**: criar uma no celular e outra no computador.
- [ ] **Verificação em duas etapas**: ligada, com app autenticador; **códigos alternativos** impressos e guardados longe do computador. *Por quê:* quem toma este e-mail redefine a senha de GitHub, Vercel, Supabase e registro.br.
- [ ] Remover SMS como 2ª etapa, se estiver ligado (troca de chip).

## 2. Verificação em duas etapas nas contas-mestras [Q1]

App autenticador (ou chave de acesso), nunca SMS. Marque cada uma:

- [ ] GitHub (Settings → Password and authentication)
- [ ] Vercel (Account Settings → Authentication)
- [ ] Supabase (Account → Security)
- [ ] Cloudflare (nova conta do backup, S1)
- [ ] Resend
- [ ] Inngest
- [ ] Anthropic Console
- [ ] ElevenLabs
- [ ] Asaas
- [ ] registro.br

*Conferir:* GitHub em `github.com/settings/security`; nas outras, a tela de segurança mostra "2FA ativo".

## 3. Supabase

- [ ] **Organização → Billing → plano Pro** (US$ 25/mês). Liga o backup diário com 7 dias de retenção e acaba a pausa por inatividade. *Por quê:* hoje não há backup do banco, e um projeto Free pode ser pausado com QR impresso apontando para ele [L3, L6].
- [ ] Depois do Pro, em **Database → Backups**, conferir que aparece o primeiro backup diário. Anote aqui a data: ______
- [ ] **Authentication → URL Configuration**:
  - Site URL: `https://app.ecoa-memorias.com.br`
  - Redirect URLs: só `https://app.ecoa-memorias.com.br/**` e `http://localhost:3000/**`. Nada de `https://*.vercel.app/**` nem de curinga largo [D6].
- [ ] **Authentication → Providers → Email**: *Email OTP Expiration* = `3600` (1 h) ou menos [D7].
- [ ] **Authentication → Providers → Email**: *Prevent use of leaked passwords* ligado (o app não usa senha, mas o aviso some e fica fechado) [D8].
- [ ] **Authentication → Sessions**: *Detect and revoke compromised refresh tokens* ligado, com intervalo de reuso de `10` s [D9].
- [ ] **Authentication → Sessions** (Pro): *Inactivity timeout* = `720` h (30 dias); *Time-box* em branco [D10].
- [ ] **Authentication → Multi-Factor**: TOTP *Enabled* (pré-requisito do S2) [D4].
- [ ] **Project Settings → Data API → Exposed schemas**: só `public` (sem `privado`, sem `graphql_public` se não usa) [E12].
- [ ] **Authentication → Providers → Google** (no Google Cloud Console, cliente OAuth): *Authorized JavaScript origins* só `https://app.ecoa-memorias.com.br`; *Authorized redirect URIs* só o callback do Supabase [D12].

## 4. Domínio (registro.br) [O1, O2]

- [ ] Renovar `ecoa-memorias.com.br` por **5 anos** e ligar a **renovação automática**. *Por quê:* domínio vencido cala todo QR impresso, para sempre.
- [ ] **DNSSEC** ligado (registro.br → domínio → DNS → DNSSEC; se o DNS estiver em outro provedor, ligar lá e publicar o DS no registro.br).
- [ ] **Trava de transferência** (bloqueio de domínio) ligada.
- [ ] Anotar, no cofre de senhas (seção 9): titular do domínio, conta do registro.br e quem herda a conta se o fundador sumir.
- [ ] Atualizar `docs/decisoes/dominio.md` só com "renovado até AAAA" (sem dado de conta).

## 5. E-mail: DMARC [O4]

- [ ] No DNS de `ecoa-memorias.com.br`, registro **TXT** em `_dmarc`:
  `v=DMARC1; p=quarantine; rua=mailto:privacidade@ecoa-memorias.com.br; adkim=r; aspf=r; pct=100`
  *Por quê:* sem DMARC, qualquer um manda um falso "link de acesso" em nome da Ecoa, e o golpe com idoso começa no e-mail.
- [ ] Conferir no Resend → Domains que SPF e DKIM seguem *Verified*.
- [ ] Conferir: `nslookup -type=TXT _dmarc.ecoa-memorias.com.br` mostra o registro.

## 6. Chaves de API: escopo e teto [I9, J5]

- [ ] **Resend → API Keys**: a chave de produção com permissão *Sending access*, restrita ao domínio `ecoa-memorias.com.br`.
- [ ] **Anthropic Console → Limits**: teto de gasto mensal da workspace (sugestão: 3× o gasto de novembro).
- [ ] **ElevenLabs → Usage**: limite de créditos por mês na chave da Ecoa.
- [ ] **Inngest**: conferir que só existe o ambiente de produção com as chaves da Vercel.

## 7. Contratos com quem trata os dados (DPA) [A6, C7]

Aceite ou baixe o DPA de cada operador e guarde os PDFs **fora do repositório** (pasta privada no Drive). Peça retenção zero onde o plano permitir.

- [ ] Anthropic (DPA nos Commercial Terms; pedir retenção zero, ou registrar o prazo de retenção)
- [ ] ElevenLabs (DPA; conferir se o plano permite *zero retention* e **desligar o uso do áudio para treino** na conta, se existir; a v2 não promete nada sobre isso até ser conferido)
- [ ] AssemblyAI (só se for ligado)
- [ ] Supabase (Dashboard → Organization → Legal Documents → DPA)
- [ ] Vercel (DPA nos termos)
- [ ] Resend
- [ ] Inngest
- [ ] Google (Workspace ou Cloud, pelo login com Google)
- [ ] Cloudflare (R2, S1)
- [ ] Anotar aqui, para cada um, se o DPA cita cláusulas-padrão de transferência internacional (Resolução CD/ANPD 19/2024). A v2 (S6) já não as cita: a transferência se apoia no art. 33, VIII e IX. Se um DPA as trouxer, a v3 acrescenta a frase para aquele operador [A7].

## 8. Encarregado e revisão jurídica [A2, A9]

- [ ] Encarregado: Guilherme (pessoa física até sair o CNPJ). Nome, CPF e endereço nas variáveis `CONTROLADOR_NOME`, `CONTROLADOR_CPF` e `CONTROLADOR_ENDERECO` da Vercel, **só em Production** (S6, P89). Sem elas, o build de produção falha de propósito.
- [ ] Caixa `privacidade@ecoa-memorias.com.br` que **alguém lê**: encaminhamento para o seu e-mail (Resend Inbound, Cloudflare Email Routing ou o registro.br). Teste: mande um e-mail e veja chegar.
- [ ] Revisão jurídica dos termos e da política v2 até **31/01/2027 ou antes da 50ª venda**, o que vier primeiro (P89: a v2 sai sem revisão, risco aceito em 03/12).

## 9. Continuidade [Q2, Q4]

- [ ] **Backup do banco.** O Supabase está no plano Free, sem cópia diária do banco (o R2 da T65 copia só os arquivos). Migrar para o Pro antes do 1º cliente pagante (T39), ou exportar o banco por agendamento. Achado do S6.

- [ ] Cofre de senhas (1Password ou Bitwarden) com todas as contas desta lista.
- [ ] **Acesso de emergência** do cofre para uma pessoa de confiança, com espera de 7 dias.
- [ ] Os códigos alternativos da conta Google num envelope, com essa pessoa.
- [ ] (Depois do CNPJ) Contas da empresa num e-mail da empresa, fora do Gmail pessoal [Q4].

## 10. Repositório [I7]

- [ ] Lembrete na agenda: **tornar o repositório privado** no dia seguinte ao fim do hackathon (GitHub → Settings → Danger Zone → Change visibility). Data: ______
- [ ] **GitHub → Settings → Code security**: *Dependabot alerts* e *Dependabot security updates* ligados (a API recusou para o app do Claude) [N3].

## Como o Claude confere depois

| Item | Como |
| --- | --- |
| Plano e backup do Supabase | `get_organization` (plano) e painel de Backups |
| MFA TOTP | o S2 cadastra o 1º fator; `select count(*) from auth.mfa_factors` |
| Aviso de senha vazada | `get_advisors` (security) sem `auth_leaked_password_protection` |
| Dependabot | `gh api repos/{dono}/{repo} --jq .security_and_analysis` |
| DMARC | `nslookup -type=TXT _dmarc.ecoa-memorias.com.br` (do seu computador; o ambiente do Claude não resolve DNS) |
| Preview atrás de login | `get_project` → `ssoProtection` |
