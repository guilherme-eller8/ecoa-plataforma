import { z } from "zod";
import type { Resultado } from "@/lib/resultado";
import {
  CAMPO_TOKEN,
  CAMPO_TOKEN_AUTH,
  tokenDoFormulario,
} from "@/lib/seguranca/campos";

export const MENSAGEM_LINK =
  "Se este e-mail tiver um livro, o link chega em instantes.";

/** Valida o pedido de link. A resposta é a mesma para qualquer e-mail válido, tenha ele livro ou não. */
export function prepararPedidoDeLink(dados: FormData): {
  email: string | null;
  /** O token que nós conferimos e o que vai ao CAPTCHA do Supabase (S5, T69). */
  tokenNosso: string;
  tokenAuth: string;
  resultado: Resultado;
} {
  const tokens = {
    tokenNosso: tokenDoFormulario(dados, CAMPO_TOKEN),
    tokenAuth: tokenDoFormulario(dados, CAMPO_TOKEN_AUTH),
  };
  const email = z.email().safeParse(
    String(dados.get("email") ?? "")
      .trim()
      .toLowerCase(),
  );
  if (!email.success)
    return {
      email: null,
      ...tokens,
      resultado: { ok: false, mensagem: "Confira o e-mail digitado." },
    };
  return {
    email: email.data,
    ...tokens,
    resultado: { ok: true, mensagem: MENSAGEM_LINK },
  };
}
