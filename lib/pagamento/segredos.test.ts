import { describe, expect, it } from "vitest";
import {
  donoConfere,
  hashDoDono,
  lerCookieDono,
  tokenConfere,
} from "./segredos";

const TOKEN = "t".repeat(40);
const ANTERIOR = "a".repeat(40);

describe("tokenConfere", () => {
  it("aceita o atual e o anterior", () => {
    expect(tokenConfere(TOKEN, [TOKEN, ANTERIOR])).toBe(true);
    expect(tokenConfere(ANTERIOR, [TOKEN, ANTERIOR])).toBe(true);
  });
  it("errado, vazio ou de outro tamanho: falso, sem lançar", () => {
    expect(tokenConfere("x".repeat(40), [TOKEN])).toBe(false);
    expect(tokenConfere("", [TOKEN])).toBe(false);
    expect(tokenConfere(null, [TOKEN])).toBe(false);
    expect(tokenConfere("curto", [TOKEN])).toBe(false);
    expect(tokenConfere(TOKEN + "x", [TOKEN])).toBe(false);
  });
});

describe("dono da compra", () => {
  const segredo = "A".repeat(43);
  it("confere o hash do segredo", () => {
    expect(donoConfere(segredo, hashDoDono(segredo))).toBe(true);
    expect(donoConfere("B".repeat(43), hashDoDono(segredo))).toBe(false);
    expect(donoConfere(segredo, null)).toBe(false);
    expect(donoConfere(segredo, "nao-e-hex")).toBe(false);
  });
  it("lê o cookie {compra}.{segredo}", () => {
    const compra = "1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed";
    expect(lerCookieDono(`${compra}.${segredo}`)).toEqual({ compra, segredo });
    expect(lerCookieDono(`${compra}.curto`)).toBeNull();
    expect(lerCookieDono(undefined)).toBeNull();
  });
});
