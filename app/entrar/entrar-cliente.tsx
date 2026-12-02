"use client";

import { useSearchParams } from "next/navigation";
import { TelaEntrar } from "@/components/telas/tela-entrar";
import { clienteNavegador } from "@/lib/supabase/navegador";
import { pedirLink } from "./acoes";

export function EntrarCliente({ siteKey }: { siteKey?: string }) {
  const erro = useSearchParams().get("erro");
  return (
    <TelaEntrar
      erro={erro}
      siteKey={siteKey}
      pedirLink={pedirLink}
      entrarComGoogle={async () => {
        await clienteNavegador().auth.signInWithOAuth({
          provider: "google",
          options: { redirectTo: `${window.location.origin}/auth/callback` },
        });
      }}
    />
  );
}
