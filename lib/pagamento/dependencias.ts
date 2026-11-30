import "server-only";
// As peças reais de processarPagamento: Asaas com a nossa chave, banco pela chave secreta,
// conta, e-mail de acesso, alerta e evento. null se faltar alguma variável do Asaas.
import { contaParaEmail, enviarAcesso } from "@/lib/acesso";
import { avisarAdminsDaCompra } from "@/lib/email/alerta";
import { envPagamento, type EnvPagamento } from "@/lib/env-pagamento";
import { registrarEvento } from "@/lib/eventos";
import { clienteAdmin } from "@/lib/supabase/admin";
import { criarClienteAsaas, type ClienteAsaas } from "./asaas";
import { bancoReal } from "./banco";
import type { Dependencias } from "./processar";

export type Pagamento = {
  env: EnvPagamento;
  asaas: ClienteAsaas;
  deps: Dependencias;
};

export function pagamentoReal(): Pagamento | null {
  const env = envPagamento();
  if (!env) return null;
  const asaas = criarClienteAsaas(env);
  const db = clienteAdmin();
  return {
    env,
    asaas,
    deps: {
      ambiente: env.modo,
      banco: bancoReal(),
      asaas,
      contaParaEmail: (email) => contaParaEmail(email, db),
      enviarAcesso: (livro, opcoes) => enviarAcesso(livro, db, opcoes),
      avisar: avisarAdminsDaCompra,
      registrarEvento: (e) => registrarEvento(e),
    },
  };
}
