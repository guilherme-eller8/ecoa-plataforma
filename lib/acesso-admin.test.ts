import { describe, expect, it } from "vitest";
import {
  caminhoDaSegundaEtapa,
  codigoLimpo,
  nivelAdmin,
  voltaDoAdmin,
} from "./acesso-admin";

describe("nivelAdmin", () => {
  it.each([
    [null, "nao_admin"],
    [{}, "nao_admin"],
    [{ app_metadata: { role: "membro" }, aal: "aal2" }, "nao_admin"],
    [{ app_metadata: { role: "admin" } }, "falta_segunda_etapa"],
    [{ app_metadata: { role: "admin" }, aal: "aal1" }, "falta_segunda_etapa"],
    [{ app_metadata: { role: "admin" }, aal: "aal2" }, "admin"],
  ] as const)("%j → %s", (claims, nivel) => {
    expect(nivelAdmin(claims)).toBe(nivel);
  });

  it("user_metadata não conta (a pessoa edita o próprio)", () => {
    expect(
      nivelAdmin({ aal: "aal2", user_metadata: { role: "admin" } } as never),
    ).toBe("nao_admin");
  });
});

describe("voltaDoAdmin", () => {
  it.each([
    ["/admin/exclusoes", "/admin/exclusoes"],
    ["/admin", "/admin"],
    ["//evil.com", "/admin"],
    ["https://evil.com/admin", "/admin"],
    ["/admin/../livro", "/admin"],
    [null, "/admin"],
  ])("%s → %s", (volta, esperado) => {
    expect(voltaDoAdmin(volta)).toBe(esperado);
  });

  it("monta o caminho com a volta segura", () => {
    expect(caminhoDaSegundaEtapa("/admin/evals")).toBe(
      "/entrar/segunda-etapa?volta=%2Fadmin%2Fevals",
    );
  });
});

describe("codigoLimpo", () => {
  it.each([
    ["123456", "123456"],
    ["123 456", "123456"],
    ["123-456", "123456"],
    ["12345", null],
    ["abcdef", null],
    [123456, null],
  ])("%j → %j", (entrada, esperado) => {
    expect(codigoLimpo(entrada)).toBe(esperado);
  });
});
