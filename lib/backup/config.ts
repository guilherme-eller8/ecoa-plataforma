// Variáveis do backup no Cloudflare R2 (S1). Puro: o script de restauração também usa.
// Só em Production e no .env.local, nunca com NEXT_PUBLIC_. Sem elas, o backup fica desligado.
import { z } from "zod";

export type EnvBackup = {
  contaId: string;
  chaveId: string;
  segredo: string;
  bucket: string;
};

const esquema = z.object({
  R2_ACCOUNT_ID: z.string().regex(/^[a-f0-9]{32}$/),
  R2_ACCESS_KEY_ID: z.string().min(16).max(128),
  R2_SECRET_ACCESS_KEY: z.string().min(32).max(256),
  R2_BUCKET: z.string().regex(/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/),
});

/** As variáveis do R2, ou null se faltar alguma ou alguma estiver fora do formato. */
export function lerEnvBackup(
  env: Record<string, string | undefined>,
): EnvBackup | null {
  const r = esquema.safeParse(env);
  if (!r.success) return null;
  return {
    contaId: r.data.R2_ACCOUNT_ID,
    chaveId: r.data.R2_ACCESS_KEY_ID,
    segredo: r.data.R2_SECRET_ACCESS_KEY,
    bucket: r.data.R2_BUCKET,
  };
}
