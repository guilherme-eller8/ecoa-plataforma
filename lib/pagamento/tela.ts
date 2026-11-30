import "server-only";
// Estado de /comprar/{compra} para a página e para a atualização a cada 4 s. Pede a consulta à
// API no máximo a cada 20 s por compra (a volta do Checkout cai aqui também); o estado vem do
// banco. Sem o cookie do dono, só o estado (CUJ 8).
import { COMPRA_CONSULTA_TELA_S } from "@/lib/config";
import { ErroAsaas } from "./asaas";
import { pagamentoReal, type Pagamento } from "./dependencias";
import { compraDoCookie } from "./dono";
import { donoConfere } from "./segredos";
import { estadoDaTela, type EstadoDaTela } from "./estado";
import { consultarCompra, type Compra } from "./processar";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export type Tela = {
  p: Pagamento;
  compra: Compra;
  dono: boolean;
  estado: EstadoDaTela;
};

export const ativo = (expira: string | null, folgaMin = 0) =>
  !!expira && Date.parse(expira) - folgaMin * 60_000 > Date.now();

export async function lerTela(compraId: string): Promise<Tela | null> {
  if (!UUID.test(compraId)) return null;
  // Cookie primeiro: dado do pedido, então nada daqui para baixo roda numa pré-renderização.
  const doCookie = await compraDoCookie();
  const p = pagamentoReal();
  if (!p) return null;
  let compra = await p.deps.banco.compra(compraId);
  if (!compra || compra.ambiente !== p.env.modo) return null;

  if (
    ["criado", "pendente", "recusado"].includes(compra.estado) &&
    (compra.asaas_pix_id || compra.asaas_checkout_id)
  ) {
    try {
      const pode = await p.deps.banco.rpc<boolean>("compra_pode_consultar", {
        p_compra: compra.id,
        p_segundos: COMPRA_CONSULTA_TELA_S,
      });
      if (pode) {
        await consultarCompra(compra.id, p.deps);
        compra = (await p.deps.banco.compra(compraId)) ?? compra;
      }
    } catch (e) {
      // A tela continua com o estado do banco; a conferência de 10 min repete.
      console.error("[comprar] consultar", {
        compra: compra.id,
        status: e instanceof ErroAsaas ? e.status : null,
      });
    }
  }

  const dono =
    !!doCookie &&
    doCookie.compra === compra.id &&
    donoConfere(doCookie.segredo, compra.dono_hash);
  const pixAtivo = !!compra.asaas_pix_id && ativo(compra.asaas_pix_expira_em);
  const checkoutAtivo =
    !!compra.asaas_checkout_id && ativo(compra.asaas_checkout_expira_em);
  return {
    p,
    compra,
    dono,
    estado: estadoDaTela(
      {
        estado: compra.estado,
        pixAtivo,
        checkoutAtivo,
        temCobranca: !!(compra.asaas_pix_id || compra.asaas_checkout_id),
      },
      dono,
    ),
  };
}
