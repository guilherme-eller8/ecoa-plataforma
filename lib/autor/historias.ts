import "server-only";
import { connection } from "next/server";
import { tokenValido } from "@/lib/links-formato";
import { clienteAnonimo } from "@/lib/supabase/anonimo";
import {
  esquemaHistoriaDoAutor,
  esquemaHistoriasDoAutor,
  type HistoriaDoAutor,
  type HistoriaNaLista,
} from "./tipos";

// Minhas histórias no link do autor (P91). Tudo pelas portas autor_historias e autor_historia
// (cliente anônimo; o banco confere o token, o sim atual do autor e o livro).

/** null = link inválido ou sem o sim atual do autor (a página mostra o pedido). */
export async function historiasDoAutor(
  token: string,
): Promise<HistoriaNaLista[] | null> {
  await connection();
  if (!tokenValido.safeParse(token).success) return null;
  const { data, error } = await clienteAnonimo().rpc("autor_historias", {
    p_token: token,
  });
  if (error || !data) return null;
  const p = esquemaHistoriasDoAutor.safeParse(data);
  return p.success ? p.data : null;
}

/** null = link inválido; "inexistente" = outra história, de outro livro ou arquivada. */
export async function historiaDoAutor(
  token: string,
  id: string,
): Promise<HistoriaDoAutor | "inexistente" | null> {
  await connection();
  if (!tokenValido.safeParse(token).success) return null;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return "inexistente";
  const { data, error } = await clienteAnonimo().rpc("autor_historia", {
    p_token: token,
    p_story: id,
  });
  if (error || !data) return null;
  const p = esquemaHistoriaDoAutor.safeParse(data);
  if (!p.success) return null;
  if (!p.data.existe) return "inexistente";
  const ano = p.data.ano ? Number.parseInt(p.data.ano, 10) : NaN;
  return {
    id: p.data.id,
    titulo: p.data.titulo,
    ano: Number.isFinite(ano) ? ano : null,
    estado: p.data.estado,
    rev: p.data.rev,
    paragrafos: p.data.paragrafos,
    ocupada: p.data.ocupada,
    complemento: p.data.complemento,
    aberto: p.data.aberto,
  };
}
