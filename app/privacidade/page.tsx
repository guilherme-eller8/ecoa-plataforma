import type { Metadata } from "next";
import { TelaDocumento } from "@/components/telas/tela-documento";
import { documentosAtuais } from "@/lib/termos";
import { CONTROLADOR } from "@/lib/termos/controlador";

export const metadata: Metadata = {
  title: "Política de privacidade · Ecoa Memórias",
};

// Pública, sem login (P85). As portas sem login (autor, causo, mensagem) linkam aqui.
export default function PaginaPrivacidade() {
  const d = documentosAtuais();
  return (
    <TelaDocumento
      titulo="Política de privacidade"
      versao={d.versao}
      data={d.data}
      secoes={d.privacidade}
      outro={{ titulo: "Termos de uso", href: "/termos" }}
      controlador={CONTROLADOR}
    />
  );
}
