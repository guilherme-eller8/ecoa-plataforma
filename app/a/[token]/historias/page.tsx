import { redirect } from "next/navigation";
import { Suspense } from "react";
import { TelaAutorInvalido } from "@/components/telas/tela-autor";
import { TelaAutorHistorias } from "@/components/telas/tela-autor-historias";
import { historiasDoAutor } from "@/lib/autor/historias";
import { paginaDoAutor } from "@/lib/autor/pagina";

// Minhas histórias (P91). Sem o sim atual do autor, volta ao início, onde ele é pedido.
export default function PaginaHistoriasDoAutor({
  params,
}: PageProps<"/a/[token]/historias">) {
  return (
    <Suspense>
      {params.then(({ token }) => (
        <Historias token={token} />
      ))}
    </Suspense>
  );
}

async function Historias({ token }: { token: string }) {
  const pagina = await paginaDoAutor(token);
  if (!pagina) return <TelaAutorInvalido />;
  if (!pagina.consentiu) redirect(`/a/${encodeURIComponent(token)}`);
  const historias = await historiasDoAutor(token);
  if (!historias) return <TelaAutorInvalido />;
  return <TelaAutorHistorias token={token} historias={historias} />;
}
