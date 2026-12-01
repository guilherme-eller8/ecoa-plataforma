import "server-only";
// Variáveis do backup no R2 (S1). Só em Production e no .env.local, nunca com NEXT_PUBLIC_.
import { lerEnvBackup, type EnvBackup } from "@/lib/backup/config";
import { clienteR2, type Armazem } from "@/lib/backup/r2";

export type { EnvBackup };

export function envBackup(
  env: Record<string, string | undefined> = process.env,
): EnvBackup | null {
  return lerEnvBackup(env);
}

/** O armazém do R2, ou null se o backup não está configurado. */
export function armazemBackup(): Armazem | null {
  const env = envBackup();
  return env ? clienteR2(env) : null;
}
