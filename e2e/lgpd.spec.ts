import { expect, test } from "@playwright/test";

// Prompt 15 (P85, P86, P87): termos, aceite, baixar tudo e exclusão por pedido. Telas com dados
// de exemplo; /termos e /privacidade são as rotas de verdade (públicas, sem Supabase).

test.describe("Termos e privacidade", () => {
  test("rotas públicas com versão, e um documento leva ao outro", async ({
    page,
  }) => {
    await page.goto("/termos");
    await expect(
      page.getByRole("heading", { name: "Termos de uso", level: 1 }),
    ).toBeVisible();
    await expect(page.getByText(/Versão 1 ·/)).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Direito de arrependimento" }),
    ).toBeVisible();
    await page.getByRole("link", { name: "Política de privacidade" }).click();
    await page.waitForURL(/\/privacidade$/);
    await expect(
      page.getByRole("heading", { name: "Seus direitos" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "privacidade@ecoa-memorias.com.br" }),
    ).toBeVisible();
  });

  test("entrar e comprar têm o rodapé; comprar tem a frase de aceite", async ({
    page,
  }) => {
    await page.goto("/styleguide/entrar");
    await expect(page.getByRole("link", { name: "Privacidade" })).toBeVisible();
    await page.goto("/styleguide/comprar");
    await expect(page.getByText(/Ao continuar, você aceita os/)).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Termos de uso" }),
    ).toHaveAttribute("href", "/termos");
  });

  test("aceitar: uma frase e um botão", async ({ page }) => {
    await page.goto("/styleguide/aceitar");
    await expect(
      page.getByRole("heading", { name: "Atualizamos nossos termos" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Aceitar e continuar" }),
    ).toBeVisible();
  });

  test("portas sem login linkam a política", async ({ page }) => {
    await page.goto("/styleguide/autor-primeira");
    await expect(
      page.getByRole("link", { name: "Como cuidamos dos seus dados" }),
    ).toHaveAttribute("href", "/privacidade");
  });
});

test.describe("Baixar tudo", () => {
  test("uma linha por parte, cada uma com Baixar", async ({ page }) => {
    await page.goto("/styleguide/baixar");
    await expect(page.getByText("Parte 1 de 3")).toBeVisible();
    await expect(page.getByRole("link", { name: "Baixar" })).toHaveCount(3);
    await expect(
      page.getByRole("link", { name: "Montar o livro" }),
    ).toBeVisible();
  });

  test("estado vazio com uma frase e um botão", async ({ page }) => {
    await page.goto("/styleguide/baixar-vazio");
    await expect(
      page.getByText("Ainda não há nada para baixar."),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Voltar ao livro" }),
    ).toBeVisible();
  });
});

test.describe("Exclusão por pedido", () => {
  test("responsável: o botão só confirma com o nome do autor", async ({
    page,
  }) => {
    await page.goto("/styleguide/configuracoes-dados");
    await expect(page.getByRole("link", { name: /Baixar tudo/ })).toBeVisible();
    await page.getByRole("button", { name: "Excluir o livro" }).click();
    const pedir = page.getByRole("button", { name: "Pedir exclusão" });
    await expect(
      page.getByText("Os QR impressos param de tocar."),
    ).toBeVisible();
    await expect(pedir).toBeDisabled();
    await page.getByLabel(/para confirmar/).fill("vo jair");
    await expect(pedir).toBeEnabled();
  });

  test("co-facilitador não vê baixar nem excluir", async ({ page }) => {
    await page.goto("/styleguide/configuracoes-dados-cofacilitador");
    await expect(
      page.getByText(/Quem comprou o livro baixa tudo/),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Excluir o livro" }),
    ).toHaveCount(0);
  });

  test("home mostra a faixa com a data e Cancelar", async ({ page }) => {
    await page.goto("/styleguide/livro-exclusao");
    await expect(
      page.getByText(/apagado a partir de 11 de dezembro/),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Cancelar exclusão" }),
    ).toBeVisible();
  });

  test("admin: excluir só com o id curto; pedido de titular pode ser cancelado", async ({
    page,
  }) => {
    await page.goto("/styleguide/admin-exclusoes");
    const excluir = page.getByRole("button", { name: "Excluir agora" });
    await expect(excluir).toHaveCount(1);
    await expect(excluir).toBeDisabled();
    await page.getByLabel("8 primeiros caracteres do id").fill("0b8f3b0e");
    await expect(excluir).toBeEnabled();
    await expect(
      page.getByRole("button", { name: "Cancelar pedido" }),
    ).toHaveCount(1);
  });

  test("admin sem pedidos: estado vazio com registrar", async ({ page }) => {
    await page.goto("/styleguide/admin-exclusoes-vazia");
    await expect(
      page.getByText("Nenhum pedido de exclusão em aberto."),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Registrar" })).toBeVisible();
  });

  test("QR de livro excluído diz que a voz foi removida", async ({ page }) => {
    await page.goto("/styleguide/player-removido");
    await expect(
      page.getByText("Esta voz foi removida a pedido da família"),
    ).toBeVisible();
  });
});
