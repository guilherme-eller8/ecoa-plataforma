# Ecoa Memórias

**A família grava conversando e a IA transforma a voz do avô em livro impresso, com um QR em cada história que toca a voz original para sempre.**

[App no ar](https://app.ecoa-memorias.com.br) · [Vídeo (2min31)](https://www.youtube.com/watch?v=n8wwjWwslfM) · Trilha: Cultura & economia criativa · Hack Brasil 2026

---

## O problema

Toda família tem alguém cujas histórias vão se perder. "Um dia a gente grava" quase nunca acontece. Quando acontece, vira um áudio perdido no WhatsApp. Um livro de memórias hoje depende de biógrafo: é caro, demorado e escrito por outra pessoa.

## O que a Ecoa faz

A família (um responsável e até 5 irmãos ou parentes) ou o próprio autor faz o livro, do primeiro áudio ao PDF da gráfica, sem ninguém da Ecoa no meio.

1. **Perguntar.** O filho escolhe perguntas por fase da vida (infância, juventude, trabalho, família…) e manda ao autor pelo WhatsApp. A família sugere perguntas e causos por um link do grupo, sem login.
2. **Gravar conversando.** Celular na mesa do almoço, sem roteiro e sem limite de tempo. O autor também grava sozinho, pelo link pessoal dele, sem login.
3. **A IA escreve, sem inventar.** Cada história sai em primeira pessoa, na voz do autor. Cada parágrafo aponta para os trechos do áudio que o sustentam: tocar numa frase toca a voz dizendo aquilo. Conversas longas são divididas em histórias, e a família confirma a divisão.
4. **Mensagens surpresa.** Irmãos e netos deixam mensagens que viram um capítulo que o autor só vê com o livro impresso.
5. **Montar e folhear.** Capa, ordem das histórias e fotos. Você folheia o livro página a página exatamente como ele vai sair da gráfica (A5, capa dura).
6. **QR que toca a voz.** Cada história impressa tem um QR. Daqui a trinta anos, o bisneto aponta o celular e ouve a voz original.

## Testar sem login (para o júri)

Dois livros no ar. O de demonstração é fictício e está aberto para testes. O do Marcelo Eller, pai do autor do projeto, usa gravações reais publicadas com a autorização dele.

| O que fazer | Link |
| --- | --- |
| **Ser o autor:** ver as perguntas, gravar uma história pela voz e ler o que a IA escreveu (livro de demonstração, autor fictício) | [app.ecoa-memorias.com.br/a/v1_mC8R4BafKnpaRXNuyP84Of](https://app.ecoa-memorias.com.br/a/v1_mC8R4BafKnpaRXNuyP84Of) |
| **Ser a família:** sugerir uma pergunta ou um causo pelo link do grupo de WhatsApp (livro de demonstração) | [app.ecoa-memorias.com.br/f/v1_kKgRzhwDfIPXx4PzN36bPF](https://app.ecoa-memorias.com.br/f/v1_kKgRzhwDfIPXx4PzN36bPF) |
| **Ouvir pelo QR impresso:** a voz real do Marcelo na história "Um ano muito abençoado em Belo Horizonte" (1980) | [ouvir.ecoa-memorias.com.br/YSURRRPY](https://ouvir.ecoa-memorias.com.br/YSURRRPY) |

O vídeo mostra o lado do responsável (editor, fotos, montagem e livro), que exige login e a compra do plano: o texto que a IA escreveu e as perguntas que ela devolve à família ("Para a próxima conversa") quando falta um dado, em vez de inventar.

## Como a IA funciona

O princípio é o de **um jornalista que não inventa**. A IA edita a fala (tira repetições, ordena, dá ritmo), mas cada afirmação precisa ter uma fonte no áudio. O que não tem fonte vira um aviso *Confira* para a família, e não texto no livro.

```mermaid
flowchart LR
  A[Gravação no celular<br/>upload retomável] --> B[Transcrição<br/>com falantes]
  B --> C[Estruturar<br/>quem é quem, trechos vazios]
  C --> D{Conversa longa?}
  D -- sim --> E[Dividir em histórias<br/>família confirma]
  D -- não --> F
  E --> F[Escrever<br/>cada parágrafo com as fontes]
  F --> G[Verificar<br/>IA + checagens sem IA]
  G --> H[Editor: tocar na frase<br/>e ouvir o trecho]
  H --> I[PDF da gráfica<br/>QR com o recorte da voz]
```

- **Parágrafo com fonte.** O schema da escrita (`lib/ai/schemas.ts`) obriga cada parágrafo a trazer os ids dos segmentos da transcrição que o sustentam. É isso que liga a frase ao áudio no editor e o QR ao trecho certo da voz.
- **Duas camadas de verificação.** Um passo de IA confere o texto contra a transcrição. As checagens determinísticas de `lib/ai/checagens.ts`, sem IA e com custo zero, comparam cada parágrafo com as falas que ele cita e marcam números, relações de causa ("por isso") e emoções que o áudio não sustenta.
- **Modelos por tarefa.** Um modelo Claude rápido estrutura e classifica; um mais capaz escreve e verifica. Os nomes e os preços ficam em `lib/config.ts`, a única fonte dos números do negócio. A memória do livro (glossário de pessoas e lugares e resumos das histórias já prontas) entra com cache de prompt.
- **A família no controle.** Toda sugestão da IA aparece como uma diferença a aceitar ou recusar. Um trecho editado à mão fica travado e a IA não mexe mais nele.
- **Evals em produção.** O painel do admin mede custo e tempo por história, adoção e falhas, só com números e códigos. Abrir o texto de uma história exige o consentimento do responsável.

## Arquitetura

| Camada | Escolha | Por quê |
| --- | --- | --- |
| App | Next.js 16 (App Router, Cache Components), TypeScript strict, Tailwind 4 | Uma tela, uma ação, celular primeiro |
| Dados | Supabase (Postgres, Auth, Storage, Realtime) em São Paulo | Voz e texto de família ficam no Brasil |
| Jobs | Inngest, com passos curtos e retentativas | Transcrição e escrita sobrevivem a falhas. Uma varredura retoma gravações órfãs |
| IA | Claude (escrita e verificação), ElevenLabs Scribe (transcrição com falantes) | Fidelidade antes de estilo |
| PDF | Typst compilado no servidor, `mupdf` e `sharp` | PDF pronto para a gráfica (sangria, TrimBox), com cada QR conferido lendo a página rasterizada |
| Voz do QR | `ffmpeg` recorta o trecho da história | O QR toca só aquela história, para sempre |
| E-mail e pagamento | Resend; Asaas (Pix e cartão) | Sem assinatura: um plano, um livro |

**Segurança (inegociável):**

- RLS em todas as tabelas, com teste automático de isolamento entre livros. Os testes rodam no PGlite com as migrations reais (`supabase/tests/`).
- Links sem login (autor, família, mensagem, QR) com 128 bits ou mais. No banco fica só o hash. O link que precisa ser mostrado de novo é derivado por HMAC de um segredo versionado.
- O link do autor nunca lê as mensagens da família. Isso é garantido pelo banco e por teste, não só pela tela.
- O áudio original, os QR e os PDFs publicados nunca são apagados por ação comum.

## Em números

Tudo construído de 8 a 30 de novembro de 2026, por uma pessoa:

- 190+ commits e 28 migrations, cada uma com a sua reversão.
- 108 arquivos de teste (Vitest e banco no PGlite) e 24 suítes end-to-end (Playwright).
- 140+ decisões de produto e de arquitetura registradas com data e motivo (`docs/decisoes.md`).

## Como foi construído

Fundador solo, com Claude Code. O processo está versionado no repositório:

1. **PRD** (`docs/prd.md`) como fonte da verdade.
2. **Toda decisão registrada** (`docs/decisoes.md`, uma linha por decisão em `docs/decisoes-resumo.md`). Uma decisão substituída nunca é apagada.
3. **Design doc revisado por agentes** antes de qualquer mudança em schema, RLS ou links sem login (`docs/designs/`).
4. **Gate de fim de tarefa:** build, lint, testes unitários, de banco e e2e, e lint de design nas telas, em 390, 768 e 1440 px.

O mapa do código fica em `docs/mapa.md`.

## Rodar localmente

```bash
npm install
cp .env.example .env.local   # preencha as chaves (guia em docs/setup/)
npm run dev
```

```bash
npm test            # unitários e banco (PGlite, sem Supabase)
npm run test:e2e    # telas com dados de exemplo (sem Supabase)
npm run build && npm run lint
```

## Estrutura

```
app/          rotas (responsável, autor /a, família /f, mensagem /m, compartilhar /o, QR /ouvir)
components/   telas e UI
lib/          domínio: ai/, pipeline/, divisao/, editor/, livro/ (PDF e Typst), qr/, pagamento/…
supabase/     migrations, reversões e testes de banco
e2e/          Playwright
docs/         PRD, decisões, designs e mapa do código
```

## Licença

Código público para leitura, execução e avaliação, inclusive pelo júri do Hack Brasil 2026. Todos os direitos reservados a Guilherme Eller.
