import { describe, expect, it } from "vitest";
import {
  chegadaDoDia,
  contarUrgentes,
  diasAte,
  emDestaque,
  frasePrazo,
  hojeEmSaoPaulo,
  paraTela,
  type PedidoDoBanco,
} from "./pedidos";

// 3/12/2026, 10h em São Paulo.
const AGORA = Date.parse("2026-12-03T13:00:00Z");

const pedido = (p: Partial<PedidoDoBanco>): PedidoDoBanco => ({
  id: crypto.randomUUID(),
  tipo: "acesso",
  origem: "email",
  livro_id: null,
  chegou_em: "2026-11-20T03:00:00Z",
  prazo_em: "2026-12-05T03:00:00Z",
  desfecho: null,
  respondido_em: null,
  ...p,
});

describe("prazo do pedido", () => {
  it("conta dias no calendário de São Paulo", () => {
    expect(diasAte("2026-12-05T03:00:00Z", AGORA)).toBe(2);
    // 23h de 3/12 em São Paulo ainda é hoje, mesmo já sendo 4/12 em UTC.
    expect(diasAte("2026-12-04T02:00:00Z", AGORA)).toBe(0);
    expect(diasAte("2026-12-02T12:00:00Z", AGORA)).toBe(-1);
  });

  it("frase de vence e venceu", () => {
    expect(frasePrazo(5)).toBe("vence em 5 dias");
    expect(frasePrazo(2)).toBe("vence em 2 dias");
    expect(frasePrazo(1)).toBe("vence amanhã");
    expect(frasePrazo(0)).toBe("vence hoje");
    expect(frasePrazo(-1)).toBe("venceu há 1 dia");
    expect(frasePrazo(-4)).toBe("venceu há 4 dias");
  });

  it("destaque: vence em até 3 dias ou já venceu", () => {
    expect(emDestaque(4)).toBe(false);
    expect(emDestaque(3)).toBe(true);
    expect(emDestaque(0)).toBe(true);
    expect(emDestaque(-10)).toBe(true);
  });
});

describe("lista", () => {
  it("abertos pelo prazo; respondidos do mais recente; respondido não tem destaque", () => {
    const tarde = pedido({ prazo_em: "2026-12-15T03:00:00Z" });
    const cedo = pedido({ prazo_em: "2026-12-04T03:00:00Z" });
    const velho = pedido({
      prazo_em: "2026-11-01T03:00:00Z",
      desfecho: "atendido",
      respondido_em: "2026-10-20T03:00:00Z",
    });
    const novo = pedido({
      prazo_em: "2026-11-01T03:00:00Z",
      desfecho: "recusado",
      respondido_em: "2026-11-30T03:00:00Z",
    });
    const t = paraTela([tarde, velho, cedo, novo], AGORA);
    expect(t.abertos.map((p) => p.id)).toEqual([cedo.id, tarde.id]);
    expect(t.abertos.map((p) => p.destaque)).toEqual([true, false]);
    expect(t.respondidos.map((p) => p.id)).toEqual([novo.id, velho.id]);
    expect(t.respondidos.every((p) => !p.destaque)).toBe(true);
  });

  it("exclusão de livro fecha sozinha; exclusão de conta sem livro tem botão", () => {
    const t = paraTela(
      [
        pedido({ tipo: "exclusao", livro_id: crypto.randomUUID() }),
        pedido({ tipo: "exclusao", livro_id: null }),
      ],
      AGORA,
    );
    expect(t.abertos.map((p) => p.fechaSozinho).sort()).toEqual([false, true]);
  });

  it("conta só os abertos urgentes", () => {
    expect(
      contarUrgentes(
        [
          pedido({ prazo_em: "2026-12-04T03:00:00Z" }),
          pedido({ prazo_em: "2026-11-01T03:00:00Z" }),
          pedido({ prazo_em: "2026-12-20T03:00:00Z" }),
          pedido({ prazo_em: "2026-11-01T03:00:00Z", desfecho: "atendido" }),
        ],
        AGORA,
      ),
    ).toBe(2);
  });
});

describe("dia de chegada", () => {
  it("começo do dia em São Paulo; hoje vale, amanhã não", () => {
    expect(chegadaDoDia("2026-12-01", AGORA)).toBe("2026-12-01T03:00:00.000Z");
    expect(chegadaDoDia(hojeEmSaoPaulo(AGORA), AGORA)).toBe(
      "2026-12-03T03:00:00.000Z",
    );
    expect(chegadaDoDia("2026-12-04", AGORA)).toBeNull();
    expect(chegadaDoDia("03/12/2026", AGORA)).toBeNull();
    expect(chegadaDoDia("2026-13-40", AGORA)).toBeNull();
  });
});
