import "server-only";
// Limite por rede e por hora nas portas públicas que só o servidor alcança (S5, T69): compra,
// cobrança, link de entrada e /m. A chave é o HMAC da rede com QR_REDE_SEGREDO e a data
// (domínio "porta-rede"); o IP nunca chega ao banco nem ao log. O banco conta; aqui só se decide
// o que fazer com a resposta. Falha nossa deixa passar e avisa: os outros tetos seguem valendo.
import { headers } from "next/headers";
import { z } from "zod";
import { segredoDaRede } from "@/lib/env-qr";
import { ROTA_LIMITE_REDE } from "./campos";
import { criarLimitador } from "@/lib/erros-servidor";
import { registrarEvento, type EntradaEvento } from "@/lib/eventos";
import { chaveDeRede, ipDaRequisicao } from "@/lib/qr/rede";
import { clienteAdmin } from "@/lib/supabase/admin";

export type Porta = "compra" | "cobranca" | "entrar" | "mensagem";
export type OrigemRobo = "comprar" | "entrar" | "convite";
export type TipoRobo = "recusado" | "indisponivel" | "supabase";

export { ROTA_LIMITE_REDE };

export type DepsLimite = {
  cabecalhos: () => Promise<Headers>;
  segredo: () => string;
  producao: boolean;
  contar: (porta: Porta | "robo", chave: string) => Promise<unknown>;
  registrar: (e: EntradaEvento) => Promise<unknown>;
  agora?: () => Date;
};

const Resposta = z.object({ passa: z.boolean(), avisar: z.boolean() });
const umPorMinuto = criarLimitador();

function depsReais(): DepsLimite {
  return {
    cabecalhos: headers,
    segredo: () => segredoDaRede(),
    producao: process.env.VERCEL_ENV === "production",
    contar: async (porta, chave) => {
      const { data, error } = await clienteAdmin().rpc("servico_porta_contar", {
        p_porta: porta,
        p_chave: chave,
      });
      if (error) throw new Error(error.code ?? "rpc");
      return data;
    },
    registrar: (e) => registrarEvento(e),
  };
}

async function falhou(d: DepsLimite, tipo: string) {
  if (!umPorMinuto(`${ROTA_LIMITE_REDE}:${tipo}`)) return;
  console.error("[limite-rede] não deu para contar", { tipo });
  try {
    await d.registrar({
      quem: null,
      papel: "sistema",
      acao: "erro_servidor",
      livro: null,
      detalhes: { rota: ROTA_LIMITE_REDE, tipo },
    });
  } catch {
    // Registrar o erro nunca pode causar outro.
  }
}

/** Conta 1 pedido na porta 'p' para a rede de quem pediu. false: acima do teto. */
async function contar(
  p: Porta | "robo",
  d: DepsLimite,
): Promise<{ passa: boolean; avisar: boolean } | null> {
  let chave: string;
  try {
    const ip = ipDaRequisicao(await d.cabecalhos());
    // Sem IP em produção, todo mundo cairia no mesmo balde: não conta e avisa.
    if (!ip && d.producao) {
      await falhou(d, "sem_ip");
      return null;
    }
    chave = chaveDeRede(
      ip,
      d.segredo(),
      d.agora?.() ?? new Date(),
      "porta-rede",
    );
  } catch {
    await falhou(d, "chave");
    return null;
  }
  try {
    return Resposta.parse(await d.contar(p, chave));
  } catch {
    await falhou(d, "banco");
    return null;
  }
}

/** Porta com teto por rede. Erro nosso deixa passar (e grava erro_servidor). */
export async function contarNaPorta(
  porta: Porta,
  deps: DepsLimite = depsReais(),
): Promise<{ passa: boolean }> {
  const r = await contar(porta, deps);
  if (!r) return { passa: true };
  if (r.avisar)
    await deps.registrar({
      quem: null,
      papel: "sistema",
      acao: "porta_limite_rede",
      livro: null,
      detalhes: { porta },
    });
  return { passa: r.passa };
}

/**
 * Desafio recusado (ou Cloudflare fora, que deixa passar). Recusado conta na porta 'robo' e
 * grava 1 evento por rede e hora; indisponível e o recusado pelo Supabase gravam sempre (são
 * raros e já passaram pelo nosso desafio ou não dependem do robô).
 */
export async function registrarRobo(
  origem: OrigemRobo,
  tipo: TipoRobo,
  deps: DepsLimite = depsReais(),
): Promise<void> {
  const evento: EntradaEvento = {
    quem: null,
    papel: "sistema",
    acao: "porta_bloqueada_robo",
    livro: null,
    detalhes: { porta: origem, tipo },
  };
  if (tipo !== "recusado") {
    await deps.registrar(evento);
    return;
  }
  const r = await contar("robo", deps);
  if (r?.avisar) await deps.registrar(evento);
}
