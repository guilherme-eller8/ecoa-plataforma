// Tratamento do aviso do Asaas, separado da rota para ser testado com tudo falso.
import { z } from "zod";
import { COMPRA_CONSULTA_AVISO_S } from "@/lib/config";
import type { EntradaEvento } from "@/lib/eventos";
import { tipoDoErro } from "@/lib/erros-servidor";
import type { Pagamento as PagamentoAsaas } from "./asaas";
import { processarPagamento, type Dependencias } from "./processar";
import { tokenConfere } from "./segredos";

const TEMPO_MAX_MS = 8_000;
const ROTA = "/api/asaas";

// Permissivo: campo novo do Asaas não pode dar erro. Só event, payment.id e checkout.id.
const corpoEsquema = z
  .object({
    event: z.string().max(80),
    payment: z
      .object({ id: z.string().max(100) })
      .loose()
      .nullish(),
    checkout: z
      .object({ id: z.string().max(100) })
      .loose()
      .nullish(),
  })
  .loose();

const RECUSA = new Set([
  "PAYMENT_REPROVED_BY_RISK_ANALYSIS",
  "PAYMENT_CREDIT_CARD_CAPTURE_REFUSED",
]);

export type AmbienteDoAviso = {
  tokens: string[] | null;
  deps:
    | (Dependencias & {
        asaas: Dependencias["asaas"] & {
          pagamentosDoCheckout(
            id: string,
            desde: Date,
          ): Promise<PagamentoAsaas[]>;
        };
      })
    | null;
  registrarEvento(e: EntradaEvento): Promise<unknown>;
};

async function erroServidor(amb: AmbienteDoAviso, tipo: string) {
  await amb
    .registrarEvento({
      quem: null,
      papel: "sistema",
      acao: "erro_servidor",
      livro: null,
      detalhes: { rota: ROTA, tipo, digest: "" },
    })
    .catch(() => {
      // Registrar o erro nunca pode causar outro.
    });
}

async function ambienteReal(): Promise<AmbienteDoAviso> {
  const { envPagamento } = await import("@/lib/env-pagamento");
  const { pagamentoReal } = await import("./dependencias");
  const { registrarEvento } = await import("@/lib/eventos");
  const env = envPagamento();
  const real = env ? pagamentoReal() : null;
  // Sem a chave, o token ainda vale se estiver configurado (ASAAS_WEBHOOK_TOKEN sozinho).
  const tokens = env
    ? env.tokens
    : [
        process.env.ASAAS_WEBHOOK_TOKEN,
        process.env.ASAAS_WEBHOOK_TOKEN_ANTERIOR,
      ].filter((t): t is string => !!t && t.length >= 32);
  return {
    tokens: tokens.length ? tokens : null,
    deps: real?.deps ?? null,
    registrarEvento,
  };
}

/**
 * 401 só para quem não tem o token. Com o token certo (ou sem configuração), 200 sempre; o que
 * falhar vira erro_servidor no formato { rota, tipo, digest }.
 */
export async function tratarAviso(
  request: Request,
  amb?: AmbienteDoAviso,
): Promise<{ status: 200 | 401 }> {
  const a = amb ?? (await ambienteReal());
  if (!a.tokens) {
    await erroServidor(a, "configuracao_faltando");
    return { status: 200 };
  }
  if (!tokenConfere(request.headers.get("asaas-access-token"), a.tokens))
    return { status: 401 };
  if (!a.deps) {
    await erroServidor(a, "configuracao_faltando");
    return { status: 200 };
  }

  let corpo: z.infer<typeof corpoEsquema>;
  try {
    const r = corpoEsquema.safeParse(await request.json());
    if (!r.success) return { status: 200 };
    corpo = r.data;
  } catch {
    return { status: 200 };
  }

  const deps = a.deps;
  const trabalho = (async () => {
    if (corpo.event.startsWith("PAYMENT_") && corpo.payment?.id) {
      await processarPagamento(
        corpo.payment.id,
        {
          recusaAvisada: RECUSA.has(corpo.event),
          freioS: COMPRA_CONSULTA_AVISO_S,
        },
        deps,
      );
    } else if (corpo.event === "CHECKOUT_PAID" && corpo.checkout?.id) {
      // O Checkout dura no máximo 1 dia (minutesToExpire ≤ 1440): basta olhar desde ontem.
      const pagamentos = await deps.asaas.pagamentosDoCheckout(
        corpo.checkout.id,
        new Date(),
      );
      for (const p of pagamentos) await processarPagamento(p.id, {}, deps);
    }
  })();

  let limite: ReturnType<typeof setTimeout> | undefined;
  try {
    const venceu = await Promise.race([
      trabalho.then(() => false),
      new Promise<boolean>((ok) => {
        limite = setTimeout(() => ok(true), TEMPO_MAX_MS);
      }),
    ]);
    // Passou de 8 s: 200 mesmo assim; a conferência termina o trabalho.
    if (venceu) {
      trabalho.catch(() => undefined);
      await erroServidor(a, "tempo_esgotado");
    }
  } catch (e) {
    await erroServidor(a, tipoDoErro(e));
  } finally {
    if (limite) clearTimeout(limite);
  }
  return { status: 200 };
}
