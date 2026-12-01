# Checklist de segurança da informação e LGPD

Lista reutilizável para avaliar a plataforma antes de cada lançamento e a cada trimestre. São 153 controles em 17 domínios. A aplicação mais recente está em `docs/seguranca/auditoria-2026-12-01.md`; a próxima copia aquela tabela e atualiza status e evidência.

## Como usar

- **Status:** OK (cumpre, com evidência), PARCIAL (cumpre em parte), FALTA, VERIFICAR (depende de painel ou conta que o código não mostra), N/A.
- **Gravidade** (só para o que não está OK): Crítica (perda irreversível ou exposição em massa, possível hoje), Alta (antes do 1º cliente pagante), Média (antes do lançamento amplo), Baixa (melhoria contínua).
- **Evidência sempre com o lugar:** arquivo e linha, consulta SQL, cabeçalho do deploy ou tela do console. Sem evidência, o status é VERIFICAR.
- **Ferramentas que ajudam:** advisors do Supabase (`get_advisors`), `npm audit --omit=dev`, cabeçalhos do deploy (`web_fetch_vercel_url`), `gh api` para as configurações do repositório, consultas só de leitura e só agregadas em produção.

## Referências

- **LGPD** (Lei 13.709/2018) e resoluções da ANPD: 2/2022 (agentes de pequeno porte), 15/2024 (incidentes), 18/2024 (encarregado), 19/2024 (transferência internacional).
- **OWASP Top 10:2025** (A01 a A10), **OWASP ASVS 5.0** (capítulos V1 a V17) e **OWASP Top 10 para LLM 2025** (LLM01 a LLM10).
- **CIS Controls v8** para backup, contas e resposta a incidentes.
- Decisões do projeto (`docs/decisoes.md`), citadas pelo número.

## A. Governança LGPD

| ID | Controle | Referência | Como conferir |
| --- | --- | --- | --- |
| A1 | Controlador identificado (nome ou razão social, CNPJ, contato) nos termos e na política | LGPD art. 9º II, art. 41 | Ler `/privacidade` em produção |
| A2 | Encarregado indicado, com nome, e canal que alguém lê | LGPD art. 41; Res. CD/ANPD 18/2024; Res. 2/2022 | Política + mandar um e-mail de teste |
| A3 | Registro das operações de tratamento (finalidade, base, dados, titulares, operadores, retenção, transferência) | LGPD art. 37 | Documento existe e bate com o código |
| A4 | Relatório de impacto (RIPD) do tratamento de alto risco | LGPD art. 38, art. 5º XVII | Documento existe |
| A5 | Base legal mapeada por finalidade | LGPD arts. 7º e 11 | Tabela finalidade → base |
| A6 | Contrato com cláusulas de proteção de dados (DPA) com cada operador | LGPD arts. 39 e 42 | PDF de cada DPA guardado |
| A7 | Transferência internacional com mecanismo válido e descrito com verdade na política | LGPD art. 33; Res. CD/ANPD 19/2024 | O DPA traz as cláusulas-padrão da ANPD? Se não, consentimento específico (art. 33 VIII) |
| A8 | Prazo de guarda e descarte para cada tipo de dado, com rotina automática | LGPD arts. 15 e 16 | Tabela de retenção + jobs |
| A9 | Termos e política revisados por advogado antes de valer | CDC; LGPD art. 9º | Parecer arquivado |
| A10 | Privacidade desde a concepção registrada nas decisões | LGPD art. 46 §2º | Decisões e CLAUDE.md |
| A11 | Landing coberta pela mesma política e base legal | LGPD art. 33 | O que a landing coleta e onde guarda |

## B. Direitos do titular

| ID | Controle | Referência | Como conferir |
| --- | --- | --- | --- |
| B1 | Acesso e portabilidade para qualquer titular | LGPD art. 18 II e V | `/livro/{id}/baixar` e roteiro |
| B2 | Correção | LGPD art. 18 III | Editor e mensagens |
| B3 | Eliminação com prazo e alcance declarados | LGPD arts. 16 e 18 VI | Fluxo P87 e teste |
| B4 | Revogação do consentimento tão fácil quanto dar, com efeito definido | LGPD art. 8º §5º, art. 18 IX | Existe caminho e o que acontece depois |
| B5 | Informação sobre com quem compartilha | LGPD arts. 9º V e 18 VII | Política |
| B6 | Resposta em até 15 dias e registro de cada pedido | LGPD art. 19 II | Registro dos pedidos |
| B7 | Confirmação de identidade antes de atender | Boa prática ANPD | Roteiro |
| B8 | Revisão de decisão automatizada | LGPD art. 20 | A IA decide algo sobre o titular? |

## C. Consentimento, dado sensível e crianças

| ID | Controle | Referência | Como conferir |
| --- | --- | --- | --- |
| C1 | Consentimento específico e destacado do próprio autor para voz e dado sensível, em todos os fluxos de gravação | LGPD arts. 8º §4º e 11 I | Quem consente no modo conversa? |
| C2 | Consentimento versionado de quem envia causo e mensagem | LGPD art. 8º | Colunas de consentimento |
| C3 | Voz e foto de criança ou adolescente com consentimento de pai, mãe ou responsável | LGPD art. 14 §1º | Formulários `/m` e `/f` |
| C4 | Terceiros citados nas histórias | LGPD art. 6º III | Termos |
| C5 | Aceite dos termos com versão e prova imutável | LGPD art. 8º §1º | Tabela `aceites` |
| C6 | Sem rastreador de terceiros (dispensa banner de cookies) | Guia de cookies da ANPD | Busca por pixels e analytics |
| C7 | Finalidade limitada: dado só para o serviço, nunca para treino | LGPD art. 6º I e III | Política + contratos |

## D. Autenticação e sessão

| ID | Controle | Referência | Como conferir |
| --- | --- | --- | --- |
| D1 | Cadastro aberto desligado; conta só por compra ou convite | ASVS V6; Top 10 A07 | Callback e envio do link |
| D2 | Link mágico pede um toque (robô de e-mail não consome) | ASVS V6 | `/auth/confirmar` |
| D3 | Tela de entrar não revela quem tem conta | ASVS V6 | Resposta e tempo iguais |
| D4 | MFA obrigatório para o admin, conferido no servidor (aal2) | ASVS V6; CIS 6.5 | `auth.mfa_factors`; `exigirAdmin` |
| D5 | Papel de admin fora do alcance do usuário | ASVS V8 | `app_metadata` |
| D6 | URLs de redirect do Auth restritas, sem curinga largo | ASVS V10; Top 10 A01 | Painel Auth → URL Configuration |
| D7 | Link e código de e-mail com validade curta e uso único | ASVS V6 | Painel Auth |
| D8 | Sem login por senha; se houver, proteção contra senha vazada | ASVS V6 | Advisor do Supabase |
| D9 | Rotação de refresh token com detecção de reuso | ASVS V7 | Painel Auth |
| D10 | Sessão com fim e saída que derruba a sessão | ASVS V7 | Painel; `signOut` |
| D11 | Remover membro corta o acesso na hora | ASVS V8 | RLS |
| D12 | Cliente OAuth do Google com origens exatas e tela de consentimento verificada | ASVS V10 | Google Cloud Console |

## E. Autorização e isolamento

| ID | Controle | Referência | Como conferir |
| --- | --- | --- | --- |
| E1 | RLS ligada em 100% das tabelas | Top 10 A01; T4 | `pg_class` |
| E2 | Teste automático de isolamento entre livros | T4 | `supabase/tests/` |
| E3 | Token do autor não lê mensagens, enquetes nem causos | T5 | Teste |
| E4 | Toda função `security definer` com `search_path` fixo | Lint 0011 do Supabase | Migrations |
| E5 | EXECUTE fechado por padrão; lista de quem executa cada função travada em teste | Top 10 A01 | `rls.test.ts` |
| E6 | Cada função exposta recusa quem não é do livro (teste de comportamento, não só de permissão) | ASVS V8 | Teste que chama todas |
| E7 | Ações do servidor revalidam o acesso a cada chamada | ASVS V8; Top 10 A01 | 116 ações |
| E8 | Admin conferido no servidor em toda página e ação | ASVS V8 | `app/admin/**` |
| E9 | Papéis (P60) conferidos no banco | ASVS V8 | `privado.eh_responsavel` |
| E10 | Storage sem acesso direto do cliente; buckets privados com tipo e tamanho | ASVS V5 | `storage.buckets`, políticas |
| E11 | Realtime só para membro; só o servidor publica | T37 | Políticas do schema realtime |
| E12 | A API expõe só o schema `public` | Supabase | Painel → API |
| E13 | Tabelas só do servidor sem política (nega tudo) | — | Advisor (INFO) |

## F. Links sem login e códigos

| ID | Controle | Referência | Como conferir |
| --- | --- | --- | --- |
| F1 | Token de 128 bits ou mais, imprevisível | T6; ASVS V7 | `lib/links.ts` |
| F2 | Só o hash no banco | T6 | Colunas |
| F3 | Um recurso por link; revogável | T6 | Funções de troca e desligar |
| F4 | Comparação em tempo constante | ASVS V11 | Código |
| F5 | Página com token sem cache, sem índice, sem Referer | ASVS V14 | `proxy.ts` |
| F6 | Segredo do HMAC diferente por ambiente e com troca ensaiada | T25; ASVS V11 | Variáveis da Vercel |
| F7 | Token fora de logs de terceiros | ASVS V16 | Logs da Vercel |
| F8 | Validade onde faz sentido | P59 | Convite, compra |
| F9 | Código do QR com espaço grande e limite de tentativa por rede | T44 | `lib/qr/` |

## G. Entrada, saída e arquivos

| ID | Controle | Referência | Como conferir |
| --- | --- | --- | --- |
| G1 | Validação por esquema em toda ação e rota | ASVS V2; Top 10 A05 | zod nas ações |
| G2 | SQL sem concatenação | Top 10 A05 | Código |
| G3 | Sem HTML cru vindo de usuário ou IA | ASVS V1; Top 10 A05 | Busca |
| G4 | Processo externo sem shell e com protocolo restrito | ASVS V1 | ffmpeg |
| G5 | Template do PDF recebe texto como dado | T43 | Typst |
| G6 | Upload com tamanho, tipo pelos primeiros bytes e URL assinada | ASVS V5 | `lib/storage/upload.ts` |
| G7 | Proteção contra imagem-bomba | ASVS V5 | sharp |
| G8 | GPS e EXIF fora do que é servido e impresso | LGPD art. 6º III | Canvas, sharp, ffmpeg |
| G9 | Sem redirect aberto | ASVS V3 | Callback e `voltaSegura` |
| G10 | Nome de arquivo de download sem injeção de cabeçalho | ASVS V4 | `lib/pacote/nomes.ts` |
| G11 | Sem SSRF | Top 10 A01 | `fetch` com URL variável |
| G12 | Erro não vaza detalhe para a pessoa | Top 10 A10; ASVS V16 | `fraseDoErro` |

## H. Navegador: cabeçalhos, cookies, CSRF

| ID | Controle | Referência | Como conferir |
| --- | --- | --- | --- |
| H1 | Content-Security-Policy rígida (script por nonce ou hash, `object-src 'none'`, `base-uri 'none'`) | ASVS V3; Top 10 A02 | Cabeçalho em produção |
| H2 | Anti-clickjacking | ASVS V3 | `frame-ancestors` |
| H3 | `X-Content-Type-Options: nosniff` | ASVS V3 | Cabeçalho |
| H4 | Referrer-Policy em todo o site | ASVS V3 | Cabeçalho |
| H5 | Permissions-Policy (microfone só no próprio site; câmera e localização desligadas) | ASVS V3 | Cabeçalho |
| H6 | HSTS com `includeSubDomains` no domínio próprio | ASVS V12 | Cabeçalho em `app.` e `ouvir.` |
| H7 | Cookies com Secure e SameSite; httpOnly onde o JS não precisa ler | ASVS V7 | Cookies |
| H8 | Proteção contra CSRF | ASVS V3; Top 10 A01 | Server Actions e rotas |
| H9 | Sem impressão digital do framework | Top 10 A02 | `X-Powered-By` |
| H10 | CORS restrito | ASVS V4 | Cabeçalhos |
| H11 | Service worker mínimo, sem cache de página privada | ASVS V3 | `public/sw.js` |
| H12 | Gravação no aparelho apagada depois do envio | LGPD art. 46 | IndexedDB |

## I. Segredos, repositório e ambientes

| ID | Controle | Referência | Como conferir |
| --- | --- | --- | --- |
| I1 | Nenhum segredo no repositório nem no histórico | Top 10 A04; ASVS V13 | Varredura do histórico |
| I2 | `.env` fora do git | ASVS V13 | `.gitignore` |
| I3 | Só chave pública com `NEXT_PUBLIC_` | ASVS V13 | Busca |
| I4 | Código com segredo marcado `server-only` | ASVS V13 | Busca |
| I5 | Variáveis sensíveis e separadas por ambiente | ASVS V13 | Vercel |
| I6 | Preview isolado da produção (banco e segredos) | ASVS V13; CIS 16 | Vercel e Supabase |
| I7 | Repositório privado | Top 10 A02 | GitHub |
| I8 | Troca de cada segredo documentada e ensaiada | ASVS V13 | Runbook |
| I9 | Chave de API com escopo e teto mínimos | ASVS V13 | Consoles |
| I10 | Modo dev da fila nunca na nuvem | T34 | `lib/pipeline/env.ts` |

## J. Abuso, limites e custo

| ID | Controle | Referência | Como conferir |
| --- | --- | --- | --- |
| J1 | Tetos de negócio no banco | T29, T38 | `lib/config.ts` + `privado.*` |
| J2 | Limite por IP e contra robô nas portas públicas (autor, família, mensagem, ouvir, entrar) | PRD, Segurança; Top 10 A06 | Firewall |
| J3 | Compra resistente a robô | Top 10 A06 | `/comprar` |
| J4 | Sem e-mail bombing | — | Link e convite |
| J5 | Teto rígido de gasto nos provedores e alerta | LLM10 | Consoles + Evals |
| J6 | Tamanho e duração de upload limitados | ASVS V5 | Buckets |
| J7 | PDF e montagem com teto | — | `lib/config.ts` |

## K. IA (OWASP LLM Top 10 2025)

| ID | Controle | Referência | Como conferir |
| --- | --- | --- | --- |
| K1 | Transcrição delimitada e tratada como dado, não como instrução | LLM01 | `lib/ai/prompts/*-entrada.md` |
| K2 | Só o necessário vai ao modelo; nada de texto na fila | LLM02; T36 | Pipeline |
| K3 | Saída do modelo validada | LLM05 | zod |
| K4 | IA só propõe | LLM06; T12, P50 | Editor |
| K5 | Prompt de sistema sem segredo | LLM07 | `lib/ai/prompts` |
| K6 | Consumo limitado | LLM10; T38, P54 | Tetos |
| K7 | Provedor sem treino e com retenção conhecida (retenção zero quando der) | LGPD art. 39; LLM02 | DPAs e parâmetros |
| K8 | Admin não lê conteúdo sem consentimento | P68 | Evals |
| K9 | Evals de fidelidade contínuos | LLM09; T54 | Central de Evals |

## L. Armazenamento, backup e continuidade

| ID | Controle | Referência | Como conferir |
| --- | --- | --- | --- |
| L1 | Dados no Brasil | T3 | Região |
| L2 | Criptografia em repouso e em trânsito | ASVS V11, V12 | Provedores |
| L3 | Backup diário do banco com retenção conhecida | CIS 11; LGPD art. 46 | Plano do Supabase |
| L4 | Cópia independente dos arquivos (áudio original, QR, PDFs) | CIS 11.3 | Destino fora do Supabase |
| L5 | Restauração ensaiada, com RPO e RTO | CIS 11.5 | Ensaio registrado |
| L6 | Produção fora do risco de pausa e dos limites do plano grátis | — | Plano |
| L7 | Hospedagem em plano que permite uso comercial | Termos da Vercel; T39 | Plano da Vercel |
| L8 | Áudio original, QR e exportações imutáveis | CLAUDE.md | Guardas |

## M. Registro, monitoramento e incidentes

| ID | Controle | Referência | Como conferir |
| --- | --- | --- | --- |
| M1 | Trilha de eventos (quem, papel, ação, livro, quando) só com ids | T23; ASVS V16 | `events` |
| M2 | Ações do admin registradas | ASVS V16 | `events` |
| M3 | Erro do servidor registrado sem dado pessoal | ASVS V16 | `instrumentation.ts` |
| M4 | Logs sem dado pessoal | ASVS V16 | Busca |
| M5 | Alerta de anomalia de segurança | Top 10 A09 | Alertas |
| M6 | Logs guardados tempo suficiente para investigar | Top 10 A09 | Vercel |
| M7 | Plano de resposta a incidentes com prazos | Res. CD/ANPD 15/2024 | Roteiro |
| M8 | Registro de incidentes guardado 5 anos, em lugar privado | Res. CD/ANPD 15/2024 | Onde fica |
| M9 | Canal para reportar falha de segurança | RFC 9116 | `/.well-known/security.txt` |
| M10 | Simulação de incidente | CIS 17 | Registro |

## N. Desenvolvimento e cadeia de suprimentos

| ID | Controle | Referência | Como conferir |
| --- | --- | --- | --- |
| N1 | Lockfile e versões críticas fixas | Top 10 A03 | `package.json` |
| N2 | Dependências sem falha explorável | Top 10 A03 | `npm audit --omit=dev` |
| N3 | Alertas e atualizações automáticas de dependência | Top 10 A03 | GitHub |
| N4 | Branch principal protegida | Top 10 A08 | GitHub |
| N5 | CI com lint, tipos, testes (RLS no PGlite) e build em todo PR | Top 10 A08 | `.github/workflows` |
| N6 | Análise estática e varredura de segredos | Top 10 A03 | GitHub |
| N7 | Revisão de segurança em schema, RLS e token | T28 | EGM |
| N8 | Framework e libs com correções de segurança | Top 10 A03 | Commits |
| N9 | Teste de intrusão antes do lançamento amplo | ASVS nível 2 | Relatório |

## O. Domínio, e-mail e borda

| ID | Controle | Referência | Como conferir |
| --- | --- | --- | --- |
| O1 | Domínio pago por anos, renovação automática, titular e herdeiro anotados | — | registro.br |
| O2 | DNSSEC, trava de transferência e 2FA no registro.br | — | registro.br |
| O3 | Sem subdomínio pendurado | — | Vercel |
| O4 | SPF, DKIM e DMARC no domínio de envio | — | DNS |
| O5 | Firewall com regras próprias | Top 10 A02 | Vercel |
| O6 | Deploys de preview atrás de login | — | Vercel |
| O7 | Webhook aceita só quem tem o token | — | `/api/asaas` |

## P. Pagamentos

| ID | Controle | Referência | Como conferir |
| --- | --- | --- | --- |
| P1 | Cartão nunca passa pela Ecoa | PCI DSS (SAQ A) | Checkout |
| P2 | Aviso autenticado; estado sempre da API | — | T60 |
| P3 | Nome e CPF não ficam na Ecoa | LGPD art. 6º III | P83, T61 |
| P4 | Valor definido no servidor | Top 10 A06 | Código |
| P5 | Sandbox separado da produção | — | `ambiente` |

## Q. Pessoas, contas e agentes

| ID | Controle | Referência | Como conferir |
| --- | --- | --- | --- |
| Q1 | Verificação em duas etapas em todas as contas-mestras | CIS 6 | Cada console |
| Q2 | Continuidade se o fundador sumir (cofre de senhas, acesso de emergência) | CIS 5 | Plano escrito |
| Q3 | Agentes de IA com menor privilégio em produção | LLM06; CIS 5 | Conectores MCP |
| Q4 | Contas da empresa separadas das pessoais | — | Consoles |
