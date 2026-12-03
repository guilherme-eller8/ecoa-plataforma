import { expect, test } from "@playwright/test";

// S6 (P89, T71): termos e política v2, linha "Não concorda?" no aceite e pedidos do titular no
// admin. /termos e /privacidade são as rotas de verdade; aqui sem as variáveis de produção, o
// bloco de identificação mostra "(preenchido em produção)".

test.describe("Termos e privacidade v2", () => {
  test("/termos: versão 2, quem vende com CPF e a seção de arrependimento", async ({
    page,
  }) => {
    await page.goto("/termos");
    await expect(page.getByText(/Versão 2 ·/)).toBeVisible();
    const vende = page.getByRole("region", { name: "Quem vende" });
    await expect(vende).toContainText("CPF");
    await expect(vende).toContainText("(preenchido em produção)");
    await expect(
      page.getByRole("heading", { name: "Direito de arrependimento" }),
    ).toBeVisible();
    await expect(page.getByText(/até 5 dias/)).toBeVisible();
  });

  test("/privacidade: sem CPF, com controlador, base legal, operadores e prazos", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/privacidade");
    await expect(page.getByText(/Versão 2 ·/)).toBeVisible();
    await expect(page.getByRole("region", { name: "Quem vende" })).toHaveCount(
      0,
    );
    await expect(
      page.getByRole("region", { name: "Controlador e encarregado" }),
    ).toContainText("privacidade@ecoa-memorias.com.br");
    await expect(
      page.getByRole("region", { name: "Controlador e encarregado" }),
    ).not.toContainText("CPF");
    for (const coluna of [
      "Base legal",
      "Base para sair do Brasil",
      "Por quanto tempo",
    ])
      await expect(
        page.getByRole("columnheader", { name: coluna }),
      ).toBeVisible();
    await expect(
      page.getByRole("rowheader", { name: "ElevenLabs" }),
    ).toBeVisible();
    await expect(
      page.getByRole("rowheader", { name: "Gráfica parceira" }),
    ).toBeVisible();
    await expect(
      page.getByRole("cell", { name: /em até 31 dias/ }),
    ).toBeVisible();
    await expect(page.getByText(/cláusulas-padrão/)).toHaveCount(0);
  });

  test("/privacidade no celular: as tabelas viram cartões", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/privacidade");
    await expect(page.locator("table")).toHaveCount(3);
    await expect(page.locator("table").first()).toBeHidden();
    await expect(
      page.getByText("Lista de interesse do site", { exact: true }).first(),
    ).toBeVisible();
  });

  test("aceite: a linha Não concorda? com o e-mail", async ({ page }) => {
    await page.goto("/styleguide/aceitar");
    await expect(page.getByText(/Não concorda\?/)).toBeVisible();
    await expect(
      page.getByRole("link", { name: "privacidade@ecoa-memorias.com.br" }),
    ).toHaveAttribute("href", "mailto:privacidade@ecoa-memorias.com.br");
  });
});

test.describe("Pedidos do titular (admin)", () => {
  test("lista pelo prazo, com destaque e frase de prazo", async ({ page }) => {
    await page.goto("/styleguide/admin-pedidos");
    const abertos = page.getByRole("list", { name: "Pedidos abertos" });
    await expect(abertos.getByRole("listitem")).toHaveCount(3);
    await expect(abertos.getByRole("listitem").first()).toContainText(
      "venceu há 1 dia",
    );
    await expect(abertos.getByRole("listitem").nth(1)).toContainText(
      "vence em 2 dias",
    );
    // Exclusão de livro fecha sozinha: sem botão.
    await expect(abertos.getByRole("listitem").nth(2)).toContainText(
      "Fecha sozinho",
    );
    await expect(page.getByRole("button", { name: "Respondido" })).toHaveCount(
      2,
    );
    await expect(
      page.getByText("Respondidos nos últimos 90 dias"),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Ver todos" })).toBeVisible();
  });

  test("registrar: verificação só na exclusão; botão só com o que falta", async ({
    page,
  }) => {
    await page.goto("/styleguide/admin-pedidos");
    await page.getByRole("button", { name: "Registrar pedido" }).click();
    const registrar = page.getByRole("button", {
      name: "Registrar",
      exact: true,
    });
    await expect(registrar).toBeDisabled();
    await page.getByLabel("Tipo").selectOption("acesso");
    await expect(page.getByLabel("Como confirmou quem pediu")).toHaveCount(0);
    await expect(registrar).toBeEnabled();
    await page.getByLabel("Tipo").selectOption("exclusao");
    await expect(registrar).toBeDisabled();
    await page
      .getByLabel("Como confirmou quem pediu")
      .selectOption("documento");
    await expect(registrar).toBeEnabled();
  });

  test("estado vazio: uma frase e o botão", async ({ page }) => {
    await page.goto("/styleguide/admin-pedidos-vazia");
    await expect(page.getByText("Nenhum pedido aberto.")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Registrar pedido" }),
    ).toBeVisible();
  });

  test("exclusões: o registro pede o dia e a verificação", async ({ page }) => {
    await page.goto("/styleguide/admin-exclusoes-vazia");
    const registrar = page.getByRole("button", { name: "Registrar" });
    await page
      .getByLabel("Id do livro")
      .fill("0b8f3b0e-6c1a-4a4e-9a51-2f7a8e0c9d11");
    await expect(registrar).toBeDisabled();
    await page
      .getByLabel("Como confirmou quem pediu")
      .selectOption("responsavel");
    await expect(registrar).toBeEnabled();
  });
});
