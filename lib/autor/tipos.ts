// O que as portas do autor devolvem, validado antes de chegar à tela (prompt 5, fase B).
import { z } from "zod";
import type { RespostaEnvio, Preparo } from "@/lib/gravacao/envio";
import type { AudioPreparado } from "@/lib/livro/tipos";

export const esquemaPaginaDoAutor = z.object({
  nome: z.string().nullable(),
  consentiu: z.boolean(),
  aberto: z.boolean(),
  historias: z.number().int().min(0),
  perguntas: z.array(
    z.object({
      id: z.uuid(),
      tipo: z.enum(["pergunta", "causo"]),
      texto: z.string(),
      foto: z.string().nullable(),
      sugestao_nome: z.string().nullable(),
      sugestao_audio: z.string().nullable(),
      enviada: z.boolean(),
      banco_id: z.string().nullable(),
    }),
  ),
});

// Minhas histórias (P91): o que autor_historias e autor_historia devolvem.
const estadoDaHistoria = z.enum(["pronta", "escrevendo"]);

export const esquemaHistoriasDoAutor = z.array(
  z.object({
    id: z.uuid(),
    titulo: z.string().nullable(),
    ano: z.number().int().nullable(),
    estado: estadoDaHistoria,
  }),
);

export const esquemaHistoriaDoAutor = z.discriminatedUnion("existe", [
  z.object({ existe: z.literal(false) }),
  z.object({
    existe: z.literal(true),
    id: z.uuid(),
    titulo: z.string().nullable(),
    ano: z.string().nullable(), // texto no banco (vem de stories ou da versão)
    estado: estadoDaHistoria,
    rev: z.number().int(),
    paragrafos: z.array(z.object({ id: z.string(), texto: z.string() })),
    ocupada: z.string().nullable(),
    complemento: z.boolean(),
    aberto: z.boolean(),
  }),
]);

export type HistoriaNaLista = {
  id: string;
  titulo: string | null;
  ano: number | null;
  estado: "pronta" | "escrevendo";
};

export type HistoriaDoAutor = {
  id: string;
  titulo: string | null;
  ano: number | null;
  estado: "pronta" | "escrevendo";
  rev: number;
  paragrafos: { id: string; texto: string }[];
  /** Nome de quem da família está editando agora (trava ativa ou vencida há pouco). */
  ocupada: string | null;
  /** Complemento do autor ou proposta de áudio esperando a família. */
  complemento: boolean;
  aberto: boolean;
};

export const esquemaPreparoDoAutor = z.object({
  id: z.uuid(),
  caminho: z.string(),
  recebida: z.boolean(),
});

/** Pergunta como a tela do autor mostra: caminhos trocados por URLs assinadas por 1 h. */
export type PerguntaDoAutor = {
  id: string;
  tipo: "pergunta" | "causo";
  texto: string;
  fotoUrl: string | null;
  sugestaoNome: string | null;
  sugestaoAudioUrl: string | null;
  /** Enviada pela família ("Para você agora"); as outras são a lista Para perguntar (P90). */
  enviada: boolean;
  bancoId: string | null;
};

export type PaginaDoAutor = {
  nome: string;
  consentiu: boolean;
  aberto: boolean;
  /** Histórias do livro (sem falhou nem arquivada): mostra *Minhas histórias (N)*. */
  historias: number;
  perguntas: PerguntaDoAutor[];
};

export type GravacaoParaPreparar = {
  id: string;
  promptId: string | null;
  /** Complemento de uma história pronta (P93); nunca junto com promptId. */
  paraHistoria?: string | null;
  ext: "webm" | "m4a";
  tamanho: number;
  duracaoS: number;
};

/** Ações do link do autor, já ligadas ao token pelo servidor. */
export type AcoesAutor = {
  consentir: () => Promise<{ ok: boolean; mensagem?: string }>;
  preparar: (g: GravacaoParaPreparar) => Promise<RespostaEnvio<Preparo>>;
  assinar: (id: string) => Promise<RespostaEnvio<AudioPreparado>>;
  confirmar: (id: string) => Promise<RespostaEnvio>;
};

/** Correção de um parágrafo pelo autor (P92): devolve o rev novo. */
export type CorrigirParagrafo = (c: {
  historiaId: string;
  rev: number;
  paragrafoId: string;
  texto: string;
}) => Promise<{ ok: true; rev: number } | { ok: false; mensagem: string }>;
