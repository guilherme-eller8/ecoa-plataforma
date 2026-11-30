// Cliente do Asaas: nenhum nome, CPF ou e-mail escapa num erro (T60) e o corpo do Checkout é o do
// design (só cartão, até 3x, externalReference, callbacks).
import { describe, expect, it, vi } from "vitest";
import { lerEnvPagamento } from "./config";
import {
  corpoDoCheckout,
  criarClienteAsaas,
  ErroAsaas,
  linkDoCheckout,
} from "./asaas";

const NOME = "Maria Aparecida Souza";
const CPF = "52998224725";
const EMAIL = "maria@exemplo.com";
const env = { modo: "sandbox" as const, chave: "$aact_hmlg_" + "x".repeat(30) };

function resposta(status: number, corpo: unknown) {
  return vi.fn(async () => new Response(JSON.stringify(corpo), { status }));
}

async function erroDe(p: Promise<unknown>): Promise<ErroAsaas> {
  try {
    await p;
  } catch (e) {
    return e as ErroAsaas;
  }
  throw new Error("não lançou");
}

function semDadoPessoal(e: ErroAsaas, logado: string) {
  for (const texto of [e.message, JSON.stringify(e), String(e.stack), logado]) {
    expect(texto).not.toContain("Maria");
    expect(texto).not.toContain(CPF);
    expect(texto).not.toContain("529.982");
    expect(texto).not.toContain(EMAIL);
  }
}

describe("ErroAsaas sem dado pessoal", () => {
  it("erro HTTP com nome e CPF no corpo", async () => {
    const f = resposta(400, {
      errors: [
        {
          code: "invalid_cpfCnpj",
          description: `O CPF ${CPF} de ${NOME} é inválido`,
        },
      ],
    });
    const asaas = criarClienteAsaas(env, f as unknown as typeof fetch);
    const espiao = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const e = await erroDe(
      asaas.criarCliente({ nome: NOME, cpf: CPF, email: EMAIL, compra: "c" }),
    );
    console.error("[teste]", e);
    const logado = JSON.stringify(espiao.mock.calls.map((c) => c.map(String)));
    espiao.mockRestore();
    expect(e).toBeInstanceOf(ErroAsaas);
    expect(e.status).toBe(400);
    expect(e.codigos).toEqual(["invalid_cpfCnpj"]);
    semDadoPessoal(e, logado);
  });

  it("resposta 200 malformada de /customers com name e cpfCnpj", async () => {
    const f = resposta(200, { name: NOME, cpfCnpj: CPF, email: EMAIL });
    const asaas = criarClienteAsaas(env, f as unknown as typeof fetch);
    const espiao = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const e = await erroDe(
      asaas.criarCliente({ nome: NOME, cpf: CPF, email: EMAIL, compra: "c" }),
    );
    console.error("[teste]", e);
    const logado = JSON.stringify(espiao.mock.calls.map((c) => c.map(String)));
    espiao.mockRestore();
    expect(e.status).toBe(502);
    semDadoPessoal(e, logado);
  });

  it("código com cara de texto livre não entra", () => {
    expect(new ErroAsaas(400, [`CPF ${CPF}`, "ok_code"]).codigos).toEqual([
      "ok_code",
    ]);
  });

  it("rede e tempo viram ErroAsaas", async () => {
    const f = vi.fn(async () => {
      throw new TypeError(`fetch failed ${EMAIL}`);
    });
    const asaas = criarClienteAsaas(env, f as unknown as typeof fetch);
    const e = await erroDe(asaas.lerPagamento("pay_1"));
    expect(e).toBeInstanceOf(ErroAsaas);
    semDadoPessoal(e, "");
  });
});

describe("chamadas", () => {
  it("cliente com notificationDisabled, cabeçalhos e base do sandbox", async () => {
    const f = resposta(200, { id: "cus_1", name: NOME });
    const asaas = criarClienteAsaas(env, f as unknown as typeof fetch);
    expect(
      await asaas.criarCliente({
        nome: NOME,
        cpf: CPF,
        email: EMAIL,
        compra: "c1",
      }),
    ).toBe("cus_1");
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api-sandbox.asaas.com/v3/customers");
    const h = init.headers as Record<string, string>;
    expect(h.access_token).toBe(env.chave);
    expect(h["User-Agent"]).toBeTruthy();
    expect(JSON.parse(String(init.body))).toMatchObject({
      notificationDisabled: true,
      externalReference: "c1",
      cpfCnpj: CPF,
    });
  });

  it("Pix com valor em reais, PIX e externalReference", async () => {
    const f = resposta(200, { id: "pay_1" });
    const asaas = criarClienteAsaas(env, f as unknown as typeof fetch);
    await asaas.criarPix({
      cliente: "cus_1",
      compra: "c1",
      valorCentavos: 46700,
    });
    const corpo = JSON.parse(
      String((f.mock.calls[0] as unknown as [string, RequestInit])[1].body),
    );
    expect(corpo).toMatchObject({
      customer: "cus_1",
      billingType: "PIX",
      value: 467,
      externalReference: "c1",
    });
    expect(corpo.dueDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("corpo do Checkout: só cartão, até 3x, externalReference e callbacks, sem cliente", () => {
    const c = corpoDoCheckout({
      compra: "c1",
      valorCentavos: 46700,
      urlVolta: "https://app/comprar/c1",
    });
    expect(c.billingTypes).toEqual(["CREDIT_CARD"]);
    expect(c.chargeTypes).toEqual(["DETACHED", "INSTALLMENT"]);
    expect(c.installment).toEqual({ maxInstallmentCount: 3 });
    expect(c.minutesToExpire).toBe(60);
    expect(c.externalReference).toBe("c1");
    // customer e customerData exigem telefone e endereço completo (T61).
    expect(c).not.toHaveProperty("customer");
    expect(c).not.toHaveProperty("customerData");
    expect(c.callback).toEqual({
      successUrl: "https://app/comprar/c1",
      cancelUrl: "https://app/comprar/c1",
      expiredUrl: "https://app/comprar/c1",
    });
    expect(c.items).toEqual([
      { name: "Plano anual Ecoa Memórias", quantity: 1, value: 467 },
    ]);
  });

  it("criar Checkout usa o link da resposta, só se for do Asaas", async () => {
    const link = "https://sandbox.asaas.com/000/checkoutSession/show/abc";
    let f = resposta(200, { id: "abc", link });
    let asaas = criarClienteAsaas(env, f as unknown as typeof fetch);
    const r = await asaas.criarCheckout({
      compra: "c1",
      valorCentavos: 46700,
      urlVolta: "u",
    });
    expect(r).toEqual({ id: "abc", link });
    f = resposta(200, { id: "abc", link: "https://golpe.example/x" });
    asaas = criarClienteAsaas(env, f as unknown as typeof fetch);
    expect(
      (
        await asaas.criarCheckout({
          compra: "c1",
          valorCentavos: 46700,
          urlVolta: "u",
        })
      ).link,
    ).toBe(linkDoCheckout("sandbox", "abc"));
  });

  it("desligar notificações: PUT /customers/{id} com notificationDisabled", async () => {
    const f = resposta(200, { id: "cus_9" });
    const asaas = criarClienteAsaas(env, f as unknown as typeof fetch);
    await asaas.desligarNotificacoes("cus_9");
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api-sandbox.asaas.com/v3/customers/cus_9");
    expect(init.method).toBe("PUT");
    expect(JSON.parse(String(init.body))).toEqual({
      notificationDisabled: true,
    });
  });

  it("Checkout parcelado: filtro vazio, acha as parcelas pela busca do dia", async () => {
    const parcela = (id: string, chk: string) => ({
      id,
      status: "CONFIRMED",
      value: 155.66,
      checkoutSession: chk,
      installment: "ins_1",
    });
    const respostas = [
      { data: [], hasMore: false },
      {
        data: [
          parcela("p1", "chk_3x"),
          parcela("px", "outro"),
          parcela("p2", "chk_3x"),
        ],
        hasMore: true,
      },
      { data: [parcela("p3", "chk_3x")], hasMore: false },
    ];
    const f = vi.fn(
      async () =>
        new Response(JSON.stringify(respostas.shift()), { status: 200 }),
    );
    const asaas = criarClienteAsaas(env, f as unknown as typeof fetch);
    const r = await asaas.pagamentosDoCheckout(
      "chk_3x",
      new Date("2026-11-30T16:44:00Z"),
    );
    expect(r.map((x) => x.id)).toEqual(["p1", "p2", "p3"]);
    const urls = f.mock.calls.map((c) => String((c as unknown as [string])[0]));
    expect(urls[0]).toContain("checkoutSession=chk_3x");
    expect(urls[1]).toContain("billingType=CREDIT_CARD");
    expect(urls[1]).toContain("dateCreated%5Bge%5D=2026-11-29");
    expect(urls[2]).toContain("offset=100");
  });

  it("Checkout à vista: o filtro basta, sem busca", async () => {
    const f = resposta(200, {
      data: [
        { id: "p1", status: "CONFIRMED", value: 467, checkoutSession: "chk" },
      ],
      hasMore: false,
    });
    const asaas = criarClienteAsaas(env, f as unknown as typeof fetch);
    expect(
      (await asaas.pagamentosDoCheckout("chk", new Date())).map((x) => x.id),
    ).toEqual(["p1"]);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("link do Checkout pelo modo", () => {
    expect(linkDoCheckout("producao", "abc")).toBe(
      "https://asaas.com/checkoutSession/show?id=abc",
    );
    expect(linkDoCheckout("sandbox", "abc")).toContain("sandbox.asaas.com");
  });

  it("lerPagamento aceita campos novos (zod permissivo)", async () => {
    const f = resposta(200, {
      id: "pay_1",
      status: "CONFIRMED",
      value: 467,
      campoNovo: { qualquer: 1 },
    });
    const asaas = criarClienteAsaas(env, f as unknown as typeof fetch);
    expect((await asaas.lerPagamento("pay_1")).status).toBe("CONFIRMED");
  });
});

describe("variáveis", () => {
  const ok = {
    ASAAS_MODO: "sandbox",
    ASAAS_API_KEY: "$aact_hmlg_" + "k".repeat(30),
    ASAAS_WEBHOOK_TOKEN: "w".repeat(32),
    ASAAS_EMAILS_TESTE: " Gui@Exemplo.com , outro@x.com ",
  };
  it("lê e normaliza os e-mails de teste", () => {
    const e = lerEnvPagamento(ok);
    expect(e?.modo).toBe("sandbox");
    expect(e?.emailsTeste).toEqual(["gui@exemplo.com", "outro@x.com"]);
    expect(e?.tokens).toEqual(["w".repeat(32)]);
  });
  it("chave de produção com modo sandbox é recusada", () => {
    expect(
      lerEnvPagamento({ ...ok, ASAAS_API_KEY: "$aact_prod_" + "k".repeat(30) }),
    ).toBeNull();
  });
  it("falta de variável fecha a compra", () => {
    expect(
      lerEnvPagamento({ ...ok, ASAAS_WEBHOOK_TOKEN: undefined }),
    ).toBeNull();
    expect(lerEnvPagamento({ ...ok, ASAAS_WEBHOOK_TOKEN: "curto" })).toBeNull();
  });
});
