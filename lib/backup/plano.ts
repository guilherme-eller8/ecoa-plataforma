// Plano da cópia no R2 (S1). Puro e testado: o que copiar, em que lotes, e o que apagar da
// cópia depois de uma exclusão por pedido (LGPD). Nada aqui fala com rede.
//
// Chave no R2: {bucket}/{caminho no Storage}. A trava do bucket recusa regravar uma chave, então
// um arquivo que mudou de tamanho no mesmo caminho (recorte do QR, upload repetido) ganha uma
// chave com versão: {bucket}/{caminho}@{updated_at em ms}. A restauração usa a mais nova.

export type ObjetoOrigem = {
  bucket: string;
  nome: string;
  tamanho: number;
  atualizadoEm: string; // ISO
};

export type ObjetoCopia = { chave: string; tamanho: number; gravadoEm: string };

export type ItemCopia = {
  bucket: string;
  nome: string;
  chave: string;
  tamanho: number;
  atualizadoEm: string;
};

/** Pasta das marcas de livro excluído por pedido (fora de qualquer bucket do Storage). */
export const PASTA_EXCLUIDOS = "_excluidos/";

const SEP_VERSAO = "@";

export function chaveBase(o: { bucket: string; nome: string }): string {
  return `${o.bucket}/${o.nome}`;
}

export function chaveVersionada(o: ObjetoOrigem): string {
  return `${chaveBase(o)}${SEP_VERSAO}${Date.parse(o.atualizadoEm)}`;
}

/**
 * O que falta copiar. Já copiado = a chave base com o mesmo tamanho, ou a chave com versão
 * daquele updated_at. Chave base com outro tamanho = o arquivo mudou: vai com versão.
 */
export function planejarCopia(
  origem: ObjetoOrigem[],
  copias: ObjetoCopia[],
): ItemCopia[] {
  const tamanhoDe = new Map(copias.map((c) => [c.chave, c.tamanho]));
  const pendentes: ItemCopia[] = [];
  for (const o of origem) {
    const base = chaveBase(o);
    const naBase = tamanhoDe.get(base);
    if (naBase === undefined) {
      pendentes.push({ ...o, chave: base });
      continue;
    }
    if (naBase === o.tamanho) continue;
    const versionada = chaveVersionada(o);
    if (tamanhoDe.has(versionada)) continue;
    pendentes.push({ ...o, chave: versionada });
  }
  return pendentes;
}

/** Lotes de até `maxBytes` e `maxItens` (um arquivo maior que o teto vai sozinho). */
export function emLotes<T extends { tamanho: number }>(
  itens: T[],
  maxBytes: number,
  maxItens: number,
): T[][] {
  const lotes: T[][] = [];
  let atual: T[] = [];
  let bytes = 0;
  for (const item of itens) {
    if (
      atual.length &&
      (bytes + item.tamanho > maxBytes || atual.length >= maxItens)
    ) {
      lotes.push(atual);
      atual = [];
      bytes = 0;
    }
    atual.push(item);
    bytes += item.tamanho;
  }
  if (atual.length) lotes.push(atual);
  return lotes;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** O livro de uma chave {bucket}/livros/{id}/…, ou null (nunca adivinha). */
export function livroDaChave(chave: string): string | null {
  const partes = chave.split("/");
  if (partes.length < 4 || partes[1] !== "livros") return null;
  return UUID.test(partes[2]) ? partes[2] : null;
}

export function chaveDaMarca(livro: string): string {
  return `${PASTA_EXCLUIDOS}${livro}`;
}

/** Livros com marca de exclusão, a partir das chaves de _excluidos/. */
export function livrosExcluidos(copias: ObjetoCopia[]): Set<string> {
  const livros = new Set<string>();
  for (const c of copias) {
    if (!c.chave.startsWith(PASTA_EXCLUIDOS)) continue;
    const id = c.chave.slice(PASTA_EXCLUIDOS.length);
    if (UUID.test(id)) livros.add(id);
  }
  return livros;
}

const DIA_MS = 86_400_000;

/**
 * Cópias a apagar (LGPD): só de livro com marca de exclusão, e só depois de vencida a trava
 * (mais 1 dia de folga). Nunca por "o livro sumiu do banco": um banco perdido não pode
 * levar junto a cópia que serve para restaurá-lo.
 */
export function planejarPurga(
  copias: ObjetoCopia[],
  excluidos: Set<string>,
  agora: Date,
  travaDias: number,
): string[] {
  const limite = agora.getTime() - (travaDias + 1) * DIA_MS;
  return copias
    .filter((c) => {
      const livro = livroDaChave(c.chave);
      return (
        livro !== null &&
        excluidos.has(livro) &&
        Date.parse(c.gravadoEm) < limite
      );
    })
    .map((c) => c.chave);
}

/** Pendentes que já deviam ter cópia: mudaram há mais de `horas`. */
export function atrasados(
  pendentes: ItemCopia[],
  agora: Date,
  horas: number,
): number {
  const limite = agora.getTime() - horas * 3_600_000;
  return pendentes.filter((p) => Date.parse(p.atualizadoEm) < limite).length;
}

/** Para restaurar: a cópia mais nova de cada arquivo do Storage. */
export function maisNovas(
  copias: ObjetoCopia[],
): Map<string, { chave: string; tamanho: number }> {
  const melhor = new Map<
    string,
    { chave: string; tamanho: number; versao: number }
  >();
  for (const c of copias) {
    if (c.chave.startsWith(PASTA_EXCLUIDOS)) continue;
    const i = c.chave.lastIndexOf(SEP_VERSAO);
    const temVersao = i > 0 && /^\d+$/.test(c.chave.slice(i + 1));
    const base = temVersao ? c.chave.slice(0, i) : c.chave;
    const versao = temVersao ? Number(c.chave.slice(i + 1)) : 0;
    const atual = melhor.get(base);
    if (!atual || versao > atual.versao)
      melhor.set(base, { chave: c.chave, tamanho: c.tamanho, versao });
  }
  return new Map(
    [...melhor].map(([base, { chave, tamanho }]) => [base, { chave, tamanho }]),
  );
}

/** {bucket}/{nome} de volta para o Storage. */
export function origemDaChaveBase(
  base: string,
): { bucket: string; nome: string } | null {
  const i = base.indexOf("/");
  if (i <= 0 || i === base.length - 1) return null;
  return { bucket: base.slice(0, i), nome: base.slice(i + 1) };
}

/**
 * RTO estimado a partir do ensaio: baixar tudo do R2 levou `msBaixar` (já com a conferência);
 * devolver ao Storage custa ao menos o mesmo tempo. Minutos, arredondado para cima, mínimo 1.
 */
export function estimarRestauracaoMin(msBaixar: number): number {
  return Math.max(1, Math.ceil((msBaixar * 2) / 60_000));
}

/** O que o ensaio confere: a cópia mais nova de cada arquivo, já com o caminho de origem. */
export function alvosDoEnsaio(copias: ObjetoCopia[]) {
  return [...maisNovas(copias)].flatMap(([base, c]) => {
    const origem = origemDaChaveBase(base);
    return origem ? [{ ...origem, chave: c.chave, tamanho: c.tamanho }] : [];
  });
}
