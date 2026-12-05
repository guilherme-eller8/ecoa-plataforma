# Mapa do código

Onde cada coisa mora e os padrões que se repetem. Leia antes de procurar no repositório; abra só os arquivos do assunto da tarefa. Atualize quando criar uma pasta ou um padrão novo.

## Rotas (`app/`)

| Caminho | O que é | Quem entra |
| --- | --- | --- |
| `/entrar`, `/auth/*` | Login (Google, link por e-mail) | público |
| `/entrar/segunda-etapa` | Código do app autenticador do admin: cadastrar uma vez, digitar sempre (S2, T66) | admin com sessão aal1 |
| `/` | Abre o livro mais recente; admin escolhe entre o admin e os próprios livros (Evals 1A) | sessão |
| `/livro/[id]` | Home do livro | membro |
| `/livro/[id]/configurar/[passo]`, `/kit`, `/configuracoes` | Configuração inicial, kit de início, ajustes | membro |
| `/livro/[id]/perguntas`, `/enquete/nova` | Perguntas, causos, enquete | membro |
| `/livro/[id]/audios` | Áudios recebidos | membro |
| `/livro/[id]/historias` (+ `/nova`, `/gravar`) | Lista e nova história | membro |
| `/livro/[id]/historias/[historiaId]` | Acompanhar ou editar (história pronta) | membro |
| `…/[historiaId]/dividir`, `/versoes`, `/gravar`, `/parar`, `/amostra` | Divisão, histórico, gravar mais, PDF da amostra | membro |
| `/livro/[id]/pessoas` | Quem ajuda: convidar pelo nome (P81), cancelar, remover, sair (prompt 11) | membro |
| `/livro/[id]/bemvindo` | Boas-vindas de quem aceitou o convite: gravar ou deixar mensagem (P82) | membro |
| `/convite/[token]` | Convite de co-facilitador: pelo nome, o convidado define o próprio e-mail (cookie de dono); aceitar com sessão | sem login (aceitar com sessão) |
| `/o/[token]` | História compartilhada no grupo (voz e texto) | sem login |
| `/resumo/sair/[membro]/[token]` (+ `/um-clique`) | Descadastro do resumo semanal | sem login |
| `/livro/[id]/mensagens` | Mensagens da família (curadoria, convite) | membro |
| `/livro/[id]/montar` (+ `/capa`, `/conferir`) | Montar o livro em 3 passos: conteúdo, capa, conferir e publicar (prompt 13) | membro (só o responsável publica) |
| `/livro/[id]/montar/folhear` | Folhear o livro antes de publicar, página a página (P72) | membro |
| `/livro/[id]/publicado/[versao]` | Versão publicada: prévia página a página e os 2 PDFs | membro |
| `/comprar` | Compra do plano: e-mail, sugestão de domínio, *Continuar* (P83) | público |
| `/comprar/[compra]` | Nome e CPF, Pix na página ou cartão no Checkout do Asaas, estado do pagamento; ações só com o cookie do dono (`ecoa_compra`) | público, sem cache nem índice |
| `/termos`, `/privacidade` | Termos de uso e política de privacidade, versão atual de `lib/termos/` (P85); quem vende e o controlador vêm de `CONTROLADOR_*` (P89) | público |
| `/aceitar` | Aceite da versão atual dos termos para quem já usa (portão de `livroDaPagina` e de `/`) | sessão |
| `/livro/[id]/baixar` (+ `/[parte]`) | Baixar tudo: partes `.zip` montadas na hora (P86, T63) | só o responsável |
| `/admin/exclusoes` | Pedidos de exclusão: registrar (titular por e-mail, com o dia de chegada e a verificação), cancelar e excluir depois da carência (P87, T71) | `app_metadata.role = admin` |
| `/admin/pedidos` | Pedidos do titular: registrar, responder, prazo de 15 dias (5 no arrependimento) com destaque de 3 dias (S6, T71) | admin com aal2 (`exigirAdmin`) |
| `/api/asaas` | Aviso (webhook) do Asaas: token `asaas-access-token`, 200 sempre que confere (T60) | Asaas |
| `/f/[token]` | Link da família (causos, enquete) | sem login |
| `/m/[token]` | Deixar mensagem para o livro (só escreve; prompt 12) | sem login |
| `/a/[token]` (+ `/gravar`) | Área do autor: gravar, a lista *Para perguntar* inteira em tópicos (P90) | sem login |
| `/a/[token]/historias` (+ `/[historiaId]`, `/[historiaId]/complementar`) | Minhas histórias do autor: ler, corrigir um parágrafo e complementar por áudio (P91 a P93) | sem login, sem cache |
| `/ouvir`, `/ouvir/[codigo]` | Player do QR (host `ouvir.` reescreve `/` e `/{código}`) | público |
| `/admin` (exige aal2, S2) (+ `/aderencia`, `/aderencia/[livro]`, `/erros`) | Admin: livros, aderência e página do cliente por livro (plano, uso, custo), erros (prompt 15, Evals 1A) | `app_metadata.role = admin` |
| `/admin/evals` (+ `/adocao`) | Evals 1A: custo e tempo; adoção e livros para conversar | `app_metadata.role = admin` |
| `/api/inngest` | Funções do Inngest (inclui `livro-exportar`, que gera os PDFs) | Inngest |
| `/styleguide/[tela]` | Telas com dados falsos (gate de design) | dev ou `ECOA_STYLEGUIDE=1` |

`proxy.ts` decide antes de renderizar: host `ouvir.` (`lib/qr/host.ts`), `/f`, `/a` e `/o` sem sessão (`/a` também sem cache, porque mostra o texto das histórias), o resto renova a sessão e aplica `lib/rotas.ts`. Páginas com token (`/convite`, `/o`, `/resumo/sair`) saem com `no-store`, `noindex` e `no-referrer` (`ehPaginaComToken`).

## Padrões

- **Página:** componente síncrono com `<Suspense>` e `params.then(...)` (`cacheComponents`). Dado: `livroDaPagina(id)` em `lib/livro/acesso.ts`.
- **Ação do servidor:** arquivo `acoes.ts` ao lado da página, `"use server"`, ligada com `.bind(null, id, …)` e passada à tela em `acoes={…}`. Acesso: `livroDaAcao(id)`; escrita pelo banco com `clienteSessao()` (RLS) e `rpc` de funções `security definer`. Resposta: `Resposta<T>` de `lib/livro/tipos.ts`; erro do banco vira frase por `fraseDoErro` (`lib/erros-banco.ts`).
- **Tela:** `components/telas/tela-*.tsx` recebe dados e ações por props, sem buscar nada; os exemplos ficam em `lib/exemplos/prompt*.ts` e entram em `lib/styleguide.ts` + `app/(dev)/styleguide/[tela]/vitrine.tsx`. UI base em `components/ui/` (`Botao`, `Campo`, `FolhaInferior`, `DicaPrimeiraVez`, `EstadoVazio`, ícones).
- **Clientes Supabase:** `clienteSessao` (membro, RLS), `clienteAnonimo` (portas sem login: `familia_*`, `autor_*`), `clienteAdmin` (chave secreta: só servidor, só caminhos lidos do banco). Tipos gerados à mão em `lib/supabase/tipos.ts` (acrescente só o que mudou).
- **Storage:** buckets privados `audios`, `acervo`, `causos`, `qr`, `mensagens`; leitura por `assinarLeitura` (`lib/storage/assinar.ts`); upload por token assinado no servidor e conferência de tamanho e primeiros bytes (`lib/storage/upload.ts`).
- **Leitura de muitas linhas:** a API corta cada pedido em `max_rows` (1.000) sem avisar. Somar no banco (funções `admin_*`); quando precisar das linhas, `lerEmBlocos` (`lib/supabase/paginar.ts`) com ordem estável.
- **Eventos:** `registrarEvento` e `lerEventos` (`lib/eventos.ts`, única porta da tabela; teste confere), ação nova = linha em `lib/eventos-acoes.ts`; detalhes só com ids e números.
- **Números de negócio:** só em `lib/config.ts`; os conferidos no banco têm função `privado.*()` espelhada e entram em `supabase/tests/config-banco.test.ts`.
- **Erros do SQL:** `raise exception '<codigo>'` precisa de frase em `lib/erros-banco.ts` (o teste confere).
- **Jobs:** `lib/inngest/funcoes.ts` (pipeline, propostas, varredura), `lib/inngest/qr.ts` e `lib/inngest/resumo.ts` (resumo semanal, 1 passo por membro), `lib/inngest/falhas.ts` (grava `job_falhou`), `lib/inngest/livro.ts` (PDFs do livro), `lib/inngest/alertas.ts` (Evals 1A: fila parada, gasto e cotas por e-mail a cada 30 min; órfãs em `lib/pipeline/fila.ts`, o mesmo critério da varredura); `instrumentation.ts` grava `erro_servidor`; os passos devolvem só ids e tempos (T36). Erro que nova tentativa não muda (`CODIGOS_DEFINITIVOS`, `lib/pipeline/erros.ts`) não repete o passo: `passosDe` troca por `NonRetriableError`. História que falha avisa o admin por e-mail (`lib/email/alerta.ts`) e a tela recebe só o tipo (`tipoDeFalha`, P68).
- **PDF do livro (prompt 13):** o conteúdo sai de `privado.conteudo_do_livro` (a mesma função serve à contagem e à publicação, T50); `lib/livro/montar-dados.ts` o transforma no JSON dos templates `lib/livro/typst/*.typ` (texto como dado, T43); `render.ts` compila; `pdf.ts` grava `TrimBox`/`BleedBox`, rasteriza uma vez e lê cada QR no quadrado marcado pelo template (`conferir-qr.ts`); `exportar.ts` orquestra e `armazenar.ts` é o único que fala com Storage e banco. Texto e QR em K puro (T52); o QR é desenhado no Typst (`qr-matriz.ts`), nunca um SVG importado. O QR só nasce ao publicar: a Conferir usa `vaiComQr` (história com `voz`, mensagem com `com_audio`); o PDF usa `saiComQr`, que exige o código.
- **Prévia na tela (P72, T56):** `rasterizarPaginas` (`lib/livro/pdf.ts`) rasteriza só as páginas pedidas e cobre com tracejado os QR que ainda não tocam. Amostra: `previaAmostra` (`app/livro/[id]/historias/amostra-acoes.ts`) e o gerador comum `gerarAmostraDaHistoria` (`dados-amostra.ts`). Folhear: `lib/livro/folhear-dados.ts` (puro, QR provisório) e `folhear.ts` (fotos reduzidas, cache por hash); visualizador comum `components/montar/folhear.tsx` (também na versão publicada).
- **Ajustar a foto (P75):** recorte em % da foto (`lib/livro/recorte.ts`, puro: tela, contagem e PDF), corte dos pixels em `recortar-foto.ts` (sharp, antes de reduzir), caixa e DPI pelo tamanho recortado em `fotos.ts` (`caixaImpressa`); a 1ª foto com `ao_lado` vira `lado` no JSON e o Typst a põe numa página par inteira (`abrir-na-par`). Tela: `components/editor/ajustar-foto.tsx`; ação `ajustarFoto` (RLS de `story_photos`). No Folhear (P76), o Typst marca cada foto (`<foto>`, lida por `compilarMiolo().fotos()`), `fotosDoFolheio` liga a marca à história e à foto e `components/montar/folhear.tsx` desenha as áreas tocáveis.
- **Números da gráfica:** só em `ESPEC_GRAFICA` (`lib/config.ts`, com `versao`); a geometria (lombada, capa aberta, múltiplo de 4) sai de `lib/livro/espec.ts` e a das fotos de `lib/livro/fotos.ts`.
- **Tela ao vivo (T37):** `components/ui/atualizar-ao-vivo.tsx` assina o canal do livro e relê o servidor enquanto algo anda (`ATUALIZAR_A_CADA_S`); home, Áudios e Histórias o usam, para a gravação mudar de estado em todos os aparelhos sem recarregar.
- **Arquivar áudio (P69):** `public.audio_arquivar` (só por função, `arquivado_em`); ação `arquivarAudio` em `app/livro/[id]/acoes.ts`; listas filtram `arquivado_em is null`.
- **Arquivar história (P71):** `public.historia_arquivar` (só por função, `stories.arquivada_em`, só pronta ou falhou); ação `arquivarHistoria`; `BotaoArquivar` (`components/ui/`); `historiasDoLivro` filtra e `historiasArquivadas` lista; `privado.conteudo_do_livro` deixa a arquivada fora da montagem.
- **Gravação parada (P73):** `motivoDaEspera` (`lib/pipeline/regras.ts`, pura e testada) decide a frase; "demorando" depois de `ESPERA_COMECAR_MIN` liga `tentar`, e `BotaoTentarDeNovo` (`components/ui/`) chama `tentarDeNovoAudio`. `dispararGravacao` devolve se o evento chegou e grava `erro_servidor` se não; `gravacoesOrfas` lança erro em vez de devolver lista vazia.
- **Inngest só em produção (T57):** `/api/inngest` responde 404 em preview (`inngestAtendeAqui`, `lib/inngest/ambiente.ts`); só há um ambiente no Inngest e o preview não pode virar o app dele. `enviarEmail` devolve `repetido` quando o Resend recusa uma chave de idempotência já usada (`lib/email/repeticao.ts`).
- **Pôr na tela inicial (P79):** `lib/pwa/instalar.ts` guarda o pedido do Chrome desde o 1º carregamento (importado por `registrar-sw.tsx`); `components/pwa/por-na-tela-inicial.tsx` oferece uma vez por aparelho (botão no Android, caminho do Compartilhar no iPhone). Aparece na gravação aberta pelo convite (`?bemvindo=1`, vindo de `/livro/[id]/bemvindo`) e na home do livro (`tela-livro.tsx`, com a frase de voltar ao livro); a mesma chave do aparelho vale para os dois.
- **Convite pelo nome (P81):** estado da tela em `lib/convite/estado.ts` (puro, testado; o e-mail do convite só sai mascarado); leitura, cookie de dono (`ecoa_convite_{id}`, só o hash no banco) em `lib/convite/servidor.ts`; aviso ao responsável e limpeza de conta sem uso em `lib/convite/aviso.ts`; ações em `app/convite/acoes.ts`. Link de entrada por e-mail em `lib/entrar/link.ts` (usado por `/entrar` e pelo convite).
- **Compra pelo Asaas (P83, P84, T60):** `lib/pagamento/asaas.ts` é a única porta da API (fetch + zod; todo erro vira `ErroAsaas { status, codigos }`, sem corpo, nome nem CPF); `processar.ts` é a única função de estado (aviso, volta, tela e conferência), com banco e Asaas injetados (`dependencias.ts`, `banco.ts`); `estado.ts` (puras, sem `node:crypto`, usadas pelas telas) e `segredos.ts` (token do aviso e dono da compra, tempo constante); `tela.ts` lê o estado de `/comprar/{compra}` com o freio de 20 s; `aviso.ts` trata o webhook (rota fina em `app/api/asaas`). Conferência de 10 min em `lib/inngest/compras.ts`; retenção e chave viva no passo `compras-vencidas` da varredura. Variáveis em `lib/env-pagamento.ts` (`ASAAS_*`); sem elas, a compra fica fechada. `payments` e `payment_attempts` só pela chave secreta.
- **LGPD (prompt 15, P85 a P87, T62 a T64, `docs/designs/lgpd.md`):**
  - **Termos:** texto por versão em `lib/termos/v{n}.ts`, nunca editado depois de publicado (`versoes.test.ts` fixa o hash); quem é o controlador fica em `lib/termos/controlador.ts`. Versão nova = arquivo novo + `TERMOS_VERSAO` + `privado.termos_versao()` (migration).
  - **Aceite:** frase `FraseAceite` (`components/ui/termos.tsx`) junto do botão na compra (`compra_criar` recebe a versão; `compra_registrar` grava o aceite na aprovação) e no convite (`aceitar_termos`); `aceitouTermos()` (`lib/termos/servidor.ts`) é o portão de `livroDaPagina`, de `/` e da rota de baixar; `voltaSegura` impede redirect externo. Portas sem login linkam `LinkPrivacidade`.
  - **Baixar tudo:** `pacote_arquivos` (só responsável) lista o que o banco reconhece; `lib/pacote/dados.ts` dá nomes e textos (colunas em `colunas.ts`, conferidas no PGlite); `partes.ts` e `nomes.ts` são puros; a rota faz streaming com `client-zip` e `Content-Length` certo; hash da lista no link (409).
  - **Exclusão:** pedido em `app/livro/[id]/exclusao-acoes.ts` (só responsável; e-mail a todos os membros e ao admin); `FaixaExclusao` na home; admin executa em `/admin/exclusoes`, que dispara `livro/excluir` com `{ excluir }` (nunca `livro`: o `job_falhou` não acharia o livro). `lib/inngest/excluir.ts`: preparar (contas antes), banco (`servico_excluir_livro`, guardas abertas pelo GUC `ecoa.excluir_livro`), Storage por bucket (`lib/exclusao/executar.ts`), contas conferidas de novo, varredura de novo em 3 h. Varredura diária apaga prefixos órfãos (`storage-orfaos`). Código de QR vai para `qr_codigos_extintos`; o player diz `removido`. Guarda nova de apagar numa tabela com `book_id` precisa da porta `privado.excluindo(old.book_id)` (`lgpd.test.ts` confere).
- **LGPD v2 (S6, P89, T71, `docs/designs/lgpd-v2.md`):**
  - **Quem vende e controlador:** `controlador()` (`lib/termos/controlador.ts`, só servidor) lê `lib/env-controlador.ts` (`CONTROLADOR_NOME`, `CONTROLADOR_CPF` com dígito conferido, `CONTROLADOR_ENDERECO`; só Production). Em produção, sem elas, o build falha; fora, aparece "(preenchido em produção)". `TelaDocumento` desenha "Quem vende" (só com `cpf`, em `/termos`) e "Controlador e encarregado", fora do texto versionado. E-mail do encarregado em `lib/termos/contato.ts` (puro, também no cliente). Trocar uma variável = novo deploy (páginas estáticas).
  - **Tabelas nos termos:** `Secao.tabela` (`colunas`, `linhas`); célula com `https://` vira link. Celular: cartões; tela larga: `<table>`.
  - **Registros sem pessoa:** passo `retencao` da varredura (7h UTC) chama `servico_retencao`: `events` sem livro com mais de `ANONIMIZAR_EVENTOS_SISTEMA_DIAS` perdem o `ator_id`, em blocos de 5.000. Nada é apagado.
  - **Pedidos do titular:** `titular_pedidos` + `titular_respostas`, só insert (guarda `privado.titular_imutavel`, inclusive no GUC da exclusão), `livro_id` sem FK, só a chave secreta. Gravam: `pedir_exclusao` (pedido novo), `admin_pedir_exclusao` (sempre, com `p_chegou_em` e `p_verificacao`), cancelamentos, `admin_revogar_consentimento_autor` (idempotente) e o passo `registrar` de `livro-excluir` (`servico_titular_exclusao_concluida`). Leitura `admin_pedidos_titular(p_todos)` com o prazo calculado; tela pura em `lib/admin/pedidos.ts` (prazo no calendário de São Paulo, destaque `ALERTA_TITULAR_DIAS`). Data "hoje" no cliente: `useHoje` (`components/ui/usar-hoje.ts`), nunca `Date.now()` no render (prerender).
  - **Documentos para o advogado:** `docs/lgpd/registro-de-operacoes.md`, `ripd.md`, `landing.md`.
- **Backup no R2 (S1, T65, `docs/seguranca/backup.md`):** `lib/backup/` é puro de Next (o script usa): `plano.ts` (o que copiar, lotes, purga, restauração), `r2.ts` (S3 assinado por `aws4fetch`, única porta do R2), `copiar.ts` (md5 e sha256), `config.ts` (`R2_*`). `lib/inngest/backup.ts` copia de hora em hora e purga às 4h; `backup-ensaio` confere todas as cópias, mede o RTO e prova a trava todo dia 1º; `excluir.ts` grava a marca `_excluidos/{livro}` antes de apagar o Storage. Lista do Storage por `servico_objetos_para_copia` (só a chave secreta). Bucket novo com `livros/{id}/`? Entra na função SQL e em `BUCKETS_DO_LIVRO`.
- **Admin com segunda etapa (S2, T66):** `nivelAdmin(claims)` (`lib/acesso-admin.ts`, puro) decide `admin` (papel admin e `aal2`), `falta_segunda_etapa` ou `nao_admin`; `usuarioAtual`, `exigirAdmin` e o `proxy.ts` usam a mesma função. Sem aal2, `ehAdmin` é falso em todo lugar e `/admin/*` vai para `/entrar/segunda-etapa`. Página ou ação nova do admin: sempre `exigirAdmin()`.
- **Cabeçalhos de segurança (S3, T67):** `lib/seguranca/cabecalhos.ts` (puro) monta CSP, `X-Frame-Options`, `nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy` (microfone só no site), HSTS e COOP; `next.config.ts` aplica em `/:path*`, com `poweredByHeader: false`. A CSP lista o Supabase do ambiente (https, wss e `{ref}.storage` do TUS) e o Asaas no `form-action`. Origem externa nova no navegador (fetch, imagem, áudio, formulário) = linha nova ali e no teste; senão o navegador bloqueia.
- **Sim do autor (S4, P88, T68, `docs/designs/consentimento-autor-conversa.md`):** texto e hash por versão em `lib/autor/consentimento.ts` (`provaDoConsentimento()` vai ao banco); `components/autor/pedido-consentimento.tsx` é o mesmo bloco no link do autor e em `passe-o-celular.tsx` (Gravar conversa e Gravar mais). `LivroDaTela.autorConsentiu` (versão atual) e `autorRevogou`; ação `consentirAutor` (`app/livro/[id]/acoes.ts`); `prepararAudios` recusa `conversa` sem o sim. Histórico em `autor_consentimentos` (só insert); revogação pelo admin em `/admin/exclusoes`. Mudou o texto? Versão nova em `consentimento.ts`, em `CONSENTIMENTO_AUTOR_VERSAO` e em `privado.consentimento_autor_versao()`.
- **Portas à prova de robô (S5, T69, `docs/designs/portas-robo.md`):** Turnstile invisível em `/comprar` (1 widget), `/entrar` e no *Receber link por e-mail* do convite (2: o nosso e o do CAPTCHA do Supabase Auth); componente `components/ui/turnstile.tsx` (site key por prop: sem ela, não desenha), campos em `lib/seguranca/campos.ts`, conferência pura em `turnstile.ts`, configuração em `lib/env-turnstile.ts` (sem chave = fechado; `TURNSTILE_MODO=teste` só fora de produção) e a junção em `desafio.ts` (`passarPeloDesafio`). Limite por rede: `contarNaPorta` (`lib/seguranca/limite-rede.ts`, chave HMAC `porta-rede`, banco `servico_porta_contar`) em compra, cobrança, link de entrada (`pedirLinkProtegido`, `lib/entrar/link.ts`) e `/m`; `/f` e `/a` não (o robô pularia o servidor). Cobrança: `compra_pode_cobrar` reserva a vaga (`compra_reservas`, 6 por compra) antes de cancelar a ativa. Eventos `porta_bloqueada_robo` e `porta_limite_rede` (1 por rede, porta e hora) em `/admin/erros` (`portasBarradasHoje`); falha do contador vira o alerta `limite_rede_falhou`. Firewall pelo painel: `docs/seguranca/firewall.md`. Porta nova sem login que o servidor alcança sozinho? `contarNaPorta` depois das validações locais, com teto novo em `privado.teto_da_porta`.
- **Histórias no link do autor (P90 a P93, `docs/designs/autor-historias.md`):** portas `autor_historias`, `autor_historia` e `autor_corrigir_paragrafo` (dono `porta_autor`, sim atual exigido); o que vem de `story_versions`, `edit_locks` e `story_proposals` passa só pelos auxiliares `privado.autor_texto`, `autor_situacao` e `autor_pode_complementar` (dono postgres, executáveis só por `porta_autor`): `porta_autor` não ganha privilégio nessas tabelas. Leitura em `lib/autor/historias.ts` (zod em `lib/autor/tipos.ts`); ação `corrigirParagrafo` em `app/a/[token]/acoes.ts`; telas `tela-autor-historias.tsx` (relê a cada `AUTOR_RELER_HISTORIAS_S` enquanto há "Escrevendo…") e `tela-autor-historia.tsx` (ler, folha de correção, complementar com o `Gravar`). Complemento: `DestinoGravacao` `{ tipo: "autor", token, historiaId }` leva `p_para_historia` a `autor_preparar_gravacao`; recusa do banco (`sem_consentimento_ia`, `complemento_pendente`, `complemento_longo`) vira `codigo: "recusada"` no envio, a gravação fica guardada e a tela mostra a frase. Tópicos por fase: `topicosDaConversa` (genérico) + `components/autor/topico-de-perguntas.tsx`, também em *Gravar conversa*. Na família, o botão *Complementar história* do editor abre `FolhaAcrescentar` sem a trava.
- **Papel na tela:** `livro.ehResponsavel` esconde o que é só do responsável (P60); o banco confere com `privado.eh_responsavel`. Links novos sem login: tipo em `TipoLink` (`lib/links.ts`), token por HMAC.

## Domínios em `lib/`

| Pasta | Assunto |
| --- | --- |
| `ai/` | Prompts, chamadas ao Claude, transcrição, schemas zod |
| `pipeline/` | Gravação → transcrição → história (passos, banco, canal ao vivo) |
| `divisao/` | Divisão de conversa longa e lote em histórias |
| `editor/` | Texto da história, propostas da IA, ouvir trecho |
| `historias/` | Leitura das histórias para as telas |
| `livro/` | Acesso ao livro, configuração, página de amostra, montagem e PDFs (templates Typst em `typst/`, fontes em `fontes/`); telas em `components/telas/tela-montar.tsx`, `tela-versao.tsx` e `components/montar/` |
| `qr/` | Código, host, chave de rede, player, recorte da voz |
| `gravacao/`, `audios/` | Gravador no aparelho, TUS, formatos |
| `familia/`, `autor/`, `enquete/`, `perguntas/` | Portas sem login e listas de perguntas |
| `mensagens/` | Link `/m`: transcrição na hora (Scribe, sem Claude), limpeza, tipo pelos bytes, leitura dos membros |
| `convite/`, `compartilhar/`, `resumo/` | Co-facilitadores, `/o/` e resumo semanal (prompt 11) |
| `evals/` | Evals 1A: `custo.ts`, `adocao.ts` e `alertas.ts` (puros, testados), `dados.ts` e `alertas-dados.ts` (leitura, só servidor) |
| `aderencia/` | Painel do admin: `calculo.ts` e `erros.ts` (puros, testados), `dados.ts` (leitura, só servidor), `rotulos.ts` (prompt 15) |
| `pagamento/` | Compra pelo Asaas (prompt 14, parte 1): cliente da API, estado, processamento, aviso, dono da compra |
| `email/`, `fotos/`, `pwa/`, `ui/`, `storage/`, `supabase/` | Apoio |

## Banco (`supabase/`)

- `migrations/AAAAMMDDHHMMSS_nome.sql` + `reversao/…down.sql`. Schema `privado` guarda funções internas; `public` só o que a API expõe.
- Testes em `supabase/tests/*.test.ts` com PGlite e as migrations reais (`banco.ts`: `criarBanco`, `como`, `tenta`). `rls.test.ts` tem a lista de funções que `authenticated` executa: função nova de membro entra lá.
- Montagem e publicação (prompt 13): `montar-livro.test.ts` (18 testes); `book_layouts`, `book_exports` e o bucket `exportacoes` entram nas listas do autor (`TABELAS_DA_FAMILIA`, `BUCKETS_DA_FAMILIA`).
- Compra (prompt 14): `compra.test.ts` (PGlite) e `lib/pagamento/processar.test.ts` (processamento sobre o banco real com o Asaas falso). As migrations `20261130120000` e `20261201120000` (Mercado Pago) só documentam o que foi aplicado em produção; `20261203120000` as desfaz.
- LGPD: `lgpd.test.ts` (aceite, pacote, pedido, exclusão de um livro cheio, guardas, reversão); `lgpd-v2.test.ts` (S6: aceite da v2, registros sem pessoa, pedidos do titular, acesso, reversão completa e parcial). Teste que reverte uma migration antiga roda antes a reversão do S6 (`20261208120000_lgpd_v2.down.sql`). O shim do PGlite tem um `storage.objects` falso (sem `storage.buckets`).
- Isolamento do autor: `autor-isolamento.test.ts` e `lib/autor/rotas-autor.test.ts`, com `TABELAS_DA_FAMILIA` (`lib/familia/tabelas.ts`). Histórias, correção e complemento: `autor-historias.test.ts` (inclui a corrida com `salvar_historia` e a reversão). Teste que reverte uma migration anterior a `20261209120000` e mexe em `recordings.para_historia` roda antes `20261209120000_autor_historias.down.sql`.

## Testes e scripts

- `npm test` (Vitest: `lib/**`, `supabase/tests/**`), `npm run test:e2e` (Playwright em `e2e/`, sem Supabase, telas do styleguide).
- `npm run taste:lint` e `npm run taste:inspect -- <tela>` (lista em `scripts/inspecionar-telas.mjs`).
- `npm run lab` (laboratório de IA, `scripts/lab/`).

## Documentos

- `docs/decisoes-resumo.md`: uma linha por decisão (ler sempre). `docs/decisoes.md`: detalhe.
- `docs/prd.md`: produto (ler só as seções citadas). `docs/prompts.md`: sequência de prompts.
- `docs/designs/evals.md`: plano da central de Evals (T54), por fases.
- `docs/designs/<prompt>.md`: design aprovado de cada prompt. Ler só o do prompt atual ou o que ele cita.
