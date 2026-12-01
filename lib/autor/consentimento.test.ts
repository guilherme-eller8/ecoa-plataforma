import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { CONSENTIMENTO_AUTOR_VERSAO } from "@/lib/config";
import {
  FRASE_CONSENTIMENTO_AUTOR,
  FRASES_CONSENTIMENTO_AUTOR,
  HASHES_CONSENTIMENTO_AUTOR,
  provaDoConsentimento,
} from "./consentimento";

const sha = (linhas: readonly string[]) =>
  createHash("sha256").update(linhas.join(" "), "utf8").digest("hex");

describe("texto do sim do autor", () => {
  it.each(Object.keys(FRASES_CONSENTIMENTO_AUTOR).map(Number))(
    "versão %i: o hash fixo é o do texto (mudou o texto sem subir a versão, falha)",
    (v) => {
      expect(sha(FRASES_CONSENTIMENTO_AUTOR[v])).toBe(
        HASHES_CONSENTIMENTO_AUTOR[v],
      );
    },
  );

  it("a versão atual existe, cita a IA, fora do Brasil e que dá para desistir", () => {
    expect(FRASE_CONSENTIMENTO_AUTOR).toBeDefined();
    const t = FRASE_CONSENTIMENTO_AUTOR.join(" ");
    expect(t).toMatch(/inteligência artificial/);
    expect(t).toMatch(/fora do Brasil/);
    expect(t).toMatch(/desistir/);
    expect(provaDoConsentimento()).toEqual({
      p_versao: CONSENTIMENTO_AUTOR_VERSAO,
      p_texto_sha256: HASHES_CONSENTIMENTO_AUTOR[CONSENTIMENTO_AUTOR_VERSAO],
    });
  });
});
