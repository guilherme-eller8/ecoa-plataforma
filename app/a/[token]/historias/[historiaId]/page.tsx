import { Suspense } from "react";
import { HistoriaDoAutor } from "./carregar";

// Uma história no link do autor: ler e corrigir um parágrafo (P91, P92).
export default function PaginaHistoriaDoAutor({
  params,
}: PageProps<"/a/[token]/historias/[historiaId]">) {
  return (
    <Suspense>
      {params.then(({ token, historiaId }) => (
        <HistoriaDoAutor token={token} historiaId={historiaId} modo="ler" />
      ))}
    </Suspense>
  );
}
