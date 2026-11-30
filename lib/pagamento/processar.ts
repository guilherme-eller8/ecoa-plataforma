// Uma função só para o aviso do Asaas, a volta do Checkout, a consulta da tela e a conferência
// de 10 min (T60). O estado vem sempre da API com a nossa chave; o banco garante 1 livro por
// compra; o e-mail de acesso e cada alerta são marcados só depois de enviados.
// Nada aqui loga nome, CPF ou e-mail: só ids, status e códigos.
import type { ContaParaEmail } from "@/lib/acesso";
import type { EntradaEvento } from "@/lib/eventos";
import { MAX_PARCELAS_CARTAO, MINUTOS_CHECKOUT } from "@/lib/config";
import type { Pagamento } from "./asaas";
import { acaoDoAsaas, somaEmCentavos, type PagamentoEstado } from "./estado";

export type Compra = {
  id: string;
  ambiente: "sandbox" | "producao";
  estado: PagamentoEstado;
  email: string;
  valor_centavos: number;
  book_id: string | null;
  dono_hash: string;
  asaas_cliente_id: string | null;
  asaas_pix_id: string | null;
  asaas_pix_expira_em: string | null;
  asaas_checkout_id: string | null;
  asaas_checkout_expira_em: string | null;
  alertas: string[];
  alertas_enviados: string[];
  acesso_enviado_em: string | null;
  acesso_tentativas: number;
};

export type Tentativa = {
  asaas_id: string;
  tipo: "pix" | "checkout";
  expira_em: string;
};

export type BancoCompra = {
  compra(id: string): Promise<Compra | null>;
  compraDaTentativa(asaasId: string): Promise<string | null>;
  tentativas(compra: string): Promise<Tentativa[]>;
  rpc<T = unknown>(nome: string, args: Record<string, unknown>): Promise<T>;
};

export type AsaasProcessar = {
  lerPagamento(id: string): Promise<Pagamento>;
  pagamentosDoParcelamento(id: string): Promise<Pagamento[]>;
  pagamentosDoCheckout(id: string, desde: Date): Promise<Pagamento[]>;
  cancelarPix(id: string): Promise<void>;
  desligarNotificacoes(cliente: string): Promise<void>;
};

export type Dependencias = {
  ambiente: "sandbox" | "producao";
  banco: BancoCompra;
  asaas: AsaasProcessar;
  contaParaEmail(email: string): Promise<ContaParaEmail>;
  enviarAcesso(
    livro: string,
    opcoes: { idempotencyKey: string },
  ): Promise<{ ok: boolean; repetido?: boolean }>;
  /** Manda o alerta a cada admin. ok só se houve admin e todos os envios deram certo. */
  avisar(a: {
    referencia: string;
    alerta: string;
    chave: string;
  }): Promise<{ ok: boolean }>;
  registrarEvento(e: EntradaEvento): Promise<{ ok: boolean }>;
  agora?: () => Date;
};

export type Processado =
  | { tipo: "ok"; compra: string; estado: PagamentoEstado }
  | { tipo: "nada"; motivo: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CONFIRMADO = new Set(["CONFIRMED", "RECEIVED"]);

type Registro = {
  book_id: string | null;
  novo: boolean;
  alerta: string | null;
};

function logar(onde: string, dados: Record<string, string | number | null>) {
  console.warn(`[pagamento] ${onde}`, dados);
}

/** Acha a compra do pagamento só entre as do ambiente atual (externalReference, Checkout, Pix). */
async function acharCompra(
  p: Pagamento,
  deps: Dependencias,
): Promise<{
  compra: Compra | null;
  outroAmbiente: boolean;
  divergente: boolean;
}> {
  const { banco } = deps;
  let porReferencia: Compra | null = null;
  let outroAmbiente = false;
  if (p.externalReference && UUID.test(p.externalReference)) {
    const c = await banco.compra(p.externalReference.toLowerCase());
    if (c && c.ambiente !== deps.ambiente) outroAmbiente = true;
    else porReferencia = c;
  }
  let porTentativa: string | null = null;
  if (p.checkoutSession)
    porTentativa = await banco.compraDaTentativa(p.checkoutSession);
  if (!porTentativa) porTentativa = await banco.compraDaTentativa(p.id);

  if (porReferencia) {
    const divergente = !!porTentativa && porTentativa !== porReferencia.id;
    return { compra: porReferencia, outroAmbiente, divergente };
  }
  if (outroAmbiente || !porTentativa)
    return { compra: null, outroAmbiente, divergente: false };
  const c = await banco.compra(porTentativa);
  if (c && c.ambiente !== deps.ambiente)
    return { compra: null, outroAmbiente: true, divergente: false };
  return { compra: c, outroAmbiente: false, divergente: false };
}

async function registrar(
  deps: Dependencias,
  compra: string,
  ref: string,
  acao: "aprovar" | "pendente" | "recusado" | "estorno" | "reter",
  extra: {
    valor?: number | null;
    meio?: string | null;
    parcelas?: number | null;
    responsavel?: string | null;
    alerta?: string | null;
  } = {},
): Promise<Registro> {
  const linhas = await deps.banco.rpc<Registro[]>("compra_registrar", {
    p_compra: compra,
    p_ref: ref,
    p_acao: acao,
    p_valor_centavos: extra.valor ?? null,
    p_meio: extra.meio ?? null,
    p_parcelas: extra.parcelas ?? null,
    p_responsavel: extra.responsavel ?? null,
    p_alerta: extra.alerta ?? null,
  });
  return linhas[0] ?? { book_id: null, novo: false, alerta: null };
}

/**
 * Lê o pagamento `asaasId` na API e leva a compra ao estado dele. `compraEsperada` (volta e
 * tela) ignora um pagamento de outra compra; `recusaAvisada` vem do aviso de recusa; `freioS`
 * (aviso) não consulta a mesma compra de novo antes desse tempo. Lança só em falha passageira
 * (rede, banco): quem chama registra `erro_servidor` e a conferência repete.
 */
export async function processarPagamento(
  asaasId: string,
  opcoes: {
    compraEsperada?: string;
    recusaAvisada?: boolean;
    freioS?: number;
    /** false quando quem chama cuida do acesso e dos alertas no fim (consultarCompra). */
    cuidar?: boolean;
  },
  deps: Dependencias,
): Promise<Processado> {
  // Freio antes da API quando o id já é conhecido (Pix): um token vazado só provoca consultas
  // freadas. Para o cartão, o freio vem depois da 1ª leitura, ao achar a compra.
  let freado = false;
  if (opcoes.freioS) {
    const conhecida = await deps.banco.compraDaTentativa(asaasId);
    if (conhecida) {
      const pode = await deps.banco.rpc<boolean>("compra_pode_consultar", {
        p_compra: conhecida,
        p_segundos: opcoes.freioS,
      });
      if (!pode) return { tipo: "nada", motivo: "freio" };
      freado = true;
    }
  }

  const p = await deps.asaas.lerPagamento(asaasId);
  if (p.deleted) return { tipo: "nada", motivo: "removido" };

  const { compra, outroAmbiente, divergente } = await acharCompra(p, deps);
  if (outroAmbiente) return { tipo: "nada", motivo: "outro_ambiente" };
  if (!compra) {
    if (CONFIRMADO.has(p.status) || p.status === "RECEIVED_IN_CASH") {
      const r = await deps.avisar({
        referencia: p.id,
        alerta: "pagamento_sem_compra",
        chave: `orfao:${p.id}`,
      });
      logar("sem compra", { asaas: p.id, avisado: r.ok ? 1 : 0 });
    }
    return { tipo: "nada", motivo: "sem_compra" };
  }
  if (opcoes.compraEsperada && opcoes.compraEsperada !== compra.id)
    return { tipo: "nada", motivo: "outra_compra" };

  if (opcoes.freioS && !freado) {
    const pode = await deps.banco.rpc<boolean>("compra_pode_consultar", {
      p_compra: compra.id,
      p_segundos: opcoes.freioS,
    });
    if (!pode) return { tipo: "nada", motivo: "freio" };
  }

  // Parcelas: o 1º aviso já lê todas.
  const pagamentos = p.installment
    ? await deps.asaas.pagamentosDoParcelamento(p.installment)
    : [p];
  const todas = pagamentos.length > 0 ? pagamentos : [p];
  const ref = p.installment ?? p.id;
  const valor = somaEmCentavos(todas.map((x) => x.value));
  const meio =
    p.billingType === "PIX"
      ? "pix"
      : p.billingType === "CREDIT_CARD"
        ? "cartao"
        : null;

  // O Checkout cria o próprio cliente, com as notificações do Asaas ligadas (T61): desliga na
  // 1ª vez que um pagamento dele aparece. Falha não impede o resto; a próxima leitura repete.
  if (p.checkoutSession && p.customer && compra.estado !== "aprovado") {
    await deps.asaas.desligarNotificacoes(p.customer).catch(() => {
      logar("notificações não desligadas", { compra: compra.id });
    });
  }

  if (divergente) {
    await registrar(deps, compra.id, ref, "reter", {
      alerta: "referencia_diferente",
    });
  } else {
    const acao = acaoDoAsaas(todas, { recusaAvisada: opcoes.recusaAvisada });
    if (acao.acao === "nada") {
      logar("status sem ação", { compra: compra.id, status: acao.status });
    } else if (acao.acao === "reter") {
      await registrar(deps, compra.id, ref, "reter", { alerta: acao.alerta });
    } else if (acao.acao === "pendente") {
      // Pix ou parcela ainda não paga (PENDING, OVERDUE) deixa a compra em `criado`: o banco só
      // troca a cobrança ativa (Prefiro cartão, Gerar outro Pix) em `criado` ou `recusado`.
      // `pendente` só com dinheiro em trânsito (análise de risco ou parcela já confirmada).
      const emTransito = todas.some(
        (x) =>
          x.status === "AWAITING_RISK_ANALYSIS" || CONFIRMADO.has(x.status),
      );
      if (emTransito) await registrar(deps, compra.id, ref, "pendente");
    } else if (acao.acao === "estorno" || acao.acao === "recusado") {
      await registrar(deps, compra.id, ref, acao.acao);
    } else {
      await aprovar(deps, compra, todas, { ref, valor, meio });
    }
  }

  if (opcoes.cuidar !== false) await cuidarDaCompra(compra.id, deps);
  const depois = await deps.banco.compra(compra.id);
  return {
    tipo: "ok",
    compra: compra.id,
    estado: depois?.estado ?? compra.estado,
  };
}

async function aprovar(
  deps: Dependencias,
  compra: Compra,
  pagamentos: Pagamento[],
  a: { ref: string; valor: number; meio: "pix" | "cartao" | null },
) {
  const parcelas = pagamentos.length;
  // Compra que já tem livro: o banco decide se é o mesmo pagamento ou o duplicado.
  if (compra.book_id || compra.estado === "aprovado") {
    await registrar(deps, compra.id, a.ref, "aprovar", {
      valor: a.valor,
      meio: a.meio ?? "pix",
      parcelas: Math.min(Math.max(parcelas, 1), 12),
    });
    return;
  }
  const semJuros = pagamentos.every(
    (x) =>
      !x.interestValue && (!x.originalValue || x.originalValue === x.value),
  );
  if (a.valor !== compra.valor_centavos || !semJuros) {
    await registrar(deps, compra.id, a.ref, "reter", {
      alerta: "valor_diferente",
    });
    return;
  }
  if (!a.meio) {
    await registrar(deps, compra.id, a.ref, "reter", {
      alerta: "meio_inesperado",
    });
    return;
  }
  if (parcelas > MAX_PARCELAS_CARTAO) {
    await registrar(deps, compra.id, a.ref, "reter", {
      alerta: "parcelas_inesperadas",
    });
    return;
  }
  const conta = await deps.contaParaEmail(compra.email);
  if (conta.tipo === "recusada") {
    await registrar(deps, compra.id, a.ref, "reter", {
      alerta: "conta_recusada",
    });
    return;
  }
  if (conta.tipo === "erro") throw new Error("conta_para_email");

  const r = await registrar(deps, compra.id, a.ref, "aprovar", {
    valor: a.valor,
    meio: a.meio,
    parcelas,
    responsavel: conta.id,
  });
  if (r.novo && r.book_id) {
    await deps.registrarEvento({
      quem: null,
      papel: "sistema",
      acao: "plano_ativado",
      livro: r.book_id,
      detalhes: { origem: "compra", meio: a.meio, parcelas },
    });
  }
}

/**
 * O que sobra depois do estado: o e-mail de acesso (até 6 tentativas) e os alertas que ainda não
 * saíram. A conferência chama sozinha para compras aprovadas sem acesso ou com alerta pendente.
 */
export async function cuidarDaCompra(compraId: string, deps: Dependencias) {
  let c = await deps.banco.compra(compraId);
  if (!c) return;

  if (c.estado === "aprovado" && c.book_id && !c.acesso_enviado_em) {
    const [t] = await deps.banco.rpc<
      { pode: boolean; alerta: string | null }[]
    >("compra_tentar_acesso", { p_compra: c.id });
    if (t?.pode) {
      const envio = await deps.enviarAcesso(c.book_id, {
        idempotencyKey: `compra:${c.id}`,
      });
      if (envio.ok)
        await deps.banco.rpc("compra_marcar_acesso", { p_compra: c.id });
      else logar("acesso não saiu", { compra: c.id });
    }
    c = (await deps.banco.compra(compraId)) ?? c;
  }

  for (const alerta of c.alertas) {
    if (c.alertas_enviados.includes(alerta)) continue;
    const r = await deps.avisar({
      referencia: c.id,
      alerta,
      chave: `compra:${c.id}:${alerta}`,
    });
    if (r.ok)
      await deps.banco.rpc("compra_marcar_alerta", {
        p_compra: c.id,
        p_alerta: alerta,
      });
    else logar("alerta pendente", { compra: c.id, alerta });
  }
}

/**
 * Consulta todas as cobranças de uma compra: cada Pix e os pagamentos de cada Checkout. Pix
 * vencido (48 h) ainda pendente é cancelado e lido de novo (pega o que caiu no meio). Usada pela
 * tela, pela volta (com o freio de 20 s, conferido por quem chama) e pela conferência.
 */
export async function consultarCompra(compraId: string, deps: Dependencias) {
  const agora = (deps.agora ?? (() => new Date()))();
  const tentativas = await deps.banco.tentativas(compraId);
  for (const t of tentativas) {
    if (t.tipo === "pix") {
      const r = await processarPagamento(
        t.asaas_id,
        { compraEsperada: compraId, cuidar: false },
        deps,
      );
      // expira_em = criação + HORAS_VALIDADE_PIX (gravado por gerarPix).
      const vencido = agora.getTime() >= Date.parse(t.expira_em);
      if (
        r.tipo === "ok" &&
        (r.estado === "criado" || r.estado === "pendente") &&
        vencido
      ) {
        await deps.asaas.cancelarPix(t.asaas_id).catch(() => {
          logar("cancelar pix falhou", { compra: compraId });
        });
        await processarPagamento(
          t.asaas_id,
          { compraEsperada: compraId, cuidar: false },
          deps,
        );
      }
    } else {
      // O Checkout nasce MINUTOS_CHECKOUT antes de expirar (gravado por pagarComCartao).
      const criadoEm = new Date(
        Date.parse(t.expira_em) - MINUTOS_CHECKOUT * 60_000,
      );
      const pagamentos = await deps.asaas.pagamentosDoCheckout(
        t.asaas_id,
        criadoEm,
      );
      for (const p of pagamentos)
        await processarPagamento(
          p.id,
          { compraEsperada: compraId, cuidar: false },
          deps,
        );
    }
  }
  await cuidarDaCompra(compraId, deps);
}
