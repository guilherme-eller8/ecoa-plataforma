import "server-only";
import { TERMOS_VERSAO } from "@/lib/config";
import { clienteSessao } from "@/lib/supabase/servidor";

/** Quem está logado já aceitou a versão atual dos termos? (P85; RLS: cada um lê os próprios) */
export async function aceitouTermos(): Promise<boolean> {
  const db = await clienteSessao();
  const { data, error } = await db
    .from("aceites")
    .select("versao")
    .eq("versao", TERMOS_VERSAO)
    .maybeSingle();
  // Erro de leitura não trava a pessoa fora do livro: deixa passar e registra.
  if (error) {
    console.error("[termos] leitura do aceite", { codigo: error.code });
    return true;
  }
  return Boolean(data);
}
