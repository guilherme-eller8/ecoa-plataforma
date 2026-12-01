"use server";

// Pedir e cancelar a exclusão do livro (P87). Só o responsável; o banco confere de novo.
// Quem executa é o admin, depois da carência (/admin/exclusoes).
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { avisarAdminsDaExclusao } from "@/lib/email/alerta";
import { fraseDoErro } from "@/lib/erros-banco";
import { registrarEvento } from "@/lib/eventos";
import { avisarMembros } from "@/lib/exclusao/servidor";
import { livroDaAcao, nomeDoAutor } from "@/lib/livro/acesso";
import type { Resposta } from "@/lib/livro/tipos";
import { clienteSessao } from "@/lib/supabase/servidor";

const SO_RESPONSAVEL: Resposta = {
  ok: false,
  mensagem: "Só quem cuida do livro pode fazer isso.",
};

const normalizar = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();

export async function pedirExclusao(
  livroId: string,
  confirmacao: string,
): Promise<Resposta> {
  const a = await livroDaAcao(livroId);
  if (!a || a.livro.papel !== "responsavel") return SO_RESPONSAVEL;
  const autor = nomeDoAutor(a.livro);
  if (
    typeof confirmacao !== "string" ||
    normalizar(confirmacao) !== normalizar(autor)
  )
    return { ok: false, mensagem: `Escreva ${autor} para confirmar.` };
  const db = await clienteSessao();
  const { data, error } = await db.rpc("pedir_exclusao", {
    p_livro: a.livro.id,
  });
  if (error || !data) return { ok: false, mensagem: fraseDoErro(error) };
  const { data: livro } = await db
    .from("books")
    .select("exclusao_pedida_em")
    .eq("id", a.livro.id)
    .maybeSingle();
  after(async () => {
    await registrarEvento({
      quem: a.usuario.id,
      papel: "responsavel",
      acao: "exclusao_pedida",
      livro: a.livro.id,
      detalhes: { origem: "app" },
    });
    await avisarMembros(
      a.livro.id,
      autor,
      "pedida",
      livro?.exclusao_pedida_em ?? new Date().toISOString(),
    );
    await avisarAdminsDaExclusao({
      livro: a.livro.id,
      tipo: "pedida",
      frase: "O responsável pediu a exclusão do livro pelo app.",
    });
  });
  revalidatePath(`/livro/${a.livro.id}`, "layout");
  return { ok: true };
}

export async function cancelarExclusao(livroId: string): Promise<Resposta> {
  const a = await livroDaAcao(livroId);
  if (!a || a.livro.papel !== "responsavel") return SO_RESPONSAVEL;
  const db = await clienteSessao();
  const { error } = await db.rpc("cancelar_exclusao", { p_livro: a.livro.id });
  if (error) return { ok: false, mensagem: fraseDoErro(error) };
  after(async () => {
    await registrarEvento({
      quem: a.usuario.id,
      papel: "responsavel",
      acao: "exclusao_cancelada",
      livro: a.livro.id,
    });
    await avisarMembros(a.livro.id, nomeDoAutor(a.livro), "cancelada");
  });
  revalidatePath(`/livro/${a.livro.id}`, "layout");
  return { ok: true };
}
