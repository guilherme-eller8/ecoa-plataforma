import { describe, expect, it } from "vitest";
import { TURNSTILE_TESTE, chaveDoSite, envTurnstile } from "./env-turnstile";

describe("envTurnstile", () => {
  it("sem chave e sem TURNSTILE_MODO fica fechado em qualquer ambiente", () => {
    for (const VERCEL_ENV of [
      undefined,
      "development",
      "preview",
      "production",
    ])
      expect(envTurnstile({ VERCEL_ENV })).toEqual({ modo: "fechado" });
    expect(chaveDoSite({})).toBeUndefined();
  });

  it("só uma das chaves também fica fechado", () => {
    expect(envTurnstile({ TURNSTILE_SITE_KEY: "0x1" }).modo).toBe("fechado");
    expect(envTurnstile({ TURNSTILE_SECRET_KEY: "0x1" }).modo).toBe("fechado");
  });

  it("TURNSTILE_MODO=teste em produção fica fechado", () => {
    expect(
      envTurnstile({ TURNSTILE_MODO: "teste", VERCEL_ENV: "production" }),
    ).toEqual({ modo: "fechado" });
  });

  it("TURNSTILE_MODO=teste fora de produção usa as chaves de teste", () => {
    const t = envTurnstile({ TURNSTILE_MODO: "teste" });
    expect(t).toMatchObject({
      modo: "teste",
      site: TURNSTILE_TESTE.site,
      segredo: TURNSTILE_TESTE.segredo,
    });
  });

  it("com chave, modo real com os hosts do app", () => {
    expect(
      envTurnstile({
        TURNSTILE_SITE_KEY: " 0xsite ",
        TURNSTILE_SECRET_KEY: "0xsegredo",
        VERCEL_ENV: "production",
        VERCEL_URL: "ecoa-abc.vercel.app",
      }),
    ).toEqual({
      modo: "real",
      site: "0xsite",
      segredo: "0xsegredo",
      hosts: ["app.ecoa-memorias.com.br", "ecoa-abc.vercel.app"],
    });
    const preview = envTurnstile({
      TURNSTILE_SITE_KEY: "s",
      TURNSTILE_SECRET_KEY: "k",
      VERCEL_ENV: "preview",
      VERCEL_BRANCH_URL: "ecoa-git-x.vercel.app",
    });
    expect(preview).toMatchObject({ hosts: ["ecoa-git-x.vercel.app"] });
  });
});
