// Termos e privacidade por versão (P85). A atual é a de TERMOS_VERSAO.
import { TERMOS_VERSAO } from "@/lib/config";
import type { Documentos } from "./tipos";
import { V1 } from "./v1";

export const VERSOES: Record<number, Documentos> = { 1: V1 };

export function documentosAtuais(): Documentos {
  const d = VERSOES[TERMOS_VERSAO];
  if (!d) throw new Error(`termos sem a versão ${TERMOS_VERSAO}`);
  return d;
}

/** `volta` do /aceitar: só a home ou uma página de livro, nunca outro site (sem open redirect). */
export function voltaSegura(volta: string | null | undefined): string {
  if (
    typeof volta === "string" &&
    /^\/(livro\/[0-9a-f-]{36}(\/[A-Za-z0-9_-]+)*)?$/.test(volta)
  )
    return volta;
  return "/";
}

export type { Documentos, Secao } from "./tipos";
