import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { PREENCHIDO_EM_PRODUCAO, cpfValido, envControlador } =
  await import("./env-controlador");

// CPF fictício com dígitos verificadores corretos (gerado para teste).
const CPF = "529.982.247-25";
const COMPLETO = {
  CONTROLADOR_NOME: "Fulano de Tal",
  CONTROLADOR_CPF: CPF,
  CONTROLADOR_ENDERECO: "Rua Exemplo, 100, Centro, Cidade, UF",
};

describe("cpfValido", () => {
  it("confere formato e dígitos", () => {
    expect(cpfValido(CPF)).toBe(true);
    expect(cpfValido("529.982.247-24")).toBe(false);
    expect(cpfValido("52998224725")).toBe(true);
    expect(cpfValido("52998224724")).toBe(false);
    expect(cpfValido("529.982.24725")).toBe(false);
    expect(cpfValido("111.111.111-11")).toBe(false);
  });
});

describe("envControlador", () => {
  it("com as 3 variáveis, devolve os dados", () => {
    expect(envControlador({ ...COMPLETO, VERCEL_ENV: "production" })).toEqual({
      nome: "Fulano de Tal",
      cpf: CPF,
      endereco: "Rua Exemplo, 100, Centro, Cidade, UF",
    });
  });

  it("CPF só com números sai formatado", () => {
    expect(
      envControlador({ ...COMPLETO, CONTROLADOR_CPF: " 52998224725 " }).cpf,
    ).toBe(CPF);
  });

  it("em produção, sem variável ou com CPF errado, lança erro sem o valor", () => {
    expect(() => envControlador({ VERCEL_ENV: "production" })).toThrow(
      /CONTROLADOR_NOME.*CONTROLADOR_CPF.*CONTROLADOR_ENDERECO/,
    );
    let mensagem = "";
    try {
      envControlador({
        ...COMPLETO,
        CONTROLADOR_CPF: "529.982.247-24",
        VERCEL_ENV: "production",
      });
    } catch (e) {
      mensagem = (e as Error).message;
    }
    expect(mensagem).toMatch(/CONTROLADOR_CPF/);
    expect(mensagem).not.toContain("529");
  });

  it("no preview e no dev, mostra o aviso", () => {
    for (const VERCEL_ENV of ["preview", "development", undefined])
      expect(envControlador({ VERCEL_ENV })).toEqual({
        nome: PREENCHIDO_EM_PRODUCAO,
        cpf: PREENCHIDO_EM_PRODUCAO,
        endereco: PREENCHIDO_EM_PRODUCAO,
      });
  });
});
