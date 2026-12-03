import { expect, test, type Page } from "@playwright/test";

// S5 (T69): o widget do Turnstile na compra. A Cloudflare fica fora do teste: o script é
// simulado e registra as chamadas, para conferir a nossa fiação (campo, opções, reinício) e a
// CSP (o script vem da origem liberada). O token em si é conferido no Vitest.
test.use({ viewport: { width: 390, height: 844 } });

const FALSO = `
  window.__ts = { renders: [], resets: 0 };
  window.turnstile = {
    render(el, o) {
      window.__ts.renders.push(o);
      const i = document.createElement("input");
      i.type = "hidden";
      i.name = o["response-field-name"];
      const tok = "tok-" + window.__ts.renders.length;
      i.value = window.__semToken || window.__atraso ? "" : tok;
      if (window.__atraso) setTimeout(() => { i.value = tok; }, window.__atraso);
      el.appendChild(i);
      return "w" + window.__ts.renders.length;
    },
    reset() { window.__ts.resets++; },
    remove() {},
  };
`;

async function simularTurnstile(
  page: Page,
  { semToken = false, atraso = 0 } = {},
) {
  const bloqueios: string[] = [];
  page.on("console", (m) => {
    if (/Content Security Policy/.test(m.text())) bloqueios.push(m.text());
  });
  await page.addInitScript(
    ([sem, ms]) => {
      const w = window as unknown as { __semToken: boolean; __atraso: number };
      w.__semToken = sem;
      w.__atraso = ms;
    },
    [semToken, atraso] as const,
  );
  await page.route("https://challenges.cloudflare.com/**", (r) =>
    r.fulfill({ contentType: "application/javascript", body: FALSO }),
  );
  return bloqueios;
}

const renders = (page: Page) =>
  page.evaluate(
    () =>
      (window as unknown as { __ts?: { renders: unknown[] } }).__ts?.renders ??
      [],
  );

test("com token, Continuar segue para a compra; widget invisível e em pt-BR", async ({
  page,
}) => {
  const bloqueios = await simularTurnstile(page);
  await page.goto("/styleguide/comprar-robo");
  await expect.poll(() => renders(page)).toHaveLength(1);
  expect((await renders(page))[0]).toEqual({
    sitekey: "1x00000000000000000000AA",
    action: "comprar",
    appearance: "interaction-only",
    language: "pt-BR",
    size: "flexible",
    "response-field-name": "cf-turnstile-response",
  });
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page).toHaveURL(/\/styleguide\/compra-escolher$/);
  expect(bloqueios).toEqual([]);
});

test("tocou antes do desafio terminar: espera o token e segue com 1 toque", async ({
  page,
}) => {
  await simularTurnstile(page, { atraso: 1500 });
  await page.goto("/styleguide/comprar-robo");
  await expect.poll(() => renders(page)).toHaveLength(1);
  const continuar = page.getByRole("button", { name: "Continuar" });
  await continuar.click();
  await expect(continuar).toHaveAttribute("aria-busy", "true");
  await expect(page).toHaveURL(/\/styleguide\/compra-escolher$/);
});

test("sem token depois da espera, mostra a frase e pede outro token", async ({
  page,
}) => {
  test.slow();
  await simularTurnstile(page, { semToken: true });
  await page.goto("/styleguide/comprar-robo");
  await expect.poll(() => renders(page)).toHaveLength(1);
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(
    page.getByText("Espere um instante e toque de novo."),
  ).toBeVisible({ timeout: 15_000 });
  await expect
    .poll(() =>
      page.evaluate(
        () => (window as unknown as { __ts: { resets: number } }).__ts.resets,
      ),
    )
    .toBe(1);
});

test("sem a chave do site, nenhum script da Cloudflare", async ({ page }) => {
  const pedidos: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("challenges.cloudflare.com")) pedidos.push(r.url());
  });
  await page.goto("/styleguide/comprar");
  await expect(page.getByRole("button", { name: "Continuar" })).toBeVisible();
  expect(pedidos).toEqual([]);
});
