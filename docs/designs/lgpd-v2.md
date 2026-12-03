# Controlador, registro, RIPD e política v2 (S6)

Este é o design do prompt S6 de `docs/prompts.md`. Ele responde à auditoria de 01/12/2026, controles A1 a A11, B6 e C7. Mexe em termos versionados, em aceite e no schema de retenção, por isso passou pelo EGM: 2 revisores, uma rodada (seção 14).

**Estado: aprovado pelo Guilherme em 03/12/2026** (seção 12: sim para 1, 2, 3 e 5; no item 4, os registros ficam para sempre, sem identificar pessoa depois de 90 dias). Decisões P89, T71 e o prompt S7 (seção 13).

Este documento não traz nenhum dado pessoal do controlador, porque o repositório é público. Nome completo, CPF e endereço entram só como variáveis da Vercel de produção (seção 5).

## 1. Problema

- **A1 e A2: ninguém é identificado.**
  - Os termos publicados (v1) dizem "Ecoa Memórias", sem pessoa nem documento, e não nomeiam o encarregado.
  - O Decreto 7.962/2013 (art. 2º) exige de quem vende pela internet nome, CPF ou CNPJ e endereço físico e eletrônico.
  - A LGPD (art. 41) exige que a identidade e o contato do encarregado sejam públicos.
- **A5: falta a base legal.** A v1 lista as finalidades, mas não diz a base legal de cada uma.
- **A7: promessas sem lastro.** A v1 afirma "cláusulas-padrão da ANPD" e "não usados para treinar modelos", mas nenhum contrato foi conferido.
- **A8: dados sem prazo.** A v1 não tem prazo de guarda para tudo, e nada diz por quanto tempo ficam `events` e `ai_usage`.
- **B6: pedido sem registro.** O pedido do titular que chega por e-mail não fica registrado em lugar nenhum. Não há como provar que foi respondido no prazo.
- **A3 e A4: faltam os documentos obrigatórios.** Não existe registro das operações nem relatório de impacto (RIPD). E o tratamento é de alto risco:
  - voz de idoso;
  - conteúdo que pode revelar saúde e religião;
  - IA fora do Brasil.
- **C7 e portão 1: a v1 ficou para trás.** Ela não fala do sim do autor (P88), do áudio enviado pelo filho, das vozes de terceiros nem da mensagem de criança.

## 2. Pré-requisitos (situação em 03/12)

| Pré-requisito | Situação | O que este design faz |
| --- | --- | --- |
| Controlador | **Guilherme, pessoa física** (T70). Nome e endereço já informados. O CPF não foi informado nesta sessão | Nome, CPF e endereço vêm de variáveis da Vercel de produção, nunca do repositório (seção 5) |
| Encarregado | Guilherme | O nome é o mesmo do controlador |
| Caixa `privacidade@` | **Não conferida.** Esta sessão não tem DNS para testar. Nenhum e-mail para `privacidade@` aparece no Gmail. O Guilherme informou o Gmail pessoal | Pergunta 2 (seção 12) |
| DPAs aceitos (S0 §7) | **Não conferidos.** Nenhum item do checklist está marcado | A v2 deixa de se apoiar em cláusulas-padrão: a transferência passa a se apoiar no art. 33, VIII e IX (seção 6.3). A sessão de construção confere, na página pública de cada operador, o país, o uso para treino e o prazo. O que não for conferido não entra no texto |
| Data da revisão jurídica | Não existe | Pergunta 1 (seção 12). Não se escreve uma data de revisão que não aconteceu |

## 3. Achados da exploração que mudam o texto do prompt

1. **O banco não tem backup nenhum.**
   - O Supabase está no plano Free (organização conferida pelo MCP), que não faz cópia diária do banco. O R2 (T65) copia só os arquivos.
   - Por isso a política diz "cópias do banco, quando houver, em até 7 dias" (7 dias é o prazo do plano Pro). A T39 já manda migrar para o Pro antes do 1º cliente pagante.
   - A falta de backup do banco é um risco à parte, fora do S6, e vira uma linha no S0 §9.
2. **Os leads da landing estão nos EUA.**
   - O projeto Supabase da landing (`ecoa-memorias`) fica em `us-east-1`.
   - A tabela `leads` guarda nome, WhatsApp, nome da capa (o nome do autor, que é dado de terceiro), UTM e hash do IP.
   - É uma transferência internacional que nenhuma política cobre hoje. Hoje há 1 linha: a recomendação é migrar para São Paulo (seção 10.3).
3. **A transferência internacional passa a ter duas bases** (art. 33), em vez de cláusulas-padrão que talvez nem existam:
   - **Consentimento específico e em destaque (art. 33, VIII)**, para os dados do autor e da família. O texto v3 do sim do autor diz "guardar a sua voz e escrever o texto com ajuda de inteligência artificial, de empresas fora do Brasil" (P88). Isso cobre a IA e a cópia de segurança. A frase da mensagem (`/m`) já cita os Estados Unidos.
   - **Execução do contrato (art. 33, IX, combinado com o art. 7º, V)**, só para os dados de quem é parte do contrato: o responsável e os co-facilitadores. Cobre hospedagem, fila, e-mail e login.
   - Se o DPA de um operador trouxer as cláusulas da ANPD (Resolução CD/ANPD 19/2024), a sessão de construção acrescenta a frase para aquele operador.
4. **`qr_consultas` e `portas_consultas` já duram 2 h**, pela varredura (`qr-contadores` e `portas-contadores`). Só entram na tabela de prazos.
5. **O Marco Civil não obriga pessoa física.** O art. 15 (guardar os registros de acesso por 6 meses) vale para pessoa jurídica. Com o CNPJ, passa a valer, e hoje os logs da Vercel duram de 1 h a 1 dia. Fica como gatilho no registro de operações, não como código agora.
6. **Eventos de um livro não podem sumir com o livro vivo** (revisor de código).
   - `lib/aderencia/dados.ts:83,147` e `lib/evals/dados.ts:158-171` leem o histórico inteiro do livro: funil, linha do tempo e coorte.
   - Por isso, **`events` com livro ficam enquanto o livro existir** e saem na exclusão, como já acontece.
   - Decisão do Guilherme (03/12): os registros ficam para sempre. `ai_usage` só tem ids e números e sai com o livro. Em `events` sem livro, o único dado que identifica alguém é `ator_id`: ele vira nulo depois de 90 dias (minimização, art. 6º, III) e o resto do registro fica.
7. **`events` e `ai_usage` não têm guarda de imutabilidade** (conferido: nenhum gatilho em `events`). `ai_usage` é filha de `stories` e `recordings`: o `on delete restrict` vai dela para eles. Apagar linhas dela é seguro.
8. **Hoje a prova da exclusão some junto com o livro.**
   - A execução apaga os `events` do livro, e o pedido vive em colunas de `books`, que também some.
   - A tabela de pedidos do titular (seção 8) passa a ser essa prova. Por isso ela não tem `book_id` nem chave estrangeira.
9. **A varredura não é diária.** `varreduraFn` roda a cada 15 min (`lib/inngest/funcoes.ts:358`). Os passos diários filtram a hora UTC dentro do próprio passo (`:510`, `:534`). A retenção segue o mesmo padrão.

## 4. Escopo

**Entra:**

1. **Termos e política v2** (`lib/termos/v2.ts`):
   - a identificação de quem vende e do encarregado, fora do texto versionado;
   - a base legal por finalidade;
   - os operadores, com o país e a base da transferência;
   - os prazos de guarda;
   - o que o portão 1 decidiu.

   A versão sobe nos dois lados (`TERMOS_VERSAO = 2` e `privado.termos_versao()` = 2), então todo mundo aceita de novo na próxima entrada (P85), pela tela `/aceitar` que já existe. Essa tela ganha uma linha para quem não concorda (seção 6.6).
2. **Registros para sempre, sem pessoa:** uma vez por dia, `events` sem livro com mais de 90 dias perdem o `ator_id`. Nada é apagado.
3. **Registro de pedidos do titular e do consumidor**:
   - 2 tabelas só insert, com prazo por tipo;
   - ligado às portas que já existem (exclusão P87, revogação P88) e ao fim do job de exclusão;
   - a tela `/admin/pedidos`.
4. **Documentos sem dado pessoal**: `docs/lgpd/registro-de-operacoes.md`, `docs/lgpd/ripd.md` e `docs/lgpd/landing.md` (A11).

**Não entra:**

- Apagar pagamentos depois de 5 anos. O primeiro vence em 2031; fica uma linha no registro de operações.
- A AssemblyAI na política, porque ela não está ligada. Ligar exige a v3.
- O backup do banco (achado 3.1), que vai para o S0 §9.
- Guardar os registros de acesso por 6 meses (achado 3.5), que só vale com CNPJ.
- Exigir o sim do autor antes da IA processar um áudio enviado pelo responsável. É mudança de produto (pergunta 5): se aprovada, vira um prompt próprio.
- O código da landing, que fica em outro repositório: o S6 entrega só a lista.

## 5. Quem vende e encarregado, fora do texto versionado

O bloco de identificação não fica dentro de `v2.ts`. Ele é desenhado por `TelaDocumento` (`components/telas/tela-documento.tsx`), que hoje já mostra "Controlador e encarregado" nas duas páginas. Assim, trocar o endereço ou passar a CNPJ não muda o hash nem o que a pessoa aceitou.

**De onde vêm os dados:**

- `lib/termos/controlador.ts` passa a exportar `controlador()`, que lê `lib/env-controlador.ts` (zod, só servidor, sem `NEXT_PUBLIC_`).
- O e-mail do encarregado continua constante no código: `privacidade@ecoa-memorias.com.br` (pergunta 2).

| Variável (só **Production**) | Formato | Onde aparece |
| --- | --- | --- |
| `CONTROLADOR_NOME` | nome completo | `/termos` ("Quem vende") e `/privacidade` ("Controlador e encarregado") |
| `CONTROLADOR_CPF` | `000.000.000-00`, com os dígitos verificadores conferidos pelo zod | só em `/termos` (Decreto 7.962, art. 2º, I) |
| `CONTROLADOR_ENDERECO` | rua, número, bairro, cidade, UF | `/termos` e `/privacidade` |

**Como a tela muda:** as props de `TelaDocumento` ganham `cpf` e `endereco` opcionais, e cada página passa só o que mostra. Os usos atuais mudam juntos:

- `app/termos/page.tsx:18`;
- `app/privacidade/page.tsx:20`;
- `vitrine.tsx:1312`, que usa um controlador fictício.

**Regras:**

- **Em produção, sem as variáveis, o build falha** (`VERCEL_ENV=production`), com mensagem clara. É melhor não publicar do que publicar termos sem identificação.
- **Em preview e dev,** a página mostra "(preenchido em produção)". As variáveis não vão para o Preview: cada branch de um repositório público geraria mais uma cópia com o CPF.
- **Trocar uma variável exige novo deploy,** porque as páginas são estáticas.

**Por que variável e não arquivo:** o histórico do Git é público e eterno. Se o endereço mudar, o arquivo antigo não fica no histórico. Isso não vale para arquivos da web e crawlers, que guardam a página publicada (pergunta 3).

## 6. Texto v2

O texto fica em `lib/termos/v2.ts`, com o cabeçalho "Versão 2, {data}". A sessão de construção escreve o texto a partir desta estrutura, na régua do avô: frases curtas, sem juridiquês onde der. A v1 continua no arquivo dela, sem edição.

### 6.1 Termos: o que muda da v1

- **"Quem vende":** o bloco da seção 5, desenhado pela tela. Inclui "pessoa física até a abertura da empresa; quando houver CNPJ, esta página muda e avisamos".
- **"Direito de arrependimento":**
  - 7 dias a partir da contratação (CDC, art. 49);
  - pelo e-mail de privacidade, com confirmação de recebimento em até 5 dias (Decreto 7.962, art. 4º);
  - o pedido entra no registro (seção 8, tipo `arrependimento`).
- **"O conteúdo é da família":** acrescenta que quem grava avisa as outras pessoas que falam na gravação (vozes de terceiros).
- **"Lei e foro":** fica o foro do domicílio do consumidor (CDC, art. 101, I), sem foro de eleição.
- **O resto da v1 fica igual na substância.**

### 6.2 Base legal por finalidade (A5)

| Finalidade | Dados | Base (LGPD) |
| --- | --- | --- |
| Criar a conta e o livro, convidar, montar e imprimir | e-mail, nome, papel, conteúdo do livro | Execução de contrato com o responsável (art. 7º, V) |
| Gravar, guardar e transcrever a voz do autor e escrever o texto com IA | voz, transcrição e texto, que podem revelar saúde, religião e outros dados sensíveis | Consentimento específico do autor (art. 11, I), dado por ele mesmo no link ou no "Passe o celular" (P88). Pode ser revogado a qualquer momento |
| Áudio já gravado que o responsável envia (WhatsApp, arquivo) | voz do autor | **Não é uma base própria.** O responsável declara que o autor sabe e concorda (P41). Se o livro já tem o sim do autor, vale o sim. Se não tem, a política diz com todas as letras que a Ecoa depende da declaração do responsável e explica como o autor pede para apagar. Esse é um risco residual alto no RIPD (pergunta 5) |
| Mensagens da família (`/m`) e causos (`/f`) | texto, voz e nome de quem envia | Consentimento de quem envia (art. 7º, I; art. 11, I). Mensagem com criança: declaração do pai, da mãe ou do responsável legal (art. 14, §1º) |
| Compra e cobrança | e-mail; nome e CPF só no Pix, que ficam no Asaas | Execução de contrato (art. 7º, V). O Asaas é o controlador do pagamento |
| Guardar o pagamento por 5 anos | e-mail, valor e data | Obrigação legal (art. 7º, II): imposto de renda da pessoa física |
| Provar o aceite, o consentimento e a resposta ao titular | versão, data, origem, ids | Exercício regular de direitos e ônus da prova (art. 7º, VI; art. 8º, §2º; art. 37) |
| Resumo semanal por e-mail | e-mail e números do livro | Legítimo interesse (art. 7º, IX), com descadastro em 1 clique (P63) |
| Segurança: limite por rede, verificação de robô, registros de erro | hash da rede (sem IP) e ids | Legítimo interesse (art. 7º, IX) |
| Medir qualidade e custo (evals, aderência, alertas ao admin) | só ids e números | Legítimo interesse (art. 7º, IX). Abrir o texto de uma história pede o consentimento do responsável, livro a livro (P68) |
| Cópia de segurança dos arquivos | os arquivos do livro | Execução de contrato para o responsável. Para a voz do autor e as mensagens, o mesmo consentimento das linhas acima |
| Lista de interesse do site (landing) | nome, WhatsApp, nome da capa e origem da visita | Procedimentos preliminares ao contrato, a pedido de quem preencheu (art. 7º, V) |

### 6.3 Com quem compartilhamos (A7)

A tabela traz, para cada operador, o que ele recebe, o país e a base da transferência. A coluna "Conferir" lista o que a sessão de construção confirma na página pública do operador antes de escrever. O que não for confirmado sai do texto.

| Operador | Recebe | País | Base da transferência | Conferir |
| --- | --- | --- | --- | --- |
| Supabase (app) | banco e arquivos | Brasil (São Paulo) | sem transferência | — |
| Gráfica parceira | PDF do livro (miolo e capa) | Brasil | sem transferência | nome e cidade, conforme o contrato com a gráfica |
| Vercel | servidor do site (funções em São Paulo, `gru1`) e registros de acesso | EUA (empresa), com entrega pelo mundo | art. 33, IX (responsável); art. 33, VIII (autor e família) | prazo dos registros |
| Anthropic | texto da transcrição | EUA | art. 33, VIII | se não treina com dados da API; prazo de retenção |
| ElevenLabs | áudio das histórias e das mensagens | EUA (conferir se processa na UE) | art. 33, VIII | **se usa o áudio para treinar** e se há opção de não reter. Se treinar por padrão: desligar antes de publicar, ou dizer na política |
| Inngest | só ids e tempos (T36) | EUA | art. 33, IX | — |
| Resend | e-mail, assunto e corpo com link | EUA | art. 33, IX | prazo dos registros |
| Google | login (nome e e-mail da conta Google) | EUA | art. 33, IX | — |
| Cloudflare | cópia de segurança dos arquivos (R2, leste da América do Norte, T65) e verificação de robô (Turnstile) | EUA | art. 33, IX (responsável); art. 33, VIII (autor e família) | — |
| Asaas | nome, CPF e pagamento | Brasil | controlador próprio, sem transferência | — |

**Frases fixas da seção:**

- "O WhatsApp é usado pela família para combinar e enviar links; a Ecoa não recebe nem lê essas conversas."
- "A exclusão na Ecoa não alcança o que cada empresa guarda pelo prazo dela; o prazo de cada uma está no link ao lado do nome."

**O que a v2 não diz:** "cláusulas-padrão da ANPD", sem o DPA que as traga.

**Leads da landing:**

- Se a migração para São Paulo (seção 10.3) não acontecer antes da publicação, entra uma linha "Supabase (lista de interesse do site), EUA, art. 33, IX".
- O nome da capa (o nome do autor) não tem base nos EUA. Até a migração, a landing deixa de gravar `capa_nome`.

### 6.4 Por quanto tempo guardamos (A8)

| Dado | Prazo |
| --- | --- |
| Conteúdo do livro (áudio, textos, fotos, mensagens, causos e QR) | Enquanto o livro existir. Com o plano vencido, o livro vira somente leitura e o QR continua tocando (P4) |
| Registros de uso do livro (eventos) | Enquanto o livro existir |
| Exclusão por pedido | 7 dias de carência. O banco sai na execução e os arquivos em até 3 h. **As cópias de segurança dos arquivos saem em até 31 dias** (T65). As cópias do banco no Supabase, quando houver, em até 7 dias |
| Conta de quem ajuda | Enquanto a pessoa for membro de algum livro. Sem livro, é apagada a pedido (roteiro 2) |
| Aceite dos termos e sim do autor | Enquanto a conta ou o livro existir, porque é a prova |
| Pagamento | 5 anos depois do pagamento (fiscal), mesmo com o livro excluído |
| Compra não paga | 90 dias (`DIAS_RETENCAO_COMPRA`) |
| Custo da IA por gravação (só ids e números) | Enquanto o livro existir |
| Registros de sistema sem livro (erros e segurança) | Para sempre; depois de 90 dias, sem nada que identifique a pessoa |
| Contadores por rede (QR e portas) | 2 horas |
| Pedidos do titular | Para sempre e sem dado pessoal (só tipo, datas e ids), porque são a prova de que respondemos |
| Lista de interesse do site | 12 meses sem compra (seção 10.3) |

### 6.5 O que o portão 1 decidiu (C7)

- **O sim do autor:**
  - quem decide é o próprio autor, no link ou com o celular na mão ("Passe o celular");
  - ele pode desistir a qualquer momento, escrevendo para o encarregado;
  - desistir para as gravações na hora e abre o pedido de exclusão do livro (P88, roteiro 5);
  - se o autor não tiver condição de decidir, quem decide é o curador ou o procurador.
- **Áudio enviado pelo filho:** a linha 3 da seção 6.2, sem enfeite.
- **Vozes de terceiros:** quem grava avisa quem mais fala. A pessoa pode pedir para cortar o trecho, como pedido de correção.
- **Mensagem de criança:** só com a declaração do pai, da mãe ou do responsável legal.
- **Seus direitos:**
  - os direitos do art. 18, e o de se opor (art. 18, §2º);
  - o e-mail do encarregado;
  - o prazo de 15 dias;
  - o direito de reclamar na ANPD.

### 6.6 Quem não concorda com a v2

O portão de aceite (P85) continua. A tela `/aceitar` ganha uma linha embaixo do botão:

> Não concorda? Escreva para {e-mail}: você recebe uma cópia de tudo ou pede a exclusão, e devolvemos o valor proporcional se quiser encerrar.

Os direitos do art. 18 continuam acessíveis pelo e-mail, sem depender do aceite. O texto do reembolso fica para a revisão jurídica.

## 7. Registros sem pessoa no banco (A8)

- **Números em `lib/config.ts`:** `ANONIMIZAR_EVENTOS_SISTEMA_DIAS = 90` e `PRAZO_TITULAR_DIAS = 15`.
  - Os dois são espelhados em `privado.*()` e conferidos pelo `it.each` de `supabase/tests/config-banco.test.ts`.
  - `PRAZO_CONSUMO_DIAS = 5` e `ALERTA_TITULAR_DIAS = 3` também ficam em `lib/config.ts`. O 5 é espelhado. O 3 é só de tela.
- **A função `servico_retencao()`** (só `service_role`) põe `ator_id = null` em blocos de até 5.000 linhas por chamada e devolve só a contagem. Não apaga nada.
- **Quando roda:** num passo novo, `retencao`, da varredura (`lib/inngest/funcoes.ts`), com o mesmo portão de hora dos passos diários: só quando a hora UTC é 7 e o minuto é menor que 15. O retorno da varredura ganha o campo `retencao`.
- **O que ela não toca:** `ai_usage`, `aceites`, `autor_consentimentos`, `payments`, `payment_attempts`, `titular_*` e `events` com livro.

## 8. Pedidos do titular e do consumidor (B6)

### 8.1 As tabelas

São **duas tabelas só insert.** O prompt pede só insert, então a resposta é uma linha nova, não um update.

**`titular_pedidos`:**

| Coluna | O que guarda |
| --- | --- |
| `tipo` | um destes: `acesso` (inclui a confirmação), `correcao`, `exclusao` (inclui anonimização e bloqueio), `portabilidade`, `informacao` (com quem compartilhamos, o que acontece se não consentir), `revogacao`, `oposicao`, `arrependimento` |
| `origem` | `app` ou `email` |
| `livro_id` | opcional e **sem chave estrangeira**: a prova sobrevive à exclusão, e depois dela o id não aponta para dado nenhum |
| `chegou_em` | **o dia em que o e-mail chegou**, não o dia em que foi registrado |
| `verificacao` | obrigatória quando a origem é `email` e o tipo é `exclusao` ou `revogacao`. Diz como o admin confirmou quem é a pessoa (roteiro 1): `dado_do_livro`, `responsavel` ou `documento`. Sem texto livre |
| `registrado_por` e `registrado_em` | quem registrou e quando. `registrado_por` é um uuid sem chave estrangeira, porque `on delete set null` seria um update |

**`titular_respostas`:** uma por pedido, com o desfecho (`atendido`, `cancelado` ou `recusado`), `respondido_em` e `respondido_por` (nulo quando é o sistema que fecha).

**Prazo:** `chegou_em` mais `PRAZO_TITULAR_DIAS` (15 dias, art. 19, II). Para `arrependimento`, mais `PRAZO_CONSUMO_DIAS` (5 dias, Decreto 7.962, art. 4º, parágrafo único). É calculado na leitura, não guardado. A lista destaca os que vencem em até 3 dias e os que já venceram.

### 8.2 Guardas

- **O gatilho `privado.titular_imutavel` recusa update, delete e truncate sempre,** inclusive com o GUC da exclusão.
  - A coluna se chama `livro_id` de propósito. A regra do `lgpd.test.ts` (guarda em tabela com `book_id` precisa da porta da exclusão) não se aplica aqui.
  - O teste novo confere que excluir um livro não apaga os pedidos dele.
- **Privilégios:**
  - nada para `public`, `anon`, `authenticated` e `porta_autor`;
  - `service_role` só com `select, insert`, no padrão de `aceites` (`20261204120000_lgpd.sql:20-22`);
  - funções novas em `privado` com `revoke` explícito.
- **RLS:** ligada, sem nenhuma política.

### 8.3 Quem grava

| Momento | Pedido | Resposta |
| --- | --- | --- |
| Responsável pede a exclusão no app (`pedir_exclusao`), só quando o pedido é novo | `exclusao`, `app` | — |
| Responsável cancela (`cancelar_exclusao`) | — | `cancelado` em todos os pedidos de exclusão abertos do livro |
| Admin registra uma exclusão (`admin_pedir_exclusao`), **sempre**, mesmo com um pedido do app já aberto (é outra pessoa com outra data) | `exclusao`, `email`, com `chegou_em` e `verificacao` | — |
| Admin cancela (`admin_cancelar_exclusao`) | — | `cancelado` em todos os abertos |
| Admin revoga o sim do autor (`admin_revogar_consentimento_autor`), só se ainda não estava revogado | `revogacao`, `email`, com `chegou_em` e `verificacao` | `atendido` na hora |
| **Fim do job de exclusão** (passo `registrar` de `lib/inngest/excluir.ts`, depois da 2ª varredura do Storage): chama `servico_titular_exclusao_concluida(livro)` | — | `atendido` em todos os abertos. Se o job falhar antes, o pedido fica aberto e aparece vencendo no admin |
| Admin registra um pedido por e-mail em `/admin/pedidos` (todos os tipos, menos exclusão de livro inteiro e revogação) | o tipo escolhido, `email` | quando o admin toca *Respondido* |

**Exceções:**

- A exclusão de um livro inteiro e a revogação continuam em `/admin/exclusoes`. O formulário de `/admin/pedidos` diz isso numa linha.
- `admin_responder_pedido_titular` recusa um pedido de `exclusao` com livro, porque só o job fecha esse.
- A data de chegada não pode ser no futuro. Não há limite para o passado: um pedido registrado com atraso aparece como vencido, que é a verdade.

### 8.4 A tela `/admin/pedidos`

Exige `exigirAdmin()`. Fica em `components/telas/tela-admin-pedidos.tsx` e entra no styleguide.

- **A lista:** os pedidos abertos, ordenados pelo prazo. Os que vencem em 3 dias ou já venceram ficam em destaque, com "vence em 2 dias" ou "venceu há 1 dia". Abaixo, os respondidos dos últimos 90 dias e um link *Ver todos*, que mostra o histórico completo (`p_todos`).
- **A ação principal:** *Registrar pedido* (tipo, dia em que chegou, livro opcional e, quando cabe, a verificação).
- **Em cada pedido aberto:** o botão *Respondido* (atendido ou recusado).
- **Estado vazio:** "Nenhum pedido aberto." e o botão *Registrar pedido*.
- **Na home do admin:** um link com a contagem dos que vencem em 3 dias.

## 9. SQL

Migration `supabase/migrations/20261208120000_lgpd_v2.sql`:

```sql
-- LGPD v2 (S6): versão 2 dos termos, retenção e pedidos do titular (P89, T71).
-- Design: docs/designs/lgpd-v2.md. Reversão: supabase/reversao/20261208120000_lgpd_v2.down.sql.

-- ── 1. Termos v2: todo mundo aceita de novo (P85) ─────────────────────────────
create or replace function privado.termos_versao() returns smallint
  language sql immutable set search_path = '' as $$ select 2::smallint $$;

-- ── 2. Registros para sempre, sem pessoa (A8): events sem livro perdem o ator ──
create function privado.anonimizar_eventos_sistema_dias() returns integer
  language sql immutable set search_path = '' as $$ select 90 $$;

create index events_sistema_com_ator on public.events (criado_em)
  where book_id is null and ator_id is not null;

-- Em blocos: a 1ª execução não pega o atraso inteiro numa transação só.
create function public.servico_retencao() returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  update public.events set ator_id = null where id in (
    select id from public.events
    where book_id is null and ator_id is not null
      and criado_em < now() - make_interval(days => privado.anonimizar_eventos_sistema_dias())
    limit 5000);
  get diagnostics n = row_count;
  return n;
end $$;

-- ── 3. Pedidos do titular (B6): só insert, sobrevivem à exclusão ──────────────
create function privado.prazo_titular_dias() returns integer
  language sql immutable set search_path = '' as $$ select 15 $$;
create function privado.prazo_consumo_dias() returns integer
  language sql immutable set search_path = '' as $$ select 5 $$;

create table public.titular_pedidos (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('acesso', 'correcao', 'exclusao', 'portabilidade',
    'informacao', 'revogacao', 'oposicao', 'arrependimento')),
  origem text not null check (origem in ('app', 'email')),
  livro_id uuid,          -- sem FK: a prova fica depois que o livro some
  chegou_em timestamptz not null default now(),
  verificacao text check (verificacao in ('dado_do_livro', 'responsavel', 'documento')),
  registrado_por uuid,    -- sem FK: "on delete set null" seria um update
  registrado_em timestamptz not null default now(),
  check (chegou_em <= registrado_em + interval '5 minutes'),
  check (origem <> 'email' or tipo not in ('exclusao', 'revogacao') or verificacao is not null)
);
create index titular_pedidos_livro on public.titular_pedidos (livro_id) where livro_id is not null;

create table public.titular_respostas (
  pedido_id uuid primary key references public.titular_pedidos (id) on delete restrict,
  desfecho text not null check (desfecho in ('atendido', 'cancelado', 'recusado')),
  respondido_em timestamptz not null default now(),
  respondido_por uuid     -- nulo quando o sistema fecha
);

alter table public.titular_pedidos enable row level security;
alter table public.titular_respostas enable row level security;
revoke all on public.titular_pedidos, public.titular_respostas
  from public, anon, authenticated, porta_autor, service_role;
grant select, insert on public.titular_pedidos, public.titular_respostas to service_role;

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

-- Fecha TODOS os pedidos de exclusão abertos do livro.
create function privado.titular_fechar_exclusao(p_livro uuid, p_desfecho text, p_por uuid)
returns integer language plpgsql set search_path = '' as $$
declare n integer;
begin
  insert into public.titular_respostas (pedido_id, desfecho, respondido_por)
  select p.id, p_desfecho, p_por from public.titular_pedidos p
  where p.livro_id = p_livro and p.tipo = 'exclusao'
    and not exists (select 1 from public.titular_respostas r where r.pedido_id = p.id);
  get diagnostics n = row_count;
  return n;
end $$;

-- Backfill: pedidos de exclusão já em curso no deploy.
insert into public.titular_pedidos (tipo, origem, livro_id, chegou_em, verificacao, registrado_por, registrado_em)
select 'exclusao', case b.exclusao_origem when 'admin' then 'email' else 'app' end, b.id,
       b.exclusao_pedida_em,
       case when b.exclusao_origem = 'admin' then 'dado_do_livro' end,
       b.exclusao_pedida_por, now()
from public.books b where b.exclusao_pedida_em is not null;

-- 3.1 Portas que já existem passam a registrar.
-- Mudança de comportamento: pedir_exclusao trava a linha do livro (for update) para decidir se é novo.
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

-- Assinatura nova (data de chegada e verificação): a antiga sai.
drop function public.admin_pedir_exclusao(uuid, uuid);
create function public.admin_pedir_exclusao(p_livro uuid, p_admin uuid,
  p_chegou_em timestamptz, p_verificacao text) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  v_em timestamptz;
begin
  if p_chegou_em > now() then
    raise exception 'data_pedido_invalida';
  end if;
  update public.books
  set exclusao_pedida_em = coalesce(exclusao_pedida_em, now()),
      exclusao_pedida_por = case when exclusao_pedida_em is null then p_admin else exclusao_pedida_por end,
      exclusao_origem = 'admin'
  where id = p_livro
  returning exclusao_pedida_em into v_em;
  if v_em is null then
    raise exception 'livro_inexistente';
  end if;
  insert into public.titular_pedidos (tipo, origem, livro_id, chegou_em, verificacao, registrado_por)
  values ('exclusao', 'email', p_livro, p_chegou_em, p_verificacao, p_admin);
  return v_em + make_interval(days => privado.dias_carencia_exclusao());
end $$;

create or replace function public.admin_cancelar_exclusao(p_livro uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.books set exclusao_pedida_em = null, exclusao_pedida_por = null, exclusao_origem = null
  where id = p_livro;
  perform privado.titular_fechar_exclusao(p_livro, 'cancelado', null);
end $$;

drop function public.admin_revogar_consentimento_autor(uuid, uuid);
create function public.admin_revogar_consentimento_autor(p_livro uuid, p_admin uuid,
  p_chegou_em timestamptz, p_verificacao text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_pedido uuid;
begin
  if p_chegou_em > now() then
    raise exception 'data_pedido_invalida';
  end if;
  -- Idempotente: já revogado (e sem sim novo depois) não grava de novo.
  update public.books set autor_consentimento_em = null, autor_consentimento_versao = null,
    autor_consentimento_origem = null, autor_consentimento_revogado_em = now()
  where id = p_livro
    and (autor_consentimento_revogado_em is null or autor_consentimento_em is not null);
  if not found then return false; end if;
  insert into public.autor_consentimentos (book_id, tipo, origem, por)
  values (p_livro, 'revogado', 'admin', p_admin);
  insert into public.titular_pedidos (tipo, origem, livro_id, chegou_em, verificacao, registrado_por)
  values ('revogacao', 'email', p_livro, p_chegou_em, p_verificacao, p_admin) returning id into v_pedido;
  insert into public.titular_respostas (pedido_id, desfecho, respondido_por)
  values (v_pedido, 'atendido', p_admin);
  return true;
end $$;

-- 3.2 Fim do job de exclusão (passo registrar): fecha como atendido.
create function public.servico_titular_exclusao_concluida(p_livro uuid) returns integer
language sql security definer set search_path = '' as $$
  select privado.titular_fechar_exclusao(p_livro, 'atendido', null)
$$;

-- 3.3 Admin (só a chave secreta; a ação confere exigirAdmin antes).
create function public.admin_registrar_pedido_titular(
  p_tipo text, p_chegou_em timestamptz, p_livro uuid, p_verificacao text, p_admin uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if p_tipo = 'revogacao' or (p_tipo = 'exclusao' and p_livro is not null) then
    raise exception 'pedido_pelo_painel_exclusoes';
  end if;
  if p_chegou_em > now() then
    raise exception 'data_pedido_invalida';
  end if;
  insert into public.titular_pedidos (tipo, origem, livro_id, chegou_em, verificacao, registrado_por)
  values (p_tipo, 'email', p_livro, p_chegou_em, p_verificacao, p_admin) returning id into v_id;
  return v_id;
end $$;

create function public.admin_responder_pedido_titular(p_pedido uuid, p_desfecho text, p_admin uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_desfecho not in ('atendido', 'recusado') then
    raise exception 'desfecho_invalido';
  end if;
  if exists (select 1 from public.titular_pedidos
             where id = p_pedido and tipo = 'exclusao' and livro_id is not null) then
    raise exception 'exclusao_fecha_sozinha';
  end if;
  insert into public.titular_respostas (pedido_id, desfecho, respondido_por)
  values (p_pedido, p_desfecho, p_admin);
exception
  when unique_violation then raise exception 'pedido_ja_respondido';
  when foreign_key_violation then raise exception 'pedido_inexistente';
end $$;

create function public.admin_pedidos_titular(p_todos boolean default false)
returns table (id uuid, tipo text, origem text, livro_id uuid, chegou_em timestamptz,
               prazo_em timestamptz, desfecho text, respondido_em timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.id, p.tipo, p.origem, p.livro_id, p.chegou_em,
         p.chegou_em + make_interval(days => case p.tipo when 'arrependimento'
           then privado.prazo_consumo_dias() else privado.prazo_titular_dias() end),
         r.desfecho, r.respondido_em
  from public.titular_pedidos p
  left join public.titular_respostas r on r.pedido_id = p.id
  where p_todos or r.pedido_id is null or r.respondido_em > now() - interval '90 days'
  order by (r.pedido_id is not null), p.chegou_em
$$;

-- ── 4. Privilégios ───────────────────────────────────────────────────────────
revoke all on function privado.anonimizar_eventos_sistema_dias(),
  privado.prazo_titular_dias(), privado.prazo_consumo_dias(), privado.titular_imutavel(),
  privado.titular_fechar_exclusao(uuid, text, uuid)
  from public, anon, authenticated, porta_autor;
revoke all on function public.servico_retencao(), public.servico_titular_exclusao_concluida(uuid),
  public.admin_pedir_exclusao(uuid, uuid, timestamptz, text),
  public.admin_revogar_consentimento_autor(uuid, uuid, timestamptz, text),
  public.admin_registrar_pedido_titular(text, timestamptz, uuid, text, uuid),
  public.admin_responder_pedido_titular(uuid, text, uuid), public.admin_pedidos_titular(boolean)
  from public, anon, authenticated, porta_autor;
grant execute on function public.servico_retencao(), public.servico_titular_exclusao_concluida(uuid),
  public.admin_pedir_exclusao(uuid, uuid, timestamptz, text),
  public.admin_revogar_consentimento_autor(uuid, uuid, timestamptz, text),
  public.admin_registrar_pedido_titular(text, timestamptz, uuid, text, uuid),
  public.admin_responder_pedido_titular(uuid, text, uuid), public.admin_pedidos_titular(boolean)
  to service_role;
-- pedir_exclusao, cancelar_exclusao e admin_cancelar_exclusao: create or replace mantém os grants.
```

**Erros novos,** cada um com frase em `lib/erros-banco.ts`:

- `pedido_imutavel`
- `pedido_pelo_painel_exclusoes`
- `data_pedido_invalida`
- `desfecho_invalido`
- `exclusao_fecha_sozinha`
- `pedido_ja_respondido`
- `pedido_inexistente`

**Quem chama as funções novas:**

- `app/admin/exclusoes/acoes.ts:29,56` passa a mandar `p_chegou_em` e `p_verificacao`. O formulário de `/admin/exclusoes` ganha os dois campos.
- `lib/inngest/excluir.ts`, no passo `registrar`, chama `servico_titular_exclusao_concluida`.

**Reversão `supabase/reversao/20261208120000_lgpd_v2.down.sql`**, em duas formas:

- **Completa (sem nenhum pedido registrado):**
  1. Uma trava confere que não há pedidos.
  2. Recria as 5 funções com o corpo **integral** copiado das migrations `20261204120000_lgpd.sql` (`pedir_exclusao`, `cancelar_exclusao`, `admin_pedir_exclusao(uuid, uuid)` e `admin_cancelar_exclusao`) e `20261206120000_consentimento_autor_conversa.sql` (`admin_revogar_consentimento_autor(uuid, uuid)`), com os grants originais. As funções vêm **antes** dos drops, porque plpgsql não rastreia dependência e uma função nova ficaria apontando para a tabela apagada.
  3. Faz os `drop` das funções, das tabelas e dos índices novos e devolve `privado.termos_versao()` para 1.
- **Parcial (já há pedidos):** a prova fica. Recria só as 5 funções originais e devolve `termos_versao` para 1. As tabelas, a guarda e as funções de leitura do admin ficam.
- **Nos dois casos:** o `ator_id` já anulado não volta (é o objetivo). Contas criadas depois do deploy só têm o aceite da v2, então essas contas veem uma vez a tela de aceite da v1. Os aceites da v2 ficam, porque são só insert.

## 10. Documentos (`docs/lgpd/`, sem dado pessoal)

### 10.1 `registro-de-operacoes.md` (A3, art. 37)

**Uma tabela por operação:**

- gravar e transcrever;
- escrever com IA;
- editar;
- mensagens e causos;
- montar e imprimir (gráfica);
- QR;
- compra;
- resumo semanal;
- segurança (portas, Turnstile, limite por rede);
- evals e aderência;
- backup;
- exclusão e pedidos do titular;
- lista de interesse da landing.

**Colunas:** finalidade, base legal, dados, titulares, operadores, retenção e transferência.

**Gatilhos de revisão, no fim do documento:**

- CNPJ: Marco Civil art. 15, controlador pessoa jurídica, v3;
- AssemblyAI ligada;
- operador novo;
- primeiro pagamento com 5 anos (2031);
- plano Pro do Supabase (backups do banco).

### 10.2 `ripd.md` (A4, art. 38)

1. **Descrição do tratamento e por que é de alto risco:** voz de idoso, conteúdo sensível, IA fora do Brasil e um titular que nem sempre usa o app.
2. **Necessidade e proporcionalidade:** o que não coletamos (IP puro, localização, documento do autor).
3. **Riscos, com probabilidade e impacto:**
   - vazamento de áudio;
   - link do autor encaminhado;
   - a família vê o que o autor não quis;
   - a IA inventa um fato;
   - um operador retém ou treina com os dados;
   - a conta do admin é tomada;
   - perda de arquivos;
   - **perda do banco (sem backup no plano Free)**;
   - robô na compra;
   - **exclusão pedida por e-mail por quem se passa pelo titular**;
   - exclusão feita por uma conta invadida;
   - áudio enviado sem o autor saber.
4. **Medidas já tomadas, com a decisão de cada uma:**
   - T4, T5, T6 e T25: links e RLS;
   - T36 e T44;
   - T64: exclusão, com carência, aviso a todos os membros e verificação registrada;
   - T65: backup;
   - T66: admin com segunda etapa;
   - T67: cabeçalhos;
   - T68 e P88: sim do autor;
   - T69: robôs;
   - P68: evals sem texto.
5. **Riscos residuais e quem aceitou:**
   - **Áudio enviado pelo filho sem o sim do autor (P41 e P88). Gravidade alta**, até a pergunta 5 ser resolvida.
   - O banco sem backup no plano Free.
   - ElevenLabs e Anthropic retêm os dados pelo prazo delas.
   - A publicação sem revisão jurídica, se a pergunta 1 for aprovada.

### 10.3 `landing.md` (A11): o que mudar na landing

A landing é o projeto `ecoa-memorias`, em outro repositório. O S6 entrega só a lista; o código é feito lá.

1. **Uma política só:** `/termos` e `/privacidade` da landing passam a redirecionar (308) para as do app. A landing não tem nenhum texto jurídico próprio.
2. **O aviso do formulário:** a frase ao lado do botão aponta para a política do app e grava em `leads.termos_versao` o número da versão do app ("2"), não a versão própria da landing.
3. **Quem vende, no rodapé:** a landing mostra preço e oferta, então o Decreto 7.962 vale lá também. Nome, CPF e endereço vêm das mesmas variáveis `CONTROLADOR_*`, só em Production no projeto da landing, mais o e-mail do encarregado.
4. **Migrar os `leads` para São Paulo (recomendado).** Criar um projeto em `sa-east-1` e copiar a única linha. Até lá, a landing para de gravar `capa_nome`, que é dado do autor (terceiro), nos EUA (seção 6.3).
5. **Prazo dos leads:** apagar o lead sem compra 12 meses depois de `created_at`. O lead `pago` sai 90 dias depois, porque o pagamento já está no app. Pode ser uma função agendada (pg_cron) ou um passo manual mensal anotado.
6. **O campo `notes`, que é texto livre:** nunca escrever saúde, religião ou outro dado sensível do autor; só o andamento do contato.
7. **O campo `capa_nome`:** a frase do formulário diz que o nome serve para mostrar a capa e combinar o livro.
8. **Contato pelo WhatsApp:**
   - a mensagem diz como parar ("responda PARAR");
   - quando a pessoa pede, o lead é apagado;
   - o pedido entra em `/admin/pedidos` do app, como `oposicao` ou `exclusao`.
9. **Conferir a medição da landing:** Vercel Analytics, pixel e cookies. Se houver pixel de anúncio ou cookie de terceiro, a v2 precisa citar. Isso tem que ser avisado antes da construção.
10. **O botão de compra** aponta para `/comprar` do app (P77, P83), para que o aceite aconteça lá.

## 11. Código e ordem do deploy

**Arquivos que mudam:**

- **Termos:** `lib/termos/v2.ts`, `VERSOES[2]` e `TERMOS_VERSAO = 2`, com o hash fixo em `versoes.test.ts`.
- **Controlador:** `lib/env-controlador.ts` e `controlador()`; as props de `TelaDocumento` (`cpf`, `endereco`); `/termos`, `/privacidade` e `vitrine.tsx`.
- **Aceite:** a linha nova em `/aceitar` (seção 6.6).
- **Números:** os de `lib/config.ts` (seção 7).
- **Jobs:** o passo `retencao`, com o portão de hora e o campo no retorno, em `lib/inngest/funcoes.ts`; o passo `registrar` em `lib/inngest/excluir.ts`.
- **Admin:** `/admin/exclusoes`, com a data de chegada e a verificação; `/admin/pedidos` (`page.tsx`, `acoes.ts`) e a tela; o link na home do admin.
- **Banco:** `lib/supabase/tipos.ts`, só com as funções e tabelas novas; `lib/erros-banco.ts`.
- **Mapa:** `docs/mapa.md`, com a rota e o padrão.

**Ordem do deploy** (lição do portão 1):

1. O Guilherme põe `CONTROLADOR_*` na Vercel, só em **Production**.
2. A migration roda num branch do Supabase, conferindo grants, revokes e o `service_role` contra os papéis reais.
3. A migration vai para produção, e o merge vem logo depois. Entre os dois, por alguns minutos, a compra e o convite recusam com `termos_versao_antiga` (o código manda 1 e o banco quer 2), e `/admin/exclusoes` falha por causa da assinatura nova. Com o Asaas ainda em sandbox, não se perde venda real.
4. Só então entra a chave de produção do Asaas (T70).

## 12. Perguntas para o Guilherme

**1. Revisão jurídica.**

- **O que é:** um advogado de LGPD e de consumidor lê os termos, a política e o RIPD e confere duas coisas: se cumprem a lei (LGPD, CDC, Decreto 7.962) e se o texto bate com o que o produto faz.
- **O risco de publicar sem ela:**
  - a probabilidade é baixa nas primeiras semanas: ANPD e Procon agem por reclamação, e com dezenas de clientes isso é raro;
  - o impacto, se acontecer, cai no seu CPF, sem empresa no meio;
  - o erro mais comum em texto feito sem advogado é prometer o que a operação não faz, e este S6 ataca exatamente isso.
- **Recomendo:** publicar a v2 sem revisão, registrar como risco aceito (P89) e marcar a revisão até 31/01/2027 ou antes da 50ª venda, o que vier primeiro. Uma consulta de preço fechado resolve.
- **Não escrevo a data de hoje como data da revisão.** Seria registrar uma revisão que não aconteceu, e é isso que pesa contra você numa reclamação.

**2. E-mail do encarregado.**

- **Recomendo** `privacidade@ecoa-memorias.com.br`, encaminhando para o seu Gmail (Cloudflare Email Routing ou ImprovMX, uns 10 minutos).
- Antes da construção, mande um e-mail de teste e veja chegar.
- O Gmail pessoal direto na página funciona, mas mistura sua caixa com spam e fica preso a você se um dia houver sócio ou empresa.
- O DMARC (S0 §5) já manda relatórios para `privacidade@`.

**3. CPF e endereço na página.**

- O Decreto 7.962 exige os dois para vender como pessoa física. Eles ficam públicos na página e nos arquivos da web, mesmo depois de trocados.
- **Recomendo** publicar agora, lidos das variáveis de produção, sem nada no repositório.
- Se incomodar ter o endereço de casa no site, troque por um endereço comercial (escritório virtual, a partir de uns R$ 50 por mês) **antes** do primeiro deploy com a v2.
- O CPF sai quando houver CNPJ.

**4. Prazos propostos.**

- Registros de sistema: 90 dias.
- Custo da IA: 13 meses.
- Eventos do livro: enquanto o livro existir.
- Lead sem compra: 12 meses.

Ok?

**Resposta (03/12):** os registros ficam para sempre. Aplicado assim: nada é apagado; `events` sem livro perdem o `ator_id` depois de 90 dias; `ai_usage` fica enquanto o livro existir; o prazo do lead (12 meses) fica.

**5. Áudio enviado pelo filho (fora do S6, mas a política depende disso).**

- **O problema:** hoje, num livro sem o sim do autor, um áudio enviado pelo responsável vai para a IA nos EUA só com a palavra do filho. O revisor de segurança apontou, com razão, que isso não é base legal para dado sensível.
- **Recomendo um prompt curto depois do S6:** o áudio enviado fica guardado sem IA (como em P34) até o livro ter o sim do autor, por qualquer caminho. A tela mostra "Falta o sim de {autor}" e o botão *Pedir o sim*.
- **Até lá,** a política diz a verdade (seção 6.2) e o RIPD registra o risco como alto.
- **Aprova abrir esse prompt?**

## 13. Decisões propostas

- **P89. Termos e política v2:**
  - controlador pessoa física, com nome, CPF e endereço vindos de variáveis de produção da Vercel, fora do repositório e fora do texto versionado;
  - encarregado com o e-mail `privacidade@`;
  - base legal por finalidade;
  - transferência pelo art. 33, VIII (autor e família) e IX (quem é parte do contrato), sem citar cláusula que nenhum contrato traga;
  - gráfica na lista de operadores;
  - prazos por tipo de dado;
  - quem não concorda pede cópia ou exclusão por e-mail;
  - publicada sem revisão jurídica, com o risco aceito, e revisão até 31/01/2027 ou até a 50ª venda.
- **T71. Retenção e pedidos do titular:**
  - **Registros para sempre:** nada é apagado. `servico_retencao`, em blocos, uma vez por dia na varredura, põe `ator_id = null` nos `events` sem livro com mais de 90 dias. `events` com livro e `ai_usage` ficam enquanto o livro existir.
  - **Tabelas:** `titular_pedidos` + `titular_respostas`, só insert, sem FK para o livro, imutáveis inclusive na exclusão, e com o `service_role` só com `select, insert`. Cada pedido guarda a data real de chegada e, quando cabe, a verificação de identidade. O prazo é de 15 dias (5 para arrependimento).
  - **Quem grava:** as funções de exclusão e revogação, e o fim do job de exclusão.
  - **Tela:** `/admin/pedidos`, com destaque para o que vence em 3 dias.

## 14. Revisão (uma rodada, 2 revisores em Sonnet, 03/12/2026)

Revisores: `egm:egm-design` (segurança, 12 achados) e `egm:egm-codebase-details` (código, 12 achados). Os dois tiveram escopo fechado: o design e no máximo 5 arquivos.

**Aceitos e já aplicados neste texto:**

- **Os leitores de `events` usam o histórico inteiro** (código 1). `events` com livro saiu da retenção (achado 3.6).
- **O bloco "Quem vende" ficava dentro do texto versionado** (código 2). Agora está fora, nas props de `TelaDocumento` (seção 5).
- **Um pedido por e-mail se perdia quando o app já tinha aberto um, e só um pedido era fechado** (código 3, segurança 8). Agora `admin_pedir_exclusao` grava sempre, e o fechamento pega todos os abertos.
- **Faltava backfill dos pedidos em curso** (código 4, segurança 8). Entrou na migration.
- **A varredura roda a cada 15 min** (código 5). Entraram o portão de hora e o campo no retorno.
- **`tipos.ts` faltava na lista de arquivos, e `rls.test.ts` não precisava mudar** (código 6). Corrigido nas seções 11 e 15.
- **O `service_role` tinha ALL nas tabelas `titular_*`, e as funções `privado` estavam sem revoke** (código 7, segurança 11). Corrigido.
- **O `for update` novo não estava registrado** (código 8). Registrado no SQL.
- **O comentário da reversão era falso, e a reversão deixava funções apontando para tabelas apagadas** (código 9, segurança 3). Agora as funções originais são recriadas na íntegra, antes dos drops, e há uma forma parcial que preserva a prova.
- **Os números espelhados estavam inconsistentes** (código 10). Corrigido na seção 7.
- **Trocar uma variável exige redeploy, e as variáveis não devem ir para o Preview** (código 11, segurança 12). Seção 5.
- **A data de chegada do pedido por e-mail era a do registro** (segurança 4). Agora `p_chegou_em` é obrigatório, sem limite para o passado, a revogação é idempotente e há o histórico completo (`p_todos`).
- **Não se registrava como o admin conferiu quem pediu a exclusão por e-mail** (segurança 5). Entrou a coluna `verificacao`, obrigatória. O aviso aos membros já existe (P87).
- **O pedido era fechado como "atendido" no delete do banco, antes de os arquivos e contas saírem** (segurança 7). Agora fecha no fim do job. O admin não fecha uma exclusão de livro, e a FK inválida ganhou um erro próprio.
- **Faltavam tipos de pedido e o prazo de 5 dias do Decreto** (segurança 9). Entraram `arrependimento`, `oposicao` e `informacao`, com prazo de 5 dias para arrependimento.
- **Gráfica e WhatsApp faltavam, e o art. 33, IX não cobre autor e família** (segurança 10). A gráfica entrou. A frase do WhatsApp entrou. Para autor e família, a base é o art. 33, VIII. A migração dos leads virou a recomendação.

**Aceitos em parte:**

- **A base legal do áudio do filho** (segurança 1). A política não chama mais isso de base legal e o RIPD registra o risco como alto. Bloquear a IA sem o sim do autor contraria P41 e P88 e é mudança de produto, então virou a pergunta 5.
- **Aceite forçado sem saída** (segurança 6). O portão de P85 fica, com a linha "Não concorda?" e os direitos pelo e-mail (seção 6.6). Separar a política (aviso) do aceite (termos) fica para a revisão jurídica.
- **Arrependimento contado do recebimento** (segurança 9). O plano é um serviço que começa no pagamento. Fica "da contratação" e vai para o advogado.

**Recusado:**

- **"`events` provavelmente tem uma guarda que barra a retenção"** (segurança 2). Conferido: não há nenhum gatilho em `events` (`grep` nas migrations), e o revisor de código confirma. Ficou só a parte útil: apagar em blocos.

## 15. Testes

- **`versoes.test.ts`:** o hash da v2 fica fixo, e a v1 continua com o hash dela.
- **`lib/env-controlador.test.ts`:**
  - CPF com dígito errado é recusado;
  - em produção, sem variável, lança erro;
  - no preview, mostra o aviso.
- **`supabase/tests/lgpd-v2.test.ts` (PGlite):**
  - **Aceite:** quem aceitou só a v1 é recusado em `aceitar_termos` e `compra_criar` com a versão 1, e passa com a 2.
  - **Retenção:**
    - o evento sem livro de 91 dias perde o `ator_id` e continua lá; o de 89 fica intacto;
    - nenhuma linha some de `events` nem de `ai_usage`;
    - **o evento de livro de 2 anos fica intacto**;
    - não toca `aceites`, `autor_consentimentos` nem `payments`;
    - respeita o bloco de 5.000.
  - **Pedidos:**
    - update, delete e truncate são recusados, inclusive com `ecoa.excluir_livro` ligado;
    - chamar `pedir_exclusao` duas vezes grava um pedido só;
    - `admin_pedir_exclusao` depois do app grava o 2º pedido, com a data de chegada;
    - cancelar fecha os 2 como `cancelado`;
    - depois de `servico_excluir_livro`, o pedido continua aberto, e `servico_titular_exclusao_concluida` fecha como `atendido`, com o livro já apagado;
    - o backfill cria o pedido para um livro que já tinha pedido;
    - revogar duas vezes grava uma vez só;
    - responder em dobro dá `pedido_ja_respondido`; pedido inexistente dá `pedido_inexistente`; exclusão com livro dá `exclusao_fecha_sozinha`;
    - o prazo é a chegada mais 15 dias, ou mais 5 para arrependimento;
    - a verificação é obrigatória para exclusão e revogação por e-mail.
  - **Acesso:** `authenticated`, `anon` e `porta_autor` não leem nem escrevem `titular_*` e não executam as funções novas.
  - **Reversão:** a completa volta ao estado anterior e `pedir_exclusao` continua funcionando; a parcial mantém os pedidos.
- **`config-banco.test.ts`:** os 3 números espelhados.
- **`lgpd.test.ts`:** as chamadas de `admin_pedir_exclusao` e `admin_revogar_consentimento_autor` passam para a assinatura nova.
- **`lib/admin/pedidos.test.ts` (puro):** "vence em N dias" e o destaque.
- **e2e:**
  - `/termos` e `/privacidade` mostram "Versão 2", o bloco de quem vende (CPF só em `/termos`) e as tabelas;
  - `/aceitar` aparece para quem tem só a v1, com a linha "Não concorda?";
  - a tela do admin no styleguide, com a lista, o destaque e o estado vazio.
- **Gate de design** na tela nova.

## 16. Aceite

O S6 está pronto quando:

- `/privacidade` mostra a v2, com controlador, encarregado, base legal por finalidade, operadores com país e prazos;
- `/termos` mostra quem vende, com CPF e endereço;
- ao entrar, quem aceitou a v1 vê a tela de aceite uma vez;
- o admin vê os pedidos do titular com o prazo de cada um, e uma exclusão executada aparece como atendida;
- `registro-de-operacoes.md`, `ripd.md` e `landing.md` estão prontos para o advogado.

## 17. Notas da construção (03/12/2026)

Ajustes feitos ao construir, dentro do que foi aprovado:

- **Erro `verificacao_obrigatoria`** nas três funções do admin (`admin_pedir_exclusao`, `admin_revogar_consentimento_autor` e `admin_registrar_pedido_titular` quando o tipo é `exclusao`), antes do insert. O `check` da tabela já exigia; o erro próprio dá uma frase na tela em vez da do `check`. Exclusão sem livro (a conta de quem ajudou, roteiro 2) entra por `/admin/pedidos` e também pede a verificação.
- **Reversão em um arquivo só:** o `down.sql` decide sozinho entre completa e parcial (há pedido registrado = parcial). Os testes que revertem migrations antigas (`lgpd.test.ts`, `consentimento-autor.test.ts`) rodam antes a reversão do S6, na ordem certa.
- **Operadores conferidos na web (§6.3):** Anthropic não treina com dados da API (termos comerciais, conferido); Vercel guarda registros de execução por 1 hora no plano Hobby (conferido). **Não conferidos, por isso fora do texto:** se a ElevenLabs usa o áudio para treino (só uma fonte de terceiro diz que sim, por padrão, fora do plano Enterprise) e os prazos de retenção da Anthropic e do Resend. A política diz "pelo prazo dela" com o link. A ElevenLabs entrou como pendência no S0 §7 e no RIPD.
- **Gráfica sem nome:** o contrato não está no repositório. A política diz "gráfica parceira, no Brasil".
- **Asaas:** o link aponta para o site (a página da política não foi encontrada para conferir o endereço).
- **Data "hoje" nas telas do admin:** lida só no navegador (`useHoje`), porque o prerender do `cacheComponents` recusa `Date.now()` no render.
