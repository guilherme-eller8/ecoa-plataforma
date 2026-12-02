import type { Metadata } from "next";
import { Suspense } from "react";
import { chaveDoSite } from "@/lib/env-turnstile";
import { EntrarCliente } from "./entrar-cliente";

export const metadata: Metadata = { title: "Entrar · Ecoa Memórias" };

export default function PaginaEntrar() {
  return (
    <Suspense>
      <EntrarCliente siteKey={chaveDoSite()} />
    </Suspense>
  );
}
