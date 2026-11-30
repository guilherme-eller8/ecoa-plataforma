import "server-only";
// Leituras e funções do banco que a compra usa, sempre com a chave secreta (payments e
// payment_attempts não têm política: T60). Os testes trocam esta peça por uma sobre o PGlite.
import { clienteAdmin } from "@/lib/supabase/admin";
import type { BancoCompra, Compra } from "./processar";

const COLUNAS =
  "id, ambiente, estado, email, valor_centavos, book_id, dono_hash, asaas_cliente_id, asaas_pix_id, asaas_pix_expira_em, asaas_checkout_id, asaas_checkout_expira_em, alertas, alertas_enviados, acesso_enviado_em, acesso_tentativas";

export class ErroBanco extends Error {
  constructor(codigo: string) {
    super(codigo);
    this.name = "ErroBanco";
  }
}

/** Código do `raise exception` (ex.: compra_teto_email), ou "banco" se não for um nosso. */
function codigo(mensagem: string | undefined) {
  return mensagem && /^[a-z_]{3,40}$/.test(mensagem) ? mensagem : "banco";
}

export function bancoReal(): BancoCompra {
  const db = clienteAdmin();
  return {
    async compra(id) {
      const { data, error } = await db
        .from("payments")
        .select(COLUNAS)
        .eq("id", id)
        .maybeSingle();
      if (error) throw new ErroBanco("ler_compra");
      return (data as Compra | null) ?? null;
    },
    async compraDaTentativa(asaasId) {
      const { data, error } = await db
        .from("payment_attempts")
        .select("compra_id")
        .eq("asaas_id", asaasId)
        .maybeSingle();
      if (error) throw new ErroBanco("ler_tentativa");
      return data?.compra_id ?? null;
    },
    async tentativas(compra) {
      const { data, error } = await db
        .from("payment_attempts")
        .select("asaas_id, tipo, expira_em, criado_em")
        .eq("compra_id", compra)
        .order("criado_em");
      if (error) throw new ErroBanco("ler_tentativas");
      return data ?? [];
    },
    async rpc(nome, args) {
      const { data, error } = await db.rpc(nome as never, args as never);
      if (error) throw new ErroBanco(codigo(error.message));
      return data as never;
    },
  };
}
