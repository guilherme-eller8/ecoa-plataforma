import type { Metadata } from "next";
import { TelaDocumento } from "@/components/telas/tela-documento";
import { documentosAtuais } from "@/lib/termos";
import { controlador } from "@/lib/termos/controlador";

export const metadata: Metadata = { title: "Termos de uso · Ecoa Memórias" };

// Pública, sem login (P85). A landing linka no rodapé.
export default function PaginaTermos() {
  const d = documentosAtuais();
  return (
    <TelaDocumento
      titulo="Termos de uso"
      versao={d.versao}
      data={d.data}
      secoes={d.termos}
      outro={{ titulo: "Política de privacidade", href: "/privacidade" }}
      controlador={controlador()}
    />
  );
}
