import { expect, test } from "@playwright/test";

// Prompt 14, parte 1: compra pelo Asaas. Telas com dados de exemplo, a 390 px; o banco, o aviso
// e o processamento são testados no Vitest.
test.use({ viewport: { width: 390, height: 844 } });

test.describe("Comprar (/comprar)", () => {
  test("Continuar só acende com e-mail válido e mostra para onde vai o acesso", async ({
    page,
  }) => {
    await page.goto("/styleguide/comprar");
    await expect(
      page.getByRole("heading", { name: "Comece o livro de memórias" }),
    ).toBeVisible();
    const continuar = page.getByRole("button", { name: "Continuar" });
    await expect(continuar).toBeDisabled();
    await page.getByLabel("Seu e-mail").fill("Beatriz@Gmail.com");
    await expect(
      page.getByText("O acesso vai para beatriz@gmail.com"),
    ).toBeVisible();
    await expect(continuar).toBeEnabled();
    await expect(
      page.getByText("Pix ou cartão em até 3x sem juros"),
    ).toBeVisible();
    await expect(page.getByText(/Modo de teste/)).toHaveCount(0);
  });

  test("sugere o domínio certo e corrige com 1 toque", async ({ page }) => {
    await page.goto("/styleguide/comprar-sugestao");
    await page.getByRole("button", { name: /Você quis dizer/ }).click();
    await expect(page.getByLabel("Seu e-mail")).toHaveValue("fulano@gmail.com");
    await expect(
      page.getByRole("button", { name: /Você quis dizer/ }),
    ).toHaveCount(0);
  });

  test("modo de teste mostra a faixa", async ({ page }) => {
    await page.goto("/styleguide/comprar-teste");
    await expect(
      page.getByText("Modo de teste: nenhum valor é cobrado"),
    ).toBeVisible();
  });

  test("fechada: A compra abre em breve", async ({ page }) => {
    await page.goto("/styleguide/comprar-fechada");
    await expect(
      page.getByRole("heading", { name: "A compra abre em breve." }),
    ).toBeVisible();
  });
});

test.describe("Pagamento (/comprar/[compra])", () => {
  test("escolher: nome, CPF com máscara, Gerar Pix e cartão em até 3x", async ({
    page,
  }) => {
    await page.goto("/styleguide/compra-escolher");
    await expect(page.getByRole("heading", { name: /R\$ 467/ })).toBeVisible();
    await page.getByLabel("CPF").fill("52998224725");
    await expect(page.getByLabel("CPF")).toHaveValue("529.982.247-25");
    await expect(page.getByLabel("CPF")).toHaveAttribute(
      "inputmode",
      "numeric",
    );
    await expect(page.getByRole("button", { name: "Gerar Pix" })).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Pagar com cartão em até 3x" }),
    ).toBeVisible();
    await expect(page.getByText(/A Ecoa não guarda o CPF\./)).toBeVisible();
  });

  test("pix: QR, Copiar código Pix e Prefiro cartão", async ({ page }) => {
    await page.goto("/styleguide/compra-pix");
    await expect(page.getByAltText("QR do Pix")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Copiar código Pix" }),
    ).toBeVisible();
    await expect(
      page.getByText(/Esperando o pagamento\. Pode fechar/),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Prefiro cartão" }),
    ).toBeVisible();
  });

  test("conferindo o cartão oferece pagar de outro jeito", async ({ page }) => {
    await page.goto("/styleguide/compra-cartao");
    await expect(
      page.getByRole("heading", { name: "Conferindo o pagamento…" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Pagar de outro jeito" }).click();
    await expect(page.getByRole("button", { name: "Gerar Pix" })).toBeVisible();
  });

  test("pronto: e-mail mascarado e Entrar com Google", async ({ page }) => {
    await page.goto("/styleguide/compra-pronta");
    await expect(
      page.getByRole("heading", { name: "Pronto! Seu livro está criado." }),
    ).toBeVisible();
    await expect(page.getByText("be•••@gmail.com")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Entrar com Google" }),
    ).toBeVisible();
  });

  test("não passou: Tentar de novo volta a escolher", async ({ page }) => {
    await page.goto("/styleguide/compra-nao-passou");
    await page.getByRole("button", { name: "Tentar de novo" }).click();
    await expect(page.getByRole("button", { name: "Gerar Pix" })).toBeVisible();
  });

  test("conferindo: avisamos por e-mail", async ({ page }) => {
    await page.goto("/styleguide/compra-conferindo");
    await expect(
      page.getByRole("heading", { name: "Estamos conferindo seu pagamento." }),
    ).toBeVisible();
  });

  test("outro aparelho: só o estado, sem e-mail nem botões de pagar", async ({
    page,
  }) => {
    await page.goto("/styleguide/compra-outro-aparelho");
    await expect(
      page.getByRole("link", { name: "Começar de novo" }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Gerar Pix" })).toHaveCount(
      0,
    );
    await page.goto("/styleguide/compra-esperando");
    await expect(
      page.getByRole("heading", { name: "Esperando o pagamento." }),
    ).toBeVisible();
    await expect(page.getByText("@")).toHaveCount(0);
  });
});
