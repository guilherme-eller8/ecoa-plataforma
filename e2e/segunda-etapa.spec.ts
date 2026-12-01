import { expect, test } from "@playwright/test";

// S2: segunda etapa do admin, nas telas do styleguide (sem Supabase).
test.describe("Segunda etapa do admin", () => {
  test("cadastrar: Mostrar o QR, código errado avisa, código certo segue", async ({
    page,
  }) => {
    await page.goto("/styleguide/segunda-etapa-cadastrar");
    await expect(
      page.getByRole("heading", { name: "Proteja o admin" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Mostrar o QR" }).click();
    await expect(
      page.getByRole("img", { name: "QR para o aplicativo autenticador" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Copiar o código" }),
    ).toBeVisible();
    const campo = page.getByLabel("Código de 6 números");
    await expect(campo).toHaveAttribute("inputmode", "numeric");
    await expect(campo).toHaveAttribute("autocomplete", "one-time-code");
    await campo.fill("000000");
    await page.getByRole("button", { name: "Confirmar" }).click();
    await expect(page.getByText("Código errado ou vencido")).toBeVisible();
    await campo.fill("123 456");
    await page.getByRole("button", { name: "Confirmar" }).click();
    await expect(page.getByText("Código errado ou vencido")).toBeHidden();
  });

  test("código: um campo e um botão", async ({ page }) => {
    await page.goto("/styleguide/segunda-etapa-codigo");
    await expect(
      page.getByRole("heading", { name: "Código de acesso" }),
    ).toBeVisible();
    await expect(page.getByLabel("Código de 6 números")).toBeFocused();
    await expect(
      page.getByRole("button", { name: "Entrar no admin" }),
    ).toBeVisible();
  });
});
