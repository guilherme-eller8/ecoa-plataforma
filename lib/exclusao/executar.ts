// Exclusão por pedido no servidor (P87, T64): Storage pela API em blocos de 1.000 até vir
// vazio, e contas no Auth só se continuam sem livro. Dependências injetadas para o teste.

/** Todos os buckets com caminho livros/{id}/ (o recorte do QR também sai). */
export const BUCKETS_DO_LIVRO = [
  "audios",
  "acervo",
  "causos",
  "mensagens",
  "exportacoes",
  "qr",
] as const;

export type BucketDoLivro = (typeof BUCKETS_DO_LIVRO)[number];

export type DepsExclusao = {
  /** Nomes de até `limite` objetos do livro no bucket (servico_objetos_do_livro). */
  listar: (
    livro: string,
    bucket: BucketDoLivro,
    limite: number,
  ) => Promise<string[]>;
  remover: (bucket: BucketDoLivro, caminhos: string[]) => Promise<void>;
  /** servico_conta_sem_livro: ainda sem livro, sem convite pendente, não admin. */
  contaSemLivro: (usuario: string) => Promise<boolean>;
  /** auth.admin.deleteUser; "nao_existe" quando o Auth responde 404. */
  apagarConta: (usuario: string) => Promise<"apagada" | "nao_existe">;
};

const BLOCO = 1000;
const MAX_VOLTAS = 200; // 200 mil objetos num bucket: muito acima de qualquer livro

/** Apaga tudo de livros/{livro}/ no bucket. Devolve quantos saíram. Lança se o Storage falhar. */
export async function apagarObjetos(
  deps: DepsExclusao,
  livro: string,
  bucket: BucketDoLivro,
): Promise<number> {
  let total = 0;
  for (let i = 0; i < MAX_VOLTAS; i++) {
    const nomes = await deps.listar(livro, bucket, BLOCO);
    if (nomes.length === 0) return total;
    await deps.remover(bucket, nomes);
    total += nomes.length;
  }
  throw new Error("storage_sem_fim");
}

/** Apaga no Auth só quem continua sem livro (pode ter ganhado convite ou compra no meio). */
export async function apagarContas(
  deps: DepsExclusao,
  contas: string[],
): Promise<{ apagadas: number; mantidas: number }> {
  let apagadas = 0;
  let mantidas = 0;
  for (const id of contas) {
    if (!(await deps.contaSemLivro(id))) {
      mantidas++;
      continue;
    }
    await deps.apagarConta(id);
    apagadas++;
  }
  return { apagadas, mantidas };
}
