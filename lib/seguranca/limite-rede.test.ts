import { describe, expect, it, vi } from "vitest";
import type { EntradaEvento } from "@/lib/eventos";
import { contarNaPorta, registrarRobo, type DepsLimite } from "./limite-rede";

vi.mock("@/lib/supabase/admin", () => ({ clienteAdmin: () => ({}) }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

function deps(
  o: Partial<DepsLimite> & { ip?: string | null } = {},
): DepsLimite & { eventos: EntradaEvento[]; chaves: string[] } {
  const eventos: EntradaEvento[] = [];
  const chaves: string[] = [];
  const ip = o.ip === undefined ? "200.1.2.3" : o.ip;
  return {
    eventos,
    chaves,
    cabecalhos: async () => new Headers(ip ? { "x-real-ip": ip } : {}),
    segredo: () => "s".repeat(64),
    producao: true,
    contar: async (_porta, chave) => {
      chaves.push(chave);
      return { passa: true, avisar: false };
    },
    registrar: async (e) => {
      eventos.push(e);
      return { ok: true };
    },
    ...o,
  };
}

describe("contarNaPorta", () => {
  it("dentro do teto passa sem evento; a chave é hex, nunca o IP", async () => {
    const d = deps();
    expect(await contarNaPorta("compra", d)).toEqual({ passa: true });
    expect(d.eventos).toEqual([]);
    expect(d.chaves[0]).toMatch(/^[0-9a-f]{64}$/);
    expect(d.chaves[0]).not.toContain("200.1.2.3");
  });

  it("avisar grava porta_limite_rede uma vez, só com a porta", async () => {
    const d = deps({ contar: async () => ({ passa: false, avisar: true }) });
    expect(await contarNaPorta("entrar", d)).toEqual({ passa: false });
    expect(d.eventos).toEqual([
      {
        quem: null,
        papel: "sistema",
        acao: "porta_limite_rede",
        livro: null,
        detalhes: { porta: "entrar" },
      },
    ]);
    const d2 = deps({ contar: async () => ({ passa: false, avisar: false }) });
    expect(await contarNaPorta("entrar", d2)).toEqual({ passa: false });
    expect(d2.eventos).toEqual([]);
  });

  it("sem IP em produção não conta e grava erro_servidor", async () => {
    const d = deps({ ip: null });
    expect(await contarNaPorta("mensagem", d)).toEqual({ passa: true });
    expect(d.chaves).toEqual([]);
    expect(d.eventos).toMatchObject([
      {
        acao: "erro_servidor",
        detalhes: { rota: "limite-rede", tipo: "sem_ip" },
      },
    ]);
  });

  it("sem IP fora de produção conta no balde comum", async () => {
    const d = deps({ ip: null, producao: false });
    await contarNaPorta("mensagem", d);
    expect(d.chaves).toHaveLength(1);
  });

  it("erro do banco deixa passar e grava erro_servidor", async () => {
    const d = deps({
      contar: async () => {
        throw new Error("42501");
      },
    });
    expect(await contarNaPorta("cobranca", d)).toEqual({ passa: true });
    expect(d.eventos).toMatchObject([
      {
        acao: "erro_servidor",
        detalhes: { rota: "limite-rede", tipo: "banco" },
      },
    ]);
  });

  it("resposta fora do formato também deixa passar", async () => {
    const d = deps({ contar: async () => null });
    expect(await contarNaPorta("compra", d)).toEqual({ passa: true });
  });
});

describe("registrarRobo", () => {
  it("recusado conta na porta robo e grava só no 1º da hora", async () => {
    const portas: string[] = [];
    const d = deps({
      contar: async (porta) => {
        portas.push(porta);
        return { passa: false, avisar: portas.length === 1 };
      },
    });
    await registrarRobo("comprar", "recusado", d);
    await registrarRobo("comprar", "recusado", d);
    expect(portas).toEqual(["robo", "robo"]);
    expect(d.eventos).toEqual([
      {
        quem: null,
        papel: "sistema",
        acao: "porta_bloqueada_robo",
        livro: null,
        detalhes: { porta: "comprar", tipo: "recusado" },
      },
    ]);
  });

  it("indisponível e supabase gravam sem contar", async () => {
    const d = deps();
    await registrarRobo("entrar", "supabase", d);
    expect(d.chaves).toEqual([]);
    expect(d.eventos).toMatchObject([
      { detalhes: { porta: "entrar", tipo: "supabase" } },
    ]);
  });
});
