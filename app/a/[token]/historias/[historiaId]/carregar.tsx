import "server-only";
import { redirect } from "next/navigation";
import { TelaAutorInvalido } from "@/components/telas/tela-autor";
import {
  TelaAutorHistoria,
  TelaAutorHistoriaInexistente,
} from "@/components/telas/tela-autor-historia";
import { historiaDoAutor } from "@/lib/autor/historias";
import { paginaDoAutor } from "@/lib/autor/pagina";
import { acoesDoAutor, corrigirDoAutor } from "../../acoes-ligadas";

// A mesma leitura para ler/corrigir e para complementar (P91 a P93).
export async function HistoriaDoAutor({
  token,
  historiaId,
  modo,
}: {
  token: string;
  historiaId: string;
  modo: "ler" | "complementar";
}) {
  const pagina = await paginaDoAutor(token);
  if (!pagina) return <TelaAutorInvalido />;
  if (!pagina.consentiu) redirect(`/a/${encodeURIComponent(token)}`);
  const historia = await historiaDoAutor(token, historiaId);
  if (!historia) return <TelaAutorInvalido />;
  if (historia === "inexistente")
    return <TelaAutorHistoriaInexistente token={token} />;
  return (
    <TelaAutorHistoria
      token={token}
      historia={historia}
      modo={modo}
      corrigir={corrigirDoAutor(token)}
      acoes={acoesDoAutor(token)}
    />
  );
}
