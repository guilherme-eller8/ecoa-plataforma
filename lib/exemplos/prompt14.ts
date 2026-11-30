// Dados falsos do prompt 14, parte 1 (compra pelo Asaas) para o styleguide.
import type { LinhaCompra } from "@/components/telas/admin-compras";

export const COMPRA_DETALHE =
  "R$ 467 por um ano de gravações e um livro de 80 páginas.";

/** QR de exemplo (não paga nada): o código abaixo, desenhado em PNG. */
export const QR_FALSO = {
  imagem:
    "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",
  codigo:
    "00020126580014br.gov.bcb.pix0136exemplo-ecoa-memorias-styleguide5204000053039865406467.005802BR5913ECOA MEMORIAS6009SAO PAULO62070503***6304ABCD",
};

const base = {
  valorCentavos: 46700,
  alertasEnviados: [] as string[],
  acessoTentativas: 0,
  asaasId: null as string | null,
  ambiente: "producao",
};

export const COMPRAS_FALSAS: LinhaCompra[] = [
  {
    ...base,
    id: "c0ffee00-0000-4000-8000-000000001401",
    criadoEm: "2026-11-21T14:05:00Z",
    email: "beatriz.souza@gmail.com",
    meio: "cartao",
    parcelas: 3,
    estado: "aprovado",
    alertas: [],
    acessoEnviado: true,
    acessoTentativas: 1,
    livro: "00000000-0000-4000-8000-000000000001",
    asaasId: "ins_000005432112",
  },
  {
    ...base,
    id: "c0ffee00-0000-4000-8000-000000001402",
    criadoEm: "2026-11-21T13:40:00Z",
    email: "carlos.lima@hotmail.com",
    meio: null,
    parcelas: null,
    estado: "criado",
    alertas: [],
    acessoEnviado: false,
    livro: null,
    asaasId: "pay_080225913252",
  },
  {
    ...base,
    id: "c0ffee00-0000-4000-8000-000000001403",
    criadoEm: "2026-11-20T19:12:00Z",
    email: "ana.prado@gmail.com",
    meio: null,
    parcelas: null,
    estado: "retido",
    alertas: ["valor_diferente"],
    alertasEnviados: ["valor_diferente"],
    acessoEnviado: false,
    livro: null,
    asaasId: "pay_080225913999",
  },
  {
    ...base,
    id: "c0ffee00-0000-4000-8000-000000001404",
    criadoEm: "2026-11-20T10:01:00Z",
    email: "joao@empresa.com.br",
    meio: null,
    parcelas: null,
    estado: "recusado",
    alertas: [],
    acessoEnviado: false,
    livro: null,
    ambiente: "sandbox",
  },
];
