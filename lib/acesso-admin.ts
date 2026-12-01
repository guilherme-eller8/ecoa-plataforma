// Segunda etapa do admin (S2, auditoria de 01/12/2026, D4). Puro e testado: o proxy, a sessão
// e as páginas decidem pela mesma função. Admin = papel admin (app_metadata, que só a chave
// secreta edita) E sessão aal2 (entrou com o código do app autenticador). Sem aal2, o admin
// conta como pessoa comum em todo lugar.

export type NivelAdmin = "admin" | "falta_segunda_etapa" | "nao_admin";

export type ClaimsDeAcesso = {
  app_metadata?: Record<string, unknown> | null;
  aal?: unknown;
} | null;

export function nivelAdmin(claims: ClaimsDeAcesso | undefined): NivelAdmin {
  if (claims?.app_metadata?.role !== "admin") return "nao_admin";
  return claims.aal === "aal2" ? "admin" : "falta_segunda_etapa";
}

export const CAMINHO_SEGUNDA_ETAPA = "/entrar/segunda-etapa";

/** Para onde voltar depois da segunda etapa: só páginas do admin, nunca outro site. */
export function voltaDoAdmin(volta: string | null | undefined): string {
  if (typeof volta === "string" && /^\/admin(\/[A-Za-z0-9_-]+)*$/.test(volta))
    return volta;
  return "/admin";
}

export function caminhoDaSegundaEtapa(volta: string): string {
  return `${CAMINHO_SEGUNDA_ETAPA}?volta=${encodeURIComponent(voltaDoAdmin(volta))}`;
}

/** Código do app autenticador: 6 dígitos (espaços e traço do copiar e colar saem). */
export function codigoLimpo(entrada: unknown): string | null {
  if (typeof entrada !== "string") return null;
  const so = entrada.replace(/[\s-]/g, "");
  return /^\d{6}$/.test(so) ? so : null;
}
