import { describe, expect, it } from "vitest";
import { Nomeador, dataCurta, limparNome, nomeDoZip } from "./nomes";
import {
  dividirEmPartes,
  hashDaLista,
  tamanhoLegivel,
  type ArquivoDoPacote,
} from "./partes";

const MB = 1024 * 1024;
const arq = (caminho: string, mb: number, bucket = "audios" as const) =>
  ({ bucket, caminho, nome: caminho, bytes: mb * MB }) as ArquivoDoPacote;

describe("dividirEmPartes", () => {
  it("corta ao passar do teto e mantém a ordem estável", () => {
    const lista = [arq("c", 120), arq("a", 50), arq("b", 50), arq("d", 10)];
    const partes = dividirEmPartes(lista, 200 * MB);
    expect(partes.map((p) => p.arquivos.map((a) => a.caminho))).toEqual([
      ["a", "b"],
      ["c", "d"],
    ]);
    expect(dividirEmPartes([...lista].reverse(), 200 * MB)).toEqual(partes);
  });

  it("arquivo maior que o teto vai sozinho; sem arquivos há 1 parte (os textos)", () => {
    expect(
      dividirEmPartes([arq("a", 10), arq("b", 300)], 200 * MB).map(
        (p) => p.arquivos.length,
      ),
    ).toEqual([1, 1]);
    expect(dividirEmPartes([], 200 * MB)).toEqual([
      { numero: 1, arquivos: [], bytes: 0 },
    ]);
  });
});

describe("hashDaLista", () => {
  it("muda se um arquivo entra ou muda de tamanho; não muda com a ordem", () => {
    const a = [arq("a", 1), arq("b", 2)];
    expect(hashDaLista(a)).toBe(hashDaLista([...a].reverse()));
    expect(hashDaLista(a)).not.toBe(hashDaLista([...a, arq("c", 1)]));
    expect(hashDaLista(a)).not.toBe(hashDaLista([arq("a", 1), arq("b", 3)]));
    expect(hashDaLista(a)).toMatch(/^[0-9a-f]{16}$/);
  });
});

describe("nomes", () => {
  it("limpa barra, '..', controle e caracteres reservados", () => {
    expect(limparNome("../../etc/passwd", "x")).toBe("etc passwd");
    expect(limparNome("Infância em Ubá: 1950", "x")).toBe(
      "Infância em Ubá 1950",
    );
    expect(limparNome('a\\b*c?"d<e>f|g\u0000h', "x")).toBe("a b c d e f g h");
    expect(limparNome("   ", "reserva")).toBe("reserva");
    expect(limparNome(null, "reserva")).toBe("reserva");
    expect(limparNome("x".repeat(200), "r")).toHaveLength(80);
  });

  it("colisão ganha número, sem diferença de maiúscula", () => {
    const n = new Nomeador();
    expect(n.nome("audios", "Infância", "webm")).toBe("audios/Infância.webm");
    expect(n.nome("audios", "infância", "webm")).toBe(
      "audios/infância (2).webm",
    );
    expect(n.nome("audios", "Infância", "webm")).toBe(
      "audios/Infância (3).webm",
    );
  });

  it("zip só com ASCII", () => {
    expect(nomeDoZip("Vô Jair", 1, 3)).toBe("ecoa-vo-jair-parte-1-de-3.zip");
    expect(nomeDoZip("", 1, 1)).toBe("ecoa-livro-parte-1-de-1.zip");
  });

  it("data em Brasília", () => {
    expect(dataCurta("2026-11-21T01:00:00Z")).toBe("2026-11-20");
  });
});

describe("tamanhoLegivel", () => {
  it("MB redondo, MB com vírgula e KB", () => {
    expect(tamanhoLegivel(180 * MB)).toBe("180 MB");
    expect(tamanhoLegivel(3.4 * MB)).toBe("3,4 MB");
    expect(tamanhoLegivel(820 * 1024)).toBe("820 KB");
  });
});
