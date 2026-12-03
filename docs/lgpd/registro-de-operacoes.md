# Registro das operações de tratamento (LGPD, art. 37)

Rascunho para o advogado (S6, P89, T71). **Sem dado pessoal:** o repositório é público. Quem é o controlador e o encarregado está nas variáveis de produção (`CONTROLADOR_*`) e aparece em `/termos` e `/privacidade`.

- **Controlador:** o fundador, pessoa física (T70), até a abertura da empresa.
- **Encarregado:** o mesmo, pelo e-mail `privacidade@ecoa-memorias.com.br`.
- **Texto público:** `lib/termos/v2.ts` (versão 2, 03/12/2026). Publicado sem revisão jurídica, risco aceito (P89); revisão até 31/01/2027 ou antes da 50ª venda.
- **Titulares:** responsável (comprador), co-facilitadores, autor (quem conta as histórias, em geral idoso), família (quem manda mensagem e causo), pessoas que falam nas gravações, crianças nas mensagens, interessados da landing.

Prazos de guarda detalhados: seção "Por quanto tempo guardamos" da política. Operadores, país e base da transferência: seção "Com quem compartilhamos".

## 1. Gravar e transcrever

| Campo | Conteúdo |
| --- | --- |
| Finalidade | Guardar a voz do autor e transformar em transcrição fiel |
| Base legal | Consentimento específico do autor (art. 11, I), dado por ele no link ou no "Passe o celular" (P88, T68). Áudio enviado pelo responsável sem o sim do autor: declaração do responsável (P41), **risco alto no RIPD** até o S7 |
| Dados | Voz, duração, nome do autor; conteúdo pode ser sensível (saúde, religião) |
| Titulares | Autor; pessoas que falam na gravação |
| Operadores | Supabase (Storage, São Paulo), ElevenLabs (transcrição, EUA), Inngest (só ids), Cloudflare R2 (cópia) |
| Retenção | Enquanto o livro existir; exclusão em 7 dias de carência + até 3 h nos arquivos + até 31 dias na cópia R2 |
| Transferência | EUA, art. 33, VIII (consentimento em destaque do autor) |

## 2. Escrever com IA

| Campo | Conteúdo |
| --- | --- |
| Finalidade | Escrever a história a partir da transcrição, sem inventar, com cada parágrafo apontando o trecho do áudio |
| Base legal | Consentimento do autor (art. 11, I) |
| Dados | Transcrição, glossário de nomes, contexto do livro |
| Titulares | Autor e pessoas citadas |
| Operadores | Anthropic (EUA; termos comerciais: não treina com dados da API) |
| Retenção | Texto enquanto o livro existir; custo da IA (`ai_usage`, só ids e números) enquanto o livro existir |
| Transferência | EUA, art. 33, VIII |

## 3. Editar e revisar

| Campo | Conteúdo |
| --- | --- |
| Finalidade | A família corrige o texto; versões guardadas para desfazer |
| Base legal | Execução do contrato com o responsável (art. 7º, V); para o conteúdo sensível, o consentimento do autor |
| Dados | Texto, versões, quem editou (id) |
| Titulares | Autor, responsável, co-facilitadores |
| Operadores | Supabase |
| Retenção | Enquanto o livro existir |
| Transferência | Não há |

## 4. Mensagens e causos da família

| Campo | Conteúdo |
| --- | --- |
| Finalidade | Receber mensagens (`/m`) e causos (`/f`) para o capítulo da família |
| Base legal | Consentimento de quem envia (art. 7º, I; art. 11, I); criança: declaração do pai, mãe ou responsável legal (art. 14, §1º) |
| Dados | Nome, relação, voz, texto, foto |
| Titulares | Família, crianças |
| Operadores | Supabase, ElevenLabs (transcrição da mensagem, EUA), Cloudflare R2 |
| Retenção | Enquanto o livro existir; rascunho não enviado sai em 48 h |
| Transferência | EUA, art. 33, VIII (a frase da mensagem cita os EUA) |

## 5. Montar e imprimir

| Campo | Conteúdo |
| --- | --- |
| Finalidade | Gerar os PDFs do livro e mandar para a gráfica |
| Base legal | Execução do contrato (art. 7º, V) |
| Dados | Conteúdo do livro publicado, fotos, nome do autor |
| Titulares | Autor, família |
| Operadores | Supabase, Inngest, gráfica parceira (Brasil) |
| Retenção | `book_exports` congelada; sai só na exclusão do livro |
| Transferência | Não há |

## 6. QR da voz

| Campo | Conteúdo |
| --- | --- |
| Finalidade | Tocar a voz original a partir do livro impresso |
| Base legal | Consentimento do autor (voz); execução do contrato |
| Dados | Recorte do áudio sem metadados; código do QR; contador por rede (hash, sem IP) |
| Titulares | Autor; quem escaneia (só o hash da rede) |
| Operadores | Supabase, Vercel |
| Retenção | Áudio enquanto o livro existir; código extinto guardado para sempre (não é sorteado de novo); contadores 2 h |
| Transferência | Vercel (entrega), art. 33, VIII |

## 7. Compra

| Campo | Conteúdo |
| --- | --- |
| Finalidade | Vender o plano e liberar o acesso |
| Base legal | Execução do contrato (art. 7º, V); guardar o pagamento: obrigação legal fiscal (art. 7º, II) |
| Dados | E-mail, valor, data, meio; nome e CPF só no Pix, que ficam no Asaas |
| Titulares | Responsável (comprador) |
| Operadores | Asaas (controlador do pagamento, Brasil), Cloudflare Turnstile (verificação de robô) |
| Retenção | Pagamento 5 anos; compra não paga 90 dias |
| Transferência | Turnstile: art. 33, IX |

## 8. Resumo semanal

| Campo | Conteúdo |
| --- | --- |
| Finalidade | Lembrar a família do andamento do livro |
| Base legal | Legítimo interesse (art. 7º, IX), com descadastro em 1 clique (P63) |
| Dados | E-mail, números do livro |
| Titulares | Responsável, co-facilitadores |
| Operadores | Resend (EUA), Inngest |
| Retenção | Enquanto a pessoa for membro |
| Transferência | EUA, art. 33, IX |

## 9. Segurança (portas, Turnstile, limite por rede, erros)

| Campo | Conteúdo |
| --- | --- |
| Finalidade | Barrar robôs e abuso; diagnosticar erros |
| Base legal | Legítimo interesse (art. 7º, IX) |
| Dados | HMAC da rede (sem IP), ids, rota-padrão do erro |
| Titulares | Qualquer visitante |
| Operadores | Cloudflare (Turnstile), Vercel (registros de 1 h no plano Hobby) |
| Retenção | Contadores 2 h; `events` sem livro ficam para sempre e perdem o `ator_id` depois de 90 dias (T71) |
| Transferência | EUA, art. 33, IX |

## 10. Evals e aderência

| Campo | Conteúdo |
| --- | --- |
| Finalidade | Medir qualidade, custo e adoção |
| Base legal | Legítimo interesse (art. 7º, IX). Ler o texto de uma história pede o consentimento do responsável, livro a livro (P68) |
| Dados | Só ids e números (`events`, `ai_usage`) |
| Titulares | Membros do livro |
| Operadores | Supabase, Resend (alerta ao admin, sem texto) |
| Retenção | Enquanto o livro existir (o funil e as coortes leem o histórico inteiro) |
| Transferência | Não há (alertas sem dado pessoal) |

## 11. Cópia de segurança

| Campo | Conteúdo |
| --- | --- |
| Finalidade | Não perder arquivos (T65) |
| Base legal | Execução do contrato; para voz e mensagens, o consentimento dos itens 1 e 4 |
| Dados | Todos os arquivos dos livros |
| Titulares | Todos os do livro |
| Operadores | Cloudflare R2 (leste da América do Norte, trava de 30 dias) |
| Retenção | Purga da cópia até 31 dias depois da exclusão. **Banco sem cópia** no plano Free (S0 §9) |
| Transferência | EUA, art. 33, VIII e IX |

## 12. Exclusão e pedidos do titular

| Campo | Conteúdo |
| --- | --- |
| Finalidade | Atender os direitos do art. 18 e provar a resposta no prazo |
| Base legal | Obrigação legal (art. 18, 19) e exercício regular de direitos (art. 7º, VI) |
| Dados | Tipo, origem, data de chegada, verificação, ids (`titular_pedidos`, `titular_respostas`) |
| Titulares | Quem pede |
| Operadores | Supabase |
| Retenção | Para sempre, sem dado pessoal; sobrevive à exclusão do livro (sem FK) |
| Transferência | Não há |

## 13. Lista de interesse da landing

| Campo | Conteúdo |
| --- | --- |
| Finalidade | Responder a quem pediu contato antes de comprar |
| Base legal | Procedimentos preliminares ao contrato, a pedido do titular (art. 7º, V) |
| Dados | Nome, WhatsApp, nome da capa (dado do autor, terceiro), UTM, hash do IP |
| Titulares | Interessados; o autor (pelo nome da capa) |
| Operadores | Supabase do projeto da landing, **hoje em `us-east-1`** (migrar para São Paulo, `docs/lgpd/landing.md`) |
| Retenção | 12 meses sem compra; lead pago sai 90 dias depois |
| Transferência | EUA, art. 33, IX, até a migração; o nome da capa deixa de ser gravado até lá |

## Gatilhos de revisão

Revisar este registro, a política e o RIPD quando:

- **Sair o CNPJ:** o controlador vira pessoa jurídica (v3 dos termos); o Marco Civil, art. 15, passa a exigir guardar registros de acesso por 6 meses (hoje a Vercel guarda 1 h).
- **A AssemblyAI for ligada:** operador novo, exige a v3.
- **Entrar qualquer operador novo** ou mudar a região de um operador.
- **O primeiro pagamento completar 5 anos (2031):** apagar pagamentos vencidos.
- **Migrar o Supabase para o Pro (T39):** passa a haver cópia do banco (7 dias); a política já cobre.
- **O S7 entrar:** o áudio enviado pelo responsável passa a esperar o sim do autor; o risco alto do RIPD cai.
- **Conferir a ElevenLabs:** se a conta tiver o uso do áudio para treino ligado, desligar; se houver retenção zero no plano, ligar. Depois, a v3 pode prometer isso.
