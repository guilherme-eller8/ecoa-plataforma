import "server-only";
// Conferência das compras a cada 10 min (T60): cobre aviso perdido, fila pausada, app fora do ar,
// Pix pago tarde e e-mail ou alerta que não saiu. "Só produção" vem de inngestAtendeAqui (T57).
// Os passos devolvem só ids e números (T36).
import { cron } from "inngest";
import { registrarEvento } from "@/lib/eventos";
import { tipoDoErro } from "@/lib/erros-servidor";
import { pagamentoReal } from "@/lib/pagamento/dependencias";
import { consultarCompra, cuidarDaCompra } from "@/lib/pagamento/processar";
import { clienteAdmin } from "@/lib/supabase/admin";
import { inngest } from "./cliente";

export const conferirComprasFn = inngest.createFunction(
  {
    id: "compras-conferir",
    name: "Conferência das compras (Asaas)",
    triggers: [cron("*/10 * * * *")],
    retries: 1,
    checkpointing: false,
  },
  async ({ step }) => {
    const ids = await step.run("listar", async () => {
      const p = pagamentoReal();
      if (!p) return [] as { id: string; estado: string }[];
      const { data, error } = await clienteAdmin().rpc(
        "compras_para_conferir",
        {
          p_ambiente: p.env.modo,
        },
      );
      if (error) throw new Error("compras_para_conferir");
      return (data ?? []).map((c) => ({ id: c.id, estado: c.estado }));
    });

    let falhas = 0;
    for (const c of ids) {
      const ok = await step.run(`compra-${c.id}`, async () => {
        const p = pagamentoReal();
        if (!p) return false;
        try {
          if (
            c.estado === "criado" ||
            c.estado === "pendente" ||
            c.estado === "recusado"
          )
            await consultarCompra(c.id, p.deps);
          else await cuidarDaCompra(c.id, p.deps);
          return true;
        } catch (e) {
          await registrarEvento({
            quem: null,
            papel: "sistema",
            acao: "erro_servidor",
            livro: null,
            detalhes: {
              rota: "/inngest/compras-conferir",
              tipo: tipoDoErro(e),
              digest: "",
            },
          });
          return false;
        }
      });
      if (!ok) falhas++;
    }
    return { compras: ids.length, falhas };
  },
);
