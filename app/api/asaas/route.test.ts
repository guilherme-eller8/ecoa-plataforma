// Aviso do Asaas (T60): 401 só sem o token; com ele, ou faltando configuração, 200 sempre, e a
// falha vira erro_servidor { rota, tipo, digest }.
import { describe, expect, it, vi } from "vitest";
import { tratarAviso, type AmbienteDoAviso } from "@/lib/pagamento/aviso";
import type { Dependencias } from "@/lib/pagamento/processar";

const TOKEN = "t".repeat(40);
const ANTERIOR = "a".repeat(40);

function aviso(token: string | null, corpo: unknown) {
  return new Request("https://app/api/asaas", {
    method: "POST",
    headers: token ? { "asaas-access-token": token } : {},
    body: typeof corpo === "string" ? corpo : JSON.stringify(corpo),
  });
}

function ambiente(
  opcoes: {
    tokens?: string[] | null;
    semDeps?: boolean;
    lerPagamento?: () => Promise<never>;
  } = {},
) {
  const eventos: Record<string, unknown>[] = [];
  const lidos: string[] = [];
  const deps = {
    ambiente: "sandbox",
    banco: {
      compra: async () => null,
      compraDaTentativa: async () => null,
      tentativas: async () => [],
      rpc: async () => true,
    },
    asaas: {
      lerPagamento:
        opcoes.lerPagamento ??
        (async (id: string) => {
          lidos.push(id);
          return { id, status: "PENDING", value: 467, externalReference: null };
        }),
      pagamentosDoParcelamento: async () => [],
      pagamentosDoCheckout: async () => [
        { id: "pay_do_checkout", status: "PENDING", value: 467 },
      ],
      cancelarPix: async () => undefined,
      desligarNotificacoes: async () => undefined,
    },
    contaParaEmail: async () => ({ tipo: "erro" }),
    enviarAcesso: async () => ({ ok: true }),
    avisar: async () => ({ ok: true }),
    registrarEvento: async () => ({ ok: true }),
  } as unknown as AmbienteDoAviso["deps"] & Dependencias;
  const amb: AmbienteDoAviso = {
    tokens: opcoes.tokens === undefined ? [TOKEN, ANTERIOR] : opcoes.tokens,
    deps: opcoes.semDeps ? null : deps,
    registrarEvento: vi.fn(async (e) => {
      eventos.push(e as Record<string, unknown>);
      return { ok: true };
    }),
  };
  return { amb, eventos, lidos };
}

const PAGO = { event: "PAYMENT_CONFIRMED", payment: { id: "pay_1" } };

describe("aviso do Asaas", () => {
  it("token errado ou ausente → 401, sem ler nada", async () => {
    const { amb, lidos } = ambiente();
    expect((await tratarAviso(aviso("x".repeat(40), PAGO), amb)).status).toBe(
      401,
    );
    expect((await tratarAviso(aviso(null, PAGO), amb)).status).toBe(401);
    expect(lidos).toEqual([]);
  });

  it("token anterior (durante a troca) → 200", async () => {
    const { amb, lidos } = ambiente();
    expect((await tratarAviso(aviso(ANTERIOR, PAGO), amb)).status).toBe(200);
    expect(lidos).toEqual(["pay_1"]);
  });

  it("configuração faltando → 200 e erro_servidor", async () => {
    const semToken = ambiente({ tokens: null });
    expect((await tratarAviso(aviso(TOKEN, PAGO), semToken.amb)).status).toBe(
      200,
    );
    expect(semToken.eventos[0]).toMatchObject({
      acao: "erro_servidor",
      detalhes: { rota: "/api/asaas", tipo: "configuracao_faltando" },
    });
    const semChave = ambiente({ semDeps: true });
    expect((await tratarAviso(aviso(TOKEN, PAGO), semChave.amb)).status).toBe(
      200,
    );
    expect(semChave.eventos).toHaveLength(1);
  });

  it("corpo com campo desconhecido → 200 e processa", async () => {
    const { amb, lidos } = ambiente();
    const r = await tratarAviso(
      aviso(TOKEN, {
        ...PAGO,
        novo: { x: 1 },
        payment: { id: "pay_2", outro: true },
      }),
      amb,
    );
    expect(r.status).toBe(200);
    expect(lidos).toEqual(["pay_2"]);
  });

  it("corpo que não é JSON → 200", async () => {
    const { amb } = ambiente();
    expect((await tratarAviso(aviso(TOKEN, "{nao json"), amb)).status).toBe(
      200,
    );
  });

  it("processamento que lança → 200 e erro_servidor com o tipo, sem mensagem", async () => {
    const { amb, eventos } = ambiente({
      lerPagamento: async () => {
        throw new TypeError("maria@exemplo.com 52998224725");
      },
    });
    expect((await tratarAviso(aviso(TOKEN, PAGO), amb)).status).toBe(200);
    expect(eventos).toHaveLength(1);
    expect(eventos[0]).toMatchObject({
      detalhes: { rota: "/api/asaas", tipo: "TypeError", digest: "" },
    });
    expect(JSON.stringify(eventos)).not.toContain("maria");
  });

  it("CHECKOUT_PAID lê os pagamentos do Checkout", async () => {
    const { amb, lidos } = ambiente();
    await tratarAviso(
      aviso(TOKEN, { event: "CHECKOUT_PAID", checkout: { id: "chk" } }),
      amb,
    );
    expect(lidos).toEqual(["pay_do_checkout"]);
  });

  it("outro evento → nada", async () => {
    const { amb, lidos } = ambiente();
    await tratarAviso(
      aviso(TOKEN, { event: "CHECKOUT_CREATED", checkout: { id: "c" } }),
      amb,
    );
    expect(lidos).toEqual([]);
  });
});
