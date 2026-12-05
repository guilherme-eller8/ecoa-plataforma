import { expect, test, type Page } from "@playwright/test";

// Área do autor (exemplo no styleguide) e a rota de verdade sem token válido.
test.use({
  permissions: ["microphone"],
  launchOptions: {
    args: [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
    ],
  },
});

test.beforeEach(async ({ page }) => {
  page.on("dialog", (d) => void d.accept());
});

async function gravarPor(page: Page, ms: number) {
  await page.getByRole("button", { name: "Gravar" }).click();
  await expect(page.getByRole("timer")).toBeVisible();
  await page.waitForTimeout(ms);
}

test("primeira abertura: uma frase, o consentimento e um botão", async ({
  page,
}) => {
  await page.goto("/styleguide/autor-primeira");
  await expect(
    page.getByText("Toque no círculo e conte. Pode pausar quando quiser."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Sim, pode guardar" }).click();
  await expect(page.getByRole("heading", { name: "Olá, Jair" })).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Contar uma história" }),
  ).toBeVisible();
});

test("início: enviadas no topo com quem pediu; o resto em tópicos; vazio tem uma frase", async ({
  page,
}) => {
  await page.goto("/styleguide/autor-inicio");
  await expect(
    page.getByRole("heading", { name: "Para você agora" }),
  ).toBeVisible();
  await expect(page.getByText("Ana pediu")).toBeVisible();
  // P90: a lista inteira em tópicos; com mais de 8, fechados.
  await expect(
    page.getByRole("link", { name: /Minhas histórias \(3\)/ }),
  ).toHaveAttribute("href", /\/a\/v1_.+\/historias$/);
  await page.getByRole("button", { name: /^Escola/ }).click();
  await expect(
    page.getByRole("link", { name: /primeira escola/ }),
  ).toHaveAttribute("href", /\/a\/v1_.+\/gravar\/[0-9a-f-]{36}$/);
  await page.goto("/styleguide/autor-inicio-vazio");
  await expect(page.getByText("Nenhuma pergunta por enquanto.")).toBeVisible();
});

test("responde a uma pergunta: grava, ouve e envia", async ({ page }) => {
  await page.goto("/styleguide/autor-gravar");
  await expect(page.getByRole("heading", { name: /Guarapari/ })).toBeVisible();
  await expect(page.getByText("Ana pediu:")).toBeVisible();
  await expect(page.getByRole("button", { name: "Ouvir Ana" })).toBeVisible();
  await gravarPor(page, 2000);
  await page.getByRole("button", { name: "Concluir" }).click();
  await page.getByRole("button", { name: "Enviar" }).click();
  await expect(page.getByText("Pronto. A gravação chegou.")).toBeVisible({
    timeout: 10_000,
  });
  await expect(
    page.getByRole("link", { name: "Voltar ao início" }),
  ).toBeVisible();
});

test("minhas histórias: pronta abre; escrevendo não; vazia tem uma frase e um botão", async ({
  page,
}) => {
  await page.goto("/styleguide/autor-historias");
  await expect(page.getByText("Escrevendo…")).toBeVisible();
  await expect(
    page.getByRole("link", { name: /A enchente de 1979/ }),
  ).toHaveAttribute("href", /\/a\/v1_.+\/historias\/[0-9a-f-]{36}$/);
  await page.goto("/styleguide/autor-historias-vazia");
  await expect(
    page.getByText("Suas histórias aparecem aqui depois que você gravar."),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Gravar uma história" }),
  ).toHaveAttribute("href", /\/gravar$/);
});

test("corrigir: toca no parágrafo, corrige e salva", async ({ page }) => {
  await page.goto("/styleguide/autor-historia");
  await expect(
    page.getByRole("heading", { name: "A enchente de 1979" }),
  ).toBeVisible();
  await page.getByRole("button", { name: /compadre Tião/ }).click();
  const folha = page.getByRole("dialog", { name: "Corrigir" });
  await folha
    .getByRole("textbox")
    .fill("A gente dormiu na casa do compadre Sebastião.");
  await folha.getByRole("button", { name: "Salvar" }).click();
  await expect(folha).toBeHidden();
  await expect(
    page.getByRole("button", { name: /compadre Sebastião/ }),
  ).toBeVisible();
  await expect(page.getByText(/Correção salva/)).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Complementar esta história" }),
  ).toHaveAttribute("href", /\/historias\/[0-9a-f-]{36}\/complementar$/);
});

test("folha de correção aberta e complemento pendente", async ({ page }) => {
  await page.goto("/styleguide/autor-historia-corrigir");
  await expect(page.getByRole("dialog", { name: "Corrigir" })).toBeVisible();
  await page.goto("/styleguide/autor-historia-pendente");
  await expect(
    page.getByText("Seu complemento está com a família para conferir."),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Complementar esta história" }),
  ).toHaveCount(0);
  await page.goto("/styleguide/autor-historia-ocupada");
  await expect(page.getByText(/Ana está mexendo nesta história/)).toBeVisible();
  await expect(page.getByRole("button", { name: /compadre Tião/ })).toHaveCount(
    0,
  );
});

test("complementar: grava e envia para a família conferir", async ({
  page,
}) => {
  await page.goto("/styleguide/autor-complementar");
  await expect(
    page.getByRole("heading", { name: /Complementar: A enchente/ }),
  ).toBeVisible();
  await gravarPor(page, 2000);
  await page.getByRole("button", { name: "Concluir" }).click();
  await page.getByRole("button", { name: "Enviar" }).click();
  await expect(page.getByText("Pronto. A gravação chegou.")).toBeVisible({
    timeout: 10_000,
  });
  await expect(
    page.getByRole("link", { name: "Voltar à história" }),
  ).toBeVisible();
});

test("link inválido: frase clara, sem detalhe técnico", async ({ page }) => {
  const r = await page.goto("/a/nao-e-um-token");
  expect(r?.headers()["referrer-policy"]).toBe("no-referrer");
  expect(r?.headers()["x-robots-tag"]).toContain("noindex");
  await expect(
    page.getByRole("heading", { name: "Este link não vale mais." }),
  ).toBeVisible();
});
