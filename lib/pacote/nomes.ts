// Nomes de arquivo dentro do zip (P86). Títulos, nomes e relações vêm de pessoas: nada de
// barra, "..", caractere de controle ou nome reservado; colisão ganha " (2)".

const PROIBIDOS = /[/\\:*?"<>|\u0000-\u001f\u007f]/g;

/** Um pedaço de nome seguro para qualquer sistema de arquivos (sem a extensão). */
export function limparNome(
  bruto: string | null | undefined,
  reserva: string,
): string {
  const limpo = (bruto ?? "")
    .normalize("NFC")
    .replace(PROIBIDOS, " ")
    .replace(/\.{2,}/g, ".")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[.\s]+|[.\s]+$/g, "")
    .slice(0, 80)
    .trim();
  return limpo || reserva;
}

/** Nome do .zip para o navegador: só ASCII, sem acento. */
export function nomeDoZip(
  autor: string,
  parte: number,
  partes: number,
): string {
  const slug = autor
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  return `ecoa-${slug || "livro"}-parte-${parte}-de-${partes}.zip`;
}

/** Dá nomes únicos, na ordem: o segundo "x.webm" vira "x (2).webm". */
export class Nomeador {
  private usados = new Set<string>();

  nome(pasta: string, base: string, extensao: string): string {
    const ext = extensao ? `.${extensao}` : "";
    let n = 1;
    let candidato = `${pasta}/${base}${ext}`;
    while (this.usados.has(candidato.toLowerCase())) {
      n += 1;
      candidato = `${pasta}/${base} (${n})${ext}`;
    }
    this.usados.add(candidato.toLowerCase());
    return candidato;
  }
}

/** Extensão do caminho no Storage (já conferida pelo CHECK de cada tabela). */
export function extensaoDe(caminho: string): string {
  const m = /\.([a-z0-9]{2,4})$/i.exec(caminho);
  return m ? m[1].toLowerCase() : "";
}

/** "2026-11-20" no fuso de Brasília. */
export function dataCurta(iso: string): string {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Sao_Paulo",
  }).format(new Date(iso));
}
