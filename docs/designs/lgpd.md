# LGPD: termos, aceite, baixar tudo e exclusão por pedido

Prompt 15, itens 2 e 3 (pedido do Guilherme em 01/12/2026: "não faz sentido ter o primeiro cliente pagante sem isso"). Mexe em schema, RLS e funções `security definer`: EGM em duas sessões (T28). **Versão 2, depois da revisão (seção 13). Aguardando aprovação.** A sessão 2 constrói a partir daqui.

Decisões novas propostas: **P85** (termos e aceite), **P86** (baixar tudo), **P87** (exclusão por pedido), **T62** (aceites), **T63** (pacote montado na hora) e **T64** (exclusão no banco e no Storage). Ver seção 12.

**SQL:** `docs/designs/lgpd/20261204120000_lgpd.sql` (subida) e `docs/designs/lgpd/20261204120000_lgpd.down.sql` (reversão). **Ainda não aplicados.** Ficam aqui até a aprovação para não quebrar os testes do banco; a sessão 2 os move para `supabase/migrations/` e `supabase/reversao/`.

**Conferido no PGlite em 01/12, com a versão 2 do SQL** (testes temporários, apagados depois):
- um livro com histórias, 4 QR, PDF publicado e mensagens, e outro com 2 versões e 40 propostas da IA, são excluídos sem sobrar linha em nenhuma tabela com `book_id`;
- os códigos vão para `qr_codigos_extintos` e o player responde `removido`;
- repetir a exclusão devolve `false`, sem erro;
- sem a exclusão em curso, a guarda de `story_versions` continua recusando;
- a reversão trava com dado LGPD (`reversao_com_dados_lgpd`); forçada, desce e sobe de novo.

## 1. Problema e o que está em jogo

- A Ecoa guarda voz de idosos, histórias que falam de saúde, fé e família (dado sensível, LGPD art. 11), e-mail de quem compra e, no Pix, nome e CPF (que vão ao Asaas e não ficam aqui, P83/T61). Hoje não há termos, política de privacidade, registro de aceite, nem como o titular leva ou apaga os dados.
- **Correção do diagnóstico:** o consentimento do autor **já existe** (P41: frase versão 2, que cita a IA; `books.autor_consentimento_em`), assim como o de quem manda causo e mensagem (`consentimento_em` + versão). O que falta é o contrato com quem paga e os direitos do titular.
- **O que está em jogo:** a regra "áudio original, `qr_codes` e `book_exports` nunca são apagados por ação comum do usuário" (CLAUDE.md, T21, T50). A exclusão por pedido formal é a exceção que o PRD já previa ("exclusão total por pedido, com aviso de que os QR deixarão de tocar") e que a migration do QR anotou ("terá uma função própria do admin"). Este design mantém a regra para toda ação comum e cria um único caminho, com carência e o admin no circuito.

## 2. Escopo

**Entra**
1. `/termos` e `/privacidade`: páginas públicas, sem login, com versão e data. Texto em rascunho para revisão jurídica (seção 9).
2. **Aceite registrado com versão:** na compra (antes de pagar), no convite aceito e, uma vez, para quem já usa o app.
3. Link "Como cuidamos dos seus dados" nas portas sem login que já pedem consentimento (autor, causo, mensagem). A frase consentida não muda, então a versão não sobe.
4. **Baixar tudo** (responsável): áudios originais, fotos, causos, mensagens, textos e os dados da própria conta, em partes `.zip`. Os PDFs publicados continuam no link da versão publicada, que já existe.
5. **Exclusão por pedido:** o responsável pede no app (ou o titular pede por e-mail e o admin registra), 7 dias de carência, o admin executa. Apaga banco, Storage e as contas que ficam sem livro. O QR impresso passa a dizer que a voz foi removida.
6. **Roteiros** em `docs/lgpd/roteiros.md`: pedido de titular que não é o responsável (autor, família, co-facilitador), apagar conta avulsa, incidente de segurança (avaliação, aviso à ANPD e aos titulares).

**Fica de fora**
- Exclusão parcial por pedido (só a voz do autor, só uma mensagem): o responsável já apaga mensagem de vez (P65); o resto segue o roteiro, caso a caso.
- Consentimento do próprio autor quando quem grava é o responsável no modo conversa (pergunta aberta, seção 11).
- Reembolso automático do direito de arrependimento (CDC art. 49): manual, pelo painel do Asaas, descrito nos termos.
- Banner de cookies: a plataforma não usa cookie de rastreio nem analytics de terceiros (só sessão e cookies de dono, estritamente necessários).

## 3. Recomendações (o que peço para aprovar)

1. **Exclusão com carência de 7 dias e o admin executando**, não automática nem imediata. É irreversível, cala QR já impresso e uma conta invadida não deve conseguir apagar um livro de família. 7 dias + até 8 dias para o admin cabem nos 15 dias da LGPD (art. 19, II).
2. **Baixar tudo montado na hora, em partes de até 200 MB, sem fila nem arquivo guardado.** Nenhum `.zip` com dado pessoal fica parado no Storage, nada passa pelo Inngest (T36) e não precisa de tabela. Custo: cada parte precisa terminar em 300 s (≈ 0,7 MB/s); o navegador mostra falha se cortar (seção 7).
3. **Aceite por frase ao lado do botão** ("Ao continuar, você aceita os Termos e a Política de privacidade"), sem caixa de marcar. Régua do avô e do filho com pressa; a prova é o registro (versão e data) mais o texto da versão guardado imutável no repositório. Quem já usa vê uma tela, uma vez.
4. **Só o responsável baixa e pede exclusão** (P60: é quem contratou). Co-facilitador vê a seção sem os botões.

## 4. Telas e fluxos

### 4.1 Termos e privacidade
- `app/termos/page.tsx` e `app/privacidade/page.tsx` leem o texto de `lib/termos/v1.ts` (um arquivo por versão, nunca editado depois de publicado; corrigir = versão nova). `font-livro`, largura de leitura, "Versão 1 · {data}" no topo. Fora de `PROTEGIDAS`: públicas e indexáveis, para a landing linkar no rodapé.
- Rodapé discreto "Termos · Privacidade" em `/entrar`, `/comprar` e `/comprar/{compra}`.

### 4.2 Aceite
- **Compra:** a frase com os dois links fica logo abaixo de *Continuar* em `/comprar`. `iniciarCompra` passa `p_termos_versao = TERMOS_VERSAO`. Na aprovação, `compra_registrar` grava o aceite para o responsável **na mesma transação** que cria o livro (nada se perde se o processo cair depois). A compra reaproveitada do cookie por até 30 min mantém a versão com que nasceu.
- **Janela de deploy:** `compra_criar` aceita a versão com `default null`, então o app antigo segue comprando até o deploy novo; essa compra nasce sem aceite e a pessoa aceita em `/aceitar` na 1ª entrada.
- **Convite:** a mesma frase junto de *Aceitar*. A ação chama `aceitar_termos(versão, 'convite')` logo depois de aceitar.
- **Quem já usa (e versão nova no futuro):** `livroDaPagina` e o roteador de `/` leem `aceites` em paralelo com `livrosDoMembro`. Sem a versão atual, redirect para `/aceitar?volta=…`. `volta` só vale se casar com `^/(livro/[0-9a-f-]{36}(/[^/?#\\]*)*)?$`; senão vai para `/`. A tela: "Atualizamos nossos termos" · uma frase · os dois links · *Aceitar e continuar*. `/aceitar` entra em `PROTEGIDAS`.
- **Onde o portão confere:** páginas do livro, `/` e a rota de baixar. As ações do servidor não conferem (custaria uma consulta em toda ação e só se chega a elas pela tela, que já barrou). Admin no `/admin` não passa pelo portão.

### 4.3 Seus dados (Configurações)
- Nova seção no fim de `/livro/{id}/configuracoes`, só para o responsável: *Baixar tudo* (link) e *Excluir o livro* (texto vermelho, abre `FolhaInferior`). Co-facilitador vê uma linha: "Quem cuida dos dados do livro é {responsável}."

### 4.4 Baixar tudo (`/livro/{id}/baixar`)
- Título "Baixar tudo" · "Áudios, fotos, textos e mensagens, em {n} partes." · uma linha por parte ("Parte 1 de 3 · 180 MB", *Baixar*) · "O livro publicado em PDF fica em *Versões publicadas*" (link). Estado vazio: "Ainda não há nada para baixar." + *Voltar ao livro*. Dica de 1ª vez: "No celular, use o Wi-Fi: são arquivos grandes."
- A página calcula as partes e põe nos links o hash da lista (`?lista=`); a rota recusa com 409 se a lista mudou ("Algo novo chegou. Abra esta página de novo."), para nenhum arquivo sair duplicado ou faltar entre partes.

### 4.5 Pedir exclusão
- Folha: "Excluir o livro de {autor}" · 3 linhas: "Apaga áudios, textos, fotos e mensagens." / "Os QR impressos param de tocar." / "Você tem 7 dias para desistir." · *Baixar tudo antes* (link) · campo "Escreva {autor} para confirmar" · *Pedir exclusão* (destrutivo).
- Depois: e-mail ao responsável **e a todos os membros** (pedido feito, data, como desistir: só o responsável cancela) e alerta ao admin (`avisarAdminsDaExclusao`, nova em `lib/email/alerta.ts`, molde de `avisarAdminsDaCompra`, chave de idempotência por livro e dia). A home ganha uma faixa: "Exclusão pedida. Tudo será apagado a partir de {data}." + *Cancelar exclusão* (só responsável). O livro segue funcionando na carência.
- Cancelar: `cancelar_exclusao`, faixa some, e-mail curto aos membros. Pedido registrado pelo admin (`origem = 'admin'`, pedido de titular) o responsável **não** cancela (`exclusao_do_titular`); só o admin.

### 4.6 Admin (`/admin/exclusoes`)
- Lista de `admin_pedidos_exclusao()`: livro, origem, pedido em, pode a partir de. *Excluir agora* só depois da carência (o banco também confere) e pede digitar o id curto. *Registrar pedido* (id do livro) para o titular que escreveu ao encarregado, gravando qual admin registrou; *Cancelar* para esses.
- *Excluir agora* envia o evento `livro/excluir` com `id: excluir-{livro}` (clique duplo não dispara duas vezes).

### 4.7 Player do QR
- Estado novo `removido`: "Esta voz foi removida a pedido da família." Sem *Ouvir*. Conta na mesma cota por minuto de quem acha um código. `OuvirQr` (zod) e a tela do player ganham o estado.

## 5. Banco (T62, T64)

| Objeto | O quê |
| --- | --- |
| `privado.termos_versao()` | `1`, espelho de `TERMOS_VERSAO` (`config-banco.test.ts`) |
| `privado.dias_carencia_exclusao()` | `7`, espelho de `CARENCIA_EXCLUSAO_DIAS` |
| `aceites` | PK `(user_id, versao)`, `origem` (compra, convite, entrada), `aceito_em`. RLS: cada um lê os próprios; só insert por função |
| `payments.termos_versao` | versão aceita antes de pagar (nula nas compras antigas) |
| `compra_criar(…, p_termos_versao default null)` | com versão, só a atual (`termos_versao_antiga`) |
| `compra_registrar` | igual à de hoje, mais: grava o aceite na aprovação; compra **aprovada** cujo livro foi excluído (`book_id` nulo) cai no ramo "já tem livro" e não cria outro nem falha a cada reenvio do aviso do Asaas |
| `aceitar_termos(versao, origem)` | `authenticated`; só a versão atual; `on conflict do nothing` |
| `pacote_arquivos(livro)` | só responsável; os arquivos **que o banco reconhece** (gravações, fotos, causo com áudio recebido, mensagem enviada ou arquivada com áudio e foto) cruzados com `storage.objects` para o tamanho; tamanho zero (upload pela metade) fica fora |
| `books.exclusao_pedida_em/_por/_origem` | pedido, quem pediu (responsável ou admin) e origem (`app`, `admin`) |
| `pedir_exclusao` / `cancelar_exclusao` | só responsável; cancelar recusa pedido de origem `admin` |
| `admin_pedir_exclusao(livro, admin)` / `admin_cancelar_exclusao` / `admin_pedidos_exclusao` | só `service_role` (a ação confere `exigirAdmin`) |
| `qr_codigos_extintos` | só `codigo` e data, sem livro. O sorteio descarta; o player responde `removido` |
| `privado.excluindo(livro)` | lê o GUC local `ecoa.excluir_livro` (mesmo padrão de `ecoa.apagar_mensagem`) |
| guardas | `so_insert` (só por linha), `versao_imutavel`, `proposta_imutavel`, `qr_imutavel`, `export_imutavel` e `mensagem_regras` ganham só a porta "apagar, se `excluindo(old.book_id)`". As de TRUNCATE não mudam |
| `servico_contas_do_livro(livro)` | contas só deste livro e não admin, lidas **antes** de apagar |
| `servico_conta_sem_livro(usuario)` | conferência na hora de apagar a conta: sem livro, sem convite pendente para o e-mail, não admin |
| `servico_objetos_do_livro(livro, bucket, limite)` | nomes a apagar pela API do Storage (o Supabase não deixa apagar `storage.objects` por SQL) |
| `servico_prefixos_orfaos(bucket, limite)` | `livros/{id}/` com mais de 1 dia e sem livro no banco, para a varredura diária |
| `servico_excluir_livro(livro)` | confere pedido e carência; liga o GUC; guarda os códigos; apaga das folhas para a raiz numa transação; desliga o GUC; `false` se o livro já não existe |

Fica depois da exclusão: `payments` (obrigação fiscal; `book_id` vira nulo; e-mail, valor, data e meio por 5 anos) e o código do QR sem nada ligado. Os `events` do livro são apagados.

**Reversão:** volta todas as funções como eram. Para (`reversao_com_dados_lgpd`) se houver aceite, código extinto ou pedido de exclusão; forçar com `ecoa.reversao_destrutiva = 'sim'` (padrão de `montar_livro`).

**Registros novos:**
- `lib/erros-banco.ts`: `sem_sessao`, `so_responsavel`, `livro_inexistente`, `termos_versao_antiga`, `termos_origem_invalida`, `exclusao_nao_pedida`, `exclusao_em_carencia`, `exclusao_do_titular`, `reversao_com_dados_lgpd`.
- `lib/eventos-acoes.ts`: `pacote_baixado`, `exclusao_pedida`, `exclusao_cancelada`, `livro_excluido`.
- `lib/config.ts`: `TERMOS_VERSAO`, `CARENCIA_EXCLUSAO_DIAS`, `PACOTE_PARTE_MB` (200), `PACOTE_PARTES_POR_HORA` (10).
- `lib/supabase/tipos.ts`: as funções novas e a assinatura de `compra_criar`.

## 6. Exclusão no servidor (T64)

Função do Inngest `livro-excluir` (`lib/inngest/excluir.ts`), evento `livro/excluir` com `{ excluir: livroId }`. A chave não se chama `livro` de propósito: `lib/inngest/falhas.ts` grava `job_falhou` com `dados.livro`, e depois do passo `banco` esse livro não existe mais (a FK recusaria e a falha sumiria do painel).
1. `preparar`: confere que o pedido existe e passou da carência (leitura), lê as contas (`servico_contas_do_livro`) e manda o e-mail "estamos apagando hoje" ao responsável. Devolve só os ids das contas (sem e-mail).
2. `banco`: `servico_excluir_livro`. Uma repetição depois de comitado devolve `false` e segue: as contas já estão guardadas no passo 1.
3. `storage-{bucket}` para `audios`, `acervo`, `causos`, `mensagens`, `exportacoes` e `qr`: `servico_objetos_do_livro` em blocos de 1.000 e `storage.remove` (mesmo tratamento de `lib/inngest/funcoes.ts`), até vir vazio.
4. `contas`: para cada id, `servico_conta_sem_livro`; se ainda vale, `auth.admin.deleteUser` (tratamento de `lib/convite/aviso.ts`; 404 conta como feito). Quem ganhou outro livro ou convite no meio fica.
5. `step.sleep("3h")` e repete o passo 3 (a URL assinada de upload vale até 2 h).
6. `registrarEvento({ acao: "livro_excluido" })` sem livro nem ator.

Rede de segurança: o passo `storage-orfaos` da varredura diária usa `servico_prefixos_orfaos` e apaga o que sobrou de upload atrasado ou job em voo (transcrição, recorte do QR, PDF). Erro em qualquer passo: `job_falhou` sem livro e `avisarAdminsDaExclusao`.

## 7. Baixar tudo no servidor (T63)

`app/livro/[id]/baixar/[parte]/route.ts`, só `maxDuration = 300` (sem `runtime`, por causa de `cacheComponents`; padrão de `app/livro/[id]/historias/[historiaId]/amostra/route.ts`):
1. `livroDaAcao(id)`, `ehResponsavel` e o aceite da versão atual; senão 404.
2. Limite: no máximo `PACOTE_PARTES_POR_HORA` partes por livro por hora (contadas em `events`, `pacote_baixado`); acima disso, 429 com "Tente de novo em 1 hora."
3. `pacote_arquivos(id)` e os textos por RLS com `lerEmBlocos` (o PostgREST corta em 1.000 linhas): histórias (`stories.texto`, com título e ano), perguntas, causos em texto, mensagens transcritas. Mais `dados-da-conta.txt`: e-mail, aceites, consentimentos registrados no livro e o pagamento (data, valor, meio).
4. Partição pura e testada em `lib/pacote/partes.ts`: ordem estável, corta ao passar de `PACOTE_PARTE_MB`. Os arquivos são de até 50 MB (T27), então nenhuma parte passa muito do teto. A parte 1 leva `LEIA-ME.txt`, os textos e `dados-da-conta.txt`. O hash da lista vai no link; lista diferente = 409.
5. Nomes legíveis e limpos (`lib/pacote/nomes.ts`): data, título e número (`audios/2026-11-20 Infância em Ubá (1).webm`), sem `/`, `\`, `..`, caracteres de controle nem acento no nome do `.zip`; colisão ganha sufixo.
6. Zip sem compressão (áudio e JPEG já são comprimidos), por streaming: cada arquivo vem de `assinarLeitura` e passa adiante, sem ficar inteiro na memória. Com os tamanhos conhecidos, o `Content-Length` vai certo, e um corte no meio aparece no navegador como download que falhou, não como zip incompleto. Biblioteca: `client-zip` (MIT, sem dependências, streams da web), versão exata com mais de 2 semanas. **Dependência nova: peço o OK.**
7. Cabeçalhos: `Content-Disposition: attachment; filename="ecoa-{autor}-parte-1-de-3.zip"` e `CABECALHOS_PRIVADOS`. Evento `pacote_baixado` com `{ parte, partes }`.

## 8. Retenção e operadores (vai para a política)

- Enquanto o livro existir. Plano vencido vira somente leitura e o QR continua (P4), sem prazo.
- Exclusão por pedido: banco na execução; Storage em até 3 h (mais a varredura diária); cópias de segurança do Supabase em até {dias do plano} dias.
- Pagamentos: 5 anos (fiscal).
- Compra não paga: apagada em `dias_retencao_compra` (já existe).
- `events`: só ids e números; apagados com o livro.
- **Operadores** (o que recebem e por quanto tempo guardam, a conferir nos contratos antes de publicar): Anthropic (texto da transcrição; a API não treina com os dados; registros por prazo curto), ElevenLabs e AssemblyAI (áudio; pedir retenção zero se o plano permitir), Resend (e-mail e assunto; registros por até 30 dias), Vercel e Inngest (registros com ids, sem texto, T36), Supabase (banco e arquivos, São Paulo), Google (login), Asaas (nome, CPF e pagamento, controlador próprio). A exclusão na Ecoa não alcança o que o operador guarda por prazo próprio; a política diz isso por operador.

## 9. Rascunho dos textos (a sessão 2 escreve; revisão jurídica antes de valer)

**Política de privacidade:**
- Quem é o controlador (razão social, CNPJ) e o encarregado (nome e e-mail).
- Dados por papel:
  - responsável e co-facilitador: e-mail e conta Google;
  - autor: voz, nome, foto e celular (opcional);
  - família: nome, relação, voz, texto e foto;
  - comprador: e-mail, e nome e CPF só para o Pix, que vão ao Asaas.
- Finalidades e bases legais:
  - contrato (art. 7º, V);
  - consentimento específico para o dado sensível das histórias (art. 11, I);
  - obrigação legal fiscal (art. 7º, II);
  - legítimo interesse só para segurança e prevenção de fraude.
- Operadores e transferência internacional (seção 8), com a garantia usada (cláusulas-padrão da ANPD). A IA não treina com os dados.
- Retenção (seção 8).
- O QR é permanente, e o que a exclusão faz com ele.
- Direitos do titular (art. 18) e como pedir: pelo app ou por e-mail, com resposta em até 15 dias.
- Crianças e adolescentes na família.
- Segurança e incidentes.
- Mudanças com versão e aviso no app.

**Termos de uso:**
- O que é o serviço.
- Plano de 12 meses sem renovação automática, e o que acontece depois: somente leitura, e o QR continua.
- Direito de arrependimento em 7 dias, com reembolso integral.
- Papéis e o que cada um pode fazer.
- A família é dona do conteúdo e dá à Ecoa só a licença para operar e imprimir.
- Quem grava responde pela autorização das pessoas gravadas.
- A IA pode errar, e a revisão do texto é da família antes de publicar.
- Impressão intermediada: prazo, frete e cópias extras à parte.
- QR permanente enquanto a Ecoa existir, com o compromisso de manter o domínio.
- Uso proibido.
- Foro e lei brasileira.

## 10. Testes

- `supabase/tests/banco.ts` ganha um `storage.objects (bucket_id, name, metadata, created_at)` falso, para `pacote_arquivos`, `servico_objetos_do_livro` e `servico_prefixos_orfaos` rodarem no PGlite.
- `supabase/tests/lgpd.test.ts` (PGlite):
  - **Aceite:** só a versão atual, cada um lê só os próprios, a compra aprovada grava uma vez na mesma transação, e `compra_criar` antiga (3 argumentos) continua funcionando.
  - **Pacote:** só o responsável; não traz rascunho, causo sem áudio, objeto órfão nem tamanho zero.
  - **Pedido:** pedir e cancelar só pelo responsável; o responsável não cancela pedido do admin.
  - **Exclusão:**
    - recusa sem pedido e durante a carência;
    - um livro cheio (histórias, versões, propostas, transcrições, QR, publicação, mensagens) não deixa linha em nenhuma tabela com `book_id` (lista lida de `information_schema`);
    - **todo gatilho** de update/delete das tabelas com `book_id` deixa a exclusão passar e continua recusando sem ela (lista lida de `pg_trigger`, para pegar guarda nova no futuro);
    - o outro livro do mesmo usuário fica intacto;
    - o GUC de outro livro não abre a guarda deste;
    - repetir devolve `false`.
  - **Contas:** só as sem outro livro e não admin; `servico_conta_sem_livro` muda se chegar convite.
  - **QR:** códigos extintos; o sorteio descarta; o player devolve `removido` com a cota.
  - **Compra:** compra aprovada com livro excluído não cria livro novo.
  - **Reversão:** trava com dado e, forçada, sobe, desce e sobe.
- Atualizar: `rls.test.ts` (lista de `authenticated` e a chamada de `compra_criar` na linha 312), `compra.test.ts` (linhas 17 e 150), `lib/pagamento/processar.test.ts` (linha 134), `config-banco.test.ts` (espelhos) e o teste de frases de erro.
- `lib/pacote/partes.test.ts` e `nomes.test.ts`: partição estável, hash da lista, nomes sem colisão nem caractere proibido.
- `lib/inngest/excluir.test.ts`: passos com Storage e Auth falsos; Storage paginado até vazio; 404 do Auth conta como feito; conta que ganhou livro no meio não é apagada; repetição do passo `banco`.
- e2e (styleguide): termos, privacidade, aceitar, baixar (com partes e vazio), folha de exclusão, faixa de exclusão pedida, admin de exclusões, player removido.

## 11. Perguntas abertas para o Guilherme

1. **Modo conversa e dado sensível.** Quando é o filho que grava conversando, o autor não toca em nada: só o responsável confirma que ele sabe (P41). Para dado sensível, a LGPD pede consentimento do próprio titular. Recomendo, num prompt curto depois deste, uma tela de 1 toque na 1ª conversa: "Passe o celular para {autor}: *Pode guardar minha voz*". Fica fora deste design?
2. **Controlador e encarregado.** Os textos precisam de razão social e CNPJ (T58 diz que o CNPJ ainda não existe) e de um e-mail de privacidade que alguém leia. Sugestão: `privacidade@ecoa-memorias.com.br`, com caixa de entrada no Resend encaminhando para você. Até sair o CNPJ, o controlador é você, como pessoa física?
3. **Backups do Supabase:** quantos dias o plano guarda? Esse número entra na política.

## 12. Decisões propostas

| # | Decisão |
| --- | --- |
| P85 | `/termos` e `/privacidade` públicos, com versão; texto de cada versão imutável no repositório. Aceite por frase ao lado do botão na compra e no convite, e uma tela única para quem já usa; registro em `aceites` (versão, origem, data). Versão nova = tela de novo |
| P86 | Baixar tudo: só o responsável, em *Configurações*; partes `.zip` de até 200 MB montadas na hora, com áudios originais, fotos, causos, mensagens, textos e os dados da conta; PDFs pelo link da versão publicada; até 10 partes por hora |
| P87 | Exclusão por pedido: o responsável pede no app (ou o admin registra pedido de titular recebido por e-mail); 7 dias de carência; todos os membros avisados; o responsável cancela só o que pediu; só o admin executa. Apaga banco, Storage e contas sem outro livro; fica o pagamento (fiscal) e o código do QR, que passa a dizer "removida a pedido da família". Única exceção à regra de nunca apagar áudio, QR e publicação |
| T62 | `aceites` (PK usuário e versão, só insert, cada um lê os próprios); `payments.termos_versao`; `compra_criar` com a versão (`default null` na janela do deploy); aceite gravado em `compra_registrar` na transação da aprovação; `privado.termos_versao()` espelhada |
| T63 | Pacote em rota GET por parte: lista do banco cruzada com o Storage, hash da lista no link, streaming com `client-zip` sem compressão, `Content-Length` certo; partição e nomes puros em `lib/pacote`; nenhum arquivo guardado, nada no Inngest |
| T64 | Exclusão: `servico_excluir_livro` numa transação, guardas abertas só pelo GUC local `ecoa.excluir_livro` daquele livro; `qr_codigos_extintos` sem livro; contas lidas antes e conferidas na hora de apagar; Storage pela API em blocos de 1.000 na função `livro-excluir` (evento com `excluir`, não `livro`), repetida 3 h depois, e prefixos órfãos na varredura diária; `compra_registrar` não recria livro de compra aprovada cujo livro foi excluído |

## 13. Revisão (uma rodada, 2 revisores em Sonnet, 01/12/2026)

`egm:egm-design` (segurança) e `egm:egm-codebase-details`, com escopo fechado. 24 achados; os dois revisores encontraram o mais grave, cada um por conta própria.

| Achado | Gravidade | O que mudou |
| --- | --- | --- |
| `story_versions` e `story_proposals` têm guardas próprias (`versao_imutavel`, `proposta_imutavel`): a exclusão falharia em todo livro com história editada | alta (os dois) | Porta nas duas; teste temporário com 2 versões e 40 propostas passou; o teste definitivo varre todos os gatilhos em `pg_trigger` |
| Contas calculadas no passo `banco` se perdem na repetição; corrida com convite ou compra nova até o passo `contas` | alta (os dois) | Contas lidas no passo `preparar`; `servico_conta_sem_livro` confere de novo antes de apagar |
| Upload e job em voo deixam arquivo depois da varredura | alta/média | Segunda varredura em 3 h (era 1 h); `servico_prefixos_orfaos` na varredura diária |
| Compra aprovada com livro excluído: o reenvio do aviso do Asaas falharia sempre ou criaria livro novo | maior | `compra_registrar` trata aprovada sem livro como "já tem livro" |
| Aceite da compra fora da transação podia se perder | maior | Gravado dentro de `compra_registrar`; `servico_aceite_da_compra` saiu |
| `job_falhou` usa `dados.livro`, que some depois do passo `banco` | maior | Evento com a chave `excluir` |
| A reversão apagava `qr_codigos_extintos` (código impresso podia voltar a sortear) e `aceites` | média | Reversão trava com dado; forçar é explícito |
| Zip: truncamento silencioso, sem limite, partição mudando entre partes | média | `Content-Length` certo, hash da lista no link (409), 10 partes por hora, PDFs fora do zip |
| Aceite com prova fraca, `volta` aberto a redirect externo, portão só nas páginas | média | Texto de cada versão imutável no repositório; `volta` com regex; rota de baixar confere o aceite. **Ações não conferem: decisão consciente** (seção 4.2) |
| Pedido de titular registrado pelo admin anulável pelo responsável; sem aviso a outros membros | média | `exclusao_origem`; o responsável não cancela pedido do admin; o admin que registrou fica gravado; todos os membros recebem e-mail. **Reautenticação recusada:** a régua do avô, e a carência mais o aviso a todos já cobrem conta invadida |
| Lacunas LGPD: operadores, titulares que não são o responsável, incidente, dados da conta no pacote | média | Seção 8 por operador; `docs/lgpd/roteiros.md`; `dados-da-conta.txt` no pacote |
| `pacote_arquivos` listava `storage.objects` (trazia rascunho, órfão e upload pela metade); nomes de terceiros sem limpeza | baixa | Lista do banco cruzada com o Storage; `lib/pacote/nomes.ts` |
| `compra_criar` mudava de assinatura no meio do deploy | baixa/maior | `default null` |
| `runtime = "nodejs"` conflita com `cacheComponents`; `assinarLeitura` não conhece `exportacoes` | maior | Só `maxDuration`; PDFs fora do zip |
| Testes de Storage no PGlite; arquivos de teste e tipos não listados; `lerEmBlocos` e alertas existentes não citados | maior/menor | `storage.objects` falso em `banco.ts`; lista completa na seção 10; reuso citado nas seções 6 e 7 |
| `so_insert` com ramo de comando morto; GUC não zerado; e-mail antes da conferência; `removido` fora da cota; sorteio reescrito | baixa | Ramo removido; GUC zerado; aviso no passo `preparar`, depois da conferência; `removido` conta na cota; sorteio original com só o descarte |
