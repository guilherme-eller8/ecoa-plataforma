import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { TERMOS_VERSAO } from "@/lib/config";
import { VERSOES, documentosAtuais, voltaSegura } from ".";

// O aceite aponta para a versão: o texto publicado nunca muda (P85). Mudou o texto? Crie a
// versão seguinte e acrescente o hash dela aqui; não troque um hash que já está na lista.
const HASHES: Record<number, string> = {
  1: "17327b73a7992eeb04289ae98ad7d3b1782a166a154c6d1a44e3bf444e4320f9",
  2: "755aa42812720ceb2318f7b9e8cb0cac3a336323aa008a7d04171311be6678eb",
};

const hash = (v: unknown) =>
  createHash("sha256").update(JSON.stringify(v)).digest("hex");

describe("termos", () => {
  it("cada versão publicada tem o texto de quando foi publicada", () => {
    for (const [n, doc] of Object.entries(VERSOES))
      expect(`${n}:${hash(doc)}`).toBe(`${n}:${HASHES[Number(n)]}`);
  });

  it("a versão atual existe e bate com o número dela", () => {
    expect(documentosAtuais().versao).toBe(TERMOS_VERSAO);
  });

  it("volta só para a home ou para um livro", () => {
    const id = "0b8f3b0e-6c1a-4a4e-9a51-2f7a8e0c9d11";
    expect(voltaSegura(`/livro/${id}`)).toBe(`/livro/${id}`);
    expect(voltaSegura(`/livro/${id}/historias`)).toBe(
      `/livro/${id}/historias`,
    );
    expect(voltaSegura("/")).toBe("/");
    for (const ruim of [
      "//evil.com",
      "/\\evil.com",
      "https://evil.com",
      "/livro/../admin",
      `/livro/${id}?x=//evil`,
      "/admin",
      null,
      undefined,
    ])
      expect(voltaSegura(ruim as string)).toBe("/");
  });
});
