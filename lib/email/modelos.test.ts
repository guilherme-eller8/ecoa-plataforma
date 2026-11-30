import { describe, expect, it } from "vitest";
import {
  emailAcesso,
  emailAlertaCompra,
  emailConvite,
  emailConviteDefinido,
  emailResumo,
} from "./modelos";

const url = "https://app.ecoa-memorias.com.br/entrar";

describe("emailAcesso", () => {
  it("usa o nome do autor no assunto", () => {
    const e = emailAcesso({ autorNome: "Jair", urlEntrar: url });
    expect(e.assunto).toBe("O livro do Jair está pronto para começar");
    expect(e.html).toContain(`href="${url}"`);
    expect(e.texto).toContain(url);
  });

  it("sem nome do autor, usa o assunto genérico", () => {
    expect(emailAcesso({ autorNome: null, urlEntrar: url }).assunto).toBe(
      "Seu livro de memórias está pronto",
    );
    expect(emailAcesso({ autorNome: "  ", urlEntrar: url }).assunto).toBe(
      "Seu livro de memórias está pronto",
    );
  });

  it("escapa HTML no nome do autor", () => {
    const e = emailAcesso({
      autorNome: "<script>alert(1)</script>",
      urlEntrar: url,
    });
    expect(e.html).not.toContain("<script>");
    expect(e.html).toContain("&lt;script&gt;");
  });

  it("não leva link mágico nem chave no corpo", () => {
    const e = emailAcesso({ autorNome: "Jair", urlEntrar: url });
    expect(e.html).not.toMatch(/token|sb_secret|re_/);
  });
});

describe("emailHistoriaPronta", () => {
  it("sem título nem trecho, só o apelido e o link (P42)", async () => {
    const { emailHistoriaPronta } = await import("./modelos");
    const e = emailHistoriaPronta({
      apelido: "Vô <Jair>",
      urlHistoria: "https://app.exemplo/livro/1/historias/2",
    });
    expect(e.assunto).toBe("Uma história do livro de Vô <Jair> ficou pronta");
    expect(e.html).toContain("Vô &lt;Jair&gt;");
    expect(e.html).toContain("https://app.exemplo/livro/1/historias/2");
    expect(e.texto).toContain("Ler a história");
  });
});

describe("emailDivisaoPronta", () => {
  it("sem título, só o apelido e o link (D8)", async () => {
    const { emailDivisaoPronta } = await import("./modelos");
    const e = emailDivisaoPronta({
      apelido: "Nelson",
      urlDivisao: "https://app.exemplo/livro/1/historias/2/dividir",
    });
    expect(e.assunto).toBe(
      "As histórias da conversa de Nelson estão prontas para conferir",
    );
    expect(e.html).toContain("/historias/2/dividir");
    expect(e.texto).toContain("Conferir as histórias");
  });
});

describe("e-mails do prompt 11", () => {
  it("convite: assunto fixo, nomes escapados, sem título de história", () => {
    const e = emailConvite({
      quem: "Ana",
      apelido: "Jair",
      urlConvite: "https://x/convite/v1_abc",
    });
    expect(e.assunto).toBe("Convite para ajudar num livro de memórias");
    expect(e.texto).toContain(
      "Ana chamou você para ajudar a fazer o livro de memórias de Jair",
    );
    expect(e.html).toContain('href="https://x/convite/v1_abc"');
    const semNome = emailConvite({ quem: "", apelido: "", urlConvite: "u" });
    expect(semNome.assunto).toBe("Convite para ajudar num livro de memórias");
    expect(semNome.texto).toContain("Uma pessoa da sua família");
  });

  it("resumo: só números e descadastro de 1 clique", () => {
    const e = emailResumo({
      apelido: "Jair",
      historiasNovas: 2,
      perguntasEsperando: 1,
      paginasEstimadas: 34,
      urlLivro: "https://x/livro/1",
      urlSair: {
        pagina: "https://x/resumo/sair/m/t",
        umClique: "https://x/resumo/sair/m/t/um-clique",
      },
    });
    expect(e.assunto).toBe("Esta semana no livro de Jair");
    expect(e.texto).toContain(
      "2 histórias novas · 1 pergunta esperando · ~34 páginas",
    );
    expect(e.cabecalhos).toEqual({
      "List-Unsubscribe": "<https://x/resumo/sair/m/t/um-clique>",
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    });
    expect(e.html).toContain('href="https://x/resumo/sair/m/t"');
  });
});

describe("emailFalha (aviso ao admin)", () => {
  it("leva só ids e códigos, com o link do admin", async () => {
    const { emailFalha } = await import("./modelos");
    const e = emailFalha({
      livro: "0f3a9c1e-1111-4222-8333-444455556666",
      etapa: "editar",
      codigo: "json_invalido",
      urlAdmin: "https://app.exemplo/admin",
    });
    expect(e.assunto).toBe(
      "Ecoa: uma história falhou (editar · json_invalido)",
    );
    expect(e.texto).toContain("Livro 0f3a9c1e.");
    expect(e.texto).toContain("https://app.exemplo/admin");
    expect(e.html).toContain("Abrir o admin");
  });
});

describe("emailConviteDefinido", () => {
  it("assunto fixo, nome, e-mail completo e o caminho para cancelar", () => {
    const e = emailConviteDefinido({
      nome: "Maria",
      apelido: "Jair",
      email: "maria.souza@gmail.com",
      urlPessoas: "https://app/livro/1/pessoas",
    });
    expect(e.assunto).toBe("Alguém vai entrar no seu livro de memórias");
    expect(e.texto).toContain(
      "Maria vai entrar no livro de Jair como maria.souza@gmail.com.",
    );
    expect(e.texto).toContain("Não é Maria? Cancele o convite em Quem ajuda.");
    expect(e.html).toContain("https://app/livro/1/pessoas");
  });
  it("escapa o e-mail no HTML", () => {
    const e = emailConviteDefinido({
      nome: "Maria",
      apelido: "",
      email: "a<b>@x.com",
      urlPessoas: "u",
    });
    expect(e.html).not.toContain("<b>");
  });
});

describe("emailAlertaCompra", () => {
  it("leva só a referência e o alerta, nunca dado do comprador", () => {
    const e = emailAlertaCompra({
      referencia: "1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed",
      alerta: "pagamento_duplicado",
      frase: "Segundo pagamento confirmado na mesma compra. Estorne no Asaas.",
      urlAdmin: "https://app/admin",
    });
    expect(e.assunto).toContain("pagamento_duplicado");
    expect(e.texto).toContain("1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed");
    expect(e.html).toContain('href="https://app/admin"');
    expect(e.texto).not.toContain("@");
  });
});
