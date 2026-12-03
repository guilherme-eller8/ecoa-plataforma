import "server-only";
// Quem vende e quem cuida dos dados (S6, P89): o Guilherme, pessoa física. Nome, CPF e endereço
// vêm só das variáveis de Production da Vercel, nunca do repositório público (nem do Preview:
// cada branch seria mais uma cópia com o CPF). Em produção, sem elas, o build falha: melhor
// não publicar do que publicar termos sem identificação (Decreto 7.962/2013, art. 2º).
import { z } from "zod";

export const PREENCHIDO_EM_PRODUCAO = "(preenchido em produção)";

export type Controlador = { nome: string; cpf: string; endereco: string };

/** CPF com ou sem pontuação (000.000.000-00 ou 00000000000), com os dois dígitos verificadores conferidos. */
export function cpfValido(cpf: string): boolean {
  if (!/^(\d{3}\.\d{3}\.\d{3}-\d{2}|\d{11})$/.test(cpf)) return false;
  const d = cpf.replace(/\D/g, "").split("").map(Number);
  if (d.every((n) => n === d[0])) return false;
  const digito = (ate: number) => {
    const soma = d.slice(0, ate).reduce((s, n, i) => s + n * (ate + 1 - i), 0);
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };
  return digito(9) === d[9] && digito(10) === d[10];
}

const esquema = z.object({
  CONTROLADOR_NOME: z
    .string()
    .trim()
    .min(5)
    .regex(/\S+\s+\S+/, "nome e sobrenome"),
  // Na página sai sempre como 000.000.000-00, venha com ou sem pontuação.
  CONTROLADOR_CPF: z
    .string()
    .trim()
    .refine(cpfValido, "CPF inválido")
    .transform((c) =>
      c
        .replace(/\D/g, "")
        .replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4"),
    ),
  CONTROLADOR_ENDERECO: z.string().trim().min(15),
});

type Env = Record<string, string | undefined>;

export function envControlador(env: Env = process.env): Controlador {
  const lido = esquema.safeParse(env);
  if (lido.success)
    return {
      nome: lido.data.CONTROLADOR_NOME,
      cpf: lido.data.CONTROLADOR_CPF,
      endereco: lido.data.CONTROLADOR_ENDERECO,
    };
  if (env.VERCEL_ENV === "production") {
    // Só os nomes das variáveis com problema, nunca o valor.
    const campos = [...new Set(lido.error.issues.map((i) => i.path.join(".")))];
    throw new Error(
      `Termos sem identificação: confira ${campos.join(", ")} nas variáveis de Production da Vercel (docs/designs/lgpd-v2.md §5).`,
    );
  }
  return {
    nome: PREENCHIDO_EM_PRODUCAO,
    cpf: PREENCHIDO_EM_PRODUCAO,
    endereco: PREENCHIDO_EM_PRODUCAO,
  };
}
