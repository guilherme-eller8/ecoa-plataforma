import { expect, test } from "@playwright/test";

// S4 (P88): o sim do próprio autor no modo conversa, nas telas do styleguide (sem Supabase).
test.describe("Passe o celular", () => {
  test("aparece antes de tudo, mesmo com a pergunta escolhida; o toque segue para gravar", async ({
    page,
  }) => {
    await page.goto("/styleguide/gravar-conversa-consentimento");
    await expect(
      page.getByRole("heading", { name: "Passe o celular para Vô Jair" }),
    ).toBeVisible();
    await expect(page.getByText(/fora do Brasil/)).toBeVisible();
    await expect(page.getByText(/pode desistir quando quiser/)).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Como cuidamos dos seus dados" }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Ainda não" })).toBeVisible();
    await page.getByRole("button", { name: "Sim, pode guardar" }).click();
    await expect(
      page.getByRole("heading", { name: "Gravar conversa" }),
    ).toBeVisible();
  });

  test("com o sim, a conversa abre direto", async ({ page }) => {
    await page.goto("/styleguide/gravar-conversa");
    await expect(
      page.getByRole("heading", { name: "Sobre o que vão conversar?" }),
    ).toBeVisible();
    await expect(page.getByText(/Passe o celular/)).toHaveCount(0);
  });

  test("revogado: sem botão, só o caminho para a Ecoa", async ({ page }) => {
    await page.goto("/styleguide/gravar-conversa-revogado");
    await expect(
      page.getByRole("heading", { name: "Vô Jair pediu para parar de gravar" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Sim, pode guardar" }),
    ).toHaveCount(0);
  });
});

test("mensagem da família: a frase traz a declaração pela criança (C3)", async ({
  page,
}) => {
  await page.goto("/styleguide/mensagem");
  await page.getByLabel("Seu nome").fill("Lúcia");
  await page.getByLabel("Quem você é para Jair").fill("sobrinha");
  await page.getByRole("button", { name: "Prefiro escrever" }).click();
  const caixa = page.getByLabel(/Autorizo guardar minha voz/);
  await expect(caixa).toBeVisible();
  await expect(
    page.getByText(/sou o pai, a mãe ou o responsável/),
  ).toBeVisible();
});

test("admin: registrar pedido tem a opção do autor que pediu para parar", async ({
  page,
}) => {
  await page.goto("/styleguide/admin-exclusoes-vazia");
  await expect(
    page.getByLabel(/O autor pediu para parar de gravar/),
  ).toBeVisible();
});
