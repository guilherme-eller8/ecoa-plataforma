// processarPagamento com o banco de verdade (PGlite, migrations reais) e o Asaas, a conta e o
// e-mail falsos. Confere 1 livro e 1 e-mail por compra, a ligação pelo externalReference e por
// payment_attempts, e que alerta e acesso só são marcados depois de enviados.
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { criarBanco, criarUsuario } from "@/supabase/tests/banco";
import type { Pagamento } from "./asaas";
import {
  consultarCompra,
  cuidarDaCompra,
  processarPagamento,
  type BancoCompra,
  type Compra,
  type Dependencias,
} from "./processar";

let pg: PGlite;

function bancoPg(): BancoCompra {
  return {
    async compra(id) {
      const r = await pg.query<Compra>(
        `select * from public.payments where id = $1`,
        [id],
      );
      return r.rows[0] ?? null;
    },
    async compraDaTentativa(asaasId) {
      const r = await pg.query<{ compra_id: string }>(
        `select compra_id from public.payment_attempts where asaas_id = $1`,
        [asaasId],
      );
      return r.rows[0]?.compra_id ?? null;
    },
    async tentativas(compra) {
      const r = await pg.query<{
        asaas_id: string;
        tipo: "pix" | "checkout";
        expira_em: string;
      }>(
        `select asaas_id, tipo, expira_em::text from public.payment_attempts
         where compra_id = $1 order by criado_em`,
        [compra],
      );
      return r.rows;
    },
    async rpc(nome, args) {
      const chaves = Object.keys(args);
      const r = await pg.query(
        `select * from public.${nome}(${chaves.map((c, i) => `${c} => $${i + 1}`).join(", ")})`,
        Object.values(args),
      );
      // Função escalar (boolean, void): devolve o valor; com returns table, as linhas.
      const linha = r.rows[0] as Record<string, unknown> | undefined;
      if (linha && Object.keys(linha).length === 1 && nome in linha)
        return linha[nome] as never;
      return r.rows as never;
    },
  };
}

let pagamentos: Map<string, Pagamento>;
let porCheckout: Map<string, string[]>;
let emails: string[];
let alertas: { referencia: string; alerta: string }[];
let eventos: Record<string, unknown>[];
let falharEmail: boolean;
let falharAlerta: boolean;
let conta: "normal" | "recusada";
let cancelados: string[];
let silenciados: string[];

function deps(ambiente: "sandbox" | "producao" = "sandbox"): Dependencias {
  return {
    ambiente,
    banco: bancoPg(),
    asaas: {
      async lerPagamento(id) {
        const p = pagamentos.get(id);
        if (!p) throw new Error("404");
        return p;
      },
      async pagamentosDoParcelamento(id) {
        return [...pagamentos.values()].filter((p) => p.installment === id);
      },
      async pagamentosDoCheckout(id) {
        return (porCheckout.get(id) ?? []).map((x) => pagamentos.get(x)!);
      },
      async cancelarPix(id) {
        cancelados.push(id);
      },
      async desligarNotificacoes(cliente) {
        silenciados.push(cliente);
      },
    },
    contaParaEmail: async (email) => {
      if (conta === "recusada") return { tipo: "recusada" };
      const r = await pg.query<{ id: string }>(
        `select id from auth.users where email = $1`,
        [email],
      );
      if (r.rows[0]) return { tipo: "existente", id: r.rows[0].id };
      // Como o Auth: criar o mesmo e-mail duas vezes falha.
      try {
        return { tipo: "criada", id: await criarUsuario(pg, email) };
      } catch {
        return { tipo: "erro" };
      }
    },
    enviarAcesso: async (_livro, opcoes) => {
      if (falharEmail) return { ok: false };
      if (emails.includes(opcoes.idempotencyKey))
        return { ok: true, repetido: true };
      emails.push(opcoes.idempotencyKey);
      return { ok: true };
    },
    avisar: async (a) => {
      if (falharAlerta) return { ok: false };
      alertas.push({ referencia: a.referencia, alerta: a.alerta });
      return { ok: true };
    },
    registrarEvento: async (e) => {
      eventos.push(e as Record<string, unknown>);
      return { ok: true };
    },
  };
}

const DONO = "d".repeat(64);
let seq = 0;

async function novaCompra(email: string, ambiente = "sandbox") {
  const r = await pg.query<{ id: string }>(
    `select public.compra_criar($1, $2, $3) as id`,
    [email, DONO, ambiente],
  );
  return r.rows[0].id;
}

async function tentativa(
  compra: string,
  tipo: "pix" | "checkout",
  id: string,
  expira = "1 hour",
) {
  await pg.query(
    `select public.compra_guardar_tentativa($1, $2, $3, 'cus_1', now() + $4::interval)`,
    [compra, tipo, id, expira],
  );
}

function pix(
  compra: string | null,
  status = "CONFIRMED",
  extra: Partial<Pagamento> = {},
) {
  const id = `pay_${++seq}`;
  const p: Pagamento = {
    id,
    status,
    billingType: "PIX",
    value: 467,
    externalReference: compra,
    ...extra,
  };
  pagamentos.set(id, p);
  return p;
}

async function estado(compra: string) {
  const r = await pg.query<{
    estado: string;
    book_id: string | null;
    alertas: string[];
    alertas_enviados: string[];
    acesso_enviado_em: string | null;
    parcelas: number | null;
    meio: string | null;
  }>(`select * from public.payments where id = $1`, [compra]);
  return r.rows[0];
}

beforeAll(async () => {
  pg = await criarBanco();
});
afterAll(async () => {
  await pg.close();
});
beforeEach(() => {
  pagamentos = new Map();
  porCheckout = new Map();
  emails = [];
  alertas = [];
  eventos = [];
  falharEmail = false;
  falharAlerta = false;
  conta = "normal";
  cancelados = [];
  silenciados = [];
});

describe("aprovar", () => {
  it("aviso e volta ao mesmo tempo: 1 livro e 1 e-mail", async () => {
    const c = await novaCompra("junto@exemplo.com");
    const p = pix(c);
    await tentativa(c, "pix", p.id);
    // Uma das duas pode cair na conta criada ao mesmo tempo (falha passageira): a outra aprova.
    await Promise.allSettled([
      processarPagamento(p.id, {}, deps()),
      processarPagamento(p.id, { compraEsperada: c }, deps()),
    ]);
    await processarPagamento(p.id, {}, deps());
    const e = await estado(c);
    expect(e.estado).toBe("aprovado");
    expect(e.book_id).not.toBeNull();
    expect(e.acesso_enviado_em).not.toBeNull();
    expect(emails).toEqual([`compra:${c}`]);
    expect(eventos.filter((x) => x.acao === "plano_ativado")).toHaveLength(1);
    expect(eventos[0]).toMatchObject({
      quem: null,
      papel: "sistema",
      detalhes: { origem: "compra", meio: "pix", parcelas: 1 },
    });
    // Nunca e-mail, nome ou CPF no evento.
    expect(JSON.stringify(eventos)).not.toContain("junto@");
  });

  it("3 avisos de parcelas do mesmo parcelamento: 1 livro, sem alerta", async () => {
    const c = await novaCompra("parcelas@exemplo.com");
    porCheckout.set("chk_p", []);
    await tentativa(c, "checkout", "chk_p");
    const ps = [155.67, 155.67, 155.66].map((v) =>
      pix(c, "CONFIRMED", {
        billingType: "CREDIT_CARD",
        value: v,
        installment: "ins_1",
        checkoutSession: "chk_p",
      }),
    );
    for (const p of ps) await processarPagamento(p.id, {}, deps());
    const e = await estado(c);
    expect(e.estado).toBe("aprovado");
    expect(e.parcelas).toBe(3);
    expect(e.meio).toBe("cartao");
    expect(e.alertas).toEqual([]);
    expect(emails).toHaveLength(1);
  });

  it("Pix cancelado (fora do ativo) mas pago acha a compra; com cartão já aprovado, duplicado", async () => {
    const c = await novaCompra("troca@exemplo.com");
    const antigo = pix(null, "CONFIRMED"); // sem externalReference: só a tentativa liga
    await tentativa(c, "pix", antigo.id);
    porCheckout.set("chk_t", []);
    await tentativa(c, "checkout", "chk_t");
    const cartao = pix(c, "CONFIRMED", {
      billingType: "CREDIT_CARD",
      checkoutSession: "chk_t",
    });
    await processarPagamento(cartao.id, {}, deps());
    expect((await estado(c)).estado).toBe("aprovado");
    await processarPagamento(antigo.id, {}, deps());
    const e = await estado(c);
    expect(e.alertas).toEqual(["pagamento_duplicado"]);
    expect(e.alertas_enviados).toEqual(["pagamento_duplicado"]);
    expect(alertas).toEqual([{ referencia: c, alerta: "pagamento_duplicado" }]);
  });

  it("interestValue > 0: retido, sem livro", async () => {
    const c = await novaCompra("juros@exemplo.com");
    const p = pix(c, "CONFIRMED", { interestValue: 3.5, originalValue: 463.5 });
    await processarPagamento(p.id, {}, deps());
    const e = await estado(c);
    expect(e.estado).toBe("retido");
    expect(e.book_id).toBeNull();
    expect(e.alertas).toEqual(["valor_diferente"]);
  });

  it("baixa manual nunca cria livro", async () => {
    const c = await novaCompra("dinheiro@exemplo.com");
    const p = pix(c, "RECEIVED_IN_CASH");
    await processarPagamento(p.id, {}, deps());
    expect((await estado(c)).estado).toBe("retido");
  });

  it("conta recusada: retido com alerta", async () => {
    conta = "recusada";
    const c = await novaCompra("recusada@exemplo.com");
    await processarPagamento(pix(c).id, {}, deps());
    const e = await estado(c);
    expect(e.estado).toBe("retido");
    expect(e.alertas).toEqual(["conta_recusada"]);
  });
});

describe("achar a compra", () => {
  it("confirmado sem compra → alerta pagamento_sem_compra; pendente sem compra → nada", async () => {
    const orfao = pix(null, "CONFIRMED");
    expect((await processarPagamento(orfao.id, {}, deps())).tipo).toBe("nada");
    expect(alertas).toEqual([
      { referencia: orfao.id, alerta: "pagamento_sem_compra" },
    ]);
    alertas = [];
    await processarPagamento(pix(null, "PENDING").id, {}, deps());
    expect(alertas).toEqual([]);
  });

  it("externalReference e Checkout de compras diferentes → retido", async () => {
    const a = await novaCompra("ref-a@exemplo.com");
    const b = await novaCompra("ref-b@exemplo.com");
    await tentativa(b, "checkout", "chk_b");
    const p = pix(a, "CONFIRMED", {
      checkoutSession: "chk_b",
      billingType: "CREDIT_CARD",
    });
    await processarPagamento(p.id, {}, deps());
    const e = await estado(a);
    expect(e.estado).toBe("retido");
    expect(e.alertas).toEqual(["referencia_diferente"]);
    expect((await estado(b)).estado).toBe("criado");
  });

  it("compra de outro ambiente → nada", async () => {
    const c = await novaCompra("prod@exemplo.com", "producao");
    const r = await processarPagamento(pix(c).id, {}, deps("sandbox"));
    expect(r).toEqual({ tipo: "nada", motivo: "outro_ambiente" });
    expect((await estado(c)).estado).toBe("criado");
    expect(alertas).toEqual([]);
  });

  it("Pix de outra compra na URL → nada", async () => {
    const a = await novaCompra("url-a@exemplo.com");
    const b = await novaCompra("url-b@exemplo.com");
    const r = await processarPagamento(
      pix(a).id,
      { compraEsperada: b },
      deps(),
    );
    expect(r).toEqual({ tipo: "nada", motivo: "outra_compra" });
    expect((await estado(a)).estado).toBe("criado");
  });
});

describe("estados que não aprovam", () => {
  it("Pix ainda não pago deixa a compra em criado (Prefiro cartão continua possível)", async () => {
    const c = await novaCompra("pend@exemplo.com");
    const p = pix(c, "PENDING");
    await tentativa(c, "pix", p.id);
    await processarPagamento(p.id, {}, deps());
    expect((await estado(c)).estado).toBe("criado");
  });

  it("análise de risco: pendente; recusa avisada: recusado", async () => {
    const c = await novaCompra("risco@exemplo.com");
    const p = pix(c, "AWAITING_RISK_ANALYSIS", { billingType: "CREDIT_CARD" });
    await processarPagamento(p.id, {}, deps());
    expect((await estado(c)).estado).toBe("pendente");
    await processarPagamento(p.id, { recusaAvisada: true }, deps());
    expect((await estado(c)).estado).toBe("recusado");
  });

  it("freio do aviso: a mesma compra não é lida de novo em 5 s", async () => {
    const c = await novaCompra("freio@exemplo.com");
    const p = pix(c, "PENDING");
    await tentativa(c, "pix", p.id);
    expect((await processarPagamento(p.id, { freioS: 5 }, deps())).tipo).toBe(
      "ok",
    );
    expect(await processarPagamento(p.id, { freioS: 5 }, deps())).toEqual({
      tipo: "nada",
      motivo: "freio",
    });
  });
});

describe("acesso e alertas que não saíram", () => {
  it("e-mail do acesso falhou → a próxima chamada envia", async () => {
    falharEmail = true;
    const c = await novaCompra("emailfalha@exemplo.com");
    const p = pix(c);
    await processarPagamento(p.id, {}, deps());
    expect((await estado(c)).acesso_enviado_em).toBeNull();
    falharEmail = false;
    await cuidarDaCompra(c, deps());
    expect((await estado(c)).acesso_enviado_em).not.toBeNull();
    expect(emails).toEqual([`compra:${c}`]);
  });

  it("e-mail do alerta falhou → continua pendente e sai na conferência", async () => {
    falharAlerta = true;
    const c = await novaCompra("alertafalha@exemplo.com");
    await processarPagamento(pix(c, "CHARGEBACK_REQUESTED").id, {}, deps());
    let e = await estado(c);
    expect(e.alertas).toEqual(["contestacao"]);
    expect(e.alertas_enviados).toEqual([]);
    const lista = await pg.query<{ id: string }>(
      `select id from public.compras_para_conferir('sandbox')`,
    );
    expect(lista.rows.map((r) => r.id)).toContain(c);
    falharAlerta = false;
    await cuidarDaCompra(c, deps());
    e = await estado(c);
    expect(e.alertas_enviados).toEqual(["contestacao"]);
  });
});

describe("cliente criado pelo Checkout (T61)", () => {
  it("desliga as notificações do cliente do pagamento do Checkout", async () => {
    const c = await novaCompra("silencio@exemplo.com");
    await tentativa(c, "checkout", "chk_s");
    const p = pix(c, "CONFIRMED", {
      billingType: "CREDIT_CARD",
      checkoutSession: "chk_s",
      customer: "cus_do_checkout",
    });
    await processarPagamento(p.id, {}, deps());
    expect(silenciados).toEqual(["cus_do_checkout"]);
    expect((await estado(c)).estado).toBe("aprovado");
  });

  it("Pix (sem Checkout) não mexe no cliente", async () => {
    const c = await novaCompra("pixsilencio@exemplo.com");
    await processarPagamento(
      pix(c, "CONFIRMED", { customer: "cus_pix" }).id,
      {},
      deps(),
    );
    expect(silenciados).toEqual([]);
  });
});

describe("consultarCompra (tela e conferência)", () => {
  it("lê os pagamentos do Checkout e aprova", async () => {
    const c = await novaCompra("chk@exemplo.com");
    await tentativa(c, "checkout", "chk_c");
    const p = pix(c, "CONFIRMED", {
      billingType: "CREDIT_CARD",
      checkoutSession: "chk_c",
    });
    porCheckout.set("chk_c", [p.id]);
    await consultarCompra(c, deps());
    expect((await estado(c)).estado).toBe("aprovado");
    expect(emails).toHaveLength(1);
  });

  it("Pix vencido e não pago é cancelado no Asaas", async () => {
    const c = await novaCompra("vencido@exemplo.com");
    const p = pix(c, "PENDING");
    await tentativa(c, "pix", p.id, "-1 minute");
    await consultarCompra(c, deps());
    expect(cancelados).toEqual([p.id]);
  });
});
