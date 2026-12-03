# Roteiros de LGPD

Para o admin (encarregado). O que o app faz sozinho está em `docs/designs/lgpd.md`; aqui fica o que é feito à mão. Prazo da lei para responder ao titular: **15 dias** (art. 19, II); arrependimento da compra: confirmar o recebimento em **5 dias** (Decreto 7.962, art. 4º).

**Todo pedido que chega por e-mail é registrado no dia (S6, T71),** com o dia em que o e-mail chegou: exclusão de livro e autor que pediu para parar em `/admin/exclusoes`; o resto em `/admin/pedidos` (*Registrar pedido*). Ao terminar, toque *Respondido*. A exclusão de livro fecha sozinha quando o job termina. A home do admin avisa o que vence em 3 dias.

## 1. Pedido de quem não é o responsável

Autor, alguém da família ou um co-facilitador escreve para `privacidade@ecoa-memorias.com.br`.

1. **Confirme quem é.** Responda pedindo um dado que só a família tem (o nome do livro, quem é o responsável, a data aproximada da compra). Nunca confirme que uma pessoa ou um livro existe antes disso.
2. **Ache o livro** no `/admin` (pelo nome do autor) e anote o id.
3. **Conforme o pedido:**
   - *Cópia dos dados*: peça ao responsável que use *Baixar tudo* e repasse; se o titular não tem contato com o responsável, gere o pacote entrando como admin no livro e envie só o que é do titular (a voz e as mensagens dele).
   - *Apagar uma mensagem ou causo*: o responsável apaga de vez (P65); se ele não puder, apague pelo painel do Supabase (linha e arquivo) e anote aqui a data.
   - *Apagar o livro inteiro* (o autor pede): `/admin/exclusoes` → *Registrar pedido*, com o dia em que o e-mail chegou e como você confirmou quem é (passo 1). Avise o responsável por e-mail. Só a Ecoa cancela esse pedido.
4. **Responda ao titular** com o que foi feito e a data.

## 2. Apagar uma conta avulsa

Co-facilitador que saiu de todos os livros e pede para apagar a conta:

1. Confirme que a conta não é responsável de nenhum livro (`/admin`).
2. Painel do Supabase → Authentication → o usuário → *Delete user*. As versões e propostas que ele criou ficam com o autor nulo (T31, LGPD).
3. Registre em `/admin/pedidos` como *Exclusão*, sem livro, com a verificação, e toque *Respondido*.
4. Responda ao titular.

## 3. Incidente de segurança

Vazamento, acesso indevido, link exposto, chave publicada.

1. **Conter (na hora):** revogue o que vazou — troque o link (autor, família, mensagem), gire a chave (`LINKS_SEGREDO_V{n+1}`, chave secreta do Supabase, chaves de API), desative QR se preciso.
2. **Avaliar (em até 24 h):** quais dados, de quantos livros, desde quando, quem pode ter visto. Use `events` (só ids) e os logs da Vercel e do Supabase.
3. **Comunicar (em até 3 dias úteis, Resolução CD/ANPD nº 15/2024):** se houver risco ou dano relevante aos titulares, comunique a ANPD (formulário no site) e os titulares afetados (e-mail ao responsável de cada livro), dizendo o que aconteceu, quais dados, o que foi feito e o que a pessoa pode fazer.
4. **Registrar:** anote aqui data, o que houve, decisão de comunicar ou não e o motivo. O registro é obrigatório mesmo sem comunicação.

## 3.1 Perdi o celular do aplicativo autenticador (admin, S2)

O admin só abre com o código do app autenticador (`/entrar/segunda-etapa`). Sem o celular:

1. Use o **2º aparelho** que leu o mesmo QR no cadastro, se houver.
2. Sem ele: entre no painel do Supabase (com a conta Google protegida por chave de acesso) → Authentication → o seu usuário → *Factors* → apague o fator TOTP.
3. Entre no app de novo: a tela pede o cadastro de um app novo. Leia o QR no celular novo e num 2º aparelho.
4. Se suspeitar que o celular foi roubado desbloqueado, trate como incidente (seção 3): troque a senha do Google, revogue as sessões (Supabase → usuário → *Sign out user*).

## 4. Antes de publicar os termos (pendências do fundador)

- [ ] Razão social e CNPJ em `lib/termos/controlador.ts` (fora do texto versionado).
- [ ] Nome do encarregado em `lib/termos/controlador.ts`.
- [ ] Caixa de entrada real para `privacidade@ecoa-memorias.com.br`.
- [ ] Revisão jurídica do texto de `lib/termos/v1.ts`. Mudou o texto? Vira `v2.ts` (o v1 não se edita depois de publicado).
- [ ] Conferir nos contratos de cada operador o prazo de retenção e a garantia de transferência (cláusulas-padrão da ANPD); ElevenLabs com retenção zero, se o plano permitir.
- [ ] Dias de backup do plano do Supabase (entra na política, seção "Por quanto tempo guardamos").

## 5. O autor pediu para parar (revogação, P88, T68)

O autor, ou alguém por ele, escreve para `privacidade@ecoa-memorias.com.br` dizendo que não quer mais.

1. **Confirme quem é** (seção 1, passo 1).
2. **Pare na hora:** `/admin/exclusoes` → *Registrar pedido recebido por e-mail*, com o id do livro e a caixa **O autor pediu para parar de gravar** marcada. Isso revoga o sim (o histórico guarda a prova), desliga o link do autor e registra o pedido de exclusão do livro (P87), com a carência de 7 dias e o aviso a todos os membros. Daí em diante, nem o link nem a conversa gravam, e a conversa mostra "pediu para parar".
3. **Se o autor mudar de ideia** dentro da carência: o responsável gera um link novo do autor (*Kit*), o autor diz sim por ele, e o admin cancela o pedido de exclusão. Só o link novo reabre: a conversa fica bloqueada depois de uma revogação.
4. **Autor sem condição de decidir** (demência, por exemplo): o sim e a revogação vêm do representante legal (curador ou procurador), por e-mail, com documento. Anote aqui a data e quem pediu.
5. **Responda ao titular** em até 15 dias com o que foi feito.

Gravações que estavam subindo na hora da revogação (janela de 24 h) podem terminar de chegar; a exclusão leva tudo junto.
