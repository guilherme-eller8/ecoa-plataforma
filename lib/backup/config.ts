// Variáveis do backup no Cloudflare R2 (S1). Puro: o script de restauração também usa.
// Só em Production e no .env.local, nunca com NEXT_PUBLIC_. Sem elas, o backup fica desligado.
import { z } from "zod";

export type EnvBackup = {
  contaId: string;
  chaveId: string;
  segredo: string;
  bucket: string;
};

// O R2 dá ao token S3 um Access Key ID de 32 hex e um Secret de 64 hex. O "Token value" da
// mesma tela tem outro formato: colado por engano, o R2 só diz 400 (InvalidArgument).
const hex = (n: number) =>
  z
    .string()
    .trim()
    .regex(new RegExp(`^[a-f0-9]{${n}}$`));
const esquema = z.object({
  R2_ACCOUNT_ID: hex(32),
  R2_ACCESS_KEY_ID: hex(32),
  R2_SECRET_ACCESS_KEY: hex(64),
  R2_BUCKET: z
    .string()
    .trim()
    .regex(/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/),
});

export const NOMES_ENV_BACKUP = [
  "R2_ACCOUNT_ID",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "R2_BUCKET",
] as const;

/** Quais variáveis faltam e quais estão fora do formato (só os nomes, nunca o valor). */
export function diagnosticoEnvBackup(env: Record<string, string | undefined>) {
  const faltam = NOMES_ENV_BACKUP.filter((k) => !env[k]?.trim());
  const r = esquema.safeParse(env);
  const invalidas = r.success
    ? []
    : [...new Set(r.error.issues.map((i) => String(i.path[0])))].filter(
        (k) => !faltam.includes(k as (typeof NOMES_ENV_BACKUP)[number]),
      );
  return { faltam, invalidas };
}

/** As variáveis do R2 (sem espaços), ou null se faltar alguma ou alguma estiver fora do formato. */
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
