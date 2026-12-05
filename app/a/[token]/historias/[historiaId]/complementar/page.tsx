import { Suspense } from "react";
import { HistoriaDoAutor } from "../carregar";

// Complementar uma história pronta (P93): grava até 30 min; a família confere a proposta.
export default function PaginaComplementarDoAutor({
  params,
}: PageProps<"/a/[token]/historias/[historiaId]/complementar">) {
  return (
    <Suspense>
      {params.then(({ token, historiaId }) => (
        <HistoriaDoAutor
          token={token}
          historiaId={historiaId}
          modo="complementar"
        />
      ))}
    </Suspense>
  );
}
