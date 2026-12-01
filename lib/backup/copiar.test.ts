import { describe, expect, it } from "vitest";
import { conferirCopias, copiarLote, hashes, type DepsCopia } from "./copiar";
import type { Armazem } from "./r2";

function memoria() {
  const guardado = new Map<string, { bytes: Uint8Array; sha256: string }>();
  const r2: Armazem = {
    listar: async () => [],
    gravar: async (chave, bytes, meta) => {
      if (guardado.has(chave)) return "existia";
      guardado.set(chave, { bytes, sha256: meta.sha256 });
      return "gravado";
    },
    ler: async (chave) => {
      const g = guardado.get(chave);
      if (!g) throw new Error("404");
      return g;
    },
    apagar: async (chave) => void guardado.delete(chave),
  };
  return { r2, guardado };
}

const item = (nome: string, tamanho = 3) => ({
  bucket: "audios",
  nome,
  chave: `audios/${nome}`,
  tamanho,
  atualizadoEm: "2026-12-01T00:00:00Z",
});

describe("copiarLote", () => {
  it("copia com sha256 e pula o que sumiu do Storage", async () => {
    const { r2, guardado } = memoria();
    const deps: DepsCopia = {
      r2,
      baixar: async (_b, nome) =>
        nome === "sumiu"
          ? null
          : { bytes: new Uint8Array([1, 2, 3]), tipo: "audio/webm" },
    };
    const r = await copiarLote(deps, [item("a"), item("sumiu")]);
    expect(r).toEqual({ copiados: 1, bytes: 3, sumiram: 1 });
    expect(guardado.get("audios/a")?.sha256).toBe(
      hashes(new Uint8Array([1, 2, 3])).sha256,
    );
  });

  it("erro do R2 derruba o lote (o Inngest repete)", async () => {
    const { r2 } = memoria();
    r2.gravar = async () => {
      throw new Error("r2_gravar_500");
    };
    const deps: DepsCopia = {
      r2,
      baixar: async () => ({ bytes: new Uint8Array([1]), tipo: "" }),
    };
    await expect(copiarLote(deps, [item("a")])).rejects.toThrow(
      "r2_gravar_500",
    );
  });
});

describe("conferirCopias (ensaio)", () => {
  it("sha256 diferente do Storage vira divergente", async () => {
    const { r2 } = memoria();
    let bytes = new Uint8Array([1, 2, 3]);
    const deps: DepsCopia = { r2, baixar: async () => ({ bytes, tipo: "" }) };
    await copiarLote(deps, [item("a"), item("b")]);
    expect((await conferirCopias(deps, [item("a")])).conferidos).toBe(1);
    bytes = new Uint8Array([9]);
    expect((await conferirCopias(deps, [item("b")])).divergentes).toEqual([
      "audios/b",
    ]);
  });
});
