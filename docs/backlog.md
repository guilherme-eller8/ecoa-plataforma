# Backlog — ideias com hipótese a validar

Ideias que **não são decisões** e não estão em nenhuma onda. Cada uma tem hipótese, teste mais barato e critério de morte. Uma ideia só vira prompt em `docs/prompts.md` depois que o teste passar; aí entra como decisão nova em `docs/decisoes.md` (e em `docs/decisoes-resumo.md`), seguindo o `CLAUDE.md`. Nada aqui começa antes do fim da onda 1 (P24).

Registrado em 01/12/2026.

## Por que estas três

O pipeline atual da IA (transcrever → estruturar → editar → checar → verificar) é um **workflow**: o código decide a sequência e o Claude executa cada etapa. Isso é o certo para o texto da história, porque fidelidade e rastreabilidade (T8, T10) pedem um caminho previsível. Não transformar esse pipeline em agente.

Um **agente** é quando o Claude decide o próximo passo: recebe ferramentas, pede uma (`stop_reason: "tool_use"`), o servidor executa e devolve o resultado, e ele decide de novo até `end_turn`. Faz sentido quando o caminho depende do que se descobre no meio, o número de passos é imprevisível e um humano aprova antes de valer. As três ideias abaixo cumprem esse critério, da mais para a menos promissora.

Regras que valem para as três:

- **A saída nunca vale sozinha.** Tudo o que o agente produz é proposta ou sugestão; uma pessoa aceita (mesma lógica de P50).
- **Texto de família não passa pelo Inngest (T36).** Se o loop rodar em passos do Inngest, cada passo devolve só ids; o conteúdo fica no banco ou na memória da função.
- **Teto de uso conferido no banco** (como P54 e T38), contando cada chamada do loop. O loop termina por `end_turn`; o teto de iterações é proteção, não o critério de parada.
- **Ferramentas com escopo fechado:** cada ferramenta lê só o livro em questão, com o mesmo isolamento da RLS (T4), e devolve só os campos necessários.

---

## B1. Lacunas do livro → perguntas sugeridas

**Status:** candidata principal. Validar com concierge depois do Natal.

### O que é

Um agente lê as histórias prontas de um livro e devolve ao responsável três coisas:

1. **Lacunas por fase da vida.** Ex.: "Tem infância e casamento, mas nada dos 20 aos 30 anos."
2. **Conflitos entre histórias.** Ex.: "Na história *A mudança* ele chega a BH em 1962; em *O primeiro emprego*, em 1965." O agente anota o conflito com as duas fontes e **não escolhe** um dos valores; quem decide é a família.
3. **Perguntas sugeridas** para fechar as lacunas e esclarecer os conflitos, prontas para cair na aba *Para perguntar* (P33). O responsável marca as que quer; nenhuma entra sozinha.

### Exemplo de uso

O responsável tem 14 histórias prontas. Na home aparece *"Veja o que ainda falta no livro"*. Ao tocar, vê: "Faltam histórias dos 20 aos 30 anos. Sugestões: *Como foi o seu primeiro emprego?* *Onde o senhor morava quando conheceu a mamãe?*" e "As histórias *A mudança* e *O primeiro emprego* dão anos diferentes para a chegada em BH. Pergunta: *Em que ano o senhor chegou a BH?*". Ele marca duas e envia ao autor.

### Por que é agente, e não mais uma etapa do pipeline

Quantas histórias ler, quais aprofundar e onde procurar o conflito depende do que aparece na leitura. Um livro com 5 histórias e outro com 60 pedem caminhos diferentes. Desenho provável: um **coordenador** que lê o índice (títulos, anos, fase da vida) e delega a leitura de cada fase a um **subagente**, com contexto explícito (as histórias daquela fase, com ids), e depois junta os achados.

### Hipótese

Perguntas apontadas para o que falta no livro são enviadas mais do que as perguntas genéricas do banco, e geram mais gravações. Resultado: livro mais cheio e família engajada por mais tempo.

### Usuário

O responsável de um livro com 10 ou mais histórias prontas que parou de enviar perguntas. **Ainda sem nome:** escolher 3 responsáveis reais na hora do teste.

### Evidência hoje

Nenhuma. É intuição do fundador. Ninguém pediu.

### Teste mais barato (concierge)

1. Escrever o loop como **script local, fora do produto** (em `scripts/`, sem tela nem tabela nova).
2. Rodar sobre 3 livros reais, **só com o consentimento do responsável para abrir o texto (P68)**.
3. Mandar o resultado à mão, pelo WhatsApp, para os 3 responsáveis.
4. Medir em 7 dias, pelos eventos (T23), se alguma pergunta sugerida foi criada e enviada ao autor.

- **Sucesso:** 2 de 3 responsáveis enviam pelo menos 1 pergunta sugerida ao autor em 7 dias.
- **Morte:** nenhum envia. O script fica como estudo e o produto não muda.

### Desenho técnico (rascunho, só se o teste passar)

- **Ferramentas do agente:** `listar_historias(livro)` (id, título, ano, fase, tamanho; sem texto), `ler_historia(id)` (parágrafos com `fontes`), `listar_perguntas(livro)` (já feitas e pendentes, para não sugerir repetida), `registrar_achado({tipo: lacuna|conflito, fase, historias[], pergunta_sugerida})`.
- **Saída estruturada:** cada conflito traz as duas histórias e os parágrafos que o sustentam (mesma ideia de `fontes`, T8).
- **Onde roda:** função do Inngest, com o loop num único passo ou um passo por iteração que devolve só ids (T36).
- **Gatilho:** pedido do responsável, nunca automático. Conta no teto de IA do livro (P54).
- **Decisões que toca:** P30, P33, P35, P50, P54, P68, T8, T36, T38. Ler antes de propor.

### Riscos

- Sugestão que soa invasiva ("Por que o senhor não fala da sua primeira esposa?"). Precisa de critério explícito no prompt sobre o que não sugerir, com exemplos.
- Conflito falso por linguagem informal ("lá pelos anos 60"). Tratar data aproximada como faixa, não como valor.
- Custo: ler o livro inteiro a cada pedido. Medir no concierge antes de definir o teto.

### O que exercita da certificação (Claude Certified Architect)

Loop agêntico com `stop_reason` (1.1), coordenador e subagentes com contexto explícito (1.2, 1.3), lacunas de cobertura no relatório (5.3), conflito anotado com fonte em vez de escolhido (5.6), fontes preservadas na síntese (5.6).

---

## B2. Pedido livre no editor

**Status:** só com evidência de demanda. Hoje não há.

### O que é

No editor de uma história, um campo onde o membro escreve o que quer em linguagem natural. Ex.: *"Junte o 3º e o 4º parágrafos e troque 'tia Dora' por 'tia Dorinha' em toda a história."* O agente decide quais ferramentas usar e devolve **uma proposta** mostrada como diferença, igual às de hoje (P50). Nada muda sem *Aceitar*.

Hoje os pedidos de IA são poucos e fechados: tamanho, revisar trecho, acrescentar áudio (P50, P54). O B2 troca a escolha de botão por uma frase.

### Exemplo de uso

A filha percebe que o pai chama a tia de "Dorinha" no áudio e a IA escreveu "Dora". Ela escreve o pedido; o agente consulta o glossário, procura no áudio o trecho onde o nome aparece, confirma "Dorinha" e propõe a troca nos 3 parágrafos. Ela vê a diferença e aceita.

### Por que é agente

O caminho depende do pedido: às vezes basta trocar um texto; às vezes é preciso ouvir o trecho do áudio, consultar o glossário ou mexer em vários parágrafos. Não dá para fixar a sequência antes.

### Hipótese

Os membros querem corrigir coisas que os botões atuais não cobrem, e hoje desistem ou editam à mão parágrafo por parágrafo.

### Usuário

O membro que edita muito à mão. **Sem nome ainda.**

### Evidência hoje

Nenhuma. Antes de qualquer teste, olhar os dados que já existem:

- Quantas versões editadas à mão por história (T41) e que tipo de mudança (troca de nome, junção de parágrafos, correção de data).
- Pedidos feitos aos parceiros de design ou ao suporte do tipo "como eu faço para…".

### Teste mais barato

Contar, nas versões dos livros reais, quantas edições à mão seriam um único pedido em linguagem natural (ex.: a mesma troca de nome repetida em vários parágrafos).

- **Sucesso:** 30% ou mais dos livros ativos têm pelo menos 3 edições repetitivas desse tipo.
- **Morte:** abaixo disso, a ideia sai do backlog.

### Desenho técnico (rascunho)

- **Ferramentas:** `ler_historia`, `buscar_trecho_audio(texto)` (segmentos da transcrição que batem), `consultar_glossario(livro)`, `propor_mudanca({paragrafo, tira, poe})`.
- **Trava garantida pelo código, não pelo prompt:** um gancho antes de cada `propor_mudanca` recusa mudança em parágrafo travado (T12, P51), e `aplicar_proposta` continua conferindo no banco (T42). O prompt pode orientar; quem garante é o código.
- **Escrita livre continua livre enquanto a IA trabalha (P52).**
- **Decisões que toca:** P50, P51, P52, P54, T12, T41, T42.

### Riscos

- Pedido ambíguo ("melhore o texto") vira reescrita, o que contraria o "não inventa". O agente precisa recusar ou perguntar, com exemplos no prompt do que é pedido válido.
- Custo por pedido imprevisível (várias chamadas). Contar cada iteração no teto P54.

### O que exercita da certificação

Desenho de ferramentas com descrições claras (2.1), erros estruturados das ferramentas (2.2), hook que intercepta a chamada para garantir uma regra (1.5), enforcement programático em vez de instrução no prompt (1.4).

---

## B3. Triagem de suporte (interno)

**Status:** ferramenta interna do fundador. Só construir depois de 5 tickets reais do mesmo tipo.

### O que é

Um agente que o admin usa para diagnosticar um problema de um livro. Entrada: o id do livro e a reclamação (ex.: *"meu áudio não subiu"*). O agente consulta o estado do livro e devolve um diagnóstico com causa provável, evidência (ids de eventos e jobs) e próxima ação sugerida. **Só lê:** não muda nada no banco.

### Exemplo de uso

O responsável manda no WhatsApp: "Gravei ontem à noite e não apareceu nada." O admin roda a triagem; o agente lista as gravações do livro, vê uma gravação iniciada sem envio (P38, P73), confere o evento `job_falhou` (T53) de outra e responde: "Gravação X ficou no aparelho sem *Enviar*; gravação Y falhou na transcrição (código Z). Ação: pedir para abrir o app e tocar *Enviar*; reprocessar Y."

### Por que é agente

Cada reclamação leva a um caminho diferente: gravação, job, link do autor, pagamento, PDF. O agente escolhe o que consultar conforme o que encontra.

### Hipótese

O suporte da onda 1 vai tomar horas por semana do fundador em diagnósticos repetitivos que seguem o mesmo roteiro de consultas.

### Usuário

O Guilherme, como operador.

### Evidência hoje

Nenhuma, porque ainda não há volume de clientes. Registrar cada ticket a partir do Natal: o tipo, o tempo gasto e as consultas feitas. Isso segue a regra de "Depois do prompt 15" em `docs/prompts.md`.

### Gatilho para construir

5 tickets reais do mesmo tipo, ou mais de 2 horas por semana em diagnóstico.

### Desenho técnico (rascunho)

- **Ferramentas (servidor MCP próprio, só leitura):** `get_livro(id)` (plano, papéis, datas; sem nomes), `listar_gravacoes(livro)` (status, duração, datas), `listar_falhas_job(livro)`, `ler_eventos(livro, desde)` (pela `lerEventos` de `lib/eventos.ts`, T53).
- **Só ids e códigos, nunca texto de família** (P68, T53). As ferramentas devolvem só os campos que importam para o diagnóstico.
- **Erros estruturados:** cada ferramenta diz se a falha é temporária, de permissão ou de dado inexistente, e separa "não achei nada" de "não consegui consultar".
- **Bloqueio de escrita garantido no código:** o servidor MCP não expõe nenhuma ferramenta de escrita, e a conexão usa um papel do banco que não escreve.
- **Decisões que toca:** P38, P68, P73, T23, T53.

### Riscos

- Vazamento de dado de família no diagnóstico. Mitigado por ferramentas que nunca devolvem texto.
- Construir antes de ter tickets. Mitigado pelo gatilho acima.

### O que exercita da certificação

Servidor MCP com ferramentas e resources (2.1, 2.4), erros estruturados com categoria e se vale tentar de novo (2.2, 5.3), diferença entre falha de acesso e resultado vazio (2.2), corte de saídas verbosas das ferramentas (5.1), critérios de quando escalar para o humano (5.2).
