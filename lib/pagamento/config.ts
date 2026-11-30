// Leitura das variáveis do Asaas (T60), pura e testada. O servidor usa `envPagamento`
// (lib/env-pagamento.ts, server-only); este arquivo não fala com rede.
import { z } from "zod";

const PREFIXO = { sandbox: "$aact_hmlg_", producao: "$aact_prod_" } as const;

const esquema = z
  .object({
    ASAAS_MODO: z.enum(["sandbox", "producao"]),
    ASAAS_API_KEY: z.string().min(20),
    ASAAS_WEBHOOK_TOKEN: z.string().min(32),
    ASAAS_WEBHOOK_TOKEN_ANTERIOR: z.string().min(32).optional(),
    ASAAS_EMAILS_TESTE: z.string().optional(),
  })
  .refine((e) => e.ASAAS_API_KEY.startsWith(PREFIXO[e.ASAAS_MODO]), {
    message: "chave de outro modo",
    path: ["ASAAS_API_KEY"],
  });

export type EnvPagamento = {
  modo: "sandbox" | "producao";
  chave: string;
  tokens: string[];
  emailsTeste: string[];
};

const vazio = (v: string | undefined) => (v && v.trim() ? v.trim() : undefined);

/** As variáveis do Asaas, ou null se faltar alguma ou a chave for de outro modo. */
export function lerEnvPagamento(
  env: Record<string, string | undefined>,
): EnvPagamento | null {
  const r = esquema.safeParse({
    ASAAS_MODO: vazio(env.ASAAS_MODO),
    ASAAS_API_KEY: vazio(env.ASAAS_API_KEY),
    ASAAS_WEBHOOK_TOKEN: vazio(env.ASAAS_WEBHOOK_TOKEN),
    ASAAS_WEBHOOK_TOKEN_ANTERIOR: vazio(env.ASAAS_WEBHOOK_TOKEN_ANTERIOR),
    ASAAS_EMAILS_TESTE: vazio(env.ASAAS_EMAILS_TESTE),
  });
  if (!r.success) return null;
  const d = r.data;
  return {
    modo: d.ASAAS_MODO,
    chave: d.ASAAS_API_KEY,
    tokens: [d.ASAAS_WEBHOOK_TOKEN, d.ASAAS_WEBHOOK_TOKEN_ANTERIOR].filter(
      (t): t is string => !!t,
    ),
    emailsTeste: (d.ASAAS_EMAILS_TESTE ?? "")
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
  };
}

/** No sandbox, só os e-mails de teste compram (T60). Em produção, todos. */
export function emailPodeComprar(env: EnvPagamento, email: string): boolean {
  return env.modo === "producao" || env.emailsTeste.includes(email);
}
