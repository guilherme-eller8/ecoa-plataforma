import { describe, expect, it } from "vitest";
import { apagarContas, apagarObjetos, type DepsExclusao } from "./executar";

function falso(objetos: string[], semLivro: Record<string, boolean> = {}) {
  const restantes = [...objetos];
  const apagadas: string[] = [];
  const deps: DepsExclusao = {
    listar: async (_l, _b, limite) => restantes.slice(0, limite),
    remover: async (_b, caminhos) => {
      for (const c of caminhos) restantes.splice(restantes.indexOf(c), 1);
    },
    contaSemLivro: async (u) => semLivro[u] ?? true,
    apagarConta: async (u) => {
      apagadas.push(u);
      return u === "sumiu" ? "nao_existe" : "apagada";
    },
  };
  return { deps, restantes, apagadas };
}

describe("apagarObjetos", () => {
  it("apaga em blocos de 1.000 até vir vazio", async () => {
    const muitos = Array.from({ length: 2500 }, (_, i) => `livros/x/a/${i}`);
    const f = falso(muitos);
    expect(await apagarObjetos(f.deps, "x", "audios")).toBe(2500);
    expect(f.restantes).toEqual([]);
  });

  it("sem nada, não chama o remover", async () => {
    const f = falso([]);
    let chamou = false;
    f.deps.remover = async () => {
      chamou = true;
    };
    expect(await apagarObjetos(f.deps, "x", "qr")).toBe(0);
    expect(chamou).toBe(false);
  });

  it("falha do Storage sobe (o passo do Inngest repete)", async () => {
    const f = falso(["a"]);
    f.deps.remover = async () => {
      throw new Error("storage");
    };
    await expect(apagarObjetos(f.deps, "x", "audios")).rejects.toThrow(
      "storage",
    );
  });
});

describe("apagarContas", () => {
  it("mantém quem ganhou livro ou convite no meio; 404 do Auth conta como feito", async () => {
    const f = falso([], { "ganhou-livro": false });
    expect(await apagarContas(f.deps, ["a", "ganhou-livro", "sumiu"])).toEqual({
      apagadas: 2,
      mantidas: 1,
    });
    expect(f.apagadas).toEqual(["a", "sumiu"]);
  });
});
