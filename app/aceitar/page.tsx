import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { TelaAceitar } from "@/components/telas/tela-aceitar";
import { usuarioAtual } from "@/lib/sessao";
import { voltaSegura } from "@/lib/termos";
import { aceitouTermos } from "@/lib/termos/servidor";
import { aceitarTermos } from "./acoes";

export const metadata: Metadata = { title: "Termos · Ecoa Memórias" };

// Uma vez por versão dos termos, para quem já usava o app (P85). Sem sessão, o proxy manda
// para /entrar; quem já aceitou segue direto.
export default function PaginaAceitar({ searchParams }: PageProps<"/aceitar">) {
  return (
    <Suspense>
      {searchParams.then(({ volta }) => (
        <Aceitar
          volta={voltaSegura(typeof volta === "string" ? volta : null)}
        />
      ))}
    </Suspense>
  );
}

async function Aceitar({ volta }: { volta: string }) {
  const usuario = await usuarioAtual();
  if (!usuario) redirect("/entrar");
  if (await aceitouTermos()) redirect(volta);
  return <TelaAceitar aceitar={aceitarTermos.bind(null, volta)} />;
}
