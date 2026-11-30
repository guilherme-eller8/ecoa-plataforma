import "server-only";
// Variáveis do Asaas (T60). Só em Production e no .env.local, nunca com NEXT_PUBLIC_.
// Sem elas, /comprar mostra "A compra abre em breve." e o aviso responde 200 com erro_servidor.
import { lerEnvPagamento, type EnvPagamento } from "@/lib/pagamento/config";

export type { EnvPagamento };

/** As variáveis do Asaas, ou null se faltar alguma (a compra fica fechada). */
export function envPagamento(
  env: Record<string, string | undefined> = process.env,
): EnvPagamento | null {
  return lerEnvPagamento(env);
}
