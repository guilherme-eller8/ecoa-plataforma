// Copia um lote do Storage para o R2 (S1), com md5 conferido pelo R2 e sha256 guardado nos
// metadados para o ensaio de restauração. Dependências injetadas para o teste.
import { createHash } from "node:crypto";
import type { Armazem } from "./r2";
import type { ItemCopia } from "./plano";

export type DepsCopia = {
  /** Bytes do Storage, ou null se o arquivo sumiu entre a lista e a cópia. */
  baixar: (
    bucket: string,
    nome: string,
  ) => Promise<{ bytes: Uint8Array; tipo: string } | null>;
  r2: Armazem;
};

export function hashes(bytes: Uint8Array) {
  return {
    md5: createHash("md5").update(bytes).digest("base64"),
    sha256: createHash("sha256").update(bytes).digest("hex"),
  };
}

export type ResultadoLote = {
  copiados: number;
  bytes: number;
  sumiram: number;
};

export async function copiarLote(
  deps: DepsCopia,
  itens: ItemCopia[],
): Promise<ResultadoLote> {
  const r: ResultadoLote = { copiados: 0, bytes: 0, sumiram: 0 };
  for (const item of itens) {
    const arquivo = await deps.baixar(item.bucket, item.nome);
    if (!arquivo) {
      r.sumiram++; // apagado depois da lista (exclusão, rascunho vencido): nada a copiar
      continue;
    }
    const { md5, sha256 } = hashes(arquivo.bytes);
    await deps.r2.gravar(item.chave, arquivo.bytes, {
      tipo: arquivo.tipo || "application/octet-stream",
      md5,
      sha256,
    });
    r.copiados++;
    r.bytes += arquivo.bytes.length;
  }
  return r;
}

export type ResultadoEnsaio = {
  conferidos: number;
  divergentes: string[];
  semHash: number;
};

/** Ensaio: baixa cada cópia e confere o sha256 contra o que foi gravado e contra o Storage. */
export async function conferirCopias(
  deps: DepsCopia,
  itens: { chave: string; bucket: string; nome: string }[],
): Promise<ResultadoEnsaio> {
  const r: ResultadoEnsaio = { conferidos: 0, divergentes: [], semHash: 0 };
  for (const item of itens) {
    const copia = await deps.r2.ler(item.chave);
    const hashCopia = hashes(copia.bytes).sha256;
    if (!copia.sha256) r.semHash++;
    else if (copia.sha256 !== hashCopia) {
      r.divergentes.push(item.chave);
      continue;
    }
    const original = await deps.baixar(item.bucket, item.nome);
    if (original && hashes(original.bytes).sha256 !== hashCopia) {
      r.divergentes.push(item.chave);
      continue;
    }
    r.conferidos++;
  }
  return r;
}
