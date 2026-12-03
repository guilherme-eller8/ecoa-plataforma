# Relatório de impacto à proteção de dados (RIPD, LGPD art. 38)

Rascunho para o advogado (S6, P89). Sem dado pessoal: o repositório é público. Controlador e encarregado: o fundador, pessoa física (T70). Versão de 03/12/2026.

## 1. O tratamento e por que é de alto risco

A família (um responsável e até 5 co-facilitadores) ou o próprio autor grava conversas com uma pessoa, em geral idosa, e faz um livro de memórias. A voz é transcrita (ElevenLabs, EUA), o texto é escrito por IA (Anthropic, EUA) e cada história impressa tem um QR que toca a voz original para sempre.

É de alto risco porque junta quatro coisas:

- **voz de idoso**, um titular vulnerável que nem sempre usa o app e às vezes não tem condição de decidir;
- **conteúdo sensível**: as histórias falam de saúde, religião, família, política;
- **IA fora do Brasil**, com transferência internacional da voz e do texto;
- **um titular que não é o cliente**: quem paga é o filho; quem fala é o pai.

## 2. Necessidade e proporcionalidade

O que **não** coletamos:

- IP puro (só o HMAC da rede, T44 e T69) e localização;
- documento do autor; CPF só no Pix, direto no Asaas;
- conteúdo das histórias em logs, eventos, evals ou alertas (só ids e números, T36 e T53);
- áudio de rascunho de mensagem não enviado (sai em 48 h).

O que coletamos serve ao livro: a voz (para o texto e para o QR), o texto, as fotos, as mensagens.

## 3. Riscos

Probabilidade (P) e impacto (I) em baixo, médio e alto, antes das medidas.

| # | Risco | P | I |
| --- | --- | --- | --- |
| R1 | Vazamento de áudio (bucket aberto, URL assinada longa) | Baixa | Alto |
| R2 | Link do autor encaminhado para fora da família | Média | Médio |
| R3 | A família vê o que o autor não quis mostrar (mensagens, capítulo da família) | Média | Médio |
| R4 | A IA inventa um fato e ele vai impresso | Média | Médio |
| R5 | Um operador retém ou treina modelos com os dados | Média | Alto |
| R6 | A conta do admin é tomada | Baixa | Alto |
| R7 | Perda de arquivos (voz original) | Baixa | Alto |
| R8 | **Perda do banco (sem backup no plano Free)** | Baixa | Alto |
| R9 | Robô na compra ou nas portas sem login | Média | Médio |
| R10 | **Exclusão pedida por e-mail por quem se passa pelo titular** | Baixa | Alto |
| R11 | Exclusão feita por uma conta de responsável invadida | Baixa | Alto |
| R12 | **Áudio enviado pelo filho sem o autor saber** | Média | Alto |

## 4. Medidas já tomadas

| Risco | Medida | Decisão |
| --- | --- | --- |
| R1, R2, R3 | RLS em toda tabela, teste de isolamento entre livros; tokens só como hash, 128 bits, revogáveis; o token do autor nunca lê `family_messages` | T4, T5, T6, T25 |
| R1 | Buckets privados, URL assinada curta; recorte do QR sem metadados | T44, T45 |
| R4 | Cada parágrafo aponta o trecho do áudio; a família revisa antes de publicar | Produto (PRD) |
| R5 | Contexto mínimo para cada operador (Inngest só ids, T36); Anthropic não treina com dados da API (termos comerciais); a política não promete o que não foi conferido | T36, P89 |
| R6 | Admin só com papel e segunda etapa (TOTP, aal2) | T66 |
| R1, R9 | Cabeçalhos de segurança (CSP, HSTS, `no-referrer`) | T67 |
| R7 | Cópia de hora em hora no R2, outra conta, trava de 30 dias, ensaio mensal de restauração | T65 |
| R9 | Turnstile na compra e no link por e-mail; limite por rede sem IP; teto global com alerta | T69 |
| R10 | Verificação de identidade obrigatória e registrada (`titular_pedidos.verificacao`); carência de 7 dias; aviso por e-mail a todos os membros | T64, T71 |
| R11 | Carência de 7 dias com aviso a todos os membros; só o admin executa | T64, P87 |
| R12 | O sim do próprio autor, na voz dele, com versão e hash; revogação para na hora | T68, P88 |
| Todos | Evals sem texto; abrir texto pede autorização livro a livro | P68 |
| Todos | Pedidos do titular registrados com prazo de 15 dias e destaque de 3 dias | T71 |

## 5. Riscos residuais e quem aceitou

| Risco residual | Gravidade | Aceito por | Até quando |
| --- | --- | --- | --- |
| **Áudio enviado pelo responsável num livro sem o sim do autor vai para a IA nos EUA só com a palavra do filho** (P41, P88). A política diz isso com todas as letras | **Alta** | Fundador, 03/12/2026 | S7 (áudio enviado espera o sim do autor) |
| Banco sem backup no plano Free | Alta | Fundador | Migração para o Pro antes do 1º cliente pagante (T39, S0 §9) |
| ElevenLabs e Anthropic retêm os dados pelo prazo delas; o uso do áudio para treino na ElevenLabs não foi confirmado | Média | Fundador | Conferir a conta e o DPA (S0 §7); v3 se mudar |
| Termos e política publicados sem revisão jurídica | Média | Fundador (P89) | 31/01/2027 ou antes da 50ª venda |
| Leads da landing nos EUA, com o nome do autor | Média | Fundador | Migração para São Paulo (`docs/lgpd/landing.md`) |
