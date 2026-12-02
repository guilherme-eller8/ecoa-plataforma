import "server-only";
// O desafio do Turnstile nas ações (S5, T69): /comprar, /entrar e o convite. Junta a
// configuração, a conferência, o evento e o alerta, para as ações ficarem iguais.
import { after } from "next/server";
import { avisarAdminsDaCompra } from "@/lib/email/alerta";
import { envTurnstile } from "@/lib/env-turnstile";
import { registrarRobo, type OrigemRobo } from "./limite-rede";
import { conferirTurnstile, type AcaoTurnstile } from "./turnstile";

export { CAMPO_TOKEN, CAMPO_TOKEN_AUTH, tokenDoFormulario } from "./campos";

export type Desafio = "ok" | "sem_token" | "recusado" | "fechado";

/**
 * ok: passou (ou a Cloudflare está fora, com evento: pergunta 2 do design). sem_token: o widget
 * ainda não respondeu. recusado: conta na porta 'robo'. fechado: sem chave ou chave errada,
 * com 1 alerta por dia ao admin em produção.
 */
export async function passarPeloDesafio(
  token: string,
  acao: AcaoTurnstile & OrigemRobo,
): Promise<Desafio> {
  const env = envTurnstile();
  if (env.modo === "fechado") {
    alertarFechado();
    return "fechado";
  }
  if (!token) return "sem_token";
  const r = await conferirTurnstile({
    token,
    acao,
    segredo: env.segredo,
    hosts: env.hosts,
    modo: env.modo,
  });
  if (r === "ok") return "ok";
  if (r === "mal_configurado") {
    alertarFechado();
    return "fechado";
  }
  if (r === "indisponivel") {
    after(() => registrarRobo(acao, "indisponivel"));
    return "ok";
  }
  await registrarRobo(acao, "recusado");
  return "recusado";
}

function alertarFechado() {
  if (process.env.VERCEL_ENV !== "production") return;
  console.error("[turnstile] sem chave ou com a chave errada");
  const dia = new Date().toISOString().slice(0, 10);
  after(async () => {
    await avisarAdminsDaCompra({
      referencia: dia,
      alerta: "turnstile_fechado",
      chave: `turnstile_fechado:${dia}`,
    }).catch(() => undefined);
  });
}
