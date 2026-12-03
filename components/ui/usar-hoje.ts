"use client";

// "Hoje" no calendário de São Paulo, só no navegador: no prerender (cacheComponents) a data não
// pode ser lida, então o servidor devolve "" e o aparelho preenche ao hidratar.
import { useSyncExternalStore } from "react";
import { hojeEmSaoPaulo } from "@/lib/admin/pedidos";

const nada = () => () => {};

export function useHoje(): string {
  return useSyncExternalStore(
    nada,
    () => hojeEmSaoPaulo(),
    () => "",
  );
}
