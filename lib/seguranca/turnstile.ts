// Conferência do token do Turnstile (S5, T69). Puro: fetch injetado, sem env. O IP nunca vai
// à Cloudflare (o campo remoteip é opcional e fica de fora).

export const URL_SITEVERIFY =
  "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export type AcaoTurnstile = "comprar" | "entrar" | "convite";
export type ResultadoTurnstile =
  "ok" | "recusado" | "indisponivel" | "mal_configurado";

type Entrada = {
  token: string | null;
  acao: AcaoTurnstile;
  segredo: string;
  /** Hosts aceitos no modo real; no de teste, o hostname não é conferido. */
  hosts: readonly string[];
  modo: "real" | "teste";
  fetch?: typeof fetch;
  idempotencia?: string;
};

const ERROS_NOSSOS = new Set([
  "missing-input-secret",
  "invalid-input-secret",
  "bad-request",
]);

export async function conferirTurnstile(
  e: Entrada,
): Promise<ResultadoTurnstile> {
  const token = e.token?.trim() ?? "";
  // Sem token: quem tocou antes do widget responder, ou um robô. Nada vai à Cloudflare.
  if (!token || token.length > 2048) return "recusado";
  const corpo = new URLSearchParams({
    secret: e.segredo,
    response: token,
    idempotency_key: e.idempotencia ?? crypto.randomUUID(),
  });
  let dados: unknown;
  try {
    const r = await (e.fetch ?? fetch)(URL_SITEVERIFY, {
      method: "POST",
      body: corpo,
      signal: AbortSignal.timeout(5000),
    });
    if (!r.ok) return r.status >= 500 ? "indisponivel" : "mal_configurado";
    dados = await r.json();
  } catch {
    return "indisponivel";
  }
  if (typeof dados !== "object" || dados === null) return "indisponivel";
  const d = dados as {
    success?: unknown;
    action?: unknown;
    hostname?: unknown;
    "error-codes"?: unknown;
  };
  if (d.success !== true) {
    const codigos = Array.isArray(d["error-codes"]) ? d["error-codes"] : [];
    if (codigos.some((c) => ERROS_NOSSOS.has(String(c))))
      return "mal_configurado";
    if (codigos.includes("internal-error")) return "indisponivel";
    return "recusado";
  }
  if (e.modo === "teste") return "ok";
  if (d.action !== e.acao) return "recusado";
  if (typeof d.hostname !== "string" || !e.hosts.includes(d.hostname))
    return "recusado";
  return "ok";
}
