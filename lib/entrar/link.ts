import "server-only";
import { createClient } from "@supabase/supabase-js";
import { headers } from "next/headers";
import { after } from "next/server";
import { envPublico } from "@/lib/env-publico";
import { passarPeloDesafio } from "@/lib/seguranca/desafio";
import {
  FRASE_LIMITE_REDE,
  FRASE_LINK_FECHADO,
  FRASE_ROBO,
  FRASE_SEM_TOKEN,
} from "@/lib/seguranca/frases";
import { contarNaPorta, registrarRobo } from "@/lib/seguranca/limite-rede";

type Origem = "entrar" | "convite";

/**
 * Link por e-mail com as portas do S5 (T69), nesta ordem: o nosso desafio do Turnstile, o
 * limite por rede e o envio com o outro token, que vai ao CAPTCHA do Supabase Auth (fecha a
 * chamada direta a /auth/v1/otp). null: enviado (ou não precisava); senão, a frase.
 */
export async function pedirLinkProtegido(
  email: string,
  tokens: { tokenNosso: string; tokenAuth: string },
  origem: Origem,
): Promise<string | null> {
  const desafio = await passarPeloDesafio(tokens.tokenNosso, origem);
  if (desafio === "fechado") return FRASE_LINK_FECHADO;
  if (desafio === "sem_token") return FRASE_SEM_TOKEN;
  if (desafio === "recusado") return FRASE_ROBO;
  if (!(await contarNaPorta("entrar")).passa) return FRASE_LIMITE_REDE;
  await enviarLinkDeEntrada(email, tokens.tokenAuth, origem);
  return null;
}

/**
 * Pede ao Supabase o e-mail com o link de entrada. O envio roda depois da resposta (after),
 * para o tempo de resposta não revelar quem tem livro. O Supabase só envia para contas que
 * existem (shouldCreateUser: false) e aplica o próprio limite de envios. Se o CAPTCHA do
 * Supabase recusar, a pessoa não sabe (a resposta já saiu): é o preço de não revelar quem tem
 * conta, e o evento aparece em /admin/erros.
 */
async function enviarLinkDeEntrada(
  email: string,
  captchaToken: string,
  origem: Origem,
): Promise<void> {
  const origemUrl = (await headers()).get("origin");
  after(async () => {
    const env = envPublico();
    const supabase = createClient(
      env.NEXT_PUBLIC_SUPABASE_URL,
      env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          flowType: "implicit",
        },
      },
    );
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        shouldCreateUser: false,
        emailRedirectTo: origemUrl ? `${origemUrl}/auth/confirmar` : undefined,
        captchaToken: captchaToken || undefined,
      },
    });
    if (!error || error.code === "otp_disabled") return;
    if (error.code === "captcha_failed") {
      await registrarRobo(origem, "supabase").catch(() => undefined);
      return;
    }
    if (error.status !== 422)
      console.error("[entrar] falha ao pedir link", {
        codigo: error.code,
        status: error.status,
      });
  });
}
