// Campos escondidos dos widgets do Turnstile (S5, T69). Puro: serve ao widget e às ações.
/** O token que nós conferimos. */
export const CAMPO_TOKEN = "cf-turnstile-response";
/** O token que vai ao CAPTCHA do Supabase Auth (cada token vale uma vez). */
export const CAMPO_TOKEN_AUTH = "cf-turnstile-auth";

export function tokenDoFormulario(dados: FormData, campo: string): string {
  const v = dados.get(campo);
  return typeof v === "string" ? v.trim().slice(0, 4096) : "";
}

/** Rota-padrão do erro_servidor do limite por rede (painel e alerta diário). */
export const ROTA_LIMITE_REDE = "limite-rede";
