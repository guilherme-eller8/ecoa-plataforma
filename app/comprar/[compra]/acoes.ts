"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { HORAS_VALIDADE_PIX, MINUTOS_CHECKOUT } from "@/lib/config";
import { codigoDoErro, fraseDoErro } from "@/lib/erros-banco";
import { ErroAsaas } from "@/lib/pagamento/asaas";
import { pagamentoReal, type Pagamento } from "@/lib/pagamento/dependencias";
import { ehDono } from "@/lib/pagamento/dono";
import {
  cpfValido,
  nomeValido,
  soDigitos,
  type EstadoDaTela,
} from "@/lib/pagamento/estado";
import type { Compra } from "@/lib/pagamento/processar";
import { ativo, lerTela } from "@/lib/pagamento/tela";
import type { Resultado } from "@/lib/resultado";
import { FRASE_LIMITE_REDE } from "@/lib/seguranca/frases";
import { contarNaPorta } from "@/lib/seguranca/limite-rede";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ERRO: Resultado = {
  ok: false,
  mensagem: "Não deu certo agora. Tente de novo.",
};
const ERRO_PIX: Resultado = {
  ok: false,
  mensagem: "Não deu para gerar o Pix. Tente de novo.",
};

type Contexto = { p: Pagamento; compra: Compra };

/** A compra do ambiente atual, com o dono conferido. null se não for deste aparelho. */
async function daCompra(id: string): Promise<Contexto | null> {
  if (!UUID.test(id)) return null;
  const p = pagamentoReal();
  if (!p) return null;
  const compra = await p.deps.banco.compra(id);
  if (!compra || compra.ambiente !== p.env.modo) return null;
  if (!(await ehDono(compra.id, compra.dono_hash))) return null;
  return { p, compra };
}

/** Nome e CPF do formulário: ficam só na memória desta ação (nunca no banco nem no log). */
function nomeECpf(dados: FormData): { nome: string; cpf: string } | Resultado {
  const nome = nomeValido(String(dados.get("nome") ?? ""));
  if (!nome) return { ok: false, mensagem: "Escreva o nome completo." };
  const cpf = soDigitos(String(dados.get("cpf") ?? ""));
  if (!cpfValido(cpf)) return { ok: false, mensagem: "Confira o CPF." };
  return { nome, cpf };
}

/**
 * Limite por rede e os tetos do banco (global, por compra e por e-mail) antes de falar com o
 * Asaas e antes de cancelar a cobrança ativa (S5): se recusa, a que existe continua valendo. O
 * banco reserva a vaga na mesma chamada. Devolve a frase, se bateu.
 */
async function podeCobrar(ctx: Contexto): Promise<Resultado | null> {
  if (!(await contarNaPorta("cobranca")).passa)
    return { ok: false, mensagem: FRASE_LIMITE_REDE };
  try {
    await ctx.p.deps.banco.rpc("compra_pode_cobrar", {
      p_compra: ctx.compra.id,
    });
    return null;
  } catch (e) {
    const codigo = (e as Error).message;
    if (codigo === "compra_teto_global") {
      // Disjuntor (T69): 1 alerta por dia; o resto aparece em /admin/erros.
      const dia = new Date().toISOString().slice(0, 10);
      await ctx.p.deps.avisar({
        referencia: dia,
        alerta: "teto_global",
        chave: `teto_global:${dia}`,
      });
    }
    const frase = fraseDoErro({ message: codigo });
    return codigoDoErro({ message: codigo })
      ? { ok: false, mensagem: frase }
      : ERRO;
  }
}

async function cliente(
  ctx: Contexto,
  dados: { nome: string; cpf: string } | null,
): Promise<string> {
  if (ctx.compra.asaas_cliente_id && !dados) return ctx.compra.asaas_cliente_id;
  if (!dados) throw new ErroAsaas(400);
  return ctx.p.asaas.criarCliente({
    nome: dados.nome,
    cpf: dados.cpf,
    email: ctx.compra.email,
    compra: ctx.compra.id,
  });
}

function logar(onde: string, compra: string, e: unknown) {
  console.error(`[comprar] ${onde}`, {
    compra,
    status: e instanceof ErroAsaas ? e.status : null,
    codigos: e instanceof ErroAsaas ? e.codigos.join(",") : null,
  });
}

/** Pix na própria página (CUJ 1). Duplo toque não cria duas cobranças. */
export async function gerarPix(
  compraId: string,
  _anterior: Resultado | null,
  dados: FormData,
): Promise<Resultado> {
  const ctx = await daCompra(compraId);
  if (!ctx) return ERRO;
  const entrada = nomeECpf(dados);
  if ("ok" in entrada) return entrada;
  const { compra, p } = ctx;
  if (compra.estado !== "criado" && compra.estado !== "recusado") {
    refresh();
    return { ok: true, mensagem: "" };
  }
  if (ativo(compra.asaas_pix_expira_em)) {
    refresh();
    return { ok: true, mensagem: "" };
  }
  const teto = await podeCobrar(ctx);
  if (teto) return teto;
  if (compra.asaas_checkout_id && ativo(compra.asaas_checkout_expira_em))
    await p.asaas
      .cancelarCheckout(compra.asaas_checkout_id)
      .catch((e) => logar("cancelar checkout", compra.id, e));

  let clienteId: string;
  try {
    clienteId = await cliente(ctx, entrada);
  } catch (e) {
    logar("cliente", compra.id, e);
    return e instanceof ErroAsaas && e.status === 400
      ? { ok: false, mensagem: "Confira o CPF." }
      : ERRO_PIX;
  }
  try {
    const pix = await p.asaas.criarPix({
      cliente: clienteId,
      compra: compra.id,
      valorCentavos: compra.valor_centavos,
    });
    await p.deps.banco.rpc("compra_guardar_tentativa", {
      p_compra: compra.id,
      p_tipo: "pix",
      p_asaas_id: pix,
      p_cliente: clienteId,
      p_expira_em: new Date(
        Date.now() + HORAS_VALIDADE_PIX * 3_600_000,
      ).toISOString(),
    });
  } catch (e) {
    // Se o Asaas criou o Pix e a resposta se perdeu, ele ainda liga pelo externalReference.
    logar("pix", compra.id, e);
    return ERRO_PIX;
  }
  refresh();
  return { ok: true, mensagem: "" };
}

/**
 * Cartão no Checkout do Asaas (CUJ 2), até 3x sem juros. Sem nome nem CPF na Ecoa: o comprador
 * preenche os dados na página do Asaas, que exige telefone e endereço (T61). Um Checkout ainda
 * ativo é cancelado e trocado por um novo (o link da resposta é o único confiável). Vindo do Pix
 * (*Prefiro cartão*), o Pix é cancelado e continua ligado à compra por payment_attempts.
 */
export async function pagarComCartao(compraId: string): Promise<Resultado> {
  const ctx = await daCompra(compraId);
  if (!ctx) return ERRO;
  const { compra, p } = ctx;
  if (compra.estado !== "criado" && compra.estado !== "recusado") {
    refresh();
    return { ok: true, mensagem: "" };
  }
  const teto = await podeCobrar(ctx);
  if (teto) return teto;
  if (compra.asaas_checkout_id && ativo(compra.asaas_checkout_expira_em))
    await p.asaas
      .cancelarCheckout(compra.asaas_checkout_id)
      .catch((e) => logar("cancelar checkout", compra.id, e));
  if (compra.asaas_pix_id && ativo(compra.asaas_pix_expira_em))
    await p.asaas
      .cancelarPix(compra.asaas_pix_id)
      .catch((e) => logar("cancelar pix", compra.id, e));

  let link: string;
  try {
    const { urlDoApp } = await import("@/lib/env-servidor");
    const checkout = await p.asaas.criarCheckout({
      compra: compra.id,
      valorCentavos: compra.valor_centavos,
      urlVolta: `${urlDoApp()}/comprar/${compra.id}`,
    });
    await p.deps.banco.rpc("compra_guardar_tentativa", {
      p_compra: compra.id,
      p_tipo: "checkout",
      p_asaas_id: checkout.id,
      p_cliente: null,
      p_expira_em: new Date(
        Date.now() + MINUTOS_CHECKOUT * 60_000,
      ).toISOString(),
    });
    link = checkout.link;
  } catch (e) {
    logar("checkout", compra.id, e);
    return {
      ok: false,
      mensagem: "Não deu para abrir o cartão. Tente de novo.",
    };
  }
  redirect(link);
}

/**
 * Estado para a tela atualizar sozinha (a cada 4 s pelo banco; à API no máximo a cada 20 s por
 * compra). Sem o cookie, só o estado (CUJ 8).
 */
export async function verEstado(
  compraId: string,
): Promise<EstadoDaTela | null> {
  return (await lerTela(compraId))?.estado ?? null;
}
