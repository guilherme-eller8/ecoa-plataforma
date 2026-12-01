# LGPD: termos, aceite, baixar tudo e exclusão por pedido

Prompt 15, itens 2 e 3 (pedido do Guilherme em 01/12/2026: "não faz sentido ter o primeiro cliente pagante sem isso"). Mexe em schema, RLS e funções `security definer`: EGM em duas sessões (T28). **Rascunho para aprovação.** A sessão 2 constrói a partir daqui.

Decisões novas propostas: **P85** (termos e aceite), **P86** (baixar tudo), **P87** (exclusão por pedido), **T62** (aceites), **T63** (pacote montado na hora) e **T64** (exclusão no banco e no Storage). Ver seção 12.

SQL: `docs/designs/lgpd/20261204120000_lgpd.sql` e `docs/designs/lgpd/20261204120000_lgpd.down.sql` (**ainda não aplicados**; ficam aqui até a aprovação, para não quebrar os testes do banco; a sessão 2 os move para `supabase/migrations/` e `supabase/reversao/`). Conferidos no PGlite em 01/12: a migration sobe, desce e sobe de novo; um livro com histórias, QR, PDF publicado e mensagens é excluído sem sobrar linha em nenhuma tabela com `book_id`; os códigos vão para `qr_codigos_extintos`; o player responde `removido`; repetir a exclusão não dá erro.

## 1. Problema e o que está em jogo

- A Ecoa guarda voz de idosos, histórias que falam de saúde, fé e família (dado sensível, LGPD art. 11), e-mail de quem compra e, no Pix, nome e CPF (que vão ao Asaas e não ficam aqui, P83/T61). Hoje não há termos, política de privacidade, registro de aceite, nem como o titular leva ou apaga os dados.
- **Correção do diagnóstico:** o consentimento do autor **já existe** (P41: frase versão 2, que cita a IA; `books.autor_consentimento_em`), assim como o de quem manda causo e mensagem (`consentimento_em` + versão). O que falta é o contrato com quem paga e os direitos do titular.
- **O que está em jogo:** a regra "áudio original, `qr_codes` e `book_exports` nunca são apagados por ação comum do usuário" (CLAUDE.md, T21, T50). A exclusão por pedido formal é a exceção que o PRD já previa ("exclusão total por pedido, com aviso de que os QR deixarão de tocar") e que a migration do QR anotou ("A exclusão por pedido formal (LGPD, prompt 15) terá uma função própria do admin"). Este design mantém a regra para toda ação comum e cria um único caminho, com carência e o admin no circuito.

## 2. Escopo

**Entra**
1. `/termos` e `/privacidade`: páginas públicas, sem login, com versão e data. Texto em rascunho para revisão jurídica (seção 9).
2. **Aceite registrado com versão:** na compra (antes de pagar), no convite aceito e, uma vez, para quem já usa o app.
3. Link "Como cuidamos dos seus dados" nas portas sem login que já pedem consentimento (autor, causo, mensagem). A frase consentida não muda, então a versão não sobe.
4. **Baixar tudo** (responsável): áudios originais, fotos, causos, mensagens, PDFs publicados e os textos, em partes `.zip`.
5. **Exclusão por pedido:** o responsável pede no app (ou o titular pede por e-mail e o admin registra), 7 dias de carência com *Cancelar*, o admin executa. Apaga banco, Storage e contas que ficam sem livro. O QR impresso passa a dizer que a voz foi removida.

**Fica de fora**
- Exclusão parcial (só a voz do autor, só uma mensagem por pedido de quem mandou): o responsável já apaga mensagem de vez (P65); o resto vai por e-mail e o admin decide caso a caso.
- Exclusão de conta avulsa (co-facilitador que quer sair de tudo): *Sair* em *Quem ajuda* já tira o acesso; apagar a conta no Auth fica como procedimento do admin no painel do Supabase, descrito em `docs/`.
- Consentimento do próprio autor quando quem grava é o responsável no modo conversa (pergunta aberta, seção 11).
- Reembolso automático do direito de arrependimento (CDC art. 49): manual, pelo painel do Asaas, descrito nos termos.
- Banner de cookies: a plataforma não usa cookie de rastreio nem analytics de terceiros (só sessão e cookies de dono, estritamente necessários).

## 3. Recomendações (o que peço para aprovar)

1. **Exclusão com carência de 7 dias e o admin executando**, não automática nem imediata. Motivo: é irreversível, cala QR já impresso e uma conta invadida não deve conseguir apagar um livro de família. 7 + até 8 dias para o admin cabem nos 15 dias que a LGPD dá para responder (art. 19, II).
2. **Baixar tudo montado na hora, em partes de até 200 MB, sem fila nem arquivo guardado.** Motivo: nenhum `.zip` com dado pessoal fica parado no Storage, não passa nada pelo Inngest (T36) e não precisa de tabela nova. Custo: cada parte precisa terminar em 300 s (≈ 0,7 MB/s).
3. **Aceite por frase ao lado do botão** ("Ao continuar, você aceita os Termos e a Política de privacidade"), sem caixa de marcar. Régua do avô e do filho com pressa; o registro com versão e data é a prova. Quem já usa vê uma tela, uma vez.
4. **Só o responsável baixa e pede exclusão** (P60: é quem contratou). Co-facilitador vê a seção, mas sem os botões.

## 4. Telas e fluxos

### 4.1 Termos e privacidade
- `app/termos/page.tsx` e `app/privacidade/page.tsx`: texto em `font-livro`, largura de leitura, "Versão 1 · 4 de dezembro de 2026" no topo. Fora de `PROTEGIDAS` (`lib/rotas.ts`): públicas, indexáveis. Também servidas para a landing linkar no rodapé.
- Rodapé discreto "Termos · Privacidade" em `/entrar`, `/comprar` e `/comprar/{compra}`.

### 4.2 Aceite
- **Compra:** em `/comprar`, a frase com os dois links fica logo abaixo de *Continuar*. `iniciarCompra` passa `p_termos_versao = TERMOS_VERSAO` a `compra_criar`. Na aprovação, `processarPagamento` chama `servico_aceite_da_compra(compra)` depois de `compra_registrar` (idempotente, sem mexer em `compra_registrar`).
- **Convite:** a mesma frase junto de *Aceitar*. A ação chama `aceitar_termos(versão, 'convite')` logo depois de aceitar.
- **Quem já usa (e versão nova no futuro):** `livroDaPagina` e o roteador de `/` leem `aceites` em paralelo com `livrosDoMembro`. Sem a versão atual: redirect para `/aceitar?volta=/livro/{id}`. A tela: "Atualizamos nossos termos" · uma frase · os dois links · *Aceitar e continuar*. Ação: `aceitar_termos(versão, 'entrada')` e volta. `/aceitar` entra em `PROTEGIDAS`. Ações (`livroDaAcao`) não checam: a tela já barrou.
- Admin não passa pelo portão no `/admin`.

### 4.3 Seus dados (Configurações)
- Nova seção no fim de `/livro/{id}/configuracoes`, só para o responsável: *Baixar tudo* (link) e *Excluir o livro* (texto vermelho, abre `FolhaInferior`). Co-facilitador vê uma linha: "Quem cuida dos dados do livro é {responsável}."

### 4.4 Baixar tudo (`/livro/{id}/baixar`)
- Título "Baixar tudo" · "Áudios, fotos, textos e o livro publicado, em {n} partes." · uma linha por parte: "Parte 1 de 3 · 180 MB" com *Baixar*. Estado vazio: "Ainda não há nada para baixar." + *Voltar ao livro*. Dica de 1ª vez: "No celular, use o Wi-Fi: são arquivos grandes."
- Cada *Baixar* é um GET em `app/livro/[id]/baixar/[parte]/route.ts` (seção 7).

### 4.5 Pedir exclusão
- Folha: "Excluir o livro de {autor}" · 3 linhas: "Apaga áudios, textos, fotos e mensagens." / "Os QR impressos param de tocar." / "Você tem 7 dias para desistir." · *Baixar tudo antes* (link) · campo "Escreva {autor} para confirmar" · *Pedir exclusão* (destrutivo).
- Depois: e-mail ao responsável (pedido recebido, data, como cancelar) e alerta ao admin (`lib/email/alerta.ts`, só o id). A home ganha uma faixa: "Exclusão pedida. Tudo será apagado a partir de {data}." + *Cancelar exclusão*. O livro segue funcionando na carência.
- Cancelar: `cancelar_exclusao`, faixa some, e-mail curto ao responsável.

### 4.6 Admin (`/admin/exclusoes`)
- Lista de `admin_pedidos_exclusao()`: livro, pedido em, pode a partir de. *Excluir agora* só depois da carência (o banco também confere) e pede digitar o id curto. *Registrar pedido* por id de livro, para o autor ou titular que escreveu ao encarregado.
- *Excluir agora* envia `livro/excluir` ao Inngest (seção 6).

### 4.7 Player do QR
- Estado novo `removido`: "Esta voz foi removida a pedido da família." Sem *Ouvir*. `OuvirQr` (zod) e a tela do player ganham o estado.

## 5. Banco (T62, T64)

Resumo do SQL (arquivos completos no repositório):

| Objeto | O quê |
| --- | --- |
| `privado.termos_versao()` | `1`, espelho de `TERMOS_VERSAO` (`config-banco.test.ts`) |
| `privado.dias_carencia_exclusao()` | `7`, espelho de `CARENCIA_EXCLUSAO_DIAS` |
| `aceites` | `(user_id, versao)` PK, `origem` em compra/convite/entrada, `aceito_em`. RLS: cada um lê os próprios; só insert por função; sem update/delete. `on delete cascade` do usuário |
| `payments.termos_versao` | versão aceita antes de pagar (nula nas compras antigas) |
| `compra_criar(…, p_termos_versao)` | recusa versão diferente da atual (`termos_versao_antiga`) |
| `servico_aceite_da_compra(compra)` | copia o aceite para o responsável do livro criado; idempotente |
| `aceitar_termos(versao, origem)` | `authenticated`; só a versão atual; `on conflict do nothing` |
| `pacote_arquivos(livro)` | só responsável; lista `storage.objects` de `livros/{livro}/` nos buckets `audios`, `acervo`, `causos`, `mensagens`, `exportacoes` com o tamanho. `qr` fica de fora (é recorte do original) |
| `books.exclusao_pedida_em/_por` | pedido e quem pediu |
| `pedir_exclusao` / `cancelar_exclusao` | só responsável |
| `admin_pedir_exclusao` / `admin_pedidos_exclusao` | só `service_role` (ação do admin confere `exigirAdmin`) |
| `qr_codigos_extintos` | só `codigo` e data, sem livro. O sorteio pula; o player responde `removido` sem contar como erro |
| `privado.excluindo(livro)` | lê o GUC local `ecoa.excluir_livro` (mesmo padrão de `ecoa.apagar_mensagem`) |
| guardas | `so_insert`, `qr_imutavel`, `export_imutavel` e `mensagem_regras` ganham só a porta "apagar, se `excluindo(old.book_id)`". Tudo mais igual |
| `servico_objetos_do_livro(livro, bucket, limite)` | nomes a apagar pela API do Storage (o Supabase não deixa apagar `storage.objects` por SQL) |
| `servico_excluir_livro(livro)` | confere pedido e carência; liga o GUC; guarda os códigos; apaga das folhas para a raiz numa transação; devolve as contas que ficaram sem livro e não são admin. Livro que não existe mais devolve `{}` |

Fica depois da exclusão: `payments` (obrigação fiscal; `book_id` vira nulo; e-mail, valor, data e meio por 5 anos) e o código do QR sem nada ligado. Os `events` do livro são apagados.

**Erros novos** com frase em `lib/erros-banco.ts`: `termos_versao_antiga`, `termos_origem_invalida`, `so_responsavel` (se ainda não houver), `exclusao_nao_pedida`, `exclusao_em_carencia`, `livro_inexistente`.

## 6. Exclusão no servidor (T64)

Função do Inngest `livro-excluir` (`lib/inngest/excluir.ts`), evento `livro/excluir` com `{ livro }` só:
1. `avisar`: e-mail ao responsável ("estamos apagando hoje"), lido e enviado dentro do passo; o passo devolve só `{ enviado }`.
2. `banco`: `servico_excluir_livro` → ids das contas.
3. `storage-{bucket}` para `audios`, `acervo`, `causos`, `mensagens`, `exportacoes`, `qr`: `servico_objetos_do_livro` em blocos de 1.000 e `storage.remove`, até vir vazio.
4. `contas`: `auth.admin.deleteUser` para cada id (404 conta como feito).
5. `step.sleep("1h")` e repete o passo 3 (upload TUS que estava no meio pode cair depois).
6. `registrarEvento({ acao: "livro_excluido" })` sem livro nem ator.

Erro em qualquer passo: `job_falhou` (`lib/inngest/falhas.ts`) e alerta ao admin. O banco já não tem o livro depois do passo 2; o que sobra no Storage é inacessível (buckets privados, sem linha que aponte) e o passo repete.

## 7. Baixar tudo no servidor (T63)

`app/livro/[id]/baixar/[parte]/route.ts` (`runtime = "nodejs"`, `maxDuration = 300`):
1. `livroDaAcao(id)` e `ehResponsavel`, senão 404.
2. `pacote_arquivos(id)` + leitura por RLS dos textos (histórias com `stories.texto`, perguntas, causos em texto, mensagens transcritas) e dos nomes (data e título) para dar nomes legíveis: `audios/2026-11-20 Infância em Ubá (1).webm`.
3. Partição pura e testada em `lib/pacote/partes.ts`: ordem estável (bucket, caminho), corta ao passar de `PACOTE_PARTE_MB` (200, `lib/config.ts`); arquivo maior que o teto vai sozinho. A parte 1 leva `LEIA-ME.txt` e os textos.
4. Zip sem compressão (áudio e JPEG já são comprimidos) por streaming: cada arquivo é buscado por URL assinada (`assinarLeitura`) e passado adiante; nada fica na memória inteira. Biblioteca: `client-zip` (MIT, sem dependências, streams da web), versão exata com mais de 2 semanas. **Dependência nova: peço o OK.**
5. Cabeçalhos: `Content-Disposition: attachment; filename="ecoa-{autor-sem-acento}-parte-1-de-3.zip"`, `CABECALHOS_PRIVADOS`. `registrarEvento({ acao: "pacote_baixado", detalhes: { parte, partes } })`.

## 8. Retenção (vai para a política)

- Enquanto o livro existir. Plano vencido vira somente leitura e o QR continua (P4), sem prazo.
- Exclusão por pedido: banco na hora da execução; Storage em até 1 h; cópias de segurança do Supabase em até {dias do plano} dias.
- Pagamentos: 5 anos (fiscal).
- E-mails enviados (Resend): registros do provedor por até 30 dias.
- `events`: só ids e números; apagados com o livro.
- Compra não paga: apagada em `dias_retencao_compra` (já existe).

## 9. Rascunho dos textos (sessão 2 escreve; revisão jurídica antes de valer)

**Política de privacidade:** quem é o controlador (razão social, CNPJ) e o encarregado (nome e e-mail); dados por papel (responsável e co-facilitador: e-mail, conta Google; autor: voz, nome, foto, celular opcional; família: nome, relação, voz, texto, foto; comprador: e-mail, nome e CPF só para o Pix, que vão ao Asaas); finalidades e bases legais (contrato, art. 7º V; consentimento específico para dado sensível das histórias, art. 11 I; obrigação legal fiscal, art. 7º II; legítimo interesse só para segurança e prevenção de fraude); operadores e transferência internacional (Supabase em São Paulo, Vercel, Inngest, Resend, Anthropic, ElevenLabs, AssemblyAI como reserva, Google, Asaas), com o que cada um recebe e a garantia usada (cláusulas-padrão da ANPD); IA não treina com os dados; retenção (seção 8); QR permanente e o que a exclusão faz com ele; direitos do titular (art. 18) e como pedir (app ou e-mail, resposta em até 15 dias); crianças e adolescentes na família (mensagem de menor só com o responsável da família ciente); segurança; mudanças com versão e aviso no app.

**Termos de uso:** o que é o serviço; plano de 12 meses sem renovação automática e o que acontece depois (somente leitura, QR continua); direito de arrependimento em 7 dias com reembolso integral; papéis e o que cada um pode fazer; a família é dona do conteúdo e dá à Ecoa só a licença para operar e imprimir; responsabilidade de quem grava pela autorização das pessoas gravadas; a IA pode errar e a revisão do texto é da família antes de publicar; impressão intermediada (prazo, frete, cópias extras à parte); QR permanente enquanto a Ecoa existir, com o compromisso de manter o domínio; uso proibido; foro e lei brasileira.

## 10. Testes

- `supabase/tests/lgpd.test.ts` (PGlite): aceite (só a versão atual, só os próprios, compra copia uma vez); `pacote_arquivos` só responsável; pedido e cancelamento só responsável; exclusão recusa sem pedido e na carência; exclusão de um livro cheio não deixa linha em nenhuma tabela com `book_id` (lista lida de `information_schema`, para pegar tabela nova no futuro); o outro livro do mesmo usuário fica intacto; contas devolvidas só as sem outro livro e não admin; códigos em `qr_codigos_extintos`, sorteio pula, player `removido`; repetir devolve `{}`; sem o GUC as guardas continuam recusando; GUC de outro livro não abre a guarda deste; reversão sobe, desce e sobe.
- Listas: `rls.test.ts` (funções de `authenticated`), `config-banco.test.ts` (espelhos), `erros-banco` (frases), `compra.test.ts` e `processar.test.ts` (`compra_criar` com a versão).
- `lib/pacote/partes.test.ts`: partição estável, arquivo maior que o teto sozinho, parte 1 com o LEIA-ME, nomes sem colisão e sem caractere proibido.
- `lib/inngest/excluir.test.ts`: passos com Storage e Auth falsos; Storage paginado até vazio; 404 do Auth conta como feito.
- e2e (styleguide): termos, privacidade, aceitar, baixar (com partes e vazio), folha de exclusão, faixa de exclusão pedida, admin de exclusões, player removido.

## 11. Perguntas abertas para o Guilherme

1. **Modo conversa e dado sensível.** Quando é o filho que grava conversando, o autor não toca em nada; só o responsável confirma que ele sabe (P41). Para dado sensível a LGPD pede consentimento do próprio titular. Recomendo, num prompt curto depois deste, uma tela de 1 toque na 1ª conversa: "Passe o celular para {autor}: *Pode guardar minha voz*". Fica fora deste design?
2. **Controlador e encarregado.** Os textos precisam de razão social e CNPJ (T58 diz que o CNPJ ainda não existe) e de um e-mail de privacidade que alguém leia. Sugestão: `privacidade@ecoa-memorias.com.br` com caixa de entrada no Resend, encaminhando para você. Até o CNPJ, o controlador é você, pessoa física?
3. **Backups do Supabase:** quantos dias o plano guarda? Entra na política.

## 12. Decisões propostas

| # | Decisão |
| --- | --- |
| P85 | `/termos` e `/privacidade` públicos, com versão; aceite por frase ao lado do botão na compra e no convite, e uma tela única para quem já usa; registro em `aceites` (versão, origem, data). Versão nova = tela de novo |
| P86 | Baixar tudo: só o responsável, em *Configurações*; partes `.zip` de até 200 MB montadas na hora, com áudios originais, fotos, causos, mensagens, PDFs publicados e textos |
| P87 | Exclusão por pedido: o responsável pede no app (ou o admin registra pedido recebido por e-mail); 7 dias de carência com *Cancelar*; só o admin executa; apaga banco, Storage e contas sem outro livro; fica o pagamento (fiscal) e o código do QR, que passa a dizer "removida a pedido da família". Única exceção à regra de nunca apagar áudio, QR e publicação |
| T62 | `aceites` (PK usuário e versão, só insert, cada um lê os próprios); `payments.termos_versao`; `compra_criar` exige a versão atual; `servico_aceite_da_compra` depois da aprovação; `privado.termos_versao()` espelhada |
| T63 | Pacote em rota GET por parte, streaming com `client-zip` sem compressão, de URLs assinadas; partição pura em `lib/pacote`; nenhum arquivo guardado, nada no Inngest; `pacote_arquivos` lê `storage.objects` |
| T64 | Exclusão: `servico_excluir_livro` numa transação, guardas abertas só pelo GUC local `ecoa.excluir_livro` daquele livro; `qr_codigos_extintos` sem livro; Storage pela API em blocos de 1.000 na função `livro-excluir` do Inngest, repetida 1 h depois; contas sem outro livro apagadas no Auth |

## 13. Revisão

(preenchida depois da rodada dos revisores)
