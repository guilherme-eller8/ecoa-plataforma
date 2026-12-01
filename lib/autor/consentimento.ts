// Texto do sim do autor (P41, P88, T68). O mesmo no link do autor e no modo conversa: um texto
// só por versão, nunca editado depois de publicado. Mudou uma palavra? Versão nova aqui, em
// CONSENTIMENTO_AUTOR_VERSAO e em privado.consentimento_autor_versao() (migration).
// O hash (sha256 do texto com as linhas unidas por espaço) vai para o histórico
// autor_consentimentos; consentimento.test.ts confere cada um.
import { CONSENTIMENTO_AUTOR_VERSAO } from "@/lib/config";

export const FRASES_CONSENTIMENTO_AUTOR: Record<number, readonly string[]> = {
  1: [
    "Suas histórias vão virar um livro para a sua família. Podemos guardar a sua voz para isso?",
  ],
  2: [
    "Suas histórias vão virar um livro para a sua família. Podemos guardar a sua voz e escrever o texto com ajuda de inteligência artificial?",
  ],
  3: [
    "Suas histórias vão virar um livro para a sua família.",
    "Podemos guardar a sua voz e escrever o texto com ajuda de inteligência artificial, de empresas fora do Brasil?",
    "Só quem faz o livro com você ouve e lê. Você pode desistir quando quiser.",
  ],
};

export const HASHES_CONSENTIMENTO_AUTOR: Record<number, string> = {
  1: "f3d482f331b07d0de7b643124d133c552fdd81f5d6e5d68502ffa23d85cafbf3",
  2: "f15344176a1bcc273c8f5a63e43c4fb3d9b5c7282271307bffd866bde1869de2",
  3: "cff3f933acd339612c9bfba31a88a05eb52dd3fd871d38e437cf4f4994d6dac4",
};

/** As linhas do texto que o autor vê agora. */
export const FRASE_CONSENTIMENTO_AUTOR =
  FRASES_CONSENTIMENTO_AUTOR[CONSENTIMENTO_AUTOR_VERSAO];

/** O que vai ao banco junto com o sim. */
export function provaDoConsentimento() {
  return {
    p_versao: CONSENTIMENTO_AUTOR_VERSAO,
    p_texto_sha256: HASHES_CONSENTIMENTO_AUTOR[CONSENTIMENTO_AUTOR_VERSAO],
  };
}
