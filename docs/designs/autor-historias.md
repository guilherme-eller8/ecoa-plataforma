# Link do autor: todas as perguntas da lista, histórias, correção e complemento

Pedido do Guilherme em 05/12/2026, a partir do que **Luciano, um autor real**, disse depois de usar o link. Toca P37 e P55 (substitui as duas em parte) e mexe em RLS e no link sem login, então passou pelo EGM com 2 revisores (T28), cujos achados estão na seção 10. **Aprovado pelo Guilherme em 05/12/2026, com sim para as 3 perguntas da seção 9.**

SQL completo e testado em PGlite com as migrations reais (19 testes, inclusive a reversão):
- subida: `docs/designs/autor-historias/subida.sql`;
- reversão: `docs/designs/autor-historias/descida.sql`;
- testes: `supabase/tests/autor-historias.test.ts`.

Aprovado, a subida vira `supabase/migrations/20261209120000_autor_historias.sql` e a reversão `supabase/reversao/20261209120000_autor_historias.down.sql`.

## 1. Problema e evidência

O que Luciano pediu:

1. Ver no link **todas as perguntas que a família escolheu**, para gravar no tempo dele, sem esperar alguém mandar uma por uma.
2. Na história que já virou texto, poder **complementar** (mais detalhes, mais conteúdo).
3. Ver no link as histórias que **viraram texto** (retorno na hora) e poder **corrigir ou melhorar**.

O banco de produção em 05/12:
- **Nenhuma gravação pelo link do autor desde o começo**, com 25 aberturas em 5 livros.
- Nesses livros o autor via de 0 a 3 perguntas, e 128 estavam paradas em `para_enviar`. Um livro com 71 perguntas mostrava 1.

**Hipótese:** com a lista inteira e o retorno do texto, o autor grava sozinho.

**Métrica:** pelo menos 1 gravação pelo link (`recordings.author_access_id is not null`) em 7 dias no livro do Luciano, e em pelo menos mais 1 livro em 14 dias.

**Critério de morte:** zero gravações pelo link em 14 dias. Nesse caso:
- *Minhas histórias* sai do link (a rota some; no banco basta a reversão);
- o modo conversa fica como único caminho.

## 2. Escopo

**Entra:**

1. **Perguntas (P90, substitui P37).**
   - O link mostra a lista *Para perguntar* inteira (`para_enviar` e `enviada`), em tópicos por fase da vida como *Gravar conversa* (P80). As enviadas vêm primeiro, em "Para você agora". Respondidas e puladas não aparecem.
   - O nome e o áudio de quem sugeriu só aparecem nas enviadas: a família ainda decide quando o autor ouve a voz de quem sugeriu.
   - *Enviar ao autor* continua, como lembrete de uma pergunta pelo WhatsApp.
2. **Minhas histórias (P91, substitui P55 em parte).**
   - Lista das histórias do livro. A pronta mostra título, ano e texto. A em andamento mostra "Escrevendo…", e a tela relê a cada 8 s enquanto houver alguma.
   - Vale também para histórias que a família ainda não revisou: o retorno na hora é o pedido.
3. **Corrigir (P92).** O autor toca num parágrafo, corrige e salva.
   - Cada correção vira uma versão com origem `autor`.
   - O parágrafo fica travado como editado à mão (T12).
   - A marca *pronta* (revisada, P48) sai, e a família confere de novo antes de imprimir (P67).
4. **Complementar (autor, P93).** *Complementar esta história* grava até 30 min (P53), e o áudio segue o caminho de *Gravar mais*: proposta da IA (P50) que **a família aceita** no editor.
   - O autor vê "Seu complemento está com a família para conferir".
   - Enquanto houver um complemento ou uma proposta de áudio pendente, ele espera. Assim não descarta a proposta que a família está conferindo.
5. **Complementar (família).** O editor ganha o botão **Complementar história**, visível sempre que a história está pronta e a IA está liberada, sem precisar da trava de edição.
   - Hoje *Acrescentar áudio* é um link pequeno no cabeçalho "O que foi falado", que só aparece durante a edição (`tela-editor.tsx:936`).
   - O botão abre a mesma folha (gravar ou subir áudio).
6. **IA corrige pelo áudio.** O prompt `integrar` aceita correção de fato dita no áudio novo (nome, ano, lugar), trocando o parágrafo com `substituir`. É uma linha nova no prompt.

**Fica fora (com motivo):**

- **Ouvir a voz no link do autor:** exigiria abrir para o token a leitura de `qr_codes` ou das gravações de outros membros. A voz já toca pelo QR e pelo `/o`.
- **O autor aceitar a própria proposta da IA:** exigiria diferença, trava e `aplicar_proposta` sem login. A família confere (P50).
- **Apagar parágrafo, mudar título ou ano pelo link:** só correção de texto de um parágrafo existente.
- **Mensagens da família (P21, T5):** continuam fora. O token não ganha nada em `family_messages`, `causos`, `polls` ou `poll_votes`, e o teste `autor-isolamento` continua valendo.
- **Limite por rede no `/a`:** T69 decidiu não contar a rede no `/f` e no `/a`. Aqui os tetos são por livro e por história, no banco (seção 5).

## 3. Telas (link do autor)

Régua do autor (`tela-autor.tsx`): texto de 20 px ou mais, alvo de 56 px, uma ação principal por tela.

**Início `/a/{token}`** (já existe):
- A ação principal continua sendo gravar.
- Com 1 ou mais histórias, aparece embaixo o botão secundário **Minhas histórias (N)**.
- A lista de perguntas vem em tópicos por fase (`TopicoDePerguntas`, extraído de `tela-gravar-conversa.tsx` para `components/autor/`). As enviadas ficam num bloco aberto no topo, "Para você agora". Até 8 perguntas, todos os tópicos vêm abertos (P80).
- Tópico vem do prefixo de `banco_id`; sem `banco_id`, a pergunta cai em "Outras".

**Lista `/a/{token}/historias`:**
- Cartões com título e ano (Newsreader). Em andamento: "Escrevendo…".
- Estado vazio: "Suas histórias aparecem aqui depois que você gravar." + botão **Gravar uma história**.

**História `/a/{token}/historias/{id}`:**
- Texto em Newsreader de 20 px, parágrafo por parágrafo. Dica de primeira vez (1 linha): "Toque num parágrafo para corrigir."
- Tocar num parágrafo abre a folha com o parágrafo num campo grande, **Salvar** (principal) e **Cancelar**.
- Ação principal da tela: **Complementar esta história**, que abre o gravador (`/a/{token}/historias/{id}/complementar`) com o mesmo componente `Gravar` e o teto de 30 min.
- Complemento pendente: no lugar do botão, a faixa "Seu complemento está com a família para conferir."
- Alguém da família editando (trava ativa ou vencida há menos de 3 min): "{nome} está mexendo nesta história agora. Tente daqui a pouco."
- Livro fechado (P4): só leitura, sem botões.
- Erros do complemento com frase própria:
  - `sem_consentimento_ia`: "A família ainda precisa liberar a escrita. Peça a quem faz o seu livro."
  - `complemento_longo`: "Esta história já está bem longa. Conte numa história nova."
  - `limite_gravacoes`: a frase que já existe.

**Depois de enviar uma gravação** (já existe "Recebido"): o link **Ver minhas histórias** é acrescentado.

## 4. Tela da família

`tela-editor.tsx`:
- O link *Acrescentar áudio* sai do cabeçalho "O que foi falado" e vira o botão secundário **Complementar história**, com ícone de microfone, logo abaixo do texto.
- Aparece com `ia` e a história pronta, sem `editando`: `acrescentar_audio` não usa a trava, e `FolhaAcrescentar` não depende dela.
- A folha passa a se chamar *Complementar história*, com o texto: "Grave ou suba um áudio com mais detalhes ou uma correção. A IA junta ao texto e você confere antes de entrar."

A proposta vinda do autor aparece como qualquer proposta de áudio. A correção do autor aparece em *Versões* com origem `autor` ("{autor} corrigiu"), e a história volta a pedir *Marcar como pronta*.

## 5. Banco

Padrão T29: as portas `autor_*` têm dono `porta_autor` e fixam o livro do token (`privado.acesso_do_autor`). As políticas de `porta_autor` só abrem esse livro, e as colunas são concedidas uma a uma.

**O que muda:**

| Peça | Mudança |
|---|---|
| `prompts` | Política de `porta_autor`: `estado in ('para_enviar','enviada')`; mais `select (banco_id)` |
| `stories` | `porta_autor` lê `id, book_id, titulo, ano, estado, texto, texto_marcacoes, texto_rev, arquivada_em, criado_em` e escreve `texto, texto_marcacoes, texto_rev, texto_por, texto_origem, texto_em, revisada_em, revisada_por`, só no livro do token e só em história pronta e não arquivada |
| `edit_locks`, `story_proposals`, `story_versions` | **Nenhum privilégio novo para `porta_autor`.** Ele lê o que precisa por 3 auxiliares de dono postgres, executáveis só por ele, que também filtram pelo livro fixado |
| `privado.autor_texto(story)` | Texto atual normalizado (o de `stories` ou o da última versão com título e ano de `stories`, como `aplicar_proposta`), parágrafos com `id` e `editado` (`paragrafos_atuais`), mais os grifos |
| `privado.autor_situacao(story)` | Quem edita (trava ativa ou vencida há menos de 180 s), complemento pendente (proposta de áudio `gerando`/`pronta` ou gravação presa à história ainda sem processar) e correções do autor nas últimas 24 h, no livro e na história |
| `privado.autor_pode_complementar(story, s)` | As contas de `acrescentar_audio` feitas antes de gravar: história pronta do livro, consentimento de IA, nada pendente, até 30 min, teto de fala e de áudios da história, e até 3 complementos do autor por dia |
| `recordings` | `porta_autor` grava `para_historia`; política restritiva **"porta do autor acrescenta só em história pronta"** (nome próprio; a dos membros continua) |
| `autor_pagina` | Lista inteira, `banco_id`, `enviada`, sugestão só na enviada, contagem de histórias, até 300 perguntas |
| `autor_historias(token)` | Até 200 histórias, sem falhou nem arquivada; exige o sim atual do autor |
| `autor_historia(token, story)` | Só `id` e `texto` de cada parágrafo (sem fontes nem grifos); outro livro responde igual à inexistente; exige o sim atual |
| `autor_corrigir_paragrafo(token, story, rev, par, texto)` | Ver abaixo |
| `autor_preparar_gravacao(…, p_para_historia)` | Corpo inteiro reescrito: pergunta em `para_enviar` ou `enviada`, complemento conferido por `autor_pode_complementar`, insert com `para_historia`. O parâmetro novo tem padrão nulo, e as chamadas atuais continuam valendo |
| Tetos novos | 100 correções por livro e 20 por história em 24 h; 3 complementos por dia; carência de 180 s da trava. Espelhados em `lib/config.ts` e em `config-banco.test.ts` |
| Índice | `story_versions (book_id, criado_em) where origem = 'autor'` (contagem do teto) |

**`autor_corrigir_paragrafo`:**
1. Limpa o texto: NFC, sem caracteres de controle nem de direção (U+202E etc.).
2. Exige o sim atual do autor e o livro aberto.
3. Trava a linha da história. Recusa se a família está editando (`historia_ocupada`), se o `rev` está velho (`texto_desatualizado`) ou se passou do teto (`limite_correcoes`).
4. Guarda antes a sessão pendente de um membro (`guardar_versao`).
5. Grava o parágrafo com `editado = true`, tira só os grifos dele (comparação por texto, sem conversão que possa falhar), põe `texto_origem = 'autor'`, limpa `revisada_em` e guarda a versão.
6. Texto grande demais dá `texto_grande`.

`servico_confirmar_audio` já marca `respondida` a partir de `para_enviar` ou `enviada`, e não muda. O pipeline já desvia `para_historia` para `acrescentar_audio`, e também não muda.

**Reversão:** recria `autor_pagina` e `autor_preparar_gravacao` de 20261206120000 e tira políticas, privilégios de coluna, auxiliares, tetos e o índice. As versões `autor` e as gravações de complemento ficam: são só insert e nenhum dado é apagado. O teste prova que a política dos membros em `recordings` sobrevive.

## 6. Código

- `lib/autor/historias.ts` (servidor): `historiasDoAutor(token)` e `historiaDoAutor(token, id)`, pelo `clienteAnonimo().rpc`, validadas por zod em `lib/autor/tipos.ts`.
- `app/a/[token]/acoes.ts`:
  - `corrigirParagrafo`: zod com o id `^[a-z0-9-]{1,40}$` e o texto até `MAX_LETRAS_PARAGRAFO`.
  - `preparar`: ganha `paraHistoria` opcional.
  - Eventos `autor_corrigiu` e `autor_complementou`, só com ids, em `lib/eventos-acoes.ts`.
- Páginas `app/a/[token]/historias/page.tsx`, `[historiaId]/page.tsx` e `[historiaId]/complementar/page.tsx`; telas `components/telas/tela-autor-historias.tsx` e `tela-autor-historia.tsx`; exemplos no styleguide.
- `lib/erros-banco.ts`: frases para `historia_indisponivel`, `historia_ocupada`, `limite_correcoes`, `texto_grande`, `sem_consentimento_ia`, `complemento_pendente` e `complemento_longo`.
- `lib/ai/prompts/integrar.md`: uma linha (seção 2, item 6).
- Editor: seção 4.

## 7. Testes

- `supabase/tests/autor-historias.test.ts` (19, já passam com o rascunho):
  - perguntas: lista, ordem, outro livro;
  - histórias: lista, texto nulo, outro livro igual à inexistente, sem o sim;
  - correção: versão, trava do parágrafo, grifos, revisada, rev velho, vazio, outro token, caracteres de controle, trava da família com carência, teto, livro fechado, nenhum privilégio de tabela;
  - complemento: história pronta, pendente, outro livro, escrevendo, longo, com pergunta, sem IA, proposta da família;
  - reversão.
- Faltam na construção:
  - sugestão de causo em `para_enviar` sem nome nem áudio;
  - corrida entre correção e `salvar_historia` da família;
  - `rotas-autor.test.ts` com as rotas novas sob `/a/` (sem sessão, sem cache);
  - e2e do styleguide: lista vazia, escrevendo, folha de correção, complemento pendente.

## 8. Riscos aceitos

- **Pergunta que o filho queria fazer ao vivo (P33):** agora o autor pode responder antes. O que a família quer guardar fica em *Sugestões* ou como pulada.
- **Link vazado reescreve texto:** no máximo 20 correções por história e 100 por livro por dia. Cada correção é uma versão (a família restaura em *Versões*), e a história volta a pedir revisão antes de imprimir.
- **Autor lê texto da IA antes da família:** é o pedido. Inclui histórias de conversa, em que a família falou junto com ele.
- **A família não é avisada do complemento** até abrir a história. A proposta aparece no editor. Se Luciano complementar e ninguém aceitar em 3 dias, entra um aviso.
- **Cota de IA compartilhada:** 3 complementos de até 30 min por dia usam até 90 dos 240 min diários do livro (T38).

## 9. Perguntas para o Guilherme

1. O autor **corrige direto** (vira versão; a família vê em *Versões* e marca como pronta de novo) e **complementa por proposta** que a família aceita. Pode ser assim?
2. A correção do autor **tira a marca de pronta** (revisada), para a família conferir antes de imprimir. Antes eu tinha proposto manter, e o revisor de segurança mostrou que um link vazado mudaria texto já revisado sem ninguém ver.
3. O nome e o áudio de quem sugeriu só aparecem para o autor nas perguntas **enviadas**. O texto da pergunta aparece em todas. Pode ser assim?

## 10. Revisão do EGM (05/12, uma rodada, 2 revisores em Sonnet)

**Detalhes do código:** 10 achados, todos tratados.
- Texto nulo em história recém-escrita: `autor_texto`.
- Nome de política repetido: nome próprio.
- Corpo da função faltando: SQL completo.
- Complemento sem conferir IA e cotas: `autor_pode_complementar`.
- `limit` que não limitava: subconsulta.
- Reversão incompleta: completa e testada.
- `revoke from public` nas funções novas.
- Posição do botão no editor.
- Contagem de mudanças de `autor_pagina`.
- Frases de erro.

**Segurança:** 12 achados.
- **Tratados:**
  - sugestão só na enviada;
  - tetos por história e livro, com índice, e a marca de revisada sai;
  - complemento não descarta proposta pendente, com teto próprio e conferência de IA;
  - texto nulo;
  - nome de política;
  - sim atual exigido em todas as portas novas;
  - grifos sem conversão;
  - `limit` real e teto de perguntas;
  - carência da trava;
  - privilégios mínimos (auxiliares no lugar de grants em 3 tabelas; sem `versao_rev` nem `texto_por` na leitura);
  - limpeza de texto e `texto_grande`.
- **Aceito como risco:** o autor lê histórias não revisadas e de conversa (é o pedido, seção 8).
- **Fora:** limite de taxa na borda (T69 já decidiu para o `/a`) e `nao_mudou` no polling (8 s só enquanto há história escrevendo).

O teste local pegou 3 erros que a revisão não viu (funções e coluna sem permissão para `porta_autor`), já corrigidos.
