"use server";

// Admin → Exclusões (P87, T64): registrar o pedido de um titular, cancelar e executar.
// Executar só dispara a função do Inngest; o banco confere pedido e carência de novo.
import { refresh } from "next/cache";
import { z } from "zod";
import { fraseDoErro } from "@/lib/erros-banco";
import { registrarEvento } from "@/lib/eventos";
import { inngest } from "@/lib/inngest/cliente";
import { EVENTO_EXCLUIR_LIVRO } from "@/lib/inngest/excluir";
import type { Resposta } from "@/lib/livro/tipos";
import { usuarioAtual } from "@/lib/sessao";
import { clienteAdmin } from "@/lib/supabase/admin";

const NEGADO: Resposta = { ok: false, mensagem: "Só o admin pode fazer isso." };
const id = z.uuid();

async function admin() {
  const usuario = await usuarioAtual();
  return usuario?.ehAdmin ? usuario : null;
}

/** Pedido que chegou por e-mail ao encarregado (autor, família, titular). */
export async function registrarPedido(livro: string): Promise<Resposta> {
  const quem = await admin();
  if (!quem) return NEGADO;
  const l = id.safeParse(livro.trim());
  if (!l.success) return { ok: false, mensagem: "Confira o id do livro." };
  const { error } = await clienteAdmin().rpc("admin_pedir_exclusao", {
    p_livro: l.data,
    p_admin: quem.id,
  });
  if (error) return { ok: false, mensagem: fraseDoErro(error) };
  await registrarEvento({
    quem: quem.id,
    papel: "admin",
    acao: "exclusao_pedida",
    livro: l.data,
    detalhes: { origem: "admin" },
  });
  refresh();
  return { ok: true };
}

export async function cancelarPedido(livro: string): Promise<Resposta> {
  const quem = await admin();
  if (!quem) return NEGADO;
  const l = id.safeParse(livro);
  if (!l.success) return NEGADO;
  const { error } = await clienteAdmin().rpc("admin_cancelar_exclusao", {
    p_livro: l.data,
  });
  if (error) return { ok: false, mensagem: fraseDoErro(error) };
  await registrarEvento({
    quem: quem.id,
    papel: "admin",
    acao: "exclusao_cancelada",
    livro: l.data,
  });
  refresh();
  return { ok: true };
}

/** Confirmação: os 8 primeiros caracteres do id. O id do evento evita disparo duplo. */
export async function excluirAgora(
  livro: string,
  confirmacao: string,
): Promise<Resposta> {
  const quem = await admin();
  if (!quem) return NEGADO;
  const l = id.safeParse(livro);
  if (!l.success) return NEGADO;
  if (confirmacao.trim().toLowerCase() !== l.data.slice(0, 8))
    return { ok: false, mensagem: "Escreva os 8 primeiros caracteres do id." };
  const { data: pedidos } = await clienteAdmin().rpc("admin_pedidos_exclusao");
  const pedido = (pedidos ?? []).find((p) => p.livro === l.data);
  if (!pedido) return { ok: false, mensagem: "Este livro não tem pedido." };
  if (Date.parse(pedido.pode_em) > Date.now())
    return { ok: false, mensagem: "Ainda não passaram os 7 dias do pedido." };
  try {
    await inngest.send({
      id: `excluir-${l.data}`,
      name: EVENTO_EXCLUIR_LIVRO,
      data: { excluir: l.data },
    });
  } catch {
    return {
      ok: false,
      mensagem: "Não deu para começar agora. Tente de novo.",
    };
  }
  return { ok: true };
}
