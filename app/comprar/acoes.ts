"use server";

import { redirect } from "next/navigation";
import { MINUTOS_COMPRA_ABERTA, TERMOS_VERSAO } from "@/lib/config";
import { envPagamento } from "@/lib/env-pagamento";
import { emailPodeComprar } from "@/lib/pagamento/config";
import {
  compraDoCookie,
  gravarCookieDono,
  sortearSegredo,
} from "@/lib/pagamento/dono";
import { emailDaCompra } from "@/lib/pagamento/estado";
import { donoConfere } from "@/lib/pagamento/segredos";
import type { Resultado } from "@/lib/resultado";
import {
  CAMPO_TOKEN,
  passarPeloDesafio,
  tokenDoFormulario,
} from "@/lib/seguranca/desafio";
import {
  FRASE_LIMITE_REDE,
  FRASE_ROBO,
  FRASE_SEM_TOKEN,
} from "@/lib/seguranca/frases";
import { contarNaPorta } from "@/lib/seguranca/limite-rede";
import { clienteAdmin } from "@/lib/supabase/admin";

const FECHADA: Resultado = { ok: false, mensagem: "A compra abre em breve." };

/**
 * Cria a compra (ou volta para a deste aparelho) e leva a /comprar/{compra} (P83). O e-mail
 * digitado vira o responsável do livro. Nada fala com o Asaas aqui: nome e CPF vêm no passo
 * seguinte. Log sem o e-mail. S5 (T69): o desafio do Turnstile e o limite por rede vêm antes de
 * criar; a compra do cookie só é reaproveitada se ainda pode cobrar.
 */
export async function iniciarCompra(
  _anterior: Resultado | null,
  dados: FormData,
): Promise<Resultado> {
  const env = envPagamento();
  if (!env) return FECHADA;
  const email = emailDaCompra(String(dados.get("email") ?? ""));
  if (!email) return { ok: false, mensagem: "Confira o e-mail." };
  if (!emailPodeComprar(env, email)) return FECHADA;

  const desafio = await passarPeloDesafio(
    tokenDoFormulario(dados, CAMPO_TOKEN),
    "comprar",
  );
  if (desafio === "fechado") return FECHADA;
  if (desafio === "sem_token") return { ok: false, mensagem: FRASE_SEM_TOKEN };
  if (desafio === "recusado") return { ok: false, mensagem: FRASE_ROBO };

  const db = clienteAdmin();
  // O mesmo aparelho, o mesmo e-mail, compra sem cobrança há menos de 30 min: volta para ela.
  const doCookie = await compraDoCookie();
  if (doCookie) {
    const { data } = await db
      .from("payments")
      .select(
        "id, email, estado, dono_hash, criado_em, ambiente, termos_versao",
      )
      .eq("id", doCookie.compra)
      .maybeSingle();
    if (
      data &&
      data.email === email &&
      data.estado === "criado" &&
      data.ambiente === env.modo &&
      data.termos_versao === TERMOS_VERSAO &&
      Date.now() - Date.parse(data.criado_em) <
        MINUTOS_COMPRA_ABERTA * 60_000 &&
      donoConfere(doCookie.segredo, data.dono_hash)
    ) {
      // Sem vaga de cobrança, "comece outra" voltaria para a mesma compra esgotada.
      const { data: restantes } = await db.rpc("compra_cobrancas_restantes", {
        p_compra: data.id,
      });
      if ((restantes ?? 0) > 0) redirect(`/comprar/${data.id}`);
    }
  }

  if (!(await contarNaPorta("compra")).passa)
    return { ok: false, mensagem: FRASE_LIMITE_REDE };

  const { segredo, hash } = sortearSegredo();
  const { data: compra, error } = await db.rpc("compra_criar", {
    p_email: email,
    p_dono_hash: hash,
    p_ambiente: env.modo,
    // A frase de aceite fica junto do Continuar (P85): a versão vai com a compra.
    p_termos_versao: TERMOS_VERSAO,
  });
  if (error || !compra) {
    console.error("[comprar] compra_criar", { codigo: error?.code ?? null });
    return { ok: false, mensagem: "Não deu certo agora. Tente de novo." };
  }
  await gravarCookieDono(compra, segredo);
  redirect(`/comprar/${compra}`);
}
