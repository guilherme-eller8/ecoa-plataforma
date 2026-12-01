import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { TelaBaixar } from "@/components/telas/tela-baixar";
import { livroDaPagina, nomeDoAutor } from "@/lib/livro/acesso";
import { montarPacote } from "@/lib/pacote/dados";
import { tamanhoLegivel } from "@/lib/pacote/partes";

export const metadata: Metadata = { title: "Baixar tudo · Ecoa Memórias" };

// Baixar tudo (P86): só o responsável. A página calcula as partes; cada link leva o hash da
// lista, e a rota recusa se algo mudou no meio (T63).
export default function PaginaBaixar({
  params,
}: PageProps<"/livro/[id]/baixar">) {
  return (
    <Suspense>
      {params.then(({ id }) => (
        <Baixar id={id} />
      ))}
    </Suspense>
  );
}

async function Baixar({ id }: { id: string }) {
  const { usuario, livro } = await livroDaPagina(id);
  if (livro.papel !== "responsavel") notFound();
  const pacote = await montarPacote(livro, usuario);
  const vazio =
    pacote.partes.length === 1 && pacote.partes[0].arquivos.length === 0;
  return (
    <TelaBaixar
      livroId={livro.id}
      autor={nomeDoAutor(livro)}
      partes={
        vazio
          ? []
          : pacote.partes.map((p) => ({
              numero: p.numero,
              tamanho: tamanhoLegivel(p.bytes),
              href: `/livro/${livro.id}/baixar/${p.numero}?lista=${pacote.hash}`,
            }))
      }
    />
  );
}
