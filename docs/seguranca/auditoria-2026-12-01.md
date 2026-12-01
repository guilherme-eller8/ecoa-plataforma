# Auditoria de segurança e LGPD — 01/12/2026

Aplicação de `docs/seguranca/checklist.md` à plataforma. A correção sai em prompts (S0 a S11) no fim de `docs/prompts.md`.

> **Documento sensível.** Lista brechas ainda abertas. Publicado com o repositório ainda público por decisão do Guilherme em 01/12/2026: o case está num hackathon; o repositório fica privado assim que sair o resultado (item I7). Enquanto isso, o Asaas não sai do sandbox antes do S5 (item J3).

## Escopo e método

- **Código:** branch `main` no commit `fed1d98` (29 migrations, 116 ações do servidor, 2 rotas de API).
- **Produção, só leitura:** advisors de segurança do Supabase, consultas agregadas (sem ler conteúdo de ninguém), configuração e variáveis da Vercel (só nomes e ambientes, nunca valores), cabeçalhos do deploy de produção, configurações do repositório pela API do GitHub, `npm audit --omit=dev`.
- **Fora do alcance desta sessão** (ficaram como VERIFICAR): painel do Supabase Auth, DNS e registro.br, contas dos provedores, plano da Vercel, contratos. Nenhum teste ativo de intrusão foi feito.

## Placar

| Status | Itens |
| --- | --- |
| OK | 83 |
| PARCIAL | 28 |
| FALTA | 27 |
| VERIFICAR | 14 |
| N/A | 1 |
| **Total** | **153** |

Dos 69 itens abertos: 4 crítica, 15 alta, 27 média, 23 baixa.

| Domínio | OK | PARCIAL | FALTA | VERIFICAR | N/A |
| --- | --- | --- | --- | --- | --- |
| A. Governança LGPD | 1 | 4 | 4 | 2 | 0 |
| B. Direitos do titular | 4 | 3 | 0 | 0 | 1 |
| C. Consentimento, dado sensível e crianças | 4 | 3 | 0 | 0 | 0 |
| D. Autenticação e sessão | 5 | 1 | 1 | 5 | 0 |
| E. Autorização e isolamento | 11 | 1 | 0 | 1 | 0 |
| F. Links sem login e códigos | 7 | 2 | 0 | 0 | 0 |
| G. Entrada, saída e arquivos | 12 | 0 | 0 | 0 | 0 |
| H. Navegador: cabeçalhos, cookies, CSRF | 4 | 2 | 5 | 1 | 0 |
| I. Segredos, repositório e ambientes | 6 | 2 | 1 | 1 | 0 |
| J. Abuso, limites e custo | 4 | 2 | 1 | 0 | 0 |
| K. IA (OWASP LLM Top 10 2025) | 7 | 2 | 0 | 0 | 0 |
| L. Armazenamento, backup e continuidade | 3 | 0 | 4 | 1 | 0 |
| M. Registro, monitoramento e incidentes | 4 | 2 | 4 | 0 | 0 |
| N. Desenvolvimento e cadeia de suprimentos | 3 | 2 | 4 | 0 | 0 |
| O. Domínio, e-mail e borda | 3 | 0 | 2 | 2 | 0 |
| P. Pagamentos | 5 | 0 | 0 | 0 | 0 |
| Q. Pessoas, contas e agentes | 0 | 2 | 1 | 1 | 0 |

## Leitura em 1 minuto

**O código está acima da média; o que está exposto é a operação em volta dele.** RLS em 36 de 36 tabelas, 166 funções `security definer` todas com `search_path`, tokens de 132 bits guardados só como hash, webhook em tempo constante, nenhum segredo no histórico, logs só com códigos. As brechas sérias estão fora do código: repositório, plano, contas e domínio. Quase todas se fecham numa tarde, sem programar.

## As 10 que importam

| # | Brecha | Por que dói aqui | Item | Prompt |
| --- | --- | --- | --- | --- |
| 1 | **Repositório público no GitHub** | Qualquer pessoa lê a arquitetura de segurança inteira, os roteiros de incidente e os nomes reais do design partner e da família dele. Esta auditoria não pode subir assim | I7 | S0 |
| 2 | **Supabase no plano Free: nenhum backup do banco** | Um `delete` errado, uma migration ruim ou uma conta invadida e não há volta. A política já promete prazo de "cópias de segurança" que não existem | L3, L6 | S0 |
| 3 | **Nenhuma cópia dos áudios fora do Supabase** | O backup do banco (quando houver) não leva o Storage. A ceia de Natal é o pico de voz que não se grava de novo | L4, L5 | S1 |
| 4 | **Admin sem MFA** | Admin = um e-mail. Quem tomar esse e-mail executa exclusões irreversíveis e vê todos os livros | D4, Q1 | S0, S2 |
| 5 | **Nenhum cabeçalho de segurança em produção** | Sem CSP, sem anti-clickjacking, sem `nosniff`. Como a sessão do Supabase é legível por JS, qualquer XSS futuro vira roubo de conta | H1–H9 | S3 |
| 6 | **Modo conversa sem consentimento do próprio autor** | O fluxo central (P2) coleta dado sensível de idoso só com a confirmação do filho. O art. 11 pede o consentimento do titular | C1, C3, B4 | S4 |
| 7 | **Compra derrubável por robô** | Teto global de 30 cobranças por hora sem desafio anti-robô: um script trava as vendas e cria clientes no Asaas com CPF de terceiros. Fechado hoje só porque o Asaas está em sandbox | J3, J2, O5 | S5 |
| 8 | **Domínio do QR sem blindagem** | O QR impresso aponta para `ouvir.ecoa-memorias.com.br` por décadas. Domínio vencido ou sequestrado = silêncio ou página falsa atrás de todo livro | O1, O2 | S0 |
| 9 | **Controlador, encarregado e contratos não fechados** | Termos v1 publicados sem CNPJ, sem encarregado nomeado, sem revisão jurídica, afirmando cláusulas-padrão da ANPD que ninguém conferiu | A1, A2, A6, A7, A9 | S0, S6 |
| 10 | **Preview e agentes com a chave da produção** | Preview no mesmo banco e com o mesmo segredo de links; sessões do Claude Code com escrita no banco de produção | I6, F6, Q3 | S7 |

## O que já está bom (e vale contar no portfólio)

- **Isolamento provado por teste**, não por tela: livro contra livro, autor contra mensagens, lista fechada de funções que cada papel executa (`rls.test.ts`).
- **Links sem login bem feitos:** HMAC versionado, hash no banco, revogáveis, sem cache, sem índice, sem Referer.
- **Dado mínimo:** CPF e cartão nunca ficam na Ecoa; nenhum texto passa pela fila (T36); logs só com códigos; fotos e voz do QR sem metadados.
- **LGPD de produto:** aceite versionado e imutável, baixar tudo, exclusão por pedido com carência e auditoria, roteiro de incidente com o prazo da ANPD.
- **IA sob controle:** a IA só propõe, a saída é validada, o consumo tem teto e a fidelidade é medida.

## Ordem recomendada

1. **Antes da ceia (até 20/12):** S0 (uma tarde, sem código), S1 (cópia dos áudios), S2 (MFA do admin), S3 (cabeçalhos), S4 (consentimento do autor). Se faltar fôlego, S4 é o primeiro a sair; o paliativo é o responsável confirmar por escrito que o autor sabe (P41).
2. **Antes de ligar o Asaas em produção:** S5 (compra à prova de robô) e S6 (controlador, encarregado, contratos, revisão jurídica, política v2).
3. **Onda 2 (até mar/2027):** S7 a S11.
4. **Não fazer agora:** teste de intrusão externo, WAF elaborado, certificação. Viram prioridade com clientes pagantes e quando alguém além do fundador tocar em produção.


## Item a item

### A. Governança LGPD

| ID | Controle | Status | Gravidade | Evidência | Prompt |
| --- | --- | --- | --- | --- | --- |
| A1 | Controlador identificado (nome ou razão social, CNPJ, contato) nos termos e na política | FALTA | Alta | A página publicada diz só "Ecoa Memórias"; `lib/termos/controlador.ts` sem CNPJ; pendência em `docs/lgpd/roteiros.md` §4 | S6 |
| A2 | Encarregado indicado, com nome, e canal que alguém lê | PARCIAL | Alta | Canal `privacidade@` publicado; nome e caixa real pendentes. Atenção: a dispensa de encarregado do agente de pequeno porte não vale para tratamento de alto risco (Res. 2/2022, arts. 3º e 4º); dado sensível + idosos + IA tende a enquadrar | S0, S6 |
| A3 | Registro das operações de tratamento (finalidade, base, dados, titulares, operadores, retenção, transferência) | FALTA | Média | Só a seção 8 de `docs/designs/lgpd.md` (operadores) | S6 |
| A4 | Relatório de impacto (RIPD) do tratamento de alto risco | FALTA | Média | Inexistente | S6 |
| A5 | Base legal mapeada por finalidade | PARCIAL | Média | A política trata tudo como sensível, mas não diz a base de cada uso (resumo semanal, `events`, evals, alertas) | S6 |
| A6 | Contrato com cláusulas de proteção de dados (DPA) com cada operador | VERIFICAR | Alta | Pendente em `docs/lgpd/roteiros.md` §4: Anthropic, ElevenLabs, AssemblyAI, Resend, Vercel, Inngest, Supabase, Google | S0 |
| A7 | Transferência internacional com mecanismo válido e descrito com verdade na política | PARCIAL | Alta | `lib/termos/v1.ts:108` afirma "cláusulas-padrão da ANPD" sem evidência de que os contratos as tenham. Promessa sem lastro na política é risco próprio | S6 |
| A8 | Prazo de guarda e descarte para cada tipo de dado, com rotina automática | PARCIAL | Média | Compra não paga e rascunho de mensagem (48 h) têm prazo; `events` de sistema sem livro, `ai_usage` e `qr_consultas` não têm | S6 |
| A9 | Termos e política revisados por advogado antes de valer | FALTA | Alta | A v1 em rascunho já está publicada em produção | S0 |
| A10 | Privacidade desde a concepção registrada nas decisões | OK | — | `CLAUDE.md` (Segurança), T4, T5, T6, T23, T36, T47, T64 | — |
| A11 | Landing coberta pela mesma política e base legal | VERIFICAR | Baixa | Projeto Supabase `ecoa-memorias` em us-east-1 (outro repositório) | S6 |

### B. Direitos do titular

| ID | Controle | Status | Gravidade | Evidência | Prompt |
| --- | --- | --- | --- | --- | --- |
| B1 | Acesso e portabilidade para qualquer titular | PARCIAL | Baixa | Responsável: *Baixar tudo* (P86, T63). Autor, família e co-facilitador: só por e-mail, à mão (roteiros §1) | depois |
| B2 | Correção | OK | — | Editor (T41), `mensagem_editar` | — |
| B3 | Eliminação com prazo e alcance declarados | OK | — | `servico_excluir_livro`, carência de 7 dias, Storage em 3 h, `lgpd.test.ts`. Conta avulsa é manual (roteiros §2) | — |
| B4 | Revogação do consentimento tão fácil quanto dar, com efeito definido | PARCIAL | Média | Só por e-mail; não está definido o que acontece com o livro quando o autor revoga | S4 |
| B5 | Informação sobre com quem compartilha | OK | — | `lib/termos/v1.ts` lista os operadores | — |
| B6 | Resposta em até 15 dias e registro de cada pedido | PARCIAL | Baixa | Prazo no roteiro; exclusões ficam no banco; os outros pedidos não têm registro | S6 |
| B7 | Confirmação de identidade antes de atender | OK | — | `docs/lgpd/roteiros.md` §1.1 | — |
| B8 | Revisão de decisão automatizada | N/A | — | A IA não decide sobre ninguém; a família revisa todo texto | — |

### C. Consentimento, dado sensível e crianças

| ID | Controle | Status | Gravidade | Evidência | Prompt |
| --- | --- | --- | --- | --- | --- |
| C1 | Consentimento específico e destacado do próprio autor para voz e dado sensível, em todos os fluxos de gravação | PARCIAL | Alta | Existe no link do autor (`autor_consentir`, P41). No modo conversa, o centro do produto (P2), só o responsável confirma; `docs/designs/lgpd.md` §11.1 deixou de fora | S4 |
| C2 | Consentimento versionado de quem envia causo e mensagem | OK | — | `consentimento_em` + versão (P41, T46) | — |
| C3 | Voz e foto de criança ou adolescente com consentimento de pai, mãe ou responsável | PARCIAL | Média | A política diz que mensagens de crianças "devem ser enviadas por um adulto"; o formulário não pede essa declaração | S4 |
| C4 | Terceiros citados nas histórias | OK | — | Os termos pedem que quem envia conteúdo de outra pessoa tenha a concordância dela; uso só familiar | — |
| C5 | Aceite dos termos com versão e prova imutável | OK | — | P85, T62, `lib/termos/versoes.test.ts` | — |
| C6 | Sem rastreador de terceiros (dispensa banner de cookies) | OK | — | Nenhum analytics ou pixel no código; cookies só de sessão e de dono | — |
| C7 | Finalidade limitada: dado só para o serviço, nunca para treino | PARCIAL | Média | A política promete; depende dos DPAs (A6) | S0 |

### D. Autenticação e sessão

| ID | Controle | Status | Gravidade | Evidência | Prompt |
| --- | --- | --- | --- | --- | --- |
| D1 | Cadastro aberto desligado; conta só por compra ou convite | OK | — | `app/auth/callback/route.ts` (signup_disabled), `shouldCreateUser: false` | — |
| D2 | Link mágico pede um toque (robô de e-mail não consome) | OK | — | `verifyOtp` com `token_hash` só na ação | — |
| D3 | Tela de entrar não revela quem tem conta | OK | — | `lib/entrar/link.ts` (envio em `after`) | — |
| D4 | MFA obrigatório para o admin, conferido no servidor (aal2) | FALTA | Alta | 0 fator de MFA em produção; `exigirAdmin` (`lib/sessao.ts:28`) confere só o papel. Quem tomar o e-mail do admin executa exclusões e vê todos os livros | S2 |
| D5 | Papel de admin fora do alcance do usuário | OK | — | `claims.app_metadata.role` (`lib/sessao.ts:23`) | — |
| D6 | URLs de redirect do Auth restritas, sem curinga largo | VERIFICAR | Média | `emailRedirectTo` vem do `Origin` da requisição (`lib/entrar/link.ts`); a trava final é a lista do painel | S0 |
| D7 | Link e código de e-mail com validade curta e uso único | VERIFICAR | Baixa | Não visível pelo código | S0 |
| D8 | Sem login por senha; se houver, proteção contra senha vazada | VERIFICAR | Baixa | O advisor acusa a proteção desligada; o app não tem tela de senha | S0 |
| D9 | Rotação de refresh token com detecção de reuso | VERIFICAR | Baixa | Padrão do Supabase é ligado | S0 |
| D10 | Sessão com fim e saída que derruba a sessão | PARCIAL | Baixa | `signOut` existe; limite por inatividade e duração só no plano Pro; 17 sessões vivas para 4 usuários | S0 |
| D11 | Remover membro corta o acesso na hora | OK | — | `privado.eh_membro` a cada consulta | — |
| D12 | Cliente OAuth do Google com origens exatas e tela de consentimento verificada | VERIFICAR | Baixa | 0 usuário Google em produção hoje | S0 |

### E. Autorização e isolamento

| ID | Controle | Status | Gravidade | Evidência | Prompt |
| --- | --- | --- | --- | --- | --- |
| E1 | RLS ligada em 100% das tabelas | OK | — | 36 de 36 nas migrations; 0 tabela sem RLS em produção | — |
| E2 | Teste automático de isolamento entre livros | OK | — | `rls.test.ts`, `autor-isolamento.test.ts` | — |
| E3 | Token do autor não lê mensagens, enquetes nem causos | OK | — | `TABELAS_DA_FAMILIA`, `autor-isolamento.test.ts` | — |
| E4 | Toda função `security definer` com `search_path` fixo | OK | — | 166 de 166 | — |
| E5 | EXECUTE fechado por padrão; lista de quem executa cada função travada em teste | OK | — | `alter default privileges revoke execute`; listas de anon (6) e authenticated (43) em `rls.test.ts:361` | — |
| E6 | Cada função exposta recusa quem não é do livro (teste de comportamento, não só de permissão) | PARCIAL | Média | Há testes por função espalhados; nenhum percorre as 49 funções expostas como anon e como membro de outro livro | S9 |
| E7 | Ações do servidor revalidam o acesso a cada chamada | OK | — | `paraEscrever`, `contexto`, `livroDaAcao` + RLS | — |
| E8 | Admin conferido no servidor em toda página e ação | OK | — | `notFound()` sem `ehAdmin` em todas | — |
| E9 | Papéis (P60) conferidos no banco | OK | — | Funções do responsável conferem no SQL | — |
| E10 | Storage sem acesso direto do cliente; buckets privados com tipo e tamanho | OK | — | 6 buckets privados com tipo e limite; 0 política em `storage.objects` | — |
| E11 | Realtime só para membro; só o servidor publica | OK | — | Política "membro ouve o canal do livro" com `eh_membro` | — |
| E12 | A API expõe só o schema `public` | VERIFICAR | Baixa | Não visível por SQL | S0 |
| E13 | Tabelas só do servidor sem política (nega tudo) | OK | — | 8 tabelas (`payments`, `events`…), intencional | — |

### F. Links sem login e códigos

| ID | Controle | Status | Gravidade | Evidência | Prompt |
| --- | --- | --- | --- | --- | --- |
| F1 | Token de 128 bits ou mais, imprevisível | OK | — | 132 bits (HMAC-SHA256) | — |
| F2 | Só o hash no banco | OK | — | `hashDoToken` | — |
| F3 | Um recurso por link; revogável | OK | — | Troca de link, `desativar_qr`, `revogar_compartilhamento` | — |
| F4 | Comparação em tempo constante | OK | — | `timingSafeEqual` em `lib/links.ts` e `lib/pagamento/segredos.ts` | — |
| F5 | Página com token sem cache, sem índice, sem Referer | OK | — | `CABECALHOS_PRIVADOS`, `ehPaginaComToken` | — |
| F6 | Segredo do HMAC diferente por ambiente e com troca ensaiada | PARCIAL | Média | `LINKS_SEGREDO_V1` e `QR_REDE_SEGREDO` também no Preview (criados no mesmo instante: provável mesmo valor). Com o segredo e o id, deriva-se o link de qualquer livro. Troca nunca ensaiada | S7 |
| F7 | Token fora de logs de terceiros | PARCIAL | Baixa | O token vai no caminho da URL e aparece no log de requisição da Vercel (inerente ao desenho); mitigação é acesso restrito com MFA | S0 |
| F8 | Validade onde faz sentido | OK | — | Convite 7 dias; família e autor permanentes por decisão (P10) | — |
| F9 | Código do QR com espaço grande e limite de tentativa por rede | OK | — | 8 símbolos de 31 (cerca de 40 bits) com limites separados de erro e acerto | — |

### G. Entrada, saída e arquivos

| ID | Controle | Status | Gravidade | Evidência | Prompt |
| --- | --- | --- | --- | --- | --- |
| G1 | Validação por esquema em toda ação e rota | OK | — | Padrão `safeParse` | — |
| G2 | SQL sem concatenação | OK | — | Só supabase-js e `rpc` | — |
| G3 | Sem HTML cru vindo de usuário ou IA | OK | — | Nenhum `dangerouslySetInnerHTML`; Tiptap por JSON | — |
| G4 | Processo externo sem shell e com protocolo restrito | OK | — | `spawn` com lista, `-nostdin`, `-protocol_whitelist file` (`lib/qr/cortar.ts`) | — |
| G5 | Template do PDF recebe texto como dado | OK | — | JSON para o Typst | — |
| G6 | Upload com tamanho, tipo pelos primeiros bytes e URL assinada | OK | — | Conferência antes de confirmar | — |
| G7 | Proteção contra imagem-bomba | OK | — | `limitInputPixels`, `failOn` | — |
| G8 | GPS e EXIF fora do que é servido e impresso | OK | — | Canvas no aparelho, sharp no PDF, recorte do QR sem metadados (T45) | — |
| G9 | Sem redirect aberto | OK | — | Callback sem parâmetro; `voltaSegura` com regex | — |
| G10 | Nome de arquivo de download sem injeção de cabeçalho | OK | — | Slug `[a-z0-9-]` | — |
| G11 | Sem SSRF | OK | — | URLs de provedores fixas; o único `fetch(url)` é de URL assinada gerada no servidor | — |
| G12 | Erro não vaza detalhe para a pessoa | OK | — | `lib/erros-banco.ts`, `tipoDeFalha` (P68) | — |

### H. Navegador: cabeçalhos, cookies, CSRF

| ID | Controle | Status | Gravidade | Evidência | Prompt |
| --- | --- | --- | --- | --- | --- |
| H1 | Content-Security-Policy rígida (script por nonce ou hash, `object-src 'none'`, `base-uri 'none'`) | FALTA | Alta | Produção sem CSP (só `/sw.js`). Os cookies de sessão do Supabase são legíveis por JS (necessário ao Realtime): um XSS vira roubo de sessão | S3 |
| H2 | Anti-clickjacking | FALTA | Média | Sem `frame-ancestors` nem `X-Frame-Options`: *Publicar*, *Pedir exclusão* e *Gravar* podem ser emoldurados em outro site | S3 |
| H3 | `X-Content-Type-Options: nosniff` | FALTA | Baixa | Ausente | S3 |
| H4 | Referrer-Policy em todo o site | PARCIAL | Baixa | Só nas páginas com token | S3 |
| H5 | Permissions-Policy (microfone só no próprio site; câmera e localização desligadas) | FALTA | Baixa | Ausente | S3 |
| H6 | HSTS com `includeSubDomains` no domínio próprio | VERIFICAR | Baixa | Presente no `*.vercel.app`; conferir no domínio próprio (o proxy deste ambiente bloqueou o acesso) | S3 |
| H7 | Cookies com Secure e SameSite; httpOnly onde o JS não precisa ler | PARCIAL | Média | Cookies próprios são httpOnly; os do Supabase não, por desenho. Fica dependente de H1 | S3 |
| H8 | Proteção contra CSRF | OK | — | Next confere o Origin; GET sem efeito; `um-clique` por POST com token; webhook com token | — |
| H9 | Sem impressão digital do framework | FALTA | Baixa | `poweredByHeader` não desligado | S3 |
| H10 | CORS restrito | OK | — | Sem CORS próprio; `*` só em página estática da Vercel, sem credencial | — |
| H11 | Service worker mínimo, sem cache de página privada | OK | — | Só recebe o Compartilhar do Android | — |
| H12 | Gravação no aparelho apagada depois do envio | OK | — | `lib/gravacao/local.ts` | — |

### I. Segredos, repositório e ambientes

| ID | Controle | Status | Gravidade | Evidência | Prompt |
| --- | --- | --- | --- | --- | --- |
| I1 | Nenhum segredo no repositório nem no histórico | OK | — | 199 commits varridos; secret scanning e push protection ligados | — |
| I2 | `.env` fora do git | OK | — | `.env*` ignorado; `.env.example` sem valores | — |
| I3 | Só chave pública com `NEXT_PUBLIC_` | OK | — | Só URL e chave publicável do Supabase | — |
| I4 | Código com segredo marcado `server-only` | OK | — | Duas exceções sem risco (`lib/ai/transcricao/index.ts` e uma ação `"use server"`) | — |
| I5 | Variáveis sensíveis e separadas por ambiente | OK | — | Todas `sensitive`; chave secreta do Supabase, IA, Resend e Asaas só em Production | — |
| I6 | Preview isolado da produção (banco e segredos) | PARCIAL | Média | Preview usa o mesmo projeto Supabase e os mesmos segredos de link e QR; o login da Vercel na frente do Preview segura o grosso | S7 |
| I7 | Repositório privado | FALTA | Crítica | `visibility: public`. Expõe a arquitetura de segurança (funções, limites, roteiro de incidente), nomes reais do design partner e da família dele e esta auditoria. Mantido público até o resultado do hackathon (decisão do Guilherme, 01/12/2026) | S0 |
| I8 | Troca de cada segredo documentada e ensaiada | PARCIAL | Média | O roteiro de incidente cita; Asaas tem `_ANTERIOR`; sem passo a passo por segredo | S10 |
| I9 | Chave de API com escopo e teto mínimos | VERIFICAR | Média | Resend "só envio" (`.env.example`); Anthropic e ElevenLabs a conferir | S0 |
| I10 | Modo dev da fila nunca na nuvem | OK | — | Trava de `INNGEST_DEV` | — |

### J. Abuso, limites e custo

| ID | Controle | Status | Gravidade | Evidência | Prompt |
| --- | --- | --- | --- | --- | --- |
| J1 | Tetos de negócio no banco | OK | — | Dezenas de tetos espelhados e testados | — |
| J2 | Limite por IP e contra robô nas portas públicas (autor, família, mensagem, ouvir, entrar) | PARCIAL | Média | Tetos por livro e por link existem; não há limite por IP nem regra própria no firewall | S5 |
| J3 | Compra resistente a robô | FALTA | Alta | `iniciarCompra` cria compra sem desafio anti-robô e o teto `max_cobrancas_hora() = 30` vale para todas as compras: um robô gera 30 Pix por hora com CPF válido de terceiros, trava as vendas e cria clientes no Asaas em nome de outras pessoas. Hoje fechado pelo modo sandbox (`emailPodeComprar`) | S5 |
| J4 | Sem e-mail bombing | OK | — | Supabase limita o link; convite com teto por e-mail (P59) | — |
| J5 | Teto rígido de gasto nos provedores e alerta | PARCIAL | Média | Alertas de gasto (Evals 1A); teto rígido nos consoles a conferir | S0 |
| J6 | Tamanho e duração de upload limitados | OK | — | Limite e tipo por bucket | — |
| J7 | PDF e montagem com teto | OK | — | `MAX_PUBLICACOES_DIA`, `MAX_USOS_MONTAGEM_MINUTO` | — |

### K. IA (OWASP LLM Top 10 2025)

| ID | Controle | Status | Gravidade | Evidência | Prompt |
| --- | --- | --- | --- | --- | --- |
| K1 | Transcrição delimitada e tratada como dado, não como instrução | PARCIAL | Baixa | Os segmentos entram sem delimitador nem regra "isto é fala, não ordem"; zod e a verificação independente (T10) limitam o estrago | S11 |
| K2 | Só o necessário vai ao modelo; nada de texto na fila | OK | — | Inngest só com ids | — |
| K3 | Saída do modelo validada | OK | — | Schemas em `lib/ai` | — |
| K4 | IA só propõe | OK | — | Proposta como diferença; *Aceitar* cria versão | — |
| K5 | Prompt de sistema sem segredo | OK | — | Sem chave nem dado de cliente | — |
| K6 | Consumo limitado | OK | — | 240 min por livro por dia; 40 pedidos por 24 h | — |
| K7 | Provedor sem treino e com retenção conhecida (retenção zero quando der) | PARCIAL | Média | A política promete; o Scribe é chamado sem `enable_logging=false`; DPA e retenção da Anthropic a conferir | S11 |
| K8 | Admin não lê conteúdo sem consentimento | OK | — | Consentimento por livro | — |
| K9 | Evals de fidelidade contínuos | OK | — | Fases 0 e 1A no ar | — |

### L. Armazenamento, backup e continuidade

| ID | Controle | Status | Gravidade | Evidência | Prompt |
| --- | --- | --- | --- | --- | --- |
| L1 | Dados no Brasil | OK | — | Supabase sa-east-1; funções em gru1 | — |
| L2 | Criptografia em repouso e em trânsito | OK | — | Padrão do Supabase e da Vercel; TLS | — |
| L3 | Backup diário do banco com retenção conhecida | FALTA | Crítica | Organização no plano **Free**: sem backup automático. A política promete apagar "cópias de segurança" num prazo que não existe | S0 |
| L4 | Cópia independente dos arquivos (áudio original, QR, PDFs) | FALTA | Crítica | O backup do banco não inclui o Storage. Erro, conta invadida ou bug de exclusão apaga a voz que não se grava de novo | S1 |
| L5 | Restauração ensaiada, com RPO e RTO | FALTA | Alta | Nunca ensaiada | S1 |
| L6 | Produção fora do risco de pausa e dos limites do plano grátis | FALTA | Alta | Projeto Free pode ser pausado por inatividade; o QR impresso depende dele para sempre | S0 |
| L7 | Hospedagem em plano que permite uso comercial | VERIFICAR | Alta | T39 prevê Hobby na onda 1 e Pro antes do 1º pagante; Hobby também guarda pouco log | S0 |
| L8 | Áudio original, QR e exportações imutáveis | OK | — | Guardas no banco; GUC só na exclusão (T64) | — |

### M. Registro, monitoramento e incidentes

| ID | Controle | Status | Gravidade | Evidência | Prompt |
| --- | --- | --- | --- | --- | --- |
| M1 | Trilha de eventos (quem, papel, ação, livro, quando) só com ids | OK | — | `lib/eventos.ts` é a única porta | — |
| M2 | Ações do admin registradas | PARCIAL | Baixa | A exclusão grava o admin; abrir a página de um cliente (`/admin/aderencia/[livro]`) não grava | S10 |
| M3 | Erro do servidor registrado sem dado pessoal | OK | — | Rota-padrão, tipo e digest | — |
| M4 | Logs sem dado pessoal | OK | — | 22 `console.*`, todos só com códigos | — |
| M5 | Alerta de anomalia de segurança | FALTA | Média | Há alertas de operação (fila, gasto, cotas); nenhum de segurança (rajada de token inválido, token errado no webhook, entrada de admin) | S10 |
| M6 | Logs guardados tempo suficiente para investigar | FALTA | Média | Plano Hobby guarda pouco log; sem drenagem | S10 |
| M7 | Plano de resposta a incidentes com prazos | OK | — | `docs/lgpd/roteiros.md` §3 (conter, avaliar, comunicar em 3 dias úteis) | — |
| M8 | Registro de incidentes guardado 5 anos, em lugar privado | PARCIAL | Média | O roteiro manda anotar no próprio arquivo, num repositório público | S10 |
| M9 | Canal para reportar falha de segurança | FALTA | Baixa | Inexistente | S10 |
| M10 | Simulação de incidente | FALTA | Baixa | Nunca feita | S10 |

### N. Desenvolvimento e cadeia de suprimentos

| ID | Controle | Status | Gravidade | Evidência | Prompt |
| --- | --- | --- | --- | --- | --- |
| N1 | Lockfile e versões críticas fixas | OK | — | `next 16.4.6`, `sharp 0.35.5`, `client-zip 2.5.1` | — |
| N2 | Dependências sem falha explorável | PARCIAL | Baixa | 1 crítica (`cross-spawn`, só Windows, transitiva via OpenTelemetry do Inngest) e 5 moderadas (glob, minimatch, gaxios); sem impacto na Vercel, mas nada avisa da próxima | S8 |
| N3 | Alertas e atualizações automáticas de dependência | FALTA | Média | Dependabot desligado | S0, S8 |
| N4 | Branch principal protegida | FALTA | Média | Sem proteção nem rulesets | S8 |
| N5 | CI com lint, tipos, testes (RLS no PGlite) e build em todo PR | FALTA | Média | Inexistente; só o build da Vercel | S8 |
| N6 | Análise estática e varredura de segredos | PARCIAL | Baixa | Secret scanning e push protection ligados; sem CodeQL | S8 |
| N7 | Revisão de segurança em schema, RLS e token | OK | — | Revisor `egm:egm-design` | — |
| N8 | Framework e libs com correções de segurança | OK | — | `12e74f0`, `6cee8b3` | — |
| N9 | Teste de intrusão antes do lançamento amplo | FALTA | Baixa | Faz sentido depois de clientes pagantes | depois |

### O. Domínio, e-mail e borda

| ID | Controle | Status | Gravidade | Evidência | Prompt |
| --- | --- | --- | --- | --- | --- |
| O1 | Domínio pago por anos, renovação automática, titular e herdeiro anotados | FALTA | Alta | Pendências abertas em `docs/decisoes/dominio.md`; o domínio vencer cala todos os QR impressos | S0 |
| O2 | DNSSEC, trava de transferência e 2FA no registro.br | VERIFICAR | Alta | Domínio sequestrado = página falsa atrás de todo QR impresso | S0 |
| O3 | Sem subdomínio pendurado | OK | — | `app.` e `ouvir.` ligados ao projeto | — |
| O4 | SPF, DKIM e DMARC no domínio de envio | VERIFICAR | Média | Resend verificado (SPF e DKIM); DMARC desconhecido. Sem ele, qualquer um manda "link de acesso" em nome da Ecoa | S0 |
| O5 | Firewall com regras próprias | FALTA | Média | Nenhuma configuração própria encontrada | S5 |
| O6 | Deploys de preview atrás de login | OK | — | `ssoProtection: all_except_custom_domains` | — |
| O7 | Webhook aceita só quem tem o token | OK | — | Token em tempo constante; estado sempre da API | — |

### P. Pagamentos

| ID | Controle | Status | Gravidade | Evidência | Prompt |
| --- | --- | --- | --- | --- | --- |
| P1 | Cartão nunca passa pela Ecoa | OK | — | Checkout do Asaas | — |
| P2 | Aviso autenticado; estado sempre da API | OK | — | `lib/pagamento/aviso.ts` | — |
| P3 | Nome e CPF não ficam na Ecoa | OK | — | Vão direto ao Asaas | — |
| P4 | Valor definido no servidor | OK | — | `valorCentavos` do servidor | — |
| P5 | Sandbox separado da produção | OK | — | `ASAAS_EMAILS_TESTE` | — |

### Q. Pessoas, contas e agentes

| ID | Controle | Status | Gravidade | Evidência | Prompt |
| --- | --- | --- | --- | --- | --- |
| Q1 | Verificação em duas etapas em todas as contas-mestras | VERIFICAR | Crítica | GitHub, Vercel, Supabase, Google (o e-mail do fundador recupera tudo), Resend, Inngest, Anthropic, ElevenLabs, Asaas, registro.br | S0 |
| Q2 | Continuidade se o fundador sumir (cofre de senhas, acesso de emergência) | FALTA | Alta | O produto promete voz para sempre; hoje uma pessoa tem todas as chaves | S0 |
| Q3 | Agentes de IA com menor privilégio em produção | PARCIAL | Média | Sessões do Claude Code têm o MCP do Supabase de produção com `execute_sql` e `apply_migration`, e Vercel e Resend com escrita. Esta auditoria rodou só leitura | S7 |
| Q4 | Contas da empresa separadas das pessoais | PARCIAL | Baixa | Tudo no Gmail pessoal | S0 |
