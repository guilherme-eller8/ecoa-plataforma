import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { TelaExclusoes } from "@/components/telas/tela-exclusoes";
import { usuarioAtual } from "@/lib/sessao";
import { clienteAdmin } from "@/lib/supabase/admin";
import {
  autorPediuParaParar,
  cancelarPedido,
  excluirAgora,
  registrarPedido,
} from "./acoes";

export const metadata: Metadata = {
  title: "Exclusões · Admin · Ecoa Memórias",
  robots: { index: false },
};

export default function PaginaExclusoes() {
  return (
    <Suspense>
      <Exclusoes />
    </Suspense>
  );
}

async function Exclusoes() {
  const usuario = await usuarioAtual();
  if (!usuario?.ehAdmin) notFound();
  const { data } = await clienteAdmin().rpc("admin_pedidos_exclusao");
  return (
    <TelaExclusoes
      pedidos={paraTela(data ?? [])}
      acoes={{
        registrarPedido,
        autorPediuParaParar,
        cancelarPedido,
        excluirAgora,
      }}
    />
  );
}

/** "pode" = a carência acabou (o banco confere de novo ao excluir). */
function paraTela(
  pedidos: {
    livro: string;
    origem: "app" | "admin";
    pedida_em: string;
    pode_em: string;
  }[],
  agora = Date.now(),
) {
  return pedidos.map((p) => ({
    livro: p.livro,
    origem: p.origem,
    pedidaEm: p.pedida_em,
    podeEm: p.pode_em,
    pode: Date.parse(p.pode_em) <= agora,
  }));
}
