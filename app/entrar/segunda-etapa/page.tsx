import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { TelaSegundaEtapa } from "@/components/telas/tela-segunda-etapa";
import { voltaDoAdmin } from "@/lib/acesso-admin";
import { usuarioAtual } from "@/lib/sessao";
import { clienteSessao } from "@/lib/supabase/servidor";
import { comecarCadastro, confirmarCadastro, entrarComCodigo } from "./acoes";

export const metadata: Metadata = {
  title: "Código de acesso · Ecoa Memórias",
  robots: { index: false, follow: false },
};

export default function PaginaSegundaEtapa({
  searchParams,
}: PageProps<"/entrar/segunda-etapa">) {
  return (
    <Suspense>
      {searchParams.then((busca) => (
        <SegundaEtapa
          volta={voltaDoAdmin(
            typeof busca.volta === "string" ? busca.volta : null,
          )}
        />
      ))}
    </Suspense>
  );
}

async function SegundaEtapa({ volta }: { volta: string }) {
  const usuario = await usuarioAtual();
  if (!usuario) redirect("/entrar");
  if (usuario.ehAdmin) redirect(volta); // já está com a segunda etapa
  if (!usuario.faltaSegundaEtapa) notFound(); // só o admin tem esta tela
  const { data } = await (await clienteSessao()).auth.mfa.listFactors();
  const cadastrado = Boolean(data?.totp.some((f) => f.status === "verified"));
  return (
    <TelaSegundaEtapa
      modo={cadastrado ? "codigo" : "cadastrar"}
      acoes={{
        comecarCadastro,
        confirmarCadastro: confirmarCadastro.bind(null, volta),
        entrarComCodigo: entrarComCodigo.bind(null, volta),
      }}
    />
  );
}
