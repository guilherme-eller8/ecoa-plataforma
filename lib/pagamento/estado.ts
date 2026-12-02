// Regras puras da compra pelo Asaas (prompt 14, parte 1; docs/designs/compra-asaas.md).
// Servem ao servidor, às telas e aos testes: nada aqui fala com rede ou banco.
import type { Database } from "@/lib/supabase/tipos";

export type PagamentoEstado = Database["public"]["Enums"]["pagamento_estado"];

export type AlertaCompra =
  | "valor_diferente"
  | "meio_inesperado"
  | "parcelas_inesperadas"
  | "baixa_manual"
  | "conta_recusada"
  | "pagamento_duplicado"
  | "segunda_compra_24h"
  | "estorno"
  | "estorno_parcial"
  | "contestacao"
  | "referencia_diferente"
  | "pagamento_sem_compra"
  | "acesso_falhou"
  | "teto_global"
  | "turnstile_fechado"
  | "estorno_outro_pagamento"
  | "estorno_parcial_outro_pagamento"
  | "contestacao_outro_pagamento"
  | "baixa_manual_outro_pagamento";

/** Frase de cada alerta, para o e-mail e a lista do admin. Só o fato, sem dado do comprador. */
export const FRASE_DO_ALERTA: Record<AlertaCompra, string> = {
  valor_diferente:
    "Valor diferente do plano (ou com juros/multa). Nenhum livro criado.",
  meio_inesperado:
    "Pago por um meio que não é Pix nem cartão. Nenhum livro criado.",
  parcelas_inesperadas:
    "Mais parcelas do que o permitido. Nenhum livro criado.",
  baixa_manual:
    "Baixa manual no painel do Asaas (sem dinheiro). Nenhum livro criado.",
  conta_recusada:
    "A conta deste e-mail não pode ser usada. Nenhum livro criado.",
  pagamento_duplicado:
    "Segundo pagamento confirmado na mesma compra. Estorne no Asaas.",
  segunda_compra_24h:
    "Segunda compra aprovada do mesmo e-mail em 24 h (pode ser engano).",
  estorno: "Pagamento estornado.",
  estorno_parcial: "Estorno parcial do pagamento.",
  contestacao: "Contestação (chargeback) aberta no Asaas.",
  referencia_diferente:
    "O pagamento aponta para duas compras diferentes. Nenhum livro criado.",
  pagamento_sem_compra:
    "Pagamento confirmado no Asaas que não liga a nenhuma compra.",
  acesso_falhou:
    "O e-mail de acesso não saiu depois de 6 tentativas. Reenvie pelo admin.",
  teto_global:
    "O teto de cobranças por hora foi atingido hoje. Novas compras esperam a hora seguinte.",
  turnstile_fechado:
    "A verificação de robô está sem chave ou com a chave errada. A compra e o link por e-mail estão fechados.",
  estorno_outro_pagamento:
    "Estorno do pagamento duplicado (a compra continua aprovada).",
  estorno_parcial_outro_pagamento:
    "Estorno parcial do pagamento duplicado (a compra continua aprovada).",
  contestacao_outro_pagamento:
    "Contestação do pagamento duplicado (a compra continua aprovada).",
  baixa_manual_outro_pagamento:
    "Baixa manual de outro pagamento da compra (a compra continua aprovada).",
};

export function fraseDoAlerta(alerta: string): string {
  return (FRASE_DO_ALERTA as Record<string, string>)[alerta] ?? alerta;
}

/** O que importa de um pagamento do Asaas para decidir o estado da compra. */
export type PagamentoAsaas = {
  status: string;
  refunds?: { status?: string | null }[] | null;
};

export type AcaoDoAsaas =
  | { acao: "aprovar" | "pendente" | "recusado" | "estorno" }
  | {
      acao: "reter";
      alerta: "contestacao" | "estorno_parcial" | "baixa_manual";
    }
  | { acao: "nada"; status: string };

const CONTESTACAO = new Set([
  "CHARGEBACK_REQUESTED",
  "CHARGEBACK_DISPUTE",
  "AWAITING_CHARGEBACK_REVERSAL",
]);
const ESTORNO = new Set(["REFUNDED", "REFUND_REQUESTED", "REFUND_IN_PROGRESS"]);
const CONFIRMADO = new Set(["CONFIRMED", "RECEIVED"]);
const PENDENTE = new Set(["PENDING", "AWAITING_RISK_ANALYSIS", "OVERDUE"]);

/**
 * O estado da compra a partir de todas as parcelas do pagamento, na ordem do design: contestação,
 * estorno, estorno parcial, baixa manual, aprovado, pendente, recusa avisada. A dica de recusa
 * (aviso do Asaas) nunca aprova nada nem desfaz uma parcela confirmada.
 */
export function acaoDoAsaas(
  pagamentos: PagamentoAsaas[],
  opcoes: { recusaAvisada?: boolean } = {},
): AcaoDoAsaas {
  const status = pagamentos.map((p) => p.status);
  if (status.length === 0) return { acao: "nada", status: "vazio" };
  if (status.some((s) => CONTESTACAO.has(s)))
    return { acao: "reter", alerta: "contestacao" };
  if (status.some((s) => ESTORNO.has(s))) return { acao: "estorno" };
  if (pagamentos.some((p) => (p.refunds?.length ?? 0) > 0))
    return { acao: "reter", alerta: "estorno_parcial" };
  if (status.includes("RECEIVED_IN_CASH"))
    return { acao: "reter", alerta: "baixa_manual" };
  if (status.every((s) => CONFIRMADO.has(s))) return { acao: "aprovar" };
  if (status.some((s) => PENDENTE.has(s)))
    return opcoes.recusaAvisada && !status.some((s) => CONFIRMADO.has(s))
      ? { acao: "recusado" }
      : { acao: "pendente" };
  if (opcoes.recusaAvisada && !status.some((s) => CONFIRMADO.has(s)))
    return { acao: "recusado" };
  return { acao: "nada", status: status.join(",").slice(0, 64) };
}

/** Reais da API (número com casas) para centavos, sem o erro do ponto flutuante. */
export function emCentavos(reais: number): number {
  return Math.round(reais * 100);
}

/** Soma das parcelas em centavos: 155,67 + 155,67 + 155,66 = 46700. */
export function somaEmCentavos(valores: number[]): number {
  return valores.reduce((t, v) => t + emCentavos(v), 0);
}

/** Centavos para reais com 2 casas, como a API espera. */
export function emReais(centavos: number): number {
  return Math.round(centavos) / 100;
}

/** Só os dígitos do CPF. */
export function soDigitos(texto: string): string {
  return texto.replace(/\D/g, "");
}

/** CPF com 11 dígitos e dígitos verificadores certos; 11 iguais não vale. */
export function cpfValido(entrada: string): boolean {
  const cpf = soDigitos(entrada);
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  const digito = (n: number) => {
    let soma = 0;
    for (let i = 0; i < n; i++) soma += Number(cpf[i]) * (n + 1 - i);
    const r = (soma * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return digito(9) === Number(cpf[9]) && digito(10) === Number(cpf[10]);
}

/** "123.456.789-09" enquanto digita. */
export function mascararCpf(entrada: string): string {
  const d = soDigitos(entrada).slice(0, 11);
  return d
    .replace(/^(\d{3})(\d)/, "$1.$2")
    .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d{1,2})$/, ".$1-$2");
}

/** Nome completo: 2 a 100 caracteres, ao menos 2 palavras. */
export function nomeValido(entrada: string): string | null {
  const nome = entrada.trim().replace(/\s+/g, " ");
  if (nome.length < 2 || nome.length > 100) return null;
  return nome.split(" ").filter((p) => p.length > 0).length >= 2 ? nome : null;
}

/** "gustavo@gmail.com" → "gu•••@gmail.com". */
export function mascararEmail(email: string): string {
  const arroba = email.lastIndexOf("@");
  if (arroba < 1) return "•••";
  return `${email.slice(0, Math.min(2, arroba))}•••${email.slice(arroba)}`;
}

/** E-mail aceito pela compra: minúsculo, sem espaços, com cara de e-mail. */
export function emailDaCompra(entrada: string): string | null {
  const email = entrada.trim().toLowerCase();
  if (email.length < 3 || email.length > 254 || /\s/.test(email)) return null;
  return /^[^@]+@[^@]+\.[a-z]{2,}$/.test(email) ? email : null;
}

// Erros comuns de digitação nos domínios mais usados no Brasil (CUJ 6).
const DOMINIOS: Record<string, string> = {
  "gmial.com": "gmail.com",
  "gmai.com": "gmail.com",
  "gmal.com": "gmail.com",
  "gamil.com": "gmail.com",
  "gnail.com": "gmail.com",
  "gmaill.com": "gmail.com",
  "gmail.co": "gmail.com",
  "gmail.con": "gmail.com",
  "gmail.cm": "gmail.com",
  "gmail.om": "gmail.com",
  "gmail.com.br": "gmail.com",
  "hotmial.com": "hotmail.com",
  "hotmal.com": "hotmail.com",
  "hotmai.com": "hotmail.com",
  "hotamil.com": "hotmail.com",
  "homail.com": "hotmail.com",
  "hotmail.co": "hotmail.com",
  "hotmail.con": "hotmail.com",
  "outlok.com": "outlook.com",
  "outllok.com": "outlook.com",
  "otlook.com": "outlook.com",
  "outlook.co": "outlook.com",
  "outlook.con": "outlook.com",
  "yaho.com": "yahoo.com",
  "yahooo.com": "yahoo.com",
  "yahoo.com.b": "yahoo.com.br",
  "yaho.com.br": "yahoo.com.br",
  "iclod.com": "icloud.com",
  "icoud.com": "icloud.com",
  "icloud.co": "icloud.com",
  "uol.com.b": "uol.com.br",
  "bol.com.b": "bol.com.br",
};

/** "fulano@gmial.com" → "fulano@gmail.com". null se não houver o que sugerir. */
export function sugerirDominio(email: string): string | null {
  const limpo = email.trim().toLowerCase();
  const arroba = limpo.lastIndexOf("@");
  if (arroba < 1) return null;
  const certo = DOMINIOS[limpo.slice(arroba + 1)];
  return certo ? `${limpo.slice(0, arroba)}@${certo}` : null;
}

export type EstadoDaTela =
  | "escolher"
  | "pix"
  | "conferindo_cartao"
  | "pronto"
  | "nao_passou"
  | "conferindo"
  | "outro_aparelho"
  | "esperando";

/**
 * Qual dos estados de `/comprar/{compra}` mostrar. Sem o cookie do dono, só o estado, sem
 * botões (CUJ 8).
 */
export function estadoDaTela(
  c: {
    estado: PagamentoEstado;
    pixAtivo: boolean;
    checkoutAtivo: boolean;
    temCobranca: boolean;
  },
  dono: boolean,
): EstadoDaTela {
  if (c.estado === "aprovado") return "pronto";
  if (c.estado === "retido" || c.estado === "estornado") return "conferindo";
  if (!dono)
    return c.temCobranca || c.estado === "pendente"
      ? "esperando"
      : "outro_aparelho";
  if (c.estado === "recusado") return "nao_passou";
  if (c.estado === "pendente") return c.pixAtivo ? "pix" : "conferindo_cartao";
  if (c.pixAtivo) return "pix";
  if (c.checkoutAtivo) return "conferindo_cartao";
  return "escolher";
}

/** "Vence em" do Pix: daqui a `dias` dias, no fuso de São Paulo (AAAA-MM-DD). */
export function dataDeVencimento(agora: Date, dias: number): string {
  const sp = new Date(agora.getTime() - 3 * 60 * 60 * 1000 + dias * 86_400_000);
  return sp.toISOString().slice(0, 10);
}
