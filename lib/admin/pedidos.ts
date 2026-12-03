// Pedidos do titular no admin (S6, T71): rótulos, prazo e destaque. Puro e testado.
// O prazo vem do banco (`admin_pedidos_titular`, chegada + 15 dias, ou + 5 no arrependimento);
// aqui só se decide como ele aparece.
import { ALERTA_TITULAR_DIAS } from "@/lib/config";
import type {
  DesfechoTitular,
  TipoPedidoTitular,
  VerificacaoTitular,
} from "@/lib/supabase/tipos";

export const TIPOS_DE_PEDIDO: Record<TipoPedidoTitular, string> = {
  acesso: "Acesso ou confirmação",
  correcao: "Correção",
  exclusao: "Exclusão",
  portabilidade: "Cópia dos dados",
  informacao: "Informação",
  revogacao: "Revogação do sim",
  oposicao: "Oposição",
  arrependimento: "Arrependimento da compra",
};

/** Os que /admin/pedidos registra: exclusão de livro e revogação ficam em Exclusões. */
export const TIPOS_DO_FORMULARIO = (
  Object.keys(TIPOS_DE_PEDIDO) as TipoPedidoTitular[]
).filter((t) => t !== "revogacao");

export const VERIFICACOES: Record<VerificacaoTitular, string> = {
  dado_do_livro: "Confirmou um dado do livro",
  responsavel: "O responsável confirmou",
  documento: "Mostrou documento",
};

export const DESFECHOS: Record<DesfechoTitular, string> = {
  atendido: "Atendido",
  cancelado: "Cancelado",
  recusado: "Recusado",
};

/** Exclusão por e-mail exige dizer como a pessoa foi confirmada (roteiro 1). */
export function pedeVerificacao(tipo: TipoPedidoTitular): boolean {
  return tipo === "exclusao";
}

const DIA_MS = 86_400_000;

/** Dias inteiros até o prazo (negativo = venceu), contados no calendário de São Paulo. */
export function diasAte(prazoIso: string, agora = Date.now()): number {
  const dia = (ms: number) => {
    const [a, m, d] = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Sao_Paulo",
    })
      .format(new Date(ms))
      .split("-")
      .map(Number);
    return Date.UTC(a, m - 1, d) / DIA_MS;
  };
  return dia(Date.parse(prazoIso)) - dia(agora);
}

export function frasePrazo(dias: number): string {
  if (dias === 0) return "vence hoje";
  if (dias === 1) return "vence amanhã";
  if (dias > 1) return `vence em ${dias} dias`;
  if (dias === -1) return "venceu há 1 dia";
  return `venceu há ${-dias} dias`;
}

/** Destaque: vence em até ALERTA_TITULAR_DIAS ou já venceu. */
export function emDestaque(dias: number): boolean {
  return dias <= ALERTA_TITULAR_DIAS;
}

export type PedidoDoBanco = {
  id: string;
  tipo: TipoPedidoTitular;
  origem: "app" | "email";
  livro_id: string | null;
  chegou_em: string;
  prazo_em: string;
  desfecho: DesfechoTitular | null;
  respondido_em: string | null;
};

export type PedidoDaTela = {
  id: string;
  tipo: TipoPedidoTitular;
  origem: "app" | "email";
  livro: string | null;
  chegouEm: string;
  prazoEm: string;
  dias: number;
  destaque: boolean;
  desfecho: DesfechoTitular | null;
  respondidoEm: string | null;
  /** Exclusão de livro fecha sozinha no fim do job: sem botão Respondido. */
  fechaSozinho: boolean;
};

/** Abertos pelo prazo (o mais urgente primeiro); respondidos do mais recente ao mais antigo. */
export function paraTela(
  pedidos: PedidoDoBanco[],
  agora = Date.now(),
): { abertos: PedidoDaTela[]; respondidos: PedidoDaTela[] } {
  const linhas = pedidos.map((p) => {
    const dias = diasAte(p.prazo_em, agora);
    return {
      id: p.id,
      tipo: p.tipo,
      origem: p.origem,
      livro: p.livro_id,
      chegouEm: p.chegou_em,
      prazoEm: p.prazo_em,
      dias,
      destaque: !p.desfecho && emDestaque(dias),
      desfecho: p.desfecho,
      respondidoEm: p.respondido_em,
      fechaSozinho: p.tipo === "exclusao" && p.livro_id !== null,
    };
  });
  return {
    abertos: linhas
      .filter((p) => !p.desfecho)
      .sort((a, b) => a.prazoEm.localeCompare(b.prazoEm)),
    respondidos: linhas
      .filter((p) => p.desfecho)
      .sort((a, b) =>
        (b.respondidoEm ?? "").localeCompare(a.respondidoEm ?? ""),
      ),
  };
}

/** Quantos abertos vencem em até ALERTA_TITULAR_DIAS (ou já venceram): o link da home do admin. */
export function contarUrgentes(
  pedidos: Pick<PedidoDoBanco, "prazo_em" | "desfecho">[],
  agora = Date.now(),
): number {
  return pedidos.filter(
    (p) => !p.desfecho && emDestaque(diasAte(p.prazo_em, agora)),
  ).length;
}

/**
 * "2026-12-03" (o dia que o admin escolheu) → começo daquele dia em São Paulo, para o banco.
 * Começo do dia: escolher hoje nunca cai no futuro. null = data inválida.
 */
export function chegadaDoDia(dia: string, agora = Date.now()): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) return null;
  const ms = Date.parse(`${dia}T00:00:00-03:00`);
  if (Number.isNaN(ms) || ms > agora) return null;
  return new Date(ms).toISOString();
}

/** Hoje no calendário de São Paulo, como o input de data espera. */
export function hojeEmSaoPaulo(agora = Date.now()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
  }).format(new Date(agora));
}
