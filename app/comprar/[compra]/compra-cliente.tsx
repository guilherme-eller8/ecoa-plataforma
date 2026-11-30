"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  TelaCompra,
  type PropsTelaCompra,
} from "@/components/telas/tela-compra";
import { COMPRA_ATUALIZA_S, COMPRA_ESPERA_MAX_MIN } from "@/lib/config";
import type { EstadoDaTela } from "@/lib/pagamento/estado";
import { clienteNavegador } from "@/lib/supabase/navegador";

const ESPERANDO: EstadoDaTela[] = ["pix", "conferindo_cartao", "esperando"];

type Props = Omit<PropsTelaCompra, "entrarComGoogle" | "esperouDemais"> & {
  verEstado: () => Promise<EstadoDaTela | null>;
};

/**
 * Liga a tela ao servidor: enquanto espera o pagamento, pergunta o estado a cada 4 s e recarrega
 * a página quando ele muda. Depois de 10 min, para e diz que pode fechar.
 */
export function CompraCliente({ verEstado, ...props }: Props) {
  const router = useRouter();
  const [esperouDemais, setEsperouDemais] = useState(false);
  const inicio = useRef(Date.now());

  useEffect(() => {
    if (!ESPERANDO.includes(props.estado)) return;
    inicio.current = Date.now();
    setEsperouDemais(false);
    let ativo = true;
    const id = window.setInterval(async () => {
      if (Date.now() - inicio.current > COMPRA_ESPERA_MAX_MIN * 60_000) {
        window.clearInterval(id);
        if (ativo) setEsperouDemais(true);
        return;
      }
      const novo = await verEstado().catch(() => null);
      if (ativo && novo && novo !== props.estado) router.refresh();
    }, COMPRA_ATUALIZA_S * 1000);
    return () => {
      ativo = false;
      window.clearInterval(id);
    };
  }, [props.estado, verEstado, router]);

  return (
    <TelaCompra
      {...props}
      esperouDemais={esperouDemais}
      entrarComGoogle={async () => {
        await clienteNavegador().auth.signInWithOAuth({
          provider: "google",
          options: { redirectTo: `${window.location.origin}/auth/callback` },
        });
      }}
    />
  );
}
