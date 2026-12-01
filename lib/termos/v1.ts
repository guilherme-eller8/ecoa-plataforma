// Termos de uso e política de privacidade, versão 1 (P85). RASCUNHO PARA REVISÃO JURÍDICA.
//
// Este arquivo NUNCA muda depois de publicado: o aceite registrado aponta para esta versão, e
// versoes.test.ts confere o hash. Corrigir o texto = criar v2.ts, subir TERMOS_VERSAO em
// lib/config.ts e privado.termos_versao() no banco (migration). Quem identifica a Ecoa (nome,
// documento, encarregado) fica em lib/termos/controlador.ts, fora do texto versionado.
import type { Documentos } from "./tipos";

export const V1: Documentos = {
  versao: 1,
  data: "1º de dezembro de 2026",
  termos: [
    {
      titulo: "O que é a Ecoa",
      paragrafos: [
        "A Ecoa Memórias ajuda uma família a transformar conversas gravadas em um livro de memórias impresso. Vocês gravam; a inteligência artificial transforma a fala em texto fiel; a família revisa; a Ecoa intermedeia a impressão. Cada história impressa tem um QR que toca a voz original.",
        "Estes termos valem para quem compra o plano (o responsável), para quem ele convida para ajudar (co-facilitadores), para quem conta as histórias (o autor) e para quem participa pelos links da família.",
      ],
    },
    {
      titulo: "O plano",
      paragrafos: [
        "O plano dura 12 meses a partir da confirmação do pagamento, com gravações à vontade e 1 livro de até 80 páginas. Páginas e cópias extras são cobradas à parte, pelo valor mostrado antes de imprimir.",
        "Não há renovação automática nem cobrança recorrente. Quando o plano vence, o livro fica em modo de leitura: dá para ler, ouvir e baixar, mas não gravar, editar nem gerar um livro novo. Os QR impressos continuam tocando.",
      ],
    },
    {
      titulo: "Direito de arrependimento",
      paragrafos: [
        "Você pode desistir da compra em até 7 dias depois do pagamento, com o valor devolvido por inteiro, pelo mesmo meio de pagamento. Basta escrever para o e-mail de contato no fim da página de privacidade.",
      ],
    },
    {
      titulo: "Quem pode fazer o quê",
      paragrafos: [
        "O responsável convida e remove pessoas, publica o livro, pede a impressão, baixa tudo e pode pedir a exclusão do livro. Co-facilitadores fazem quase tudo, menos convidar, publicar, imprimir, pagar, baixar tudo e pedir exclusão. O autor grava, ouve e corrige as próprias histórias. A família sugere perguntas e causos e deixa mensagens pelos links do grupo.",
        "Cada pessoa cuida do próprio acesso. Links pessoais (do autor, da família) não devem ser repassados fora da família.",
      ],
    },
    {
      titulo: "O conteúdo é da família",
      paragrafos: [
        "As vozes, histórias, fotos e mensagens pertencem a quem as criou e à família. A Ecoa só usa esse conteúdo para fazer o serviço funcionar: guardar, transcrever, escrever o texto, montar o livro, imprimir e tocar a voz no QR. A Ecoa não vende, não publica e não usa esse conteúdo para treinar inteligência artificial.",
        "Quem grava ou envia o conteúdo de outra pessoa declara que ela sabe e concorda. Não envie conteúdo que ofenda, exponha ou prejudique alguém.",
      ],
    },
    {
      titulo: "A inteligência artificial pode errar",
      paragrafos: [
        "O texto é escrito por inteligência artificial a partir da fala, com regras para não inventar. Mesmo assim, ela pode errar nomes, datas ou sentidos. Revisar o texto antes de publicar é tarefa da família; cada parágrafo mostra o trecho do áudio que o sustenta, para facilitar a conferência.",
      ],
    },
    {
      titulo: "Impressão",
      paragrafos: [
        "A Ecoa envia o arquivo do livro publicado para uma gráfica parceira e acompanha o pedido. Prazo, frete e cópias extras são informados antes de confirmar. Um livro com defeito de impressão é refeito sem custo.",
      ],
    },
    {
      titulo: "O QR que toca a voz",
      paragrafos: [
        "Cada história impressa leva um QR que toca a voz original. A Ecoa se compromete a manter o endereço do QR funcionando enquanto existir. Se o livro for excluído a pedido, o QR passa a dizer que a voz foi removida a pedido da família.",
      ],
    },
    {
      titulo: "Mudanças nestes termos",
      paragrafos: [
        "Quando estes termos mudarem, a versão nova aparece no app e pede o seu aceite antes de continuar. A versão que você aceitou e a data ficam registradas.",
      ],
    },
    {
      titulo: "Lei e foro",
      paragrafos: [
        "Valem as leis do Brasil, incluindo o Código de Defesa do Consumidor e a Lei Geral de Proteção de Dados. Fica eleito o foro do domicílio do consumidor.",
      ],
    },
  ],
  privacidade: [
    {
      titulo: "Em uma frase",
      paragrafos: [
        "Guardamos as vozes e histórias da sua família só para fazer o livro e tocar a voz no QR; não vendemos nada, não usamos para treinar inteligência artificial, e você pode baixar tudo ou pedir a exclusão quando quiser.",
      ],
    },
    {
      titulo: "Quais dados guardamos",
      paragrafos: [
        "Do responsável e dos co-facilitadores: e-mail e, se entrar com o Google, o nome e a foto da conta Google.",
        "Do autor: a voz, o nome, a foto (se a família enviar) e, se informado, o celular. As histórias podem falar de saúde, fé, família e outros assuntos pessoais: tratamos tudo como dado sensível.",
        "Da família: nome, relação com o autor, voz, texto e foto das mensagens e causos enviados.",
        "De quem compra: e-mail, valor, data e meio de pagamento. No Pix, o nome e o CPF vão direto para o Asaas, que processa o pagamento, e não ficam guardados na Ecoa. No cartão, os dados são digitados na página do Asaas.",
        "Do uso: registros de acesso com identificadores internos (sem o conteúdo), para segurança e para entender se o produto está ajudando.",
      ],
    },
    {
      titulo: "Para que usamos e com qual base",
      paragrafos: [
        "Para prestar o serviço contratado: guardar, transcrever, escrever, montar, imprimir e tocar a voz (execução de contrato).",
        "Para tratar as histórias, que podem conter dado sensível: com o consentimento de quem conta, pedido na primeira gravação e registrado com data; e com a confirmação do responsável de que o autor sabe que a voz será transcrita e escrita com inteligência artificial.",
        "Para guardar comprovantes de pagamento pelo prazo da lei fiscal (obrigação legal).",
        "Para segurança e prevenção de fraude (legítimo interesse), sem usar o conteúdo das histórias.",
      ],
    },
    {
      titulo: "Com quem compartilhamos",
      paragrafos: [
        "Só com empresas que fazem parte do serviço, cada uma recebendo apenas o necessário: Supabase (banco de dados e arquivos, em São Paulo); Vercel (onde o app roda); Inngest (fila de tarefas, só com identificadores); ElevenLabs e, como reserva, AssemblyAI (transcrição do áudio); Anthropic (escrita do texto a partir da transcrição); Resend (envio de e-mails); Google (entrar com o Google); Asaas (pagamentos); e a gráfica parceira (o arquivo do livro, para imprimir).",
        "Algumas dessas empresas ficam fora do Brasil. A transferência é feita com as garantias previstas na LGPD, como as cláusulas-padrão da ANPD, e com a condição de que os dados não sejam usados para treinar modelos.",
        "Nunca vendemos dados nem os usamos para publicidade.",
      ],
    },
    {
      titulo: "Por quanto tempo guardamos",
      paragrafos: [
        "Enquanto o livro existir. Quando o plano vence, o livro fica em modo de leitura e os QR continuam tocando, sem prazo para acabar.",
        "Se o livro for excluído a pedido, apagamos áudios, textos, fotos, mensagens e as contas que só existiam para aquele livro. As cópias de segurança são apagadas no ciclo normal delas. Ficam apenas os comprovantes de pagamento, pelo prazo da lei fiscal (5 anos).",
        "Compras que não foram pagas são apagadas em até 90 dias.",
        "As empresas parceiras podem guardar registros técnicos por prazo curto e próprio delas; nenhum desses registros é usado para treinar modelos.",
      ],
    },
    {
      titulo: "O QR é para sempre, mas pode ser desligado",
      paragrafos: [
        "O QR impresso toca a voz da história. Quem tem o livro na mão pode ouvir. O responsável pode desligar e religar um QR quando quiser. Se o livro for excluído, o QR passa a dizer que a voz foi removida a pedido da família.",
      ],
    },
    {
      titulo: "Seus direitos",
      paragrafos: [
        "Você pode saber quais dados temos, corrigir, baixar uma cópia, pedir a exclusão, revogar o consentimento e saber com quem compartilhamos.",
        "O responsável baixa tudo do livro e pede a exclusão direto no app, em Configurações. A exclusão tem 7 dias para desistir e depois é feita pela Ecoa.",
        "Quem não é o responsável (o autor, alguém da família, um co-facilitador) pode pedir pelo e-mail do encarregado, no fim desta página. Respondemos em até 15 dias.",
      ],
    },
    {
      titulo: "Crianças e adolescentes",
      paragrafos: [
        "A família pode incluir mensagens de netos e outras crianças. Elas devem ser enviadas por um adulto da família ou com a participação dele.",
      ],
    },
    {
      titulo: "Segurança",
      paragrafos: [
        "Cada livro é isolado dos outros no banco de dados, os arquivos ficam em áreas privadas e os links sem login são longos, imprevisíveis e podem ser trocados a qualquer momento. Se acontecer um incidente que possa trazer risco a você, avisamos você e a ANPD no prazo da lei.",
      ],
    },
    {
      titulo: "Mudanças nesta política",
      paragrafos: [
        "Quando esta política mudar, a versão nova aparece no app e pede o seu aceite. A versão aceita e a data ficam registradas.",
      ],
    },
  ],
};
