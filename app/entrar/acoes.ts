"use server";

import { pedirLinkProtegido } from "@/lib/entrar/link";
import { prepararPedidoDeLink } from "@/lib/pedir-link";
import type { Resultado } from "@/lib/resultado";

/**
 * Link de entrada por e-mail. A resposta de sucesso é a mesma para qualquer e-mail válido.
 * S5 (T69): desafio do Turnstile e limite por rede antes do envio.
 */
export async function pedirLink(
  _anterior: Resultado | null,
  dados: FormData,
): Promise<Resultado> {
  const { email, tokenNosso, tokenAuth, resultado } =
    prepararPedidoDeLink(dados);
  if (!email) return resultado;
  const recusa = await pedirLinkProtegido(
    email,
    { tokenNosso, tokenAuth },
    "entrar",
  );
  return recusa ? { ok: false, mensagem: recusa } : resultado;
}
