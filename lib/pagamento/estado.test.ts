import { describe, expect, it } from "vitest";
import {
  acaoDoAsaas,
  cpfValido,
  emailDaCompra,
  estadoDaTela,
  mascararCpf,
  mascararEmail,
  nomeValido,
  somaEmCentavos,
  sugerirDominio,
  dataDeVencimento,
} from "./estado";

const p = (status: string, refunds?: { status: string }[]) => ({
  status,
  refunds,
});

describe("acaoDoAsaas", () => {
  it.each([
    ["CONFIRMED", "aprovar"],
    ["RECEIVED", "aprovar"],
    ["PENDING", "pendente"],
    ["AWAITING_RISK_ANALYSIS", "pendente"],
    ["OVERDUE", "pendente"],
    ["REFUNDED", "estorno"],
    ["REFUND_REQUESTED", "estorno"],
    ["REFUND_IN_PROGRESS", "estorno"],
  ])("%s → %s", (status, acao) => {
    expect(acaoDoAsaas([p(status)]).acao).toBe(acao);
  });

  it.each([
    "CHARGEBACK_REQUESTED",
    "CHARGEBACK_DISPUTE",
    "AWAITING_CHARGEBACK_REVERSAL",
  ])("%s retém com contestação", (status) => {
    expect(acaoDoAsaas([p(status)])).toEqual({
      acao: "reter",
      alerta: "contestacao",
    });
  });

  it("RECEIVED_IN_CASH é baixa manual, nunca aprova", () => {
    expect(acaoDoAsaas([p("RECEIVED_IN_CASH")])).toEqual({
      acao: "reter",
      alerta: "baixa_manual",
    });
  });

  it("refunds sem REFUNDED é estorno parcial", () => {
    expect(acaoDoAsaas([p("CONFIRMED", [{ status: "DONE" }])])).toEqual({
      acao: "reter",
      alerta: "estorno_parcial",
    });
  });

  it("parcelas misturadas: uma pendente segura o aprovar", () => {
    expect(acaoDoAsaas([p("CONFIRMED"), p("PENDING"), p("PENDING")]).acao).toBe(
      "pendente",
    );
    expect(
      acaoDoAsaas([p("CONFIRMED"), p("CONFIRMED"), p("RECEIVED")]).acao,
    ).toBe("aprovar");
  });

  it("contestação em qualquer parcela vence o resto", () => {
    expect(acaoDoAsaas([p("CONFIRMED"), p("CHARGEBACK_REQUESTED")]).acao).toBe(
      "reter",
    );
  });

  it("recusa avisada só recusa sem parcela confirmada, e nunca aprova", () => {
    expect(acaoDoAsaas([p("PENDING")], { recusaAvisada: true }).acao).toBe(
      "recusado",
    );
    expect(acaoDoAsaas([p("CONFIRMED")], { recusaAvisada: true }).acao).toBe(
      "aprovar",
    );
    expect(
      acaoDoAsaas([p("CONFIRMED"), p("PENDING")], { recusaAvisada: true }).acao,
    ).toBe("pendente");
  });

  it("status desconhecido ou lista vazia: nada", () => {
    expect(acaoDoAsaas([p("DUNNING_REQUESTED")]).acao).toBe("nada");
    expect(acaoDoAsaas([]).acao).toBe("nada");
  });
});

describe("dinheiro", () => {
  it("soma das parcelas em centavos sem erro de ponto flutuante", () => {
    expect(somaEmCentavos([155.67, 155.67, 155.66])).toBe(46700);
    expect(somaEmCentavos([467])).toBe(46700);
    expect(somaEmCentavos([0.1, 0.2])).toBe(30);
  });
  it("vencimento do Pix: daqui a 2 dias no fuso de São Paulo", () => {
    expect(dataDeVencimento(new Date("2026-12-01T02:00:00Z"), 2)).toBe(
      "2026-12-02",
    );
    expect(dataDeVencimento(new Date("2026-12-01T12:00:00Z"), 2)).toBe(
      "2026-12-03",
    );
  });
});

describe("CPF e nome", () => {
  it.each(["529.982.247-25", "52998224725", "111.444.777-35"])(
    "%s é válido",
    (c) => {
      expect(cpfValido(c)).toBe(true);
    },
  );
  it.each(["529.982.247-24", "11111111111", "123", "000.000.000-00"])(
    "%s não é válido",
    (c) => {
      expect(cpfValido(c)).toBe(false);
    },
  );
  it("máscara enquanto digita", () => {
    expect(mascararCpf("5299")).toBe("529.9");
    expect(mascararCpf("52998224725")).toBe("529.982.247-25");
    expect(mascararCpf("529.982.247-2599")).toBe("529.982.247-25");
  });
  it("nome com 2 palavras", () => {
    expect(nomeValido("  Ana   Souza ")).toBe("Ana Souza");
    expect(nomeValido("Ana")).toBeNull();
    expect(nomeValido("x".repeat(101) + " y")).toBeNull();
  });
});

describe("e-mail", () => {
  it("mascara para a tela", () => {
    expect(mascararEmail("gustavo@gmail.com")).toBe("gu•••@gmail.com");
    expect(mascararEmail("a@b.com")).toBe("a•••@b.com");
  });
  it("sugere o domínio certo", () => {
    expect(sugerirDominio("fulano@gmial.com")).toBe("fulano@gmail.com");
    expect(sugerirDominio("fulano@gmail.com")).toBeNull();
  });
  it("aceita só e-mail com cara de e-mail", () => {
    expect(emailDaCompra("  Ana@Exemplo.COM ")).toBe("ana@exemplo.com");
    expect(emailDaCompra("ana@exemplo")).toBeNull();
    expect(emailDaCompra("ana @x.com")).toBeNull();
  });
});

describe("estadoDaTela", () => {
  const base = { pixAtivo: false, checkoutAtivo: false, temCobranca: false };
  it("dono: escolher, pix, cartão, não passou", () => {
    expect(estadoDaTela({ ...base, estado: "criado" }, true)).toBe("escolher");
    expect(
      estadoDaTela(
        { ...base, estado: "criado", pixAtivo: true, temCobranca: true },
        true,
      ),
    ).toBe("pix");
    expect(
      estadoDaTela(
        { ...base, estado: "criado", checkoutAtivo: true, temCobranca: true },
        true,
      ),
    ).toBe("conferindo_cartao");
    expect(estadoDaTela({ ...base, estado: "recusado" }, true)).toBe(
      "nao_passou",
    );
  });
  it("pronto e conferindo valem para todos", () => {
    expect(estadoDaTela({ ...base, estado: "aprovado" }, false)).toBe("pronto");
    expect(estadoDaTela({ ...base, estado: "retido" }, false)).toBe(
      "conferindo",
    );
    expect(estadoDaTela({ ...base, estado: "estornado" }, true)).toBe(
      "conferindo",
    );
  });
  it("outro aparelho: só o estado, sem botões", () => {
    expect(estadoDaTela({ ...base, estado: "criado" }, false)).toBe(
      "outro_aparelho",
    );
    expect(
      estadoDaTela(
        { ...base, estado: "criado", pixAtivo: true, temCobranca: true },
        false,
      ),
    ).toBe("esperando");
  });
});
