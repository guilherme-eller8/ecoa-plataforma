import "server-only";
// Turnstile (S5, T69): a chave do site vai ao navegador por prop; a secreta só no servidor (e no
// painel do Supabase Auth). A ausência de configuração nunca vira porta aberta.
import { DOMINIO_APP } from "@/lib/config";

// Chaves públicas de teste da Cloudflare: a do site sempre passa e a secreta sempre aceita.
export const TURNSTILE_TESTE = {
  site: "1x00000000000000000000AA",
  segredo: "1x0000000000000000000000000000000AA",
} as const;

export type EnvTurnstile =
  | { modo: "real" | "teste"; site: string; segredo: string; hosts: string[] }
  | { modo: "fechado" };

type Env = Record<string, string | undefined>;

/** Hosts em que o widget pode ter sido resolvido: o app e, no Preview, o endereço do deploy. */
export function hostsDoApp(env: Env): string[] {
  const hosts = new Set<string>();
  if (env.APP_URL) {
    try {
      hosts.add(new URL(env.APP_URL).hostname);
    } catch {
      // APP_URL fora do formato: fica só o resto
    }
  }
  if (env.VERCEL_ENV === "production") hosts.add(DOMINIO_APP);
  for (const h of [env.VERCEL_BRANCH_URL, env.VERCEL_URL])
    if (h) hosts.add(h.replace(/^https?:\/\//, "").replace(/\/.*$/, ""));
  return [...hosts];
}

export function envTurnstile(env: Env = process.env): EnvTurnstile {
  const site = env.TURNSTILE_SITE_KEY?.trim();
  const segredo = env.TURNSTILE_SECRET_KEY?.trim();
  if (site && segredo)
    return { modo: "real", site, segredo, hosts: hostsDoApp(env) };
  if (env.TURNSTILE_MODO === "teste" && env.VERCEL_ENV !== "production")
    return {
      modo: "teste",
      site: TURNSTILE_TESTE.site,
      segredo: TURNSTILE_TESTE.segredo,
      hosts: [],
    };
  return { modo: "fechado" };
}

/** A chave do site para o widget, ou undefined (sem widget: a ação responde fechado). */
export function chaveDoSite(env: Env = process.env): string | undefined {
  const t = envTurnstile(env);
  return t.modo === "fechado" ? undefined : t.site;
}
