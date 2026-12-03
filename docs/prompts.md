# Ecoa Memórias — Sequência de prompts para o Claude Code

Saiu de `docs/prd.md` em 14/11/2026. Os prompts citam seções do PRD pelo nome: leia só essas.

São 16 prompts: 11 na onda 1 e 5 na onda 2, ordenados pelo maior risco primeiro. **O mínimo para gravar na ceia são os prompts 0 a 7, porque a gravação da ceia precisa da divisão em histórias.** Se o prompt 10 não estiver pronto até o dia 26, a página de amostra sai do laboratório do prompt 1.

## Como usar

- **Um prompt por sessão.** Rode `/clear` entre prompts. O contexto vem do `CLAUDE.md`, de `docs/mapa.md`, de `docs/decisoes-resumo.md` e das seções do PRD citadas, não da conversa anterior.
- **Prompts com [EGM] em duas sessões:** a primeira termina no seu OK do design doc; a segunda começa com `/clear` e constrói a partir do design aprovado.
- **Prompts com [EGM]** começam pelo fluxo do Elephant-Goldfish e gravam um design doc em `docs/designs/`. Você aprova o design doc em português antes de qualquer código.
- **Toda alteração de banco** mostra o SQL de subida e de reversão e espera o seu OK.
- **Gate de fim de prompt:** `npm run build`, `npm run lint` e `npm test` sem erro, e um commit em português no padrão Conventional Commits.
- **Gate de design** (prompts com tela): build de produção, `npm run taste:lint` e `npm run taste:inspect` em 390, 768 e 1440 px. Corrigir todo FAIL, criticar as screenshots e corrigir os 3 maiores problemas, em no máximo 3 rodadas.
- **Ao fim de cada prompt**, peça: "Me explique em 5 linhas, sem jargão, o que foi construído e como eu testo no celular." Esse resumo vira o seu diário de portfólio.

## Onda 1: Natal

## Prompt 0. Fundação

```
O repositório github.com/guilherme-eller8/ecoa-plataforma já existe, privado e vazio. Construa a fundação.

1. Next.js na mesma versão da landing (16.x), TypeScript strict, Tailwind, ESLint, Prettier e zod. Leia node_modules/next/dist/docs antes de escrever código: esta versão difere do seu treino.
2. Vitest (unidade) e Playwright (ponta a ponta), com 1 teste de exemplo cada.
3. Salve o PRD que vou colar a seguir em docs/prd.md.
4. lib/config.ts com: PRECO_PASSE=467, PAGINAS_INCLUSAS=80, VALOR_PAGINA_EXTRA e VALOR_COPIA_EXTRA (placeholders), FORMATO_LIVRO='21x21', SANGRIA_MM=3, DURACAO_PASSE_MESES=12, MAX_GRAVACAO_MIN=30, MAX_ARQUIVOS_LOTE=30, MAX_COFACILITADORES=3, VOTOS_POR_PESSOA=5, DOMINIO_APP e DOMINIO_QR.
5. Copie de github.com/guilherme-eller8/ecoa-memorias a pasta .claude/skills/design-taste-frontend e os scripts taste:lint e taste:inspect do package.json.
6. Instale o plugin Elephant-Goldfish Model (github.com/google/elephant-goldfish-model) conforme o README dele.
7. Escreva um CLAUDE.md curto: o produto em 1 parágrafo, a stack, o vocabulário (autor, responsável, co-facilitador, família), as regras de segurança (RLS em toda tabela, tokens só como hash, token do autor nunca lê family_messages, segredos só no .env.local), o gate de fim de tarefa, o gate de design, a regra de onboarding (toda tela nova tem estado vazio e, se tiver um gesto não óbvio, uma dica de primeira vez de no máximo 1 linha) e a regra de mostrar o SQL de subida e reversão antes de alterar o banco.
8. Compare Inngest e Trigger.dev (plano grátis, Next.js na Vercel, jobs de até 10 minutos, novas tentativas, eventos em tempo real) e recomende um em 5 linhas. Não instale ainda.

Aceite: npm run dev abre uma página com a fonte Newsreader; npm test e npm run test:e2e passam.
```

## Prompt 1. Laboratório de IA, sem tela [EGM]

```
Leia docs/prd.md, seção Pipeline de IA. Antes de qualquer tela, quero provar a qualidade do texto. Use o EGM para desenhar e depois construa em scripts/lab/ o comando npm run lab, que:

1. Lê os áudios de lab/audios/ (.opus, .ogg, .m4a, .mp3, .wav).
2. Transcreve em 2 ou 3 provedores configuráveis (entre ElevenLabs Scribe, Deepgram, AssemblyAI e OpenAI), com tempo por palavra e separação de falantes.
3. Estrutura com um modelo rápido do Claude: autor ou entrevistador, trechos vazios, mudanças de assunto.
4. Com a flag --lote, trata todos os arquivos como um lote e propõe a divisão em histórias (quais trechos de quais arquivos formam cada uma, com título).
5. Edita com um modelo mais capaz do Claude, usando lab/glossario.json (nomes de pessoas e lugares) e os pares de lab/exemplos/. Saída em JSON validado por zod: título e parágrafos com os ids dos segmentos de origem. Gera 3 tamanhos: resumido, médio e detalhado.
6. Verifica a fidelidade numa chamada independente e marca os parágrafos sem sustentação.
7. Gera lab/relatorio.md com: transcrições lado a lado, divisão proposta, os 3 tamanhos, trechos marcados, custo em reais e tempo de cada etapa, e o tempo até a primeira palavra com streaming.
8. Com a flag --amostra, gera também um PDF simples de 1 página da melhor história, com um QR apontando para o arquivo de áudio.

Guarde os prompts de IA como arquivos .md em lib/ai/prompts/, para eu ler e ajustar.
Aceite: com 5 áudios reais, recebo o relatório em menos de 10 minutos, e nenhum fato inventado aparece sem marcação.
```

## Prompt 2. Design system

```
Leia docs/prd.md, seção Design e experiência, e a skill .claude/skills/design-taste-frontend. Referência principal: o app Remento (calmo, espaçoso, foco na história). Quero uma interface que pareça feita por um time de design de primeira linha.

1. Tokens em CSS variables: cores herdadas da landing (pólen, papel, tinta, tinta-2, floresta), duas camadas tipográficas (Newsreader para o conteúdo do livro e a fonte do sistema para a interface), escala de espaçamento, raios, sombras mínimas e movimento com fallback de reduzir movimento.
2. Componentes base em components/ui: botão principal e secundário, campo, seletor, abas, folha inferior para celular, aviso de "salvo", estado vazio, lista de primeiros passos com progresso, dica de primeira vez, momento de celebração, cartão de história com as etapas ao vivo, gravador visual (botão de 120px, cronômetro, ponto pulsando) e controle deslizante de tamanho.
3. Página /styleguide (só em desenvolvimento) com todos os componentes e estados.
4. Duas telas de exemplo com dados falsos, sem lógica: a home do responsável e a área do autor.

Gate de design completo. Aceite: me mostre as screenshots de 390 px e 1440 px das duas telas, com a nota da crítica.
```

## Prompt 3. Acesso, passe, admin e registro de uso [EGM]

```
Leia docs/prd.md: Papéis e permissões, M1, M10 (parte da onda 1) e Modelo de dados. Use o EGM.

1. Projeto Supabase na região São Paulo. Me guie nas variáveis de ambiente e na configuração do login com Google.
2. Migrations de books, book_members (papel responsável ou co-facilitador), author_access e events, com RLS. Mostre o SQL de subida e reversão antes de aplicar.
3. Login com Google e link mágico por e-mail (e-mails pelo Resend).
4. Estados do passe (pendente, ativo, somente_leitura) e um job diário que move os vencidos.
5. /admin (só papel admin): lista de livros, ativar, renovar e reenviar acesso. Ativar cria o livro e o responsável, e envia o e-mail de acesso.
6. Uma função única registrarEvento(quem, papel, ação, livro), usada em toda ação relevante daqui em diante.
7. Testes de RLS: um responsável não lê, não altera e não apaga nada de outro livro.

Gate de design. Aceite: ativo um passe no admin, recebo o e-mail, entro com Google e vejo a home vazia do livro.
```

## Prompt 4. Configuração inicial, perguntas, causos e enquete da família [EGM]

```
Leia docs/prd.md: M2 (sem co-facilitadores), M3 e as jornadas do responsável e da família. Use o EGM.

1. Tabelas photos, prompts (tipo pergunta ou causo), causos, family_access, polls, poll_items e poll_votes, com RLS. SQL antes de aplicar.
2. Banco de 150 perguntas em 8 temas: gere um rascunho em supabase/seed/perguntas.json, com um conjunto inicial de 10 por parentesco, para revisão humana antes do seed.
3. Configuração inicial em 3 passos, todos com Pular e Depois: Quem é (só o nome é obrigatório), Primeiras perguntas (as 10 do parentesco já marcadas; desmarcar, trocar por outras do banco e escrever perguntas ou causos próprios em texto livre) e Fotos (várias de uma vez).
4. Tela Perguntas com as abas Para enviar, Enviadas, Respondidas, Causos e Enquete. Adicionar do banco, próprio (pergunta ou causo) ou com foto do acervo.
5. Link da família /f/[token], permanente e sem login, para fixar no grupo de WhatsApp: mostra a enquete aberta, se houver, e o botão Sugerir um causo (nome, áudio de até 3 minutos ou texto, e consentimento).
6. Enquete: o responsável escolhe os candidatos e abre a enquete. Quem abre o link informa o nome e marca até VOTOS_POR_PESSOA itens (5, em lib/config.ts). Um conjunto de votos por aparelho; uma enquete aberta por livro.
7. Resultados para o responsável: ranking atualizado ao vivo com votos e nomes, remover um voto, encerrar a enquete, salvar as N mais votadas com 1 toque ou escolher uma a uma. Tudo vai para Para enviar.
8. Causos sugeridos chegam na aba Causos exatamente como enviados, sem IA, com os botões Virar pergunta e Pôr na enquete. A pergunta pode levar o áudio de quem sugeriu.
9. Kit de início ao fim da configuração: convite do grupo de WhatsApp com o link da família e mensagem para o autor com o link pessoal (placeholder até o prompt 5). Enviar ao autor abre wa.me com a mensagem pronta.
10. Lista Seu livro em 5 passos na home (M11), com os passos 1 a 3 funcionando, e dicas de primeira vez na configuração e na enquete.
11. Testes automáticos: o token do autor não lê polls, poll_votes nem causos; o link da família só alcança a enquete e o envio de causos do próprio livro.

Gate de design. Aceite: configuro o livro só com o nome em menos de 30 segundos; 5 pessoas votam de celulares diferentes; vejo o ranking na hora, salvo as 3 mais votadas com 1 toque e elas aparecem em Para perguntar.
```

## Prompt 5A. Backlog de áudios (antes do gravador) [EGM]

```
Leia docs/prd.md: M4 e Modelo de dados. Objetivo: o responsável sobe áudios gravados fora da plataforma (gravador do celular ou WhatsApp) e eles ficam guardados em segurança, aguardando processamento. Sem IA, sem transcrição e sem gravador nesta etapa. Use o EGM.

1. Tabela recordings exatamente como o PRD define (livro, origem, duração, estado do upload, pergunta opcional), com RLS, e bucket privado no Supabase Storage. Mostre o SQL antes. O prompt 5 vai estender esta tabela, nunca recriá-la.
2. Botão Nova história > Subir áudios: 1 ou vários arquivos (.opus, .ogg, .m4a, .mp3, .wav, .webm; até 30 por vez), com progresso por arquivo e retomada se a internet cair. Respeite o limite de tamanho do plano do Supabase e me avise se ele for menor que 100 MB. Pergunta opcional por arquivo (escolhida da fila) e título livre opcional.
3. Tela Áudios recebidos: data, duração, pergunta (se houver), player para ouvir e o estado "aguardando processamento". Nada pode ser apagado pelo usuário nesta fase.
4. Ao ligar um áudio a uma pergunta, ela passa para Respondidas.
5. Cada upload registra um evento com registrarEvento.
6. Testes: um livro não lê áudios de outro; arquivo acima do limite é recusado com mensagem clara.

Gate de design. Aceite: pelo meu iPhone e por um Android, subo 3 áudios encaminhados do WhatsApp e 1 do gravador do celular, ouço os 4 na plataforma, e um deles aparece ligado à pergunta certa.
```

## Prompt 5. Gravador, área do autor e modo conversa [EGM]

```
Leia docs/prd.md: M4 (menos a divisão em histórias), M11 (tela de primeira abertura do autor), M7 (só a parte de gravar) e Design e experiência (regras do autor). É o prompt de maior risco técnico no celular. Use o EGM.

1. As colunas que faltarem em recordings (criada no prompt 5A: estender, nunca recriar), com RLS. SQL antes de aplicar. stories e story_recordings foram para o prompt 6 (P36).
2. Gravador único com MediaRecorder: gravar, pausar, retomar, ouvir, regravar, até 30 minutos, vibração ao iniciar. Pedaços guardados no IndexedDB durante a gravação e upload TUS retomável para o Supabase Storage.
3. Área do autor em /a/[token]: "Olá, [apelido]", as perguntas para ele (com foto e áudio de quem sugeriu, quando houver) e Contar uma história, livre. Na primeira abertura, uma tela única ("Toque no círculo e conte. Pode pausar quando quiser.") e o consentimento.
4. Botão principal Nova história no painel do responsável, com Gravar conversa (pergunta no topo como roteiro, ou conversa livre sem pergunta) e Subir áudio.
5. Upload de 1 áudio, com pergunta opcional (.opus, .ogg, .m4a, .mp3, .wav, .webm, até 100 MB).
6. PWA instalável com share_target, para receber áudios do WhatsApp no Android.
7. Troque o placeholder do link do autor no kit de início e no Enviar ao autor.

Gate de design. Aceite: me entregue um roteiro para eu testar no iPhone (Safari) e num Android (Chrome), incluindo gravar 10 minutos com modo avião ligado no meio. Nenhuma gravação pode se perder.
```

## Prompt 6. Pipeline com texto ao vivo [EGM]

```
Leia docs/prd.md: M5 e Pipeline de IA. Reaproveite o código e os prompts do laboratório. Use o EGM.

1. Instale o serviço de fila escolhido no prompt 0.
2. Tabelas stories, story_recordings, transcripts, story_versions, ai_usage, book_context e glossary_entries, com RLS. SQL antes de aplicar. stories e story_recordings saíram do prompt 5 (P36): quem cria a história é o pipeline, que decide pelo conteúdo (P27). As gravações que já existem em recordings ("aguardando processamento", inclusive as do 5A e as partes de uma conversa, ligadas por lote_id) entram na fila na primeira execução.
3. Ao concluir um upload: transcrição (ElevenLabs Scribe, T32), estruturação, edição e verificação, com até 3 tentativas por etapa e erro visível no admin.
4. Etapas ao vivo no cartão da história via Supabase Realtime: Enviando, Ouvindo, Escrevendo, Pronta para revisar. Em Escrevendo, o texto aparece sendo escrito (streaming da edição).
5. Contexto do livro com cache de prompt. Ao fim de cada história, atualize o resumo dela em book_context e sugira nomes de pessoas e lugares para o glossário, que o responsável ajusta em Configurações.
6. E-mail só se ninguém do livro estiver com a tela aberta. Na primeira história do livro, mostre o marco do M11 com o botão de compartilhar no grupo.
7. A versão da IA de cada história fica guardada sem alteração, e a comparação com a versão corrigida pelo responsável (o `--comparar` do laboratório) mede parágrafos corrigidos, escapes de invenção e acerto do "Confira" (T31). Provedor: ElevenLabs Scribe (T32).

Gate de design. Aceite: gravo 5 minutos pelo link do autor e, com a tela aberta no computador, vejo as primeiras palavras em menos de 60 segundos e o texto completo em menos de 3 minutos.
```

## Prompt 7. Divisão em histórias: lotes e conversas longas [EGM]

```
Leia docs/prd.md: M4 (lotes e conversas longas), M11 e Pipeline de IA (divisão em histórias). É o que faz a gravação da ceia funcionar. Use o EGM.

1. Subir vários áudios: até 30 arquivos, envio em paralelo com progresso por arquivo. No Android, receber vários áudios pelo Compartilhar do WhatsApp.
2. Detecção automática: depois da estruturação, se um lote ou uma gravação única (conversa, autor ou upload) tiver mais de um assunto, ela vai para a divisão em vez de ir direto para a edição. Com 1 assunto, segue direto.
3. Job de divisão que agrupa trechos do mesmo assunto entre arquivos, separa assuntos misturados no mesmo arquivo e propõe títulos, reaproveitando o modo --lote do laboratório.
4. Tela de divisão simples: lista de histórias propostas, cada uma com os trechos de origem tocáveis. Ações de 1 toque: juntar duas histórias, separar uma em duas no ponto escolhido, renomear e descartar um trecho. Dica de primeira vez explicando juntar e separar.
5. Ligação com a fila: para toda história sem pergunta, sugira a pergunta pendente que ela parece responder, com Marcar como respondida ou Ignorar.
6. Ao confirmar, cada história segue para a edição com as etapas ao vivo do prompt 6.

Gate de design. Aceite: subo 8 áudios sobre 3 assuntos e recebo 3 histórias propostas; gravo 40 minutos de conversa livre sobre 4 assuntos e recebo 4; junto 2 delas e o resultado é editado como uma só.
```

## Prompt 8. Editor de histórias, parte 1

```
Leia docs/prd.md: M6 e Design e experiência. Inspiração: o editor do Remento.

1. Tela da história: áudio com transcrição navegável de um lado e texto editável (Tiptap) do outro; abas no celular.
2. Cada parágrafo guarda os seus segmentos de origem. Clicar numa frase toca o trecho correspondente.
3. Trechos marcados pela verificação aparecem grifados com Confira, que some ao editar ou confirmar.
4. Salvamento automático, versões em story_versions com a origem, e tela de histórico com restaurar.
5. Tabela edit_locks e trava "Ana está editando", com expiração de 2 minutos.
6. Título, ano e até 4 fotos (do acervo ou novas), com legenda e alerta abaixo de 1200 px.
7. Botão Marcar como pronta, que conclui o passo 5 da lista de primeiros passos.
8. Dicas de primeira vez: tocar numa frase para ouvir e restaurar uma versão.

Gate de design. Aceite: edito no celular e no computador, restauro uma versão antiga e nada se perde; com dois navegadores abertos, o segundo vê a trava.
```

## Prompt 9. Editor de histórias, parte 2: IA sob controle [EGM]

```
Leia docs/prd.md: M6 e Fluxos especiais do Pipeline de IA. Edição manual nunca pode ser perdida. Use o EGM.

1. Controle de tamanho com 5 posições, de Resumido a Detalhado. Gera nova versão a partir da base estruturada; parágrafos editados à mão ficam travados, e o controle mostra quantos. Dica de primeira vez: "Arraste para ter mais ou menos detalhe."
2. Revisar um trecho: seleção, depois Mais curto, Mais fiel à fala, Corrigir ou instrução livre. A proposta passa pela verificação e pode ser aceita ou descartada.
3. Acrescentar áudio: Gravar mais sobre isso e Subir mais um áudio, anexando à mesma história.
4. Propostas da IA mostradas como diferença (inserido em verde, removido riscado), com aceitar tudo, aceitar por parágrafo ou descartar. Cada aceite gera uma versão.
5. Teste automático: editar o 2º parágrafo à mão, acrescentar áudio, mudar o tamanho e aceitar tudo; o 2º parágrafo continua idêntico.

Gate de design. Aceite: o teste do item 5 passa, e eu repito o cenário à mão no celular.
```

## Prompt 10. Modo autor completo e página de amostra [EGM]

```
Leia docs/prd.md: M7, M9 (página de amostra) e Livro pronto para a gráfica (QR e motor de PDF). Use o EGM.

1. Complete a área do autor: Minhas histórias (ouvir, ler e corrigir o texto, gerando uma versão "editada pelo autor" com selo para o responsável) e Meu livro (leitura das histórias prontas, sem mensagens da família).
2. Crie desde já a tabela family_messages, vazia, com RLS (SQL antes), e um teste automático provando que nenhuma rota acessada com o token do autor retorna dados dela.
3. Tabela qr_codes (8 caracteres sem letras ambíguas, nunca apagados) e player público em ouvir.ecoamemorias.com.br/[código]. Me guie na configuração do subdomínio.
4. Teste de 1 dia: a mesma página (título, ano, foto, texto, QR) em Typst e em HTML com Paged.js. Compare tipografia, sangria, tempo de geração e facilidade de rodar no servidor; recomende um em 5 linhas e espere o meu OK.
5. Botão Gerar página de amostra numa história pronta: PDF de 1 página no tamanho do livro, com o QR decodificado por software antes do download.

Gate de design. Aceite: imprimo a página numa impressora comum e o QR de 2 cm abre o player a 20 cm de distância.
```

## Onda 2: Lançamento

## Prompt 11. Co-facilitadores, compartilhar e lembretes

```
Leia docs/prd.md: Papéis e permissões, M2 (co-facilitadores) e Jornadas.

1. Convite de até 5 co-facilitadores por e-mail ou link, aceito com Google ou e-mail. Passo Quem mais ajuda na configuração inicial (pulável) e tela de membros onde o responsável remove pessoas.
2. Permissões: o co-facilitador faz tudo, menos convidar, publicar, imprimir e pagar. Teste de RLS para cada regra.
3. Compartilhar no grupo em cada história pronta: link /o/[token] com áudio, título e texto, e mensagem pronta para colar no WhatsApp. Revogável.
4. Lembrar com carinho em perguntas enviadas há 3 dias, abrindo wa.me com uma mensagem gentil.
5. Resumo semanal por e-mail aos membros: histórias novas, perguntas sem resposta e páginas estimadas.

Gate de design. Aceite: convido meu irmão, ele edita uma história e não consegue convidar outra pessoa.
```

## Prompt 12. Mensagens da família [EGM]

```
Leia docs/prd.md: M8 e Livro pronto para a gráfica (capítulo de mensagens). Use o EGM.

1. Link /m/[token], Deixe uma mensagem para o livro de [apelido], com mensagem pronta para o responsável enviar pelo WhatsApp a quem quiser.
2. Formulário: nome, relação, áudio de até 5 minutos ou texto, foto opcional e consentimento. O áudio vira transcrição limpa, sem reescrita, e a pessoa confere antes de enviar.
3. Aba Mensagens para os membros: ouvir, ler, ajustar o texto e incluir ou não no livro.
4. Reforce e teste: nenhuma tela ou consulta do autor mostra mensagens.

Gate de design. Aceite: 3 pessoas deixam mensagens pelo celular, o responsável inclui 2, e o autor não vê nada em Meu livro.
```

## Prompt 13. Montar e publicar o livro [EGM]

```
Leia docs/prd.md: M9 e Livro pronto para a gráfica. Use o motor de PDF aprovado no prompt 10 e o EGM.

1. Tabela book_exports. SQL antes de aplicar.
2. Fluxo em 3 passos: Conteúdo (histórias e mensagens: incluir, excluir riscando, ordenar), Capa (título até 3 linhas, subtítulo, foto, cor do tecido, prévia ao vivo de capa e lombada) e Conferir (alertas do PRD).
3. Contador de páginas sobre 80 a partir de renderização real em segundo plano; acima de 80, mostra o valor extra com VALOR_PAGINA_EXTRA.
4. Templates do miolo (folha de rosto, dedicatória, sumário, capítulos em página ímpar, mensagens, colofão) e da capa aberta, com os valores de lib/config.ts.
5. Publicar (só o responsável): versão congelada, prévia página a página e download dos dois PDFs, com todo QR decodificado antes.

Gate de design. Aceite: com 6 histórias e 2 mensagens reais, publico, e os PDFs abrem no Acrobat com fontes embutidas e sangria de 3 mm.
```

## Prompt 14. Impressão intermediada e Mercado Pago [EGM]

> 23/11/2026: o gateway virou o Asaas. A parte 1 (compra do plano) segue `docs/designs/compra-asaas.md` (P83, P84, T60), que substitui o Mercado Pago do item 2. A impressão (itens 3 e 4) continua num prompt separado.

```
Leia docs/prd.md: M1 (onda 2), M9 (impressão) e Impressão intermediada pela Ecoa. Pré-requisito: CNPJ e conta no Mercado Pago criados. Use o EGM.

1. Tabelas print_orders e payments. SQL antes de aplicar.
2. Compra do passe por link de pagamento do Mercado Pago (Pix e cartão em até 12x). A notificação do Mercado Pago, com assinatura validada, cria o livro, ativa o passe e envia o e-mail de acesso.
3. Enviar para impressão (só o responsável): endereço e número de cópias. Pedido no admin com os status recebido, aguardando pagamento, na gráfica e enviado, e campo de rastreio. O responsável acompanha na plataforma.
4. No admin: gerar link de pagamento de frete e extras para um pedido e baixar os PDFs da versão publicada.

Aceite: compro um passe no modo de teste do Mercado Pago e o acesso chega sozinho em menos de 1 minuto; um pedido de impressão percorre todos os status.
```

## Prompt 15. Aderência, LGPD e lançamento

```
Leia docs/prd.md: M10 (onda 2) e Requisitos não funcionais. Prepare o lançamento pagante.

1. Painel de aderência no admin a partir de events: acessos por dia por livro e por pessoa, gravações por semana, livros parados há 7 dias ou mais e o funil configuração, 1ª história, 5 histórias, livro publicado, além do passo do onboarding em que cada livro está.
2. Exportar tudo do livro em .zip e exclusão total por pedido, com aviso de que os QR deixarão de tocar.
3. /termos e /privacidade da plataforma (rascunho para revisão jurídica), com a versão registrada no aceite.
4. Monitoramento de erros e lista de jobs que falharam no admin.
5. Revisão de todas as políticas RLS e teste ponta a ponta no Playwright: comprar, configurar, enviar pergunta, gravar pelo link do autor, editar, receber mensagem, publicar e pedir impressão.
6. Checklist de produção: domínios, variáveis, região e backups.

Aceite: o teste ponta a ponta passa em produção, e eu recebo a checklist marcada.
```

## Depois do prompt 15

Com os parceiros de design usando, registre toda vez que precisar intervir manualmente. Cada intervenção repetida vira o próximo prompt.

## Segurança antes da ceia (auditoria de 01/12/2026)

A auditoria de segurança e LGPD de 01/12/2026 (153 controles em 17 áreas) virou 12 prompts em 3 portões. Estes 5 precisam estar prontos **até 20/12**: a ceia é o pico de voz que não se grava de novo. Os outros (S5 a S11) saem antes de vender e na onda 2. Os ids entre parênteses (L4, D4…) são os controles da auditoria.

Regras comuns aos cinco: um prompt por sessão; o Gate de fim de tarefa do `CLAUDE.md` vale para todos; toda mudança de banco mostra o SQL de subida e o de reversão e espera o OK; nenhum segredo no repositório, que está **público** até o fim do hackathon (o texto destes prompts não pode citar valor, id de projeto nem e-mail).

## Prompt S0. Fechar as portas de configuração, sem código

```
Leia CLAUDE.md, docs/decisoes-resumo.md (T39, T21), docs/decisoes/dominio.md e docs/lgpd/roteiros.md §4. Nada de código de produto.

Objetivo: fechar o que é só configuração de conta, plano e domínio. 2 dos 4 críticos e um terço do que está em aberto se fecham aqui.

1. Faça você o que as ferramentas permitem, e confira o estado antes de mudar:
   a. GitHub: ligar alertas do Dependabot e as atualizações automáticas de segurança (N3).
   b. Supabase, só leitura: plano da organização, número de fatores de MFA, avisos de segurança (get_advisors).
   c. Vercel, só leitura: plano, proteção do Preview, domínios ligados ao projeto, variáveis por ambiente (só nomes).
2. Escreva docs/seguranca/s0-checklist.md: uma linha por item que só o Guilherme faz, com onde clicar, o valor exato a configurar, por que importa (1 frase) e uma caixa [ ]. Agrupe por conta, em ordem de dano:
   - Conta Google do fundador: chave de acesso (passkey) + 2 códigos de backup no papel. Ela recupera todas as outras (Q1).
   - 2FA em GitHub, Vercel, Supabase, Cloudflare, Resend, Inngest, Anthropic, ElevenLabs, Asaas e registro.br (Q1).
   - Supabase: plano Pro (backup diário de 7 dias, fim da pausa por inatividade; L3, L6); no Auth: URLs de redirect exatas, sem curinga largo (D6); link por e-mail com validade de até 1 h (D7); proteção de senha vazada (D8); rotação de refresh token com intervalo de reuso de 10 s (D9); limite de sessão por inatividade (D10); MFA TOTP ligado (pré-requisito do S2); API expondo só o schema public (E12).
   - registro.br: renovação por 5 anos com renovação automática, DNSSEC, trava de transferência e titular e herdeiro anotados (O1, O2).
   - DNS: registro DMARC em _dmarc com p=quarantine e rua para a caixa de privacidade (O4).
   - Vercel: confirmar que o Preview segue atrás de login; o Pro fica para antes do 1º pagante (T39, L7).
   - Chaves de API: Resend só envio; teto rígido de gasto na Anthropic e na ElevenLabs (I9, J5).
   - Contratos (DPA) aceitos e guardados FORA do repositório: Anthropic, ElevenLabs, AssemblyAI, Resend, Vercel, Inngest, Supabase, Google, Cloudflare. Pedir retenção zero onde o plano permitir (A6, C7).
   - Encarregado: o Guilherme como encarregado e privacidade@ com caixa que alguém lê (A2).
   - Revisão jurídica de termos e política marcada com data (A9).
   - Continuidade: cofre de senhas com acesso de emergência para uma pessoa de confiança (Q2).
   - Lembrete com data: tornar o repositório privado no fim do hackathon (I7).
3. Para cada item, diga como conferir depois (o comando ou a tela). O que eu marcar, você confere na sessão seguinte.

Aceite: Dependabot ligado e conferido pela API; checklist no repositório, sem nenhum valor secreto, com cada item ligado ao controle da auditoria.
```

## Prompt S1. Cópia dos áudios e ensaio de restauração

```
Leia CLAUDE.md, docs/mapa.md (Jobs, LGPD › Exclusão, Storage), docs/decisoes-resumo.md (T27, T36, T45, T50, T64), lib/exclusao/executar.ts e lib/inngest/excluir.ts. Decisão aprovada: a cópia fica no Cloudflare R2 (uma conta fora do Supabase).

Problema: o backup do banco não leva o Storage. Um erro, um bug de exclusão ou uma conta invadida apaga a voz que não se grava de novo (L4, L5).

1. Desenho (plano curto, sem revisores: não mexe em RLS nem em token; a função nova de leitura passa pelo SQL antes):
   - Bucket R2 privado com bucket lock de 30 dias em todo prefixo: nem a chave da Vercel apaga nem sobrescreve uma cópia antes de 30 dias.
   - Chave: {bucket}/{caminho no Storage}. Objeto que já existe no R2 não é regravado (o lock recusaria). O recorte do QR, que é regravado no mesmo caminho, entra com o updated_at no nome.
   - Função privada servico_objetos_para_copia(p_depois timestamptz, p_limite int): nome, bucket, tamanho e updated_at de storage.objects nos 6 buckets de BUCKETS_DO_LIVRO, por ordem estável. Só service_role executa.
   - Inngest backup-copiar, de hora em hora e só em produção (inngestAtendeAqui): lista o R2, compara, copia o que falta em passos de até 50 arquivos, confere o sha256 depois de gravar e devolve só contagens (T36). Falha grava job_falhou; 2 horas sem cópia com arquivo novo pendente vira alerta em lib/inngest/alertas.ts.
   - LGPD: na varredura diária, apaga do R2 os prefixos livros/{id}/ de livro excluído quando o lock já venceu. A política v2 (S6) vai dizer "cópias de segurança apagadas em até 30 dias depois da exclusão".
   - Cliente S3 pequeno (aws4fetch), atrás de uma interface injetável (lib/backup/r2.ts) para o teste. Variáveis R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY e R2_BUCKET em lib/env-backup.ts, só em Production; sem elas, o backup fica desligado e avisa uma vez.
2. Restauração: scripts/backup/restaurar.ts, que roda local com as variáveis, recebe --livro <id> ou --tudo, por padrão --ensaio (baixa do R2, confere o sha256 contra o Storage e mede o tempo, sem gravar nada) e com --gravar devolve ao Storage só o que falta (nunca sobrescreve).
3. Testes (Vitest): diferença entre listas, nome do QR com versão, não regravar, apagar só depois do lock e só livro excluído, sha256 diferente vira erro, sem variáveis não faz nada.
4. docs/seguranca/backup.md: o que é copiado, RPO (1 h), RTO medido no ensaio, como restaurar um livro e tudo, como girar a chave do R2, e o roteiro de ensaio mensal.

Aceite: depois do merge, a 1ª execução em produção copia 100% dos objetos; o ensaio de 1 livro confere todos os sha256 e o tempo fica anotado em backup.md; tentar apagar uma cópia com a chave da Vercel falha.
```

## Prompt S2. Segunda etapa no login do admin

```
Leia CLAUDE.md, docs/mapa.md (Rotas, Padrões), lib/sessao.ts, lib/rotas.ts, proxy.ts, app/entrar/ e app/auth/. Pré-requisito do S0: MFA TOTP ligado no Supabase.

Problema: admin é só um e-mail. Quem tomar esse e-mail executa exclusões e vê todos os livros (D4). Hoje há 0 fator de MFA em produção.

1. Regra: admin = app_metadata.role === "admin" E claims.aal === "aal2". Uma função pura (lib/acesso-admin.ts) decide entre "admin", "falta_segunda_etapa" e "nao_admin"; usuarioAtual, exigirAdmin e o proxy usam a mesma função. Sem aal2, admin conta como usuário comum em todo lugar (inclusive no aceite dos termos).
2. Proxy: /admin/* com role admin e aal1 vai para /entrar/segunda-etapa?volta=… (voltaSegura); quem não é admin continua vendo 404.
3. /entrar/segunda-etapa (sessão obrigatória, sem cache nem índice):
   - Sem fator verificado: cadastrar o app autenticador (QR do Supabase e o código em texto para copiar), confirmar com 6 dígitos e sugerir um 2º aparelho.
   - Com fator: só o campo de 6 dígitos, com teclado numérico e autocomplete="one-time-code".
   - Tudo por ação do servidor (mfa.enroll, challenge e verify com clienteSessao); a sessão sobe para aal2 pelos cookies. Erro: frase curta, sem detalhe.
   - Fator não verificado que sobrou de tentativa anterior é removido antes de cadastrar outro.
4. Eventos admin_segunda_etapa_ok e admin_segunda_etapa_falhou (só ids), linha em lib/eventos-acoes.ts.
5. docs/lgpd/roteiros.md, nova seção "Perdi o celular do autenticador": remover o fator pelo painel do Supabase, com a conta Google protegida por chave de acesso, e cadastrar de novo.
6. Testes: decisão pura (role x aal), rotas.test.ts com aal1 e aal2, e e2e da tela no styleguide (cadastrar e digitar o código). Gate de design na tela nova.

Aceite: no celular, entro como admin, sou levado à segunda etapa, cadastro o autenticador e entro no /admin; numa sessão nova sem o código, /admin não abre e nenhuma ação do admin responde.
```

## Prompt S3. Cabeçalhos de segurança e CSP

```
Leia CLAUDE.md, AGENTS.md, node_modules/next/dist/docs/01-app/02-guides/content-security-policy.md, next.config.ts, proxy.ts e lib/rotas.ts.

Problema: produção sem CSP, sem trava contra moldura, sem nosniff e sem Permissions-Policy (H1 a H9). Os cookies de sessão do Supabase são legíveis por JS, então um XSS futuro vira roubo de sessão.

Restrição de arquitetura: CSP com nonce exige renderização dinâmica em todas as páginas e é incompatível com o PPR de cacheComponents (docs do Next). Proposta, a registrar como decisão nova: CSP sem nonce, com script-src 'self' 'unsafe-inline' (os payloads inline do RSC) e todo o resto fechado, para que um script injetado não consiga mandar nada para fora: connect-src, img-src e media-src só para a própria origem, o Supabase (https e wss) e blob:/data: onde a tela precisa. Se o Guilherme recusar, pare.

1. lib/seguranca/cabecalhos.ts (puro, testado) monta os cabeçalhos a partir de envPublico (URL do Supabase):
   - Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline' (+ 'unsafe-eval' só em dev); style-src 'self' 'unsafe-inline'; img-src 'self' blob: data: <supabase>; media-src 'self' blob: <supabase>; connect-src 'self' <supabase> wss://<host do supabase>; font-src 'self'; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self' + o Checkout do Asaas e o Google (conferir os redirects reais de app/comprar e de /entrar); frame-ancestors 'none'; upgrade-insecure-requests.
   - X-Frame-Options: DENY; X-Content-Type-Options: nosniff; Referrer-Policy: strict-origin-when-cross-origin no site inteiro (as páginas com token continuam com no-referrer); Permissions-Policy: microphone=(self), camera=(), geolocation=(), payment=(), usb=(); Strict-Transport-Security: max-age=63072000; includeSubDomains; preload.
2. Aplicar em next.config.ts headers() com source /:path*, sem tirar os cabeçalhos que já existem (/ouvir, /sw.js); poweredByHeader: false (H9).
3. Primeiro deploy de prévia com Content-Security-Policy-Report-Only. Percorrer no Playwright, contra o deploy de prévia: entrar, home do livro, gravar conversa (microfone), editor, montar e folhear, /a, /f, /m, /o, /ouvir e /comprar. Zero violação no console; só então trocar para a CSP que bloqueia.
4. Testes: valores de cada cabeçalho, nenhuma origem curinga e e2e que confere os cabeçalhos numa página.
5. Entrada no docs/mapa.md (Padrões › Cabeçalhos) e decisão T nova.

Aceite: curl -sI na produção mostra os 7 cabeçalhos; a página não abre dentro de um <iframe> de outro site; o fluxo inteiro roda no celular sem erro de CSP no console.
```

## Prompt S4. Consentimento do próprio autor no modo conversa [EGM]

```
Leia CLAUDE.md, docs/decisoes.md (P2, P8, P41, P85; grep -n), docs/designs/lgpd.md §11.1 e a migration 20261114120000_gravador_autor.sql (autor_consentir). Decisão aprovada: no modo conversa, o próprio autor dá um toque. Use o EGM (mexe em schema e no consentimento).

Problema: no modo conversa, o centro do produto, só o responsável confirma que o autor sabe. Voz é dado sensível; a LGPD pede o consentimento específico e destacado do titular (C1). Também: a revogação não tem efeito definido (B4) e a mensagem de criança não pede a declaração do adulto (C3).

1. Antes da 1ª conversa de um livro sem consentimento do autor: tela "Passe o celular para {apelido}", com uma frase grande em Newsreader ("Sua voz e suas histórias vão virar um livro da família. Pode guardar?") e um botão "Pode guardar minha voz". Embaixo, em texto pequeno: "Ainda não" (volta) e o link da privacidade.
2. Banco: o mesmo autor_consentimento_em/versão de books (vale uma vez por livro, como o link do autor) mais a origem ('link_autor' | 'conversa') e quem segurava o celular (usuário). Função autor_consentir_conversa(p_livro, p_versao) só para membro do livro. A gravação de conversa só começa com o consentimento (conferido no banco, não só na tela: o mesmo 'sem_consentimento' do link do autor). Livro que já tem o consentimento pelo link não pede de novo.
3. Livros que já gravaram conversa sem o toque: na próxima gravação, a tela aparece antes. As histórias antigas seguem (o responsável confirmou pela P41); anote a decisão.
4. Revogação (B4): defina no design o que acontece quando o autor revoga, por e-mail, pelo roteiro (para de gravar e de processar? some do livro?) e escreva em docs/lgpd/roteiros.md.
5. Mensagem de criança (C3): no /m, uma caixa "Sou adulto ou estou enviando por uma criança com a permissão dos pais", obrigatória, gravada com o consentimento da mensagem.
6. Testes: RLS e função (membro de outro livro recusa; sem consentimento a gravação de conversa recusa; com o consentimento do link passa), e2e da tela no styleguide e gate de design (régua do avô de 80 anos).

Aceite: num livro novo, abro Gravar conversa no celular, vejo "Passe o celular", o toque grava data, versão e origem, e a gravação começa; num livro com consentimento pelo link, não aparece.
```

## Segurança antes de vender (auditoria de 01/12/2026, portão 2)

Os dois prompts abaixo saem **antes de o pagamento sair do modo de teste** (T70: venda com CPF pelo Asaas, depois do S6). Ordem: S6 primeiro se o CNPJ e a data da revisão jurídica já existirem; senão, S5. Regras comuns: as mesmas do portão 1 (um prompt por sessão, Gate de fim de tarefa, SQL de subida e reversão antes de aplicar, nada de valor secreto no repositório público).

**Lição do portão 1, vale para os dois:** o PGlite roda como superusuário e não pega erro de permissão. Antes de aplicar em produção, rode a migration num branch do Supabase ou confira cada `alter ... owner`, `grant` e `revoke` contra os papéis reais (`porta_autor`, `authenticated`, `anon`). A ordem do deploy é sempre migration primeiro, merge logo depois.

## Prompt S5. Compra e portas públicas à prova de robô [EGM]

```
Leia CLAUDE.md, docs/mapa.md (Compra pelo Asaas, LGPD, Rotas), docs/decisoes-resumo.md (P83, T44, T60, T61, T67), docs/designs/compra-asaas.md (só as seções de limites e conferência), lib/qr/rede.ts e a migration 20261203120000_compra_asaas.sql (compra_criar e os tetos). Use o EGM (mexe em schema e em portas sem login).

Problema (auditoria J2, J3, O5):
- J3: a compra não tem desafio contra robô, e o teto MAX_COBRANCAS_HORA (30, espelhado no banco) vale para todas as compras juntas. Um script que cria 30 cobranças por hora trava as vendas de todo mundo. Hoje o pagamento está em sandbox, então a porta está fechada; abre no dia do CNPJ.
- J2: as portas públicas (/entrar link por e-mail, /comprar, /m mensagem, /f família, /a autor, /ouvir) têm teto por livro e por link, mas não por IP.
- O5: nenhuma regra própria no firewall da Vercel.

Pré-requisito do Guilherme: conta no Cloudflare (já existe, do backup) para criar um widget do Turnstile, ou decisão de usar outro desafio. Peça a chave por request_credential, nunca no chat.

1. Desafio contra robô (Cloudflare Turnstile, modo "managed", sem quebra-cabeça para quem é gente):
   - Na compra (/comprar, antes de compra_criar) e no pedido de link por e-mail (/entrar). Conferência no servidor (siteverify) antes de qualquer chamada ao banco ou ao Asaas; token de uso único; falha = frase curta, sem dizer por quê.
   - Fora das portas do autor (/a) e da família (/f, /m): a régua do avô de 80 anos manda. Ali vale só o limite por IP do item 2.
   - CSP (lib/seguranca/cabecalhos.ts): acrescentar só as origens do Turnstile em script-src, frame-src e connect-src, com teste. O e2e de cabeçalhos continua passando.
   - Variáveis TURNSTILE_SITE_KEY (pública) e TURNSTILE_SECRET_KEY (só Production e .env.local). Sem elas: em produção a compra fica fechada com aviso ao admin; em dev e no e2e, um modo de teste explícito.
2. Limite por rede, no banco, sem guardar IP:
   - Reaproveitar chaveDeRede (lib/qr/rede.ts, HMAC do IP com segredo, T44). Tabela de contagem por (porta, chave de rede, janela) com limpeza na varredura; nunca o IP puro (LGPD).
   - Tetos novos em lib/config.ts, espelhados no banco: compras por rede por hora, links de entrada por rede por hora, mensagens por rede por hora. Mostre os números propostos no design.
   - O teto global de cobranças continua, mas como disjuntor: ao bater, alerta ao admin (lib/inngest/alertas.ts, 1 por dia) e a compra mostra "volte em alguns minutos". Pesar no design: subir o teto global quando o limite por rede existir.
3. Firewall da Vercel: regras próprias (rate limit em /comprar, /entrar e /api/asaas; bloquear métodos que o app não usa). Confira o que o plano Hobby permite; o que só existe no Pro vai para a lista do T39. Configurar pelo MCP da Vercel e documentar em docs/seguranca/firewall.md.
4. Eventos: compra_bloqueada_robo e porta_limite_rede (só a porta e o tipo, nunca IP nem e-mail), linha em lib/eventos-acoes.ts; o painel de erros do admin mostra a contagem do dia.
5. Testes: siteverify falso (aceita, recusa, token repetido); limite por rede no PGlite (estoura, outra rede passa, janela vira); teto global vira disjuntor com alerta; e2e da compra com o widget em modo de teste; os testes de compra que já existem continuam passando.

Aceite: no sandbox, um script que tenta 50 compras seguidas da mesma rede é barrado na 6ª (ou no número aprovado) sem travar a compra de outra rede; no celular, uma compra de verdade passa sem desafio visível; o link do autor e o da família continuam sem nenhum passo a mais.
```

## Prompt S6. Controlador, registro, RIPD e política v2 [EGM]

```
Leia CLAUDE.md, docs/mapa.md (LGPD), docs/decisoes-resumo.md (P85 a P88, T62 a T68), docs/designs/lgpd.md §8 e §11, docs/lgpd/roteiros.md, docs/seguranca/s0-checklist.md §7 e §8, docs/seguranca/backup.md (seção LGPD) e lib/termos/ inteiro. Use o EGM (termos versionados, aceite e schema de retenção).

Pré-requisitos do Guilherme (sem eles, pare e diga o que falta):
- Razão social e CNPJ, ou a decisão escrita de publicar como pessoa física até o CNPJ. **Decidido em T70: pessoa física (CPF).** O design decide o que a página mostra do controlador (nome, CPF, endereço), à luz da LGPD e do Decreto 7.962/2013 (comércio eletrônico).
- Nome do encarregado e a caixa privacidade@ funcionando (teste: um e-mail chega).
- Os DPAs aceitos (S0 §7), com o que cada um diz sobre retenção e transferência internacional.
- A data da revisão jurídica. A v2 sai como rascunho para o advogado; só vale depois do OK dele.

Problema (auditoria A1 a A11, B6, C7): os termos publicados (v1) não identificam o controlador, afirmam cláusulas-padrão da ANPD sem lastro (A7), não dizem a base legal por finalidade (A5), não têm prazo de guarda para tudo (A8) e não refletem o que o portão 1 mudou.

1. Política e termos v2 (lib/termos/v2.ts; a v1 não se edita):
   - Controlador e encarregado de lib/termos/controlador.ts (A1, A2).
   - Base legal por finalidade (A5): gravar e transcrever (consentimento do autor, P88), resumo semanal, events, evals, alertas, compra (execução de contrato), obrigação fiscal.
   - Transferência internacional (A7): só o que os DPAs sustentam, operador por operador, com o país. Inclui a cópia no Cloudflare R2 (região leste da América do Norte, T65).
   - Prazos de guarda (A8): tabela por tipo de dado, incluindo "cópias de segurança apagadas em até 31 dias depois da exclusão" (T65) e o backup do Supabase.
   - O que o portão 1 decidiu: o sim do autor e como desistir (P88), áudio enviado pelo filho com a confirmação do responsável (risco aceito), vozes de terceiros na conversa, mensagem de criança.
   - TERMOS_VERSAO = 2 e privado.termos_versao() (migration): todo mundo aceita de novo na próxima entrada (P85).
2. Retenção automática (A8), no banco, na varredura diária, com o número em lib/config.ts espelhado:
   - events de sistema sem livro, ai_usage, qr_consultas e os contadores por rede do S5 (se já existir): proponha os prazos no design.
   - Nada que a prova exige some: aceites, autor_consentimentos, payments (fiscal).
3. Registro de pedidos do titular (B6): tabela só insert com tipo (acesso, correção, exclusão, revogação, portabilidade), data de chegada, prazo de 15 dias, data da resposta e quem atendeu (só ids). Lista no admin com os que vencem em 3 dias em destaque. Os pedidos que já entram pelo app (exclusão P87, revogação P88) gravam aqui também.
4. Documentos (docs/lgpd/, sem dado pessoal, o repositório é público até o fim do hackathon):
   - registro-de-operacoes.md (A3): finalidade, base, dados, titulares, operadores, retenção e transferência, por operação.
   - ripd.md (A4): relatório de impacto do tratamento de alto risco (voz de idoso + IA fora do Brasil), com riscos, medidas já tomadas (citando T65 a T68) e riscos residuais.
   - A landing (outro repositório, projeto ecoa-memorias): o que precisa mudar lá para usar a mesma política (A11); só a lista, não o código.
5. Testes: hash da v2 fixo (versoes.test.ts); aceite da v2 pedido a quem aceitou a v1; retenção apaga o vencido e preserva o que a prova exige; registro de pedidos só insert, com prazo calculado; e2e de /termos e /privacidade na v2 e da tela de aceite.

Aceite: /privacidade mostra a v2 com controlador, encarregado, base legal por finalidade, operadores com país e prazos; ao entrar, quem aceitou a v1 vê a tela de aceite uma vez; o admin vê os pedidos do titular com o prazo de cada um; registro-de-operacoes.md e ripd.md prontos para o advogado.
```

## Prompt S7. Áudio enviado só com o sim do autor [EGM]

Aprovado pelo Guilherme em 03/12/2026 (pergunta 5 do S6, `docs/designs/lgpd-v2.md`). Sai depois do S6.

```
Leia CLAUDE.md, docs/mapa.md (Sim do autor, Jobs), docs/decisoes-resumo.md (P34, P41, P44, P88, P89, T68), docs/designs/consentimento-autor-conversa.md (seções 4 e 6) e docs/designs/lgpd-v2.md (seção 6.2, linha do áudio enviado). Use o EGM (mexe em RLS e no que vai para a IA).

Problema (revisão do S6, segurança 1): num livro sem o sim do autor, um áudio que o responsável envia (WhatsApp, arquivo, lote) vai para a transcrição e para a IA nos EUA só com a declaração do responsável (P41). Voz de idoso é dado sensível: a base é o consentimento do próprio titular (art. 11, I e art. 33, VIII).

1. Áudio enviado num livro sem o sim do autor na versão atual (`autor_consentimento_versao >= privado.consentimento_autor_versao()`): é guardado, sem transcrição nem IA (como P34), no banco e não só na tela.
2. Na tela de Áudios e na home: "Falta o sim de {autor}" e o botão *Pedir o sim* (abre o envio do link do autor ou o "Passe o celular").
3. Quando o sim chega (link ou conversa), os áudios guardados entram na fila sozinhos, na ordem em que chegaram, respeitando os tetos de T38.
4. Revogado (P88): nada novo entra na fila; o que estava guardado fica guardado até a exclusão.
5. A política (v3 só se o texto mudar): a linha do áudio enviado deixa de ser risco residual; atualizar ripd.md.
6. Testes: RLS ou função recusa processar sem o sim; com o sim, a fila pega os guardados; revogado não processa; e2e da tela.

Aceite: num livro sem o sim, subo um áudio pelo celular e vejo "Falta o sim de {autor}"; o autor diz sim pelo link e, sem eu tocar em nada, a história começa a ser escrita.
```
