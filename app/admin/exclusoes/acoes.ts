"use server";

// Admin → Exclusões (P87, T64): registrar o pedido de um titular, cancelar e executar.
// Executar só dispara a função do Inngest; o banco confere pedido e carência de novo.
import { refresh } from "next/cache";
import { z } from "zod";
import { chegadaDoDia } from "@/lib/admin/pedidos";
import { fraseDoErro } from "@/lib/erros-banco";
import { registrarEvento } from "@/lib/eventos";
import { inngest } from "@/lib/inngest/cliente";
import { EVENTO_EXCLUIR_LIVRO } from "@/lib/inngest/excluir";
import type { Resposta } from "@/lib/livro/tipos";
import { usuarioAtual } from "@/lib/sessao";
import { clienteAdmin } from "@/lib/supabase/admin";

const NEGADO: Resposta = { ok: false, mensagem: "Só o admin pode fazer isso." };
const id = z.uuid();
const verificacao = z.enum(["dado_do_livro", "responsavel", "documento"]);

/** S6 (T71): o pedido por e-mail guarda o dia em que chegou e como a pessoa foi confirmada. */
function lerPedido(chegou: string, comoConfirmou: string) {
  const em = chegadaDoDia(chegou);
  if (!em)
    return {
      ok: false as const,
      mensagem: "Confira o dia em que o pedido chegou.",
    };
  const v = verificacao.safeParse(comoConfirmou);
  if (!v.success)
    return {
      ok: false as const,
      mensagem: "Diga como você confirmou quem pediu.",
    };
  return { ok: true as const, em, verificacao: v.data };
}

async function admin() {
  const usuario = await usuarioAtual();
  return usuario?.ehAdmin ? usuario : null;
}

/** Pedido que chegou por e-mail ao encarregado (autor, família, titular). */
export async function registrarPedido(
  livro: string,
  chegou: string,
  comoConfirmou: string,
): Promise<Resposta> {
  const quem = await admin();
  if (!quem) return NEGADO;
  const l = id.safeParse(livro.trim());
  if (!l.success) return { ok: false, mensagem: "Confira o id do livro." };
  const p = lerPedido(chegou, comoConfirmou);
  if (!p.ok) return p;
  const { error } = await clienteAdmin().rpc("admin_pedir_exclusao", {
    p_livro: l.data,
    p_admin: quem.id,
    p_chegou_em: p.em,
    p_verificacao: p.verificacao,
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

/**
 * O autor pediu para parar (B4, P88, T68): revoga o sim (o histórico guarda a prova e bloqueia
 * o sim pela conversa), desliga o link do autor e registra o pedido de exclusão (P87).
 * Roteiro: docs/lgpd/roteiros.md §5.
 */
export async function autorPediuParaParar(
  livro: string,
  chegou: string,
  comoConfirmou: string,
): Promise<Resposta> {
  const quem = await admin();
  if (!quem) return NEGADO;
  const l = id.safeParse(livro.trim());
  if (!l.success) return { ok: false, mensagem: "Confira o id do livro." };
  const p = lerPedido(chegou, comoConfirmou);
  if (!p.ok) return p;
  const db = clienteAdmin();
  const { data, error } = await db.rpc("admin_revogar_consentimento_autor", {
    p_livro: l.data,
    p_admin: quem.id,
    p_chegou_em: p.em,
    p_verificacao: p.verificacao,
  });
  if (error) return { ok: false, mensagem: fraseDoErro(error) };
  // false = livro inexistente ou já revogado (idempotente, T71): só o primeiro é erro.
  if (!data) {
    const { data: existe } = await db
      .from("books")
      .select("id")
      .eq("id", l.data)
      .maybeSingle();
    if (!existe) return { ok: false, mensagem: "Confira o id do livro." };
  }
  // O link antigo para na hora; um novo só sai quando o autor quiser voltar.
  const { error: e2 } = await db
    .from("author_access")
    .update({ revogado_em: new Date().toISOString() })
    .eq("book_id", l.data)
    .is("revogado_em", null);
  if (e2)
    return {
      ok: false,
      mensagem: "O sim foi revogado, mas o link não. Tente de novo.",
    };
  if (data)
    await registrarEvento({
      quem: quem.id,
      papel: "admin",
      acao: "autor_revogou",
      livro: l.data,
    });
  return registrarPedido(l.data, chegou, comoConfirmou);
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
