import type { Metadata } from "next";
import { Suspense } from "react";
import { TelaAdminPedidos } from "@/components/telas/tela-admin-pedidos";
import { paraTela } from "@/lib/admin/pedidos";
import { exigirAdmin } from "@/lib/sessao";
import { clienteAdmin } from "@/lib/supabase/admin";
import { registrarPedidoTitular, responderPedidoTitular } from "./acoes";

export const metadata: Metadata = {
  title: "Pedidos · Admin · Ecoa Memórias",
  robots: { index: false },
};

// Pedidos do titular (S6, T71): prova de que respondemos no prazo (LGPD art. 19, II).
export default function PaginaPedidos({
  searchParams,
}: PageProps<"/admin/pedidos">) {
  return (
    <Suspense>
      {searchParams.then(({ todos }) => (
        <Pedidos todos={todos === "1"} />
      ))}
    </Suspense>
  );
}

async function Pedidos({ todos }: { todos: boolean }) {
  await exigirAdmin();
  const { data, error } = await clienteAdmin().rpc("admin_pedidos_titular", {
    p_todos: todos,
  });
  if (error) throw new Error("Não deu para carregar os pedidos.");
  const { abertos, respondidos } = paraTela(data ?? []);
  return (
    <TelaAdminPedidos
      abertos={abertos}
      respondidos={respondidos}
      todos={todos}
      acoes={{
        registrar: registrarPedidoTitular,
        responder: responderPedidoTitular,
      }}
    />
  );
}
