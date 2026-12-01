import "server-only";
// Exclusão por pedido (P87): o que a tela mostra e os avisos aos membros. Só servidor.
import type { ExclusaoDaTela } from "@/components/livro/seus-dados";
import { CARENCIA_EXCLUSAO_DIAS } from "@/lib/config";
import {
  emailExclusaoCancelada,
  emailExclusaoPedida,
} from "@/lib/email/modelos";
import { enviarEmail } from "@/lib/email/enviar";
import { urlDoApp } from "@/lib/env-servidor";
import { clienteAdmin } from "@/lib/supabase/admin";
import { clienteSessao } from "@/lib/supabase/servidor";

/** "11 de dezembro", no fuso de Brasília. */
export function dataPorExtenso(d: Date): string {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "numeric",
    month: "long",
    timeZone: "America/Sao_Paulo",
  }).format(d);
}

export function apagarAPartirDe(pedidaEm: string): Date {
  return new Date(Date.parse(pedidaEm) + CARENCIA_EXCLUSAO_DIAS * 86_400_000);
}

/** Pedido em aberto deste livro, lido pela sessão (membro). */
export async function exclusaoDaTela(livroId: string): Promise<ExclusaoDaTela> {
  const db = await clienteSessao();
  const { data } = await db
    .from("books")
    .select("exclusao_pedida_em, exclusao_origem")
    .eq("id", livroId)
    .maybeSingle();
  if (!data?.exclusao_pedida_em) return null;
  return {
    apagarEm: dataPorExtenso(apagarAPartirDe(data.exclusao_pedida_em)),
    doTitular: data.exclusao_origem === "admin",
  };
}

/** E-mail a todos os membros do livro (pedido ou desistência). Nunca lança. */
export async function avisarMembros(
  livroId: string,
  autor: string,
  tipo: "pedida" | "cancelada",
  pedidaEm?: string,
): Promise<void> {
  try {
    const admin = clienteAdmin();
    const { data: membros } = await admin
      .from("book_members")
      .select("user_id")
      .eq("book_id", livroId);
    const urlLivro = `${urlDoApp()}/livro/${livroId}`;
    const email =
      tipo === "pedida" && pedidaEm
        ? emailExclusaoPedida({
            autor,
            apagarEm: dataPorExtenso(apagarAPartirDe(pedidaEm)),
            urlLivro,
          })
        : emailExclusaoCancelada({ autor, urlLivro });
    const dia = new Date().toISOString().slice(0, 10);
    for (const m of membros ?? []) {
      const { data } = await admin.auth.admin.getUserById(m.user_id);
      if (!data.user?.email) continue;
      await enviarEmail(data.user.email, email, {
        idempotencyKey: `exclusao-${tipo}:${livroId}:${dia}:${m.user_id}`,
      });
    }
  } catch (e) {
    console.error("[exclusao] aviso aos membros", { erro: (e as Error).name });
  }
}
