"use server";

import { redirect } from "next/navigation";
import { TERMOS_VERSAO } from "@/lib/config";
import { fraseDoErro } from "@/lib/erros-banco";
import type { Resposta } from "@/lib/livro/tipos";
import { voltaSegura } from "@/lib/termos";
import { clienteSessao } from "@/lib/supabase/servidor";

/** Aceita a versão atual dos termos (P85) e volta para onde a pessoa ia. */
export async function aceitarTermos(volta: string): Promise<Resposta> {
  const db = await clienteSessao();
  const { error } = await db.rpc("aceitar_termos", {
    p_versao: TERMOS_VERSAO,
    p_origem: "entrada",
  });
  if (error) return { ok: false, mensagem: fraseDoErro(error) };
  redirect(voltaSegura(volta));
}
