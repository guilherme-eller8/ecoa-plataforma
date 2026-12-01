// Baixar tudo (P86, T63): partição pura e estável dos arquivos em partes de até um teto.
// A mesma lista, na mesma ordem, dá sempre as mesmas partes; o hash da lista vai no link,
// para a rota recusar se algo chegou entre a página e o download (409).
import { createHash } from "node:crypto";

export type ArquivoDoPacote = {
  bucket: "audios" | "acervo" | "causos" | "mensagens";
  caminho: string; // no Storage (livros/{id}/...)
  nome: string; // dentro do zip, já limpo e sem colisão
  bytes: number;
};

export type TextoDoPacote = { nome: string; conteudo: string };

export type Parte = {
  numero: number;
  arquivos: ArquivoDoPacote[];
  bytes: number;
};

/** Ordem estável: bucket e caminho. */
export function ordenar(arquivos: ArquivoDoPacote[]): ArquivoDoPacote[] {
  return [...arquivos].sort((a, b) =>
    a.bucket === b.bucket
      ? a.caminho.localeCompare(b.caminho)
      : a.bucket.localeCompare(b.bucket),
  );
}

/**
 * Corta ao passar do teto. Arquivo maior que o teto vai sozinho (não acontece com áudio de até
 * 50 MB e teto de 200 MB, mas a partição não quebra). Sempre há ao menos 1 parte: ela leva os
 * textos, mesmo sem nenhum arquivo.
 */
export function dividirEmPartes(
  arquivos: ArquivoDoPacote[],
  tetoBytes: number,
): Parte[] {
  const partes: Parte[] = [{ numero: 1, arquivos: [], bytes: 0 }];
  for (const a of ordenar(arquivos)) {
    let atual = partes[partes.length - 1];
    if (atual.arquivos.length > 0 && atual.bytes + a.bytes > tetoBytes) {
      atual = { numero: partes.length + 1, arquivos: [], bytes: 0 };
      partes.push(atual);
    }
    atual.arquivos.push(a);
    atual.bytes += a.bytes;
  }
  return partes;
}

/** 16 hex da lista (caminho e tamanho): muda se qualquer arquivo entra, sai ou muda. */
export function hashDaLista(arquivos: ArquivoDoPacote[]): string {
  const h = createHash("sha256");
  for (const a of ordenar(arquivos))
    h.update(`${a.bucket}/${a.caminho}:${a.bytes}\n`);
  return h.digest("hex").slice(0, 16);
}

/** "180 MB", "3,4 MB", "820 KB" */
export function tamanhoLegivel(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  if (mb >= 10) return `${Math.round(mb)} MB`;
  if (mb >= 1) return `${mb.toFixed(1).replace(".", ",")} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
