import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PRECO_PLANO } from "@/lib/config";
import { ErroAsaas } from "@/lib/pagamento/asaas";
import { mascararEmail } from "@/lib/pagamento/estado";
import { lerTela } from "@/lib/pagamento/tela";
import { gerarPix, pagarComCartao, verEstado } from "./acoes";
import { CompraCliente } from "./compra-cliente";

// Sem cache nem índice: o proxy põe no-store, noindex e no-referrer (lib/rotas.ts).
export const metadata: Metadata = {
  title: "Pagamento · Ecoa Memórias",
  robots: { index: false, follow: false },
};

export default function PaginaCompra({
  params,
}: PageProps<"/comprar/[compra]">) {
  return (
    <Suspense>
      {params.then(({ compra }) => (
        <Compra id={compra} />
      ))}
    </Suspense>
  );
}

async function Compra({ id }: { id: string }) {
  const tela = await lerTela(id);
  if (!tela) notFound();
  const { compra, dono, estado, p } = tela;

  // O QR não é guardado: é buscado ao abrir a tela, só para o dono.
  let qr: { imagem: string; codigo: string } | null = null;
  if (dono && estado === "pix" && compra.asaas_pix_id) {
    try {
      qr = await p.asaas.qrDoPix(compra.asaas_pix_id);
    } catch (e) {
      console.error("[comprar] qr", {
        compra: compra.id,
        status: e instanceof ErroAsaas ? e.status : null,
      });
    }
  }

  return (
    <CompraCliente
      estado={estado}
      modoTeste={p.env.modo === "sandbox"}
      preco={`R$ ${PRECO_PLANO}`}
      emailMascarado={dono ? mascararEmail(compra.email) : null}
      qr={qr}
      gerarPix={dono ? gerarPix.bind(null, compra.id) : undefined}
      pagarComCartao={dono ? pagarComCartao.bind(null, compra.id) : undefined}
      verEstado={verEstado.bind(null, compra.id)}
    />
  );
}
