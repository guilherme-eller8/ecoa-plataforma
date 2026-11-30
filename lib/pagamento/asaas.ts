// Cliente do Asaas (T60): fetch com zod, sem SDK. Campos conferidos em docs.asaas.com (30/11/2026).
// Todo erro (HTTP, rede, JSON, zod) vira ErroAsaas { status, codigos }: nunca o corpo, a mensagem
// do zod nem os parâmetros, porque a resposta de /customers traz nome e CPF.
import { z } from "zod";
import { MAX_PARCELAS_CARTAO, MINUTOS_CHECKOUT } from "@/lib/config";
import type { EnvPagamento } from "./config";
import { dataDeVencimento, emReais } from "./estado";

const TEMPO_MS = 7_000;
// Até 500 pagamentos de cartão na busca de um Checkout parcelado (muito acima da venda diária).
const PAGINAS_BUSCA = 5;
const DESCRICAO = "Plano anual Ecoa Memórias";

export class ErroAsaas extends Error {
  readonly status: number;
  readonly codigos: string[];
  constructor(status: number, codigos: string[] = []) {
    super(`asaas ${status}${codigos.length ? ` ${codigos.join(",")}` : ""}`);
    this.name = "ErroAsaas";
    this.status = status;
    // Só o formato de um código (letras, números, _ e .): nunca uma descrição livre.
    this.codigos = codigos
      .filter((c) => /^[A-Za-z0-9_.]{1,60}$/.test(c))
      .slice(0, 5);
  }
}

const errosEsquema = z.object({
  errors: z.array(z.object({ code: z.string() }).loose()),
});

type Fetch = typeof fetch;

export type ClienteAsaas = ReturnType<typeof criarClienteAsaas>;

export function baseDaApi(modo: EnvPagamento["modo"]) {
  return modo === "producao"
    ? "https://api.asaas.com/v3"
    : "https://api-sandbox.asaas.com/v3";
}

/**
 * Página do Checkout para o comprador. Vale o `link` da resposta da criação (no sandbox ele tem
 * outro formato, conferido em 30/11); este é o da documentação, para quando o `link` vier nulo.
 */
export function linkDoCheckout(modo: EnvPagamento["modo"], id: string) {
  const host = modo === "producao" ? "asaas.com" : "sandbox.asaas.com";
  return `https://${host}/checkoutSession/show?id=${encodeURIComponent(id)}`;
}

/** Só aceita link do Asaas (nunca redireciona para outro domínio vindo da resposta). */
export function linkSeguro(
  modo: EnvPagamento["modo"],
  id: string,
  link: string | null | undefined,
) {
  if (link && /^https:\/\/(sandbox\.)?asaas\.com\//.test(link)) return link;
  return linkDoCheckout(modo, id);
}

const idEsquema = z.object({ id: z.string().min(1).max(100) }).loose();
const checkoutEsquema = z
  .object({
    id: z.string().min(1).max(100),
    link: z.string().max(500).nullish(),
  })
  .loose();

const pagamentoEsquema = z
  .object({
    id: z.string(),
    status: z.string(),
    billingType: z.string().nullish(),
    value: z.number(),
    originalValue: z.number().nullish(),
    interestValue: z.number().nullish(),
    externalReference: z.string().nullish(),
    customer: z.string().nullish(),
    checkoutSession: z.string().nullish(),
    installment: z.string().nullish(),
    deleted: z.boolean().nullish(),
    refunds: z
      .array(z.object({ status: z.string().nullish() }).loose())
      .nullish(),
  })
  .loose();

export type Pagamento = z.infer<typeof pagamentoEsquema>;

const listaEsquema = z
  .object({ data: z.array(pagamentoEsquema), hasMore: z.boolean().nullish() })
  .loose();

const qrEsquema = z
  .object({ encodedImage: z.string(), payload: z.string() })
  .loose();

export function criarClienteAsaas(
  env: Pick<EnvPagamento, "modo" | "chave">,
  f: Fetch = fetch,
) {
  const base = baseDaApi(env.modo);

  /** A única porta para a API. Qualquer erro sai como ErroAsaas, sem corpo. */
  async function chamar<T>(
    metodo: "GET" | "POST" | "PUT" | "DELETE",
    caminho: string,
    esquema: z.ZodType<T>,
    corpo?: unknown,
  ): Promise<T> {
    let resposta: Response;
    try {
      resposta = await f(`${base}${caminho}`, {
        method: metodo,
        headers: {
          access_token: env.chave,
          "User-Agent": "ecoa-memorias",
          ...(corpo === undefined
            ? {}
            : { "Content-Type": "application/json" }),
        },
        body: corpo === undefined ? undefined : JSON.stringify(corpo),
        signal: AbortSignal.timeout(TEMPO_MS),
        cache: "no-store",
      });
    } catch (e) {
      const nome = e instanceof Error ? e.name : "";
      throw new ErroAsaas(nome === "TimeoutError" ? 504 : 0);
    }
    let json: unknown;
    try {
      json = await resposta.json();
    } catch {
      throw new ErroAsaas(resposta.ok ? 502 : resposta.status);
    }
    if (!resposta.ok) {
      const e = errosEsquema.safeParse(json);
      throw new ErroAsaas(
        resposta.status,
        e.success ? e.data.errors.map((x) => x.code) : [],
      );
    }
    const r = esquema.safeParse(json);
    if (!r.success) throw new ErroAsaas(502, ["resposta_invalida"]);
    return r.data;
  }

  const q = encodeURIComponent;

  return {
    /** Cliente com as notificações do Asaas desligadas (nem e-mail nem SMS ao comprador). */
    async criarCliente(p: {
      nome: string;
      cpf: string;
      email: string;
      compra: string;
    }): Promise<string> {
      const r = await chamar("POST", "/customers", idEsquema, {
        name: p.nome,
        cpfCnpj: p.cpf,
        email: p.email,
        externalReference: p.compra,
        notificationDisabled: true,
      });
      return r.id;
    },

    async criarPix(p: {
      cliente: string;
      compra: string;
      valorCentavos: number;
      agora?: Date;
    }): Promise<string> {
      const r = await chamar("POST", "/payments", idEsquema, {
        customer: p.cliente,
        billingType: "PIX",
        value: emReais(p.valorCentavos),
        dueDate: dataDeVencimento(p.agora ?? new Date(), 2),
        description: DESCRICAO,
        externalReference: p.compra,
      });
      return r.id;
    },

    async qrDoPix(id: string) {
      const r = await chamar("GET", `/payments/${q(id)}/pixQrCode`, qrEsquema);
      return { imagem: r.encodedImage, codigo: r.payload };
    },

    async cancelarPix(id: string): Promise<void> {
      await chamar("DELETE", `/payments/${q(id)}`, z.unknown());
    },

    /** Checkout sem cliente prévio: o comprador preenche os dados na página do Asaas (T61). */
    async criarCheckout(p: {
      compra: string;
      valorCentavos: number;
      urlVolta: string;
    }): Promise<{ id: string; link: string }> {
      const r = await chamar(
        "POST",
        "/checkouts",
        checkoutEsquema,
        corpoDoCheckout(p),
      );
      return { id: r.id, link: linkSeguro(env.modo, r.id, r.link) };
    },

    /** Desliga e-mail e SMS do Asaas para o cliente criado pelo Checkout (T61). */
    async desligarNotificacoes(cliente: string): Promise<void> {
      await chamar("PUT", `/customers/${q(cliente)}`, z.unknown(), {
        notificationDisabled: true,
      });
    },

    async cancelarCheckout(id: string): Promise<void> {
      await chamar("POST", `/checkouts/${q(id)}/cancel`, z.unknown(), {});
    },

    async lerPagamento(id: string): Promise<Pagamento> {
      return chamar("GET", `/payments/${q(id)}`, pagamentoEsquema);
    },

    /**
     * Pagamentos de um Checkout. O filtro `checkoutSession` da API não devolve as parcelas de um
     * pagamento parcelado (conferido no sandbox em 30/11), então, se ele voltar vazio, a busca
     * passa pelos pagamentos de cartão criados desde `desde` e separa os deste Checkout.
     */
    async pagamentosDoCheckout(
      checkout: string,
      desde: Date,
    ): Promise<Pagamento[]> {
      const r = await chamar(
        "GET",
        `/payments?checkoutSession=${q(checkout)}&limit=100`,
        listaEsquema,
      );
      if (r.data.length > 0) return r.data;
      const dia = new Date(desde.getTime() - 86_400_000)
        .toISOString()
        .slice(0, 10);
      const achados: Pagamento[] = [];
      for (let pagina = 0; pagina < PAGINAS_BUSCA; pagina++) {
        const l = await chamar(
          "GET",
          `/payments?billingType=CREDIT_CARD&dateCreated%5Bge%5D=${dia}&limit=100&offset=${pagina * 100}`,
          listaEsquema,
        );
        achados.push(...l.data.filter((x) => x.checkoutSession === checkout));
        if (!l.hasMore) break;
      }
      return achados;
    },

    async pagamentosDoParcelamento(parcelamento: string): Promise<Pagamento[]> {
      const r = await chamar(
        "GET",
        `/payments?installment=${q(parcelamento)}&limit=100`,
        listaEsquema,
      );
      return r.data;
    },

    /** Chamada leve diária para a chave não ser desativada por falta de uso. */
    async manterChaveViva(): Promise<void> {
      await chamar("GET", "/myAccount/fees/", z.unknown());
    },
  };
}

/**
 * Corpo do POST /checkouts: só cartão, à vista ou em até 3x sem juros (P84). Sem `customer` nem
 * `customerData`: os dois exigem telefone e endereço completo (T61).
 */
export function corpoDoCheckout(p: {
  compra: string;
  valorCentavos: number;
  urlVolta: string;
}) {
  return {
    billingTypes: ["CREDIT_CARD"],
    chargeTypes: ["DETACHED", "INSTALLMENT"],
    installment: { maxInstallmentCount: MAX_PARCELAS_CARTAO },
    minutesToExpire: MINUTOS_CHECKOUT,
    externalReference: p.compra,
    callback: {
      successUrl: p.urlVolta,
      cancelUrl: p.urlVolta,
      expiredUrl: p.urlVolta,
    },
    items: [{ name: DESCRICAO, quantity: 1, value: emReais(p.valorCentavos) }],
  };
}
