import "server-only";
// Aviso por e-mail a quem é admin quando uma história falha. Sem variável nova: os admins são
// os usuários com `app_metadata.role = admin` (a mesma regra do proxy.ts). Nunca lança.
import { urlDoApp } from "@/lib/env-servidor";
import { clienteAdmin } from "@/lib/supabase/admin";
import { enviarEmail } from "./enviar";
import { fraseDoAlerta } from "@/lib/pagamento/estado";
import { emailAlertaCompra, emailAlertaExclusao, emailFalha } from "./modelos";

/** Chave do Resend: no máximo 1 aviso por livro, admin e hora (uma divisão de 30 não vira 30). */
export function chaveDoAviso(livro: string, admin: string, agora: Date) {
  return `falha:${livro}:${agora.toISOString().slice(0, 13)}:${admin}`;
}

/** Usuários com `app_metadata.role = admin` e e-mail. Vazio se o Auth falhar (nunca lança). */
export async function adminsParaAvisar(): Promise<
  { id: string; email: string }[]
> {
  const { data, error } = await clienteAdmin().auth.admin.listUsers({
    page: 1,
    perPage: 200,
  });
  if (error) {
    console.error("[alerta] admins", { codigo: error.code });
    return [];
  }
  return data.users.flatMap((u) =>
    u.app_metadata?.role === "admin" && u.email
      ? [{ id: u.id, email: u.email }]
      : [],
  );
}

export async function avisarAdminsDaFalha(
  f: { livro: string; etapa: string; codigo: string },
  agora = new Date(),
): Promise<number> {
  const admins = await adminsParaAvisar();
  const email = emailFalha({ ...f, urlAdmin: `${urlDoApp()}/admin` });
  let enviados = 0;
  for (const u of admins) {
    const r = await enviarEmail(u.email, email, {
      idempotencyKey: chaveDoAviso(f.livro, u.id, agora),
    });
    if (r.ok) enviados++;
  }
  return enviados;
}

/**
 * Alerta da compra (T60): 1 e-mail por admin, com a chave `{chave}:{admin}` (o Resend descarta a
 * repetição em 24 h). ok só se há admin e todos os envios deram certo; senão, a conferência de
 * 10 min tenta de novo.
 */
export async function avisarAdminsDaCompra(a: {
  referencia: string;
  alerta: string;
  chave: string;
}): Promise<{ ok: boolean }> {
  const admins = await adminsParaAvisar();
  if (admins.length === 0) return { ok: false };
  const email = emailAlertaCompra({
    referencia: a.referencia,
    alerta: a.alerta,
    frase: fraseDoAlerta(a.alerta),
    urlAdmin: `${urlDoApp()}/admin`,
  });
  let ok = true;
  for (const u of admins) {
    const r = await enviarEmail(u.email, email, {
      idempotencyKey: `${a.chave}:${u.id}`,
    });
    if (!r.ok) ok = false;
  }
  return { ok };
}

/**
 * Exclusão de livro (P87, T64): pedido novo, falha na execução. 1 e-mail por admin, livro, tipo e
 * dia (chave do Resend). Nunca lança.
 */
export async function avisarAdminsDaExclusao(
  a: { livro: string; tipo: "pedida" | "falhou"; frase: string },
  agora = new Date(),
): Promise<number> {
  const admins = await adminsParaAvisar();
  const email = emailAlertaExclusao({
    livro: a.livro,
    frase: a.frase,
    urlAdmin: `${urlDoApp()}/admin/exclusoes`,
  });
  let enviados = 0;
  for (const u of admins) {
    const r = await enviarEmail(u.email, email, {
      idempotencyKey: `exclusao:${a.tipo}:${a.livro}:${agora.toISOString().slice(0, 10)}:${u.id}`,
    });
    if (r.ok) enviados++;
  }
  return enviados;
}
