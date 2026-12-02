import { describe, expect, it } from "vitest";
import {
  cabecalhosDeSeguranca,
  origensSupabase,
  politicaDeConteudo,
} from "./cabecalhos";

const URL_SB = "https://abcd.supabase.co";
const diretivas = (csp: string) =>
  Object.fromEntries(
    csp.split("; ").map((d) => {
      const [k, ...v] = d.split(" ");
      return [k, v];
    }),
  );

describe("origensSupabase", () => {
  it("API, Realtime e o host do TUS", () => {
    expect(origensSupabase(URL_SB)).toEqual({
      https: "https://abcd.supabase.co",
      ws: "wss://abcd.supabase.co",
      storage: "https://abcd.storage.supabase.co",
    });
  });
});

describe("politicaDeConteudo (produção)", () => {
  const d = diretivas(politicaDeConteudo({ supabaseUrl: URL_SB }));

  it("fecha o que um XSS usaria para sair ou se esconder", () => {
    expect(d["object-src"]).toEqual(["'none'"]);
    expect(d["base-uri"]).toEqual(["'none'"]);
    expect(d["frame-ancestors"]).toEqual(["'none'"]);
    expect(d["frame-src"]).toEqual(["https://challenges.cloudflare.com"]);
    expect(d["connect-src"]).toEqual([
      "'self'",
      "https://abcd.supabase.co",
      "wss://abcd.supabase.co",
      "https://abcd.storage.supabase.co",
    ]);
    expect(d["form-action"]).toContain("'self'");
  });

  it("sem eval, sem curinga, sem vercel.live", () => {
    const csp = politicaDeConteudo({ supabaseUrl: URL_SB });
    expect(csp).not.toContain("unsafe-eval");
    expect(csp).not.toMatch(/(^|\s)\*|https:\/\/\*|\shttps:(\s|;|$)/);
    expect(csp).not.toContain("vercel.live");
  });

  it("áudio e foto só da própria origem, do Supabase e de blob/data", () => {
    expect(d["media-src"]).toEqual([
      "'self'",
      "blob:",
      "https://abcd.supabase.co",
    ]);
    expect(d["img-src"]).toEqual([
      "'self'",
      "blob:",
      "data:",
      "https://abcd.supabase.co",
    ]);
  });
});

describe("Turnstile (S5)", () => {
  it("a origem do Turnstile só em script-src e frame-src", () => {
    for (const previa of [false, true]) {
      const d = diretivas(politicaDeConteudo({ supabaseUrl: URL_SB, previa }));
      const com = Object.entries(d)
        .filter(([, v]) => v.includes("https://challenges.cloudflare.com"))
        .map(([k]) => k)
        .sort();
      expect(com).toEqual(["frame-src", "script-src"]);
    }
  });

  it("'none' nunca junto de uma origem", () => {
    for (const o of [{}, { previa: true }, { dev: true }]) {
      const d = diretivas(politicaDeConteudo({ supabaseUrl: URL_SB, ...o }));
      for (const v of Object.values(d) as string[][])
        if (v.includes("'none'")) expect(v).toEqual(["'none'"]);
    }
  });
});

describe("dev e prévia", () => {
  it("dev libera eval e o websocket do HMR", () => {
    const d = diretivas(
      politicaDeConteudo({ supabaseUrl: "http://127.0.0.1:54321", dev: true }),
    );
    expect(d["script-src"]).toContain("'unsafe-eval'");
    expect(d["connect-src"]).toContain("ws:");
    expect(d["connect-src"]).toContain("ws://127.0.0.1:54321");
  });

  it("prévia libera só a barra da Vercel", () => {
    const d = diretivas(
      politicaDeConteudo({ supabaseUrl: URL_SB, previa: true }),
    );
    expect(d["frame-src"]).toEqual([
      "https://challenges.cloudflare.com",
      "https://vercel.live",
    ]);
    expect(d["script-src"]).toContain("https://vercel.live");
  });
});

describe("cabecalhosDeSeguranca", () => {
  it("os 7 cabeçalhos, com os valores fechados", () => {
    const c = Object.fromEntries(
      cabecalhosDeSeguranca({ supabaseUrl: URL_SB }).map((h) => [
        h.key,
        h.value,
      ]),
    );
    expect(Object.keys(c)).toHaveLength(7);
    expect(c["X-Frame-Options"]).toBe("DENY");
    expect(c["X-Content-Type-Options"]).toBe("nosniff");
    expect(c["Referrer-Policy"]).toBe("no-referrer");
    expect(c["Permissions-Policy"]).toMatch(
      /^microphone=\(self\), camera=\(\)/,
    );
    expect(c["Strict-Transport-Security"]).toMatch(
      /max-age=63072000; includeSubDomains/,
    );
  });
});
