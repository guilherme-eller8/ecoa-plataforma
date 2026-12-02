import "server-only";
import { notFound, redirect } from "next/navigation";
import { CAMINHO_SEGUNDA_ETAPA, nivelAdmin } from "@/lib/acesso-admin";
import type {
  Json,
  PapelMembro,
  Parentesco,
  PlanoEstado,
} from "@/lib/supabase/tipos";
import { clienteSessao } from "@/lib/supabase/servidor";

export type Usuario = {
  id: string;
  email: string | null;
  /** Papel admin E sessão aal2 (S2). Sem a segunda etapa, conta como pessoa comum. */
  ehAdmin: boolean;
  /** Papel admin com sessão aal1: falta o código do app autenticador. */
  faltaSegundaEtapa: boolean;
};

/** Quem está logado, a partir do token verificado. */
export async function usuarioAtual(): Promise<Usuario | null> {
  const supabase = await clienteSessao();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;
  // app_metadata só a chave secreta edita; user_metadata não conta. Admin só com aal2 (S2).
  const nivel = nivelAdmin(claims);
  return {
    id: claims.sub,
    email: claims.email ?? null,
    ehAdmin: nivel === "admin",
    faltaSegundaEtapa: nivel === "falta_segunda_etapa",
  };
}

/**
 * Para páginas e ações do admin: quem não é admin vê 404; o admin sem a segunda etapa vai
 * para ela. Toda ação do admin passa por aqui, então nenhuma responde sem aal2.
 */
export async function exigirAdmin(): Promise<Usuario> {
  const usuario = await usuarioAtual();
  if (usuario?.faltaSegundaEtapa) redirect(CAMINHO_SEGUNDA_ETAPA);
  if (!usuario?.ehAdmin) notFound();
  return usuario;
}

export type LivroDoMembro = {
  id: string;
  autor_nome: string | null;
  autor_apelido: string | null;
  autor_celular: string | null;
  autor_parentesco: Parentesco | null;
  autor_foto_id: string | null;
  configuracao: Json;
  plano_estado: PlanoEstado;
  plano_vence_em: string | null;
  ia_consentimento_em: string | null;
  autor_consentimento_versao: number | null; // S4 (P88)
  autor_consentimento_revogado_em: string | null;
  papel: PapelMembro;
};

/** Livros de que a pessoa é membro, do mais recente ao mais antigo. Filtro explícito, não só a RLS. */
export async function livrosDoMembro(
  usuarioId: string,
): Promise<LivroDoMembro[]> {
  const supabase = await clienteSessao();
  const { data } = await supabase
    .from("book_members")
    .select(
      "papel, books!inner(id, autor_nome, autor_apelido, autor_celular, autor_parentesco, autor_foto_id, configuracao, plano_estado, plano_vence_em, ia_consentimento_em, autor_consentimento_versao, autor_consentimento_revogado_em, criado_em)",
    )
    .eq("user_id", usuarioId);
  return (
    (data ?? [])
      .map((m) => ({ ...m.books, papel: m.papel }))
      .sort((a, b) => b.criado_em.localeCompare(a.criado_em))
      // eslint-disable-next-line @typescript-eslint/no-unused-vars -- só ordena por criado_em
      .map(({ criado_em, ...livro }) => livro)
  );
}
