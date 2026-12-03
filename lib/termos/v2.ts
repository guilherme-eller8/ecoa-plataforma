// Termos de uso e política de privacidade, versão 2 (S6, P89). Publicada sem revisão jurídica,
// risco aceito pelo Guilherme; revisão até 31/01/2027 ou antes da 50ª venda.
//
// Este arquivo NUNCA muda depois de publicado: o aceite registrado aponta para esta versão, e
// versoes.test.ts confere o hash. Corrigir o texto = criar v3.ts, subir TERMOS_VERSAO em
// lib/config.ts e privado.termos_versao() no banco (migration). Quem vende, o controlador e o
// encarregado (nome, CPF, endereço) ficam fora daqui: são desenhados por TelaDocumento a partir
// das variáveis de produção (lib/termos/controlador.ts).
//
// Operadores (§6.3 do design): só entra o que foi conferido na página pública de cada um em
// 03/12/2026. Anthropic: não treina com dados da API (termos comerciais). ElevenLabs: o uso do
// áudio para treino não foi confirmado, então a política não promete nada sobre isso. Vercel:
// registros de execução por 1 hora no plano atual. Prazos que não foram confirmados ficam "pelo
// prazo dela", com o link.
import type { Documentos } from "./tipos";

export const V2: Documentos = {
  versao: 2,
  data: "3 de dezembro de 2026",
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
        "Você pode desistir da compra em até 7 dias depois da contratação, com o valor devolvido por inteiro, pelo mesmo meio de pagamento (Código de Defesa do Consumidor, art. 49).",
        "Para desistir, escreva para o e-mail de privacidade, no fim desta página. Confirmamos que recebemos o seu pedido em até 5 dias, e ele fica registrado com a data em que chegou.",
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
        "Quem grava ou envia o conteúdo de outra pessoa declara que ela sabe e concorda. Se outras pessoas falam na gravação, quem grava avisa essas pessoas. Não envie conteúdo que ofenda, exponha ou prejudique alguém.",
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
        "A Ecoa envia o arquivo do livro publicado para uma gráfica parceira, no Brasil, e acompanha o pedido. Prazo, frete e cópias extras são informados antes de confirmar. Um livro com defeito de impressão é refeito sem custo.",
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
        "Se não concordar com uma versão nova, escreva para o e-mail de privacidade: você recebe uma cópia de tudo ou pede a exclusão.",
      ],
    },
    {
      titulo: "Lei e foro",
      paragrafos: [
        "Valem as leis do Brasil, incluindo o Código de Defesa do Consumidor e a Lei Geral de Proteção de Dados (LGPD). Qualquer questão pode ser levada ao foro do seu domicílio.",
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
        "Do uso: registros com identificadores internos (sem o conteúdo das histórias), para segurança e para entender se o produto está ajudando. Não guardamos o endereço de internet (IP) puro nem a localização.",
        "De quem entra na lista de interesse do site: nome, WhatsApp, o nome que vai na capa e de onde veio a visita.",
      ],
    },
    {
      titulo: "Para que usamos e com qual base legal",
      paragrafos: ["Cada uso tem uma base na LGPD. A tabela mostra qual."],
      tabela: {
        colunas: ["Para quê", "Quais dados", "Base legal"],
        linhas: [
          [
            "Criar a conta e o livro, convidar, montar e imprimir",
            "E-mail, nome, papel no livro e o conteúdo do livro",
            "Execução do contrato com o responsável (art. 7º, V)",
          ],
          [
            "Gravar, guardar e transcrever a voz do autor e escrever o texto com inteligência artificial",
            "Voz, transcrição e texto, que podem revelar saúde, religião e outros dados sensíveis",
            "Consentimento do próprio autor (art. 11, I), dado por ele no link dele ou com o celular na mão. Pode ser retirado a qualquer momento",
          ],
          [
            "Áudio já gravado que o responsável envia (WhatsApp, arquivo)",
            "Voz do autor",
            'Não é uma base própria: veja a seção "Áudio enviado por alguém da família"',
          ],
          [
            "Mensagens e causos da família",
            "Texto, voz e nome de quem envia",
            "Consentimento de quem envia (art. 7º, I, e art. 11, I). Mensagem de criança: declaração do pai, da mãe ou do responsável legal (art. 14, §1º)",
          ],
          [
            "Compra e cobrança",
            "E-mail; nome e CPF só no Pix, que ficam no Asaas",
            "Execução do contrato (art. 7º, V). O Asaas é o controlador do pagamento",
          ],
          [
            "Guardar o pagamento por 5 anos",
            "E-mail, valor e data",
            "Obrigação legal, fiscal (art. 7º, II)",
          ],
          [
            "Provar o aceite, o consentimento e a resposta a cada pedido seu",
            "Versão aceita, data, origem e identificadores internos",
            "Exercício regular de direitos (art. 7º, VI; art. 8º, §2º; art. 37)",
          ],
          [
            "Resumo semanal por e-mail",
            "E-mail e números do livro",
            "Legítimo interesse (art. 7º, IX), com descadastro em 1 clique",
          ],
          [
            "Segurança: limite de tentativas, verificação de robô e registros de erro",
            "Um código da rede (sem o IP) e identificadores internos",
            "Legítimo interesse (art. 7º, IX)",
          ],
          [
            "Medir qualidade e custo do serviço",
            "Só identificadores e números, nunca o texto das histórias",
            "Legítimo interesse (art. 7º, IX). Abrir o texto de uma história para conferir a qualidade pede a autorização do responsável, livro a livro",
          ],
          [
            "Cópia de segurança dos arquivos",
            "Os arquivos do livro",
            "Execução do contrato, para o responsável. Para a voz do autor e as mensagens, o mesmo consentimento das linhas acima",
          ],
          [
            "Lista de interesse do site",
            "Nome, WhatsApp, nome da capa e de onde veio a visita",
            "Procedimentos antes do contrato, a pedido de quem preencheu (art. 7º, V)",
          ],
        ],
      },
    },
    {
      titulo: "O sim do autor",
      paragrafos: [
        "Quem decide se a voz do autor é gravada e escrita com inteligência artificial é o próprio autor: no link dele ou com o celular na mão, quando alguém da família passa o aparelho para ele.",
        "O autor pode desistir a qualquer momento, escrevendo para o encarregado. A desistência para as gravações na hora e abre o pedido de exclusão do livro.",
        "Se o autor não tiver condição de decidir, quem decide é o curador ou o procurador dele.",
      ],
    },
    {
      titulo: "Áudio enviado por alguém da família",
      paragrafos: [
        "O responsável pode enviar um áudio já gravado do autor (do WhatsApp, por exemplo). Nesse caso, o responsável declara que o autor sabe e concorda que a voz será guardada e escrita com inteligência artificial.",
        "Se o livro já tem o sim do próprio autor, vale o sim. Se ainda não tem, a Ecoa depende da declaração do responsável. O autor que não concordar pode pedir, pelo e-mail do encarregado, que o áudio seja apagado.",
      ],
    },
    {
      titulo: "Outras vozes e mensagens de crianças",
      paragrafos: [
        "Numa conversa gravada, outras pessoas podem falar. Quem grava avisa essas pessoas. Quem aparece numa gravação pode pedir que o trecho seja cortado, como um pedido de correção.",
        "A família pode incluir mensagens de netos e outras crianças. Uma mensagem de criança só é enviada com a declaração do pai, da mãe ou do responsável legal.",
      ],
    },
    {
      titulo: "Com quem compartilhamos",
      paragrafos: [
        "Só com empresas que fazem parte do serviço, cada uma recebendo apenas o necessário. Nunca vendemos dados nem os usamos para publicidade.",
      ],
      tabela: {
        colunas: [
          "Empresa",
          "O que recebe",
          "Onde",
          "Base para sair do Brasil",
          "Política dela",
        ],
        linhas: [
          [
            "Supabase",
            "Banco de dados e arquivos do app",
            "Brasil (São Paulo)",
            "Não sai do Brasil",
            "https://supabase.com/privacy",
          ],
          [
            "Gráfica parceira",
            "O arquivo do livro publicado (miolo e capa)",
            "Brasil",
            "Não sai do Brasil",
            "—",
          ],
          [
            "Asaas",
            "Nome, CPF e pagamento",
            "Brasil",
            "Não sai do Brasil. O Asaas é o controlador do pagamento",
            "https://www.asaas.com",
          ],
          [
            "Vercel",
            "O site (servidores em São Paulo) e registros de acesso, guardados por 1 hora",
            "Estados Unidos (empresa), com entrega pelo mundo",
            "Contrato, para quem é parte dele; consentimento, para o autor e a família",
            "https://vercel.com/legal/privacy-policy",
          ],
          [
            "Anthropic",
            "O texto da transcrição, para escrever a história. Pelos termos dela, não usa esses dados para treinar modelos",
            "Estados Unidos",
            "Consentimento",
            "https://www.anthropic.com/legal/privacy",
          ],
          [
            "ElevenLabs",
            "O áudio das histórias e das mensagens, para transcrever",
            "Estados Unidos",
            "Consentimento",
            "https://elevenlabs.io/privacy-policy",
          ],
          [
            "Inngest",
            "Só identificadores e tempos da fila de tarefas",
            "Estados Unidos",
            "Contrato",
            "https://www.inngest.com/privacy",
          ],
          [
            "Resend",
            "E-mail, assunto e texto dos e-mails que enviamos",
            "Estados Unidos",
            "Contrato",
            "https://resend.com/legal/privacy-policy",
          ],
          [
            "Google",
            "Nome e e-mail, para entrar com o Google",
            "Estados Unidos",
            "Contrato",
            "https://policies.google.com/privacy",
          ],
          [
            "Cloudflare",
            "Cópia de segurança dos arquivos (leste da América do Norte) e verificação de robô",
            "Estados Unidos",
            "Contrato, para quem é parte dele; consentimento, para o autor e a família",
            "https://www.cloudflare.com/privacypolicy/",
          ],
        ],
      },
    },
    {
      titulo: "Dados fora do Brasil",
      paragrafos: [
        "Algumas dessas empresas ficam fora do Brasil. A LGPD permite a transferência em duas situações, e usamos as duas (art. 33):",
        "Com o consentimento específico e em destaque de quem é dono do dado (art. 33, VIII). É o caso da voz do autor e das mensagens da família: o sim do autor e o aviso da mensagem dizem que a voz é escrita com inteligência artificial de empresas fora do Brasil.",
        "Para cumprir o contrato com quem é parte dele (art. 33, IX), o responsável e os co-facilitadores: hospedagem, fila de tarefas, e-mail e login.",
        "O WhatsApp é usado pela família para combinar e enviar links; a Ecoa não recebe nem lê essas conversas.",
        "A exclusão na Ecoa não alcança o que cada empresa guarda pelo prazo dela; o prazo de cada uma está no link ao lado do nome.",
      ],
    },
    {
      titulo: "Por quanto tempo guardamos",
      paragrafos: [
        "Nada fica mais tempo do que precisa. A tabela mostra o prazo de cada dado.",
      ],
      tabela: {
        colunas: ["Dado", "Por quanto tempo"],
        linhas: [
          [
            "Conteúdo do livro (áudio, textos, fotos, mensagens, causos e QR)",
            "Enquanto o livro existir. Com o plano vencido, o livro fica em modo de leitura e o QR continua tocando",
          ],
          ["Registros de uso do livro", "Enquanto o livro existir"],
          [
            "Livro excluído a pedido",
            "7 dias para desistir. Depois, o banco de dados sai na hora e os arquivos em até 3 horas. As cópias de segurança dos arquivos saem em até 31 dias. Cópias do banco de dados, quando houver, em até 7 dias",
          ],
          [
            "Conta de quem ajuda",
            "Enquanto a pessoa fizer parte de algum livro. Sem livro, é apagada a pedido",
          ],
          [
            "Aceite dos termos e sim do autor",
            "Enquanto a conta ou o livro existir, porque é a prova",
          ],
          [
            "Pagamento",
            "5 anos depois do pagamento, por lei fiscal, mesmo com o livro excluído",
          ],
          ["Compra que não foi paga", "90 dias"],
          [
            "Custo da inteligência artificial por gravação (só números)",
            "Enquanto o livro existir",
          ],
          [
            "Registros do sistema sem livro (erros e segurança)",
            "Ficam guardados; depois de 90 dias, sem nada que identifique a pessoa",
          ],
          ["Contadores de tentativas por rede", "2 horas"],
          [
            "Pedidos que você nos faz",
            "Para sempre, só com o tipo, as datas e identificadores internos, porque são a prova de que respondemos",
          ],
          ["Lista de interesse do site", "12 meses sem compra"],
        ],
      },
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
        "Você pode confirmar se temos dados seus, saber quais são, corrigir, receber uma cópia, pedir a exclusão, retirar o consentimento, saber com quem compartilhamos e o que acontece se não consentir (LGPD, art. 18). Também pode se opor a um uso que se apoie no legítimo interesse (art. 18, §2º).",
        "O responsável baixa tudo do livro e pede a exclusão direto no app, em Configurações. A exclusão tem 7 dias para desistir e depois é feita pela Ecoa.",
        "Qualquer pessoa (o autor, alguém da família, um co-facilitador) pode pedir pelo e-mail do encarregado, no fim desta página. Respondemos em até 15 dias, e cada pedido fica registrado com a data em que chegou.",
        "Para pedir a exclusão por e-mail, confirmamos antes que é você, para ninguém apagar o livro de outra pessoa.",
        "Se não ficar satisfeito com a resposta, você pode reclamar na Autoridade Nacional de Proteção de Dados (ANPD).",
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
        "Se não concordar com uma versão nova, escreva para o encarregado: você recebe uma cópia de tudo ou pede a exclusão. Os seus direitos não dependem de aceitar.",
      ],
    },
  ],
};
