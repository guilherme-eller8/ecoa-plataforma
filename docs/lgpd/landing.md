# O que mudar na landing (A11)

Lista do S6 (P89) para o repositório da landing (projeto `ecoa-memorias`). O código é feito lá; aqui só a lista. Sem dado pessoal.

1. **Uma política só:** `/termos` e `/privacidade` da landing passam a redirecionar (308) para as do app. A landing não tem nenhum texto jurídico próprio.
2. **O aviso do formulário:** a frase ao lado do botão aponta para a política do app e grava em `leads.termos_versao` o número da versão do app ("2"), não a versão própria da landing.
3. **Quem vende, no rodapé:** a landing mostra preço e oferta, então o Decreto 7.962 vale lá também. Nome, CPF e endereço vêm das mesmas variáveis `CONTROLADOR_*`, só em Production no projeto da landing, mais o e-mail do encarregado.
4. **Migrar os `leads` para São Paulo (recomendado).** Criar um projeto em `sa-east-1` e copiar a única linha. Até lá, a landing para de gravar `capa_nome`, que é dado do autor (terceiro), nos EUA (política, "Com quem compartilhamos").
5. **Prazo dos leads:** apagar o lead sem compra 12 meses depois de `created_at`. O lead `pago` sai 90 dias depois, porque o pagamento já está no app. Pode ser uma função agendada (pg_cron) ou um passo manual mensal anotado.
6. **O campo `notes`, que é texto livre:** nunca escrever saúde, religião ou outro dado sensível do autor; só o andamento do contato.
7. **O campo `capa_nome`:** a frase do formulário diz que o nome serve para mostrar a capa e combinar o livro.
8. **Contato pelo WhatsApp:**
   - a mensagem diz como parar ("responda PARAR");
   - quando a pessoa pede, o lead é apagado;
   - o pedido entra em `/admin/pedidos` do app, como `oposicao` ou `exclusao`.
9. **Conferir a medição da landing:** Vercel Analytics, pixel e cookies. Se houver pixel de anúncio ou cookie de terceiro, a v2 precisa citar. A v2 do app não cita nenhum: se houver, avise antes de publicar, porque entra na v3.
10. **O botão de compra** aponta para `/comprar` do app (P77, P83), para que o aceite aconteça lá.

## Ordem

1. Itens 4 (parar de gravar `capa_nome` nos EUA) e 1 (redirecionar a política) primeiro: são os que tiram a landing de uma transferência sem base.
2. Depois 2, 3 e 10, no mesmo deploy.
3. Os demais (prazo, `notes`, WhatsApp, medição) entram como rotina e ficam anotados no registro de operações (`docs/lgpd/registro-de-operacoes.md`, item 13).
