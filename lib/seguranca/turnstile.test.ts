import { describe, expect, it, vi } from "vitest";
import { conferirTurnstile } from "./turnstile";

function resposta(corpo: unknown, status = 200) {
  return vi.fn(
    async () =>
      new Response(JSON.stringify(corpo), {
        status,
        headers: { "content-type": "application/json" },
      }),
  );
}

const base = {
  token: "tok",
  acao: "comprar" as const,
  segredo: "seg",
  hosts: ["app.ecoa-memorias.com.br"],
  modo: "real" as const,
};
const certo = {
  success: true,
  action: "comprar",
  hostname: "app.ecoa-memorias.com.br",
};

describe("conferirTurnstile", () => {
  it("aceita token certo, ação certa e host certo", async () => {
    const f = resposta(certo);
    expect(await conferirTurnstile({ ...base, fetch: f })).toBe("ok");
  });

  it("sem token recusa sem chamar a Cloudflare", async () => {
    const f = resposta(certo);
    expect(await conferirTurnstile({ ...base, token: "", fetch: f })).toBe(
      "recusado",
    );
    expect(f).not.toHaveBeenCalled();
  });

  it("timeout-or-duplicate e invalid-input-response viram recusado", async () => {
    for (const c of ["timeout-or-duplicate", "invalid-input-response"]) {
      const f = resposta({ success: false, "error-codes": [c] });
      expect(await conferirTurnstile({ ...base, fetch: f })).toBe("recusado");
    }
  });

  it("action errada vira recusado", async () => {
    const f = resposta({ ...certo, action: "entrar" });
    expect(await conferirTurnstile({ ...base, fetch: f })).toBe("recusado");
  });

  it("hostname errado vira recusado no modo real e passa no de teste", async () => {
    const f = resposta({ ...certo, hostname: "outro.com", action: "x" });
    expect(await conferirTurnstile({ ...base, fetch: f })).toBe("recusado");
    expect(await conferirTurnstile({ ...base, modo: "teste", fetch: f })).toBe(
      "ok",
    );
  });

  it("segredo errado vira mal_configurado", async () => {
    for (const c of ["invalid-input-secret", "missing-input-secret"]) {
      const f = resposta({ success: false, "error-codes": [c] });
      expect(await conferirTurnstile({ ...base, fetch: f })).toBe(
        "mal_configurado",
      );
    }
  });

  it("5xx, rede e JSON inválido viram indisponivel", async () => {
    expect(await conferirTurnstile({ ...base, fetch: resposta({}, 503) })).toBe(
      "indisponivel",
    );
    const rede = vi.fn(async () => {
      throw new DOMException("tempo", "TimeoutError");
    });
    expect(await conferirTurnstile({ ...base, fetch: rede })).toBe(
      "indisponivel",
    );
    const lixo = vi.fn(async () => new Response("<html>", { status: 200 }));
    expect(await conferirTurnstile({ ...base, fetch: lixo })).toBe(
      "indisponivel",
    );
  });

  it("o corpo leva segredo, token e chave de idempotência, nunca o IP", async () => {
    const f = resposta(certo);
    await conferirTurnstile({ ...base, fetch: f, idempotencia: "k1" });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
    );
    const corpo = init.body as URLSearchParams;
    expect([...corpo.keys()].sort()).toEqual([
      "idempotency_key",
      "response",
      "secret",
    ]);
    expect(corpo.get("remoteip")).toBeNull();
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });
});
