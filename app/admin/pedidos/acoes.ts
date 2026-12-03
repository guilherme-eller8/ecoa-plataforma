"use server";

// Admin → Pedidos do titular (S6, T71). Só insert no banco: registrar é uma linha nova e
// responder é outra. Exclusão de livro e revogação ficam em /admin/exclusoes.
import { refresh } from "next/cache";
import { z } from "zod";
import { TIPOS_DO_FORMULARIO, chegadaDoDia } from "@/lib/admin/pedidos";
import { fraseDoErro } from "@/lib/erros-banco";
import type { Resposta } from "@/lib/livro/tipos";
import { exigirAdmin } from "@/lib/sessao";
import { clienteAdmin } from "@/lib/supabase/admin";

const registro = z.object({
  tipo: z.enum(TIPOS_DO_FORMULARIO as [string, ...string[]]),
  chegou: z.string(),
  livro: z.union([z.literal(""), z.uuid()]),
  verificacao: z.union([
    z.literal(""),
    z.enum(["dado_do_livro", "responsavel", "documento"]),
  ]),
});

export async function registrarPedidoTitular(dados: {
  tipo: string;
  chegou: string;
  livro: string;
  verificacao: string;
}): Promise<Resposta> {
  const quem = await exigirAdmin();
  const d = registro.safeParse({ ...dados, livro: dados.livro.trim() });
  if (!d.success)
    return { ok: false, mensagem: "Confira o tipo e o id do livro." };
  const em = chegadaDoDia(d.data.chegou);
  if (!em)
    return { ok: false, mensagem: "Confira o dia em que o pedido chegou." };
  const { error } = await clienteAdmin().rpc("admin_registrar_pedido_titular", {
    p_tipo: d.data.tipo as (typeof TIPOS_DO_FORMULARIO)[number],
    p_chegou_em: em,
    p_livro: d.data.livro || null,
    p_verificacao: d.data.verificacao || null,
    p_admin: quem.id,
  });
  if (error) return { ok: false, mensagem: fraseDoErro(error) };
  refresh();
  return { ok: true };
}

export async function responderPedidoTitular(
  pedido: string,
  desfecho: string,
): Promise<Resposta> {
  const quem = await exigirAdmin();
  const p = z.uuid().safeParse(pedido);
  const d = z.enum(["atendido", "recusado"]).safeParse(desfecho);
  if (!p.success || !d.success)
    return { ok: false, mensagem: "Atualize a tela e tente de novo." };
  const { error } = await clienteAdmin().rpc("admin_responder_pedido_titular", {
    p_pedido: p.data,
    p_desfecho: d.data,
    p_admin: quem.id,
  });
  if (error) return { ok: false, mensagem: fraseDoErro(error) };
  refresh();
  return { ok: true };
}
