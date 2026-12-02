# Backup dos arquivos (S1, T65)

O backup do banco (Supabase Pro, 7 dias) não leva os arquivos do Storage. Esta cópia leva: áudio original, fotos, causos, mensagens, recortes do QR e PDFs publicados.

## Como funciona

| O quê | Como |
| --- | --- |
| Onde | Bucket privado no **Cloudflare R2**, numa conta fora do Supabase |
| Quando | De hora em hora, aos 7 min (`backup-copiar` no Inngest, só produção) |
| O quê | Os 6 buckets com `livros/{id}/`: `audios`, `acervo`, `causos`, `mensagens`, `exportacoes`, `qr` |
| Chave | `{bucket}/{caminho}`; se o arquivo mudou no mesmo caminho, `{bucket}/{caminho}@{ms}` |
| Proteção | Trava do bucket de **30 dias**: nem a chave da Vercel apaga ou regrava uma cópia antes disso. Todo PUT vai com `If-None-Match: *` (nunca sobrescreve) e `Content-MD5` (o R2 confere os bytes) |
| Conferência | sha256 de cada arquivo nos metadados da cópia (`x-amz-meta-sha256`) |
| **RPO** | **1 h** (o que chegou há menos de 1 h pode não ter cópia) |
| **RTO** | ______ (medir no 1º ensaio: tempo do `--tudo --gravar` em um projeto vazio) |
| Alertas | E-mail ao admin, no máximo 1 por dia: backup desligado (faltam variáveis), cópia falhou depois das tentativas, ou arquivo sem cópia há mais de 2 h |

## LGPD

Exclusão por pedido (P87): o job `livro-excluir` grava a marca `_excluidos/{livro}` no R2 antes de apagar o Storage. A purga diária (4h de Brasília) apaga as cópias desse livro quando a trava vence. **A política v2 (S6) deve dizer: "cópias de segurança são apagadas em até 31 dias depois da exclusão".**

A purga nunca apaga por "o livro não está mais no banco": um banco perdido não pode levar junto a cópia que serve para restaurá-lo.

## Configurar (uma vez, pelo Guilherme)

1. Cloudflare → criar conta com 2FA (S0, seção 2) → **R2** → *Create bucket*: nome `ecoa-backup`, local **South America (SAM)** se disponível, senão *Automatic*. Classe Standard.
2. No bucket → **Settings → Bucket lock rules → Add rule**: prefixo vazio (todo o bucket), *Retain for* **30 days**. Sem regra de ciclo de vida (lifecycle) apagando nada.
3. Acesso público do bucket: **desligado** (padrão). Sem domínio público.
4. R2 → **Manage API tokens → Create API token**: permissão **Object Read & Write**, *Specify bucket*: só `ecoa-backup`, sem expiração ou 1 ano (anote para girar). Copie o *Access Key ID* (32 letras e números) e o *Secret Access Key* (64), e o *Account ID* (aparece na página do R2). **Não use o "Token value"**, a 1ª coisa que a tela mostra: com ele, o R2 responde 400 (`InvalidArgument`) e o app trata a variável como fora do formato.
5. Vercel → projeto → Settings → Environment Variables, **só Production** e marcadas *Sensitive*: `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET=ecoa-backup`.
6. Redeploy da produção. Na hora seguinte, o Inngest roda `backup-copiar` sozinho; para não esperar, dispare a função pelo painel do Inngest (*Invoke*).
7. O DPA da Cloudflare entra no S0 (seção 7).

## Conferir que funciona

1. Inngest → `backup-copiar` → a última execução devolve `copiados` igual a `total` na 1ª vez e `pendentes: 0` nas seguintes.
2. **Ensaio de um livro** (no seu computador, com as variáveis R2 e do Supabase no `.env.local`):
   ```bash
   npm run backup -- --livro <id do livro>
   ```
   Deve dizer `0 divergente(s)`. Anote o tempo na tabela abaixo.
3. **A trava segura?** No painel do R2, tente apagar uma cópia: deve recusar.

## Restaurar

- **Um livro** (arquivo apagado por engano, bug): `npm run backup -- --livro <id> --gravar`. Devolve ao Storage só o que falta; nunca sobrescreve o que está lá.
- **Tudo** (projeto perdido): restaure o banco primeiro (backup do Supabase), depois `npm run backup -- --tudo --gravar` com as variáveis do projeto novo.

## Girar a chave do R2

1. Cloudflare → criar o token novo (mesmas permissões).
2. Vercel → trocar `R2_ACCESS_KEY_ID` e `R2_SECRET_ACCESS_KEY` → redeploy.
3. Disparar `backup-copiar` e ver passar.
4. Revogar o token antigo.

## Ensaio mensal (automático, todo dia 1º às 6h30)

A função `backup-ensaio` (Inngest, produção) roda sozinha e manda o resultado por e-mail ao admin:

1. baixa **todas** as cópias do R2 e confere o sha256 contra o gravado e contra o original no Storage;
2. mede o tempo e estima o RTO (o dobro do tempo de baixar tudo);
3. prova a trava: tenta apagar a cópia mais antiga, e o R2 tem de recusar. Se apagar, o e-mail diz "A TRAVA NÃO SEGUROU" (a cópia volta na hora seguinte, porque o original está no Storage);
4. grava `backup_ensaio` em `events` (só números).

Para rodar fora do dia 1º: Inngest → `backup-ensaio` → *Invoke*, ou o evento `backup/ensaio`. O que fazer à mão: ler o e-mail e anotar a linha abaixo. A restauração de verdade (`npm run backup -- --livro <id> --gravar`) continua manual, só quando precisar.

| Data | Livro (8 primeiros) | Arquivos | Divergentes | Tempo | Quem |
| --- | --- | --- | --- | --- | --- |
| | | | | | |
