// Alerta da compra (T60): 1 e-mail por admin e alerta, com chave de idempotência por admin, e ok
// só se todos saíram (senão a conferência repete).
import { beforeEach, describe, expect, it, vi } from "vitest";

const enviados: { para: string; chave?: string; texto: string }[] = [];
let falhar = false;

vi.mock("@/lib/supabase/admin", () => ({
  clienteAdmin: () => ({
    auth: {
      admin: {
        listUsers: async () => ({
          data: {
            users: [
              {
                id: "a1",
                email: "admin1@ecoa.test",
                app_metadata: { role: "admin" },
              },
              {
                id: "a2",
                email: "admin2@ecoa.test",
                app_metadata: { role: "admin" },
              },
              { id: "u1", email: "cliente@x.com", app_metadata: {} },
            ],
          },
          error: null,
        }),
      },
    },
  }),
}));
vi.mock("@/lib/env-servidor", () => ({ urlDoApp: () => "https://app" }));
vi.mock("./enviar", () => ({
  enviarEmail: async (
    para: string,
    email: { texto: string },
    o: { idempotencyKey?: string },
  ) => {
    enviados.push({ para, chave: o.idempotencyKey, texto: email.texto });
    return { ok: !falhar };
  },
}));

const { avisarAdminsDaCompra } = await import("./alerta");

beforeEach(() => {
  enviados.length = 0;
  falhar = false;
});

describe("avisarAdminsDaCompra", () => {
  it("1 e-mail por admin, chave por admin, sem dado do comprador", async () => {
    const r = await avisarAdminsDaCompra({
      referencia: "c1",
      alerta: "contestacao",
      chave: "compra:c1:contestacao",
    });
    expect(r.ok).toBe(true);
    expect(enviados.map((e) => [e.para, e.chave])).toEqual([
      ["admin1@ecoa.test", "compra:c1:contestacao:a1"],
      ["admin2@ecoa.test", "compra:c1:contestacao:a2"],
    ]);
    expect(enviados[0].texto).not.toContain("cliente@x.com");
  });

  it("envio que falhou: ok falso, para a conferência repetir", async () => {
    falhar = true;
    const r = await avisarAdminsDaCompra({
      referencia: "c1",
      alerta: "x",
      chave: "k",
    });
    expect(r.ok).toBe(false);
  });
});
