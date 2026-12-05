// Números de negócio conferidos no banco batem com lib/config.ts, e todo código de erro
// que o SQL levanta tem frase na tela.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as config from "@/lib/config";
import { FRASES_DOS_CODIGOS } from "@/lib/erros-banco";
import { criarBanco } from "./banco";

let db: PGlite;
beforeAll(async () => {
  db = await criarBanco();
});
afterAll(async () => {
  await db.close();
});

describe("lib/config.ts x banco", () => {
  it.each([
    ["votos_por_pessoa", config.VOTOS_POR_PESSOA],
    ["votos_por_fase", config.VOTOS_POR_FASE],
    ["max_itens_enquete", config.MAX_ITENS_ENQUETE],
    ["max_votantes_por_enquete", config.MAX_VOTANTES_POR_ENQUETE],
    ["max_trocas_voto_por_hora", config.MAX_TROCAS_VOTO_POR_HORA],
    ["max_causos_por_hora", config.MAX_CAUSOS_POR_HORA],
    ["max_causos_por_dia", config.MAX_CAUSOS_POR_DIA],
    ["max_mensagens_por_hora", config.MAX_MENSAGENS_POR_HORA],
    ["max_mensagens_por_dia", config.MAX_MENSAGENS_POR_DIA],
    ["max_rascunhos_por_dia", config.MAX_RASCUNHOS_POR_DIA],
    ["max_rascunhos_por_aparelho", config.MAX_RASCUNHOS_POR_APARELHO],
    ["max_transcricoes_por_dia", config.MAX_TRANSCRICOES_POR_DIA],
    ["max_mensagem_audio_s", config.MAX_MENSAGEM_AUDIO_MIN * 60 + 10],
    ["max_mensagem_caracteres", config.MAX_MENSAGEM_CARACTERES],
    ["max_transcricoes_por_mensagem", config.MAX_TRANSCRICOES_POR_MENSAGEM],
    ["mensagem_rascunho_dura_h", config.MENSAGEM_RASCUNHO_DURA_H],
    ["max_fotos_por_livro", config.MAX_FOTOS_POR_LIVRO],
    ["max_audio_bytes", config.MAX_AUDIO_MB * 1024 * 1024],
    ["max_gravacao_s", config.MAX_GRAVACAO_MIN * 60],
    ["max_gravacoes_autor_por_dia", config.MAX_GRAVACOES_AUTOR_DIA],
    ["max_correcoes_autor_livro_dia", config.MAX_CORRECOES_AUTOR_LIVRO_DIA],
    [
      "max_correcoes_autor_historia_dia",
      config.MAX_CORRECOES_AUTOR_HISTORIA_DIA,
    ],
    ["max_complementos_autor_dia", config.MAX_COMPLEMENTOS_AUTOR_DIA],
    ["carencia_trava_s", config.CARENCIA_TRAVA_AUTOR_S],
    ["max_bytes_autor_por_dia", config.MAX_MB_AUTOR_DIA * 1024 * 1024],
    ["max_historia_s", config.MAX_HISTORIA_MIN * 60],
    ["max_minutos_ia_por_dia", config.MAX_MINUTOS_IA_DIA],
    ["max_nomes_glossario", config.MAX_NOMES_GLOSSARIO],
    ["max_nomes_por_historia", config.MAX_NOMES_POR_HISTORIA],
    ["consentimento_ia_versao", config.CONSENTIMENTO_IA_VERSAO],
    ["consentimento_autor_versao", config.CONSENTIMENTO_AUTOR_VERSAO],
    ["max_historias_divisao", config.MAX_HISTORIAS_DIVISAO],
    ["espera_lote_h", config.ESPERA_LOTE_H],
    ["max_min_conteiner", config.MAX_MIN_CONTEINER],
    ["min_fala_historia_s", config.MIN_FALA_HISTORIA_S],
    ["max_historias_dia", config.MAX_HISTORIAS_DIA],
    ["max_arquivo_s", config.MAX_ARQUIVO_MIN * 60],
    ["max_fala_historia_s", config.MAX_HISTORIA_ESCRITA_MIN * 60],
    ["trava_edicao_s", config.TRAVA_EDICAO_MIN * 60],
    ["versao_a_cada_s", config.VERSAO_A_CADA_MIN * 60],
    ["max_fotos_historia", config.MAX_FOTOS_HISTORIA],
    ["max_paragrafos", config.MAX_PARAGRAFOS],
    ["max_letras_paragrafo", config.MAX_LETRAS_PARAGRAFO],
    ["max_propostas_dia", config.MAX_PROPOSTAS_DIA],
    ["max_audio_extra_s", config.MAX_AUDIO_EXTRA_MIN * 60],
    ["max_audios_historia", config.MAX_AUDIOS_HISTORIA],
    ["instrucao_max", config.INSTRUCAO_MAX],
    ["qr_erros_por_chave", config.QR_ERROS_POR_CHAVE],
    ["qr_erros_global", config.QR_ERROS_GLOBAL],
    ["qr_acertos_por_minuto", config.QR_ACERTOS_POR_MINUTO],
    ["qr_folga_recorte_s", config.QR_FOLGA_RECORTE_S],
    ["qr_audio_espera_s", config.QR_AUDIO_ESPERA_MIN * 60],
    ["max_cofacilitadores", config.MAX_COFACILITADORES],
    ["max_convites_dia", config.MAX_CONVITES_DIA],
    ["max_convites_por_email_dia", config.MAX_CONVITES_POR_EMAIL_DIA],
    ["convite_validade_dias", config.CONVITE_VALIDADE_DIAS],
    ["convite_trocas_email", config.CONVITE_TROCAS_EMAIL],
    ["palavras_por_pagina", config.PALAVRAS_POR_PAGINA_ESTIMADA],
    ["max_itens_livro", config.MAX_ITENS_LIVRO],
    ["max_publicacoes_dia", config.MAX_PUBLICACOES_DIA],
    ["publicacao_expira_s", config.PUBLICACAO_EXPIRA_MIN * 60],
    ["max_usos_montagem_minuto", config.MAX_USOS_MONTAGEM_MINUTO],
    ["preco_plano_centavos", config.PRECO_PLANO * 100],
    ["duracao_plano_meses", config.DURACAO_PLANO_MESES],
    ["max_compras_por_email_dia", config.MAX_COMPRAS_POR_EMAIL_DIA],
    ["max_cobrancas_hora", config.MAX_COBRANCAS_HORA],
    ["max_tentativas_acesso", config.MAX_TENTATIVAS_ACESSO],
    ["max_cobrancas_por_compra", config.MAX_COBRANCAS_POR_COMPRA],
    ["max_compras_por_rede_hora", config.MAX_COMPRAS_POR_REDE_HORA],
    ["max_cobrancas_por_rede_hora", config.MAX_COBRANCAS_POR_REDE_HORA],
    ["max_links_entrada_por_rede_hora", config.MAX_LINKS_ENTRADA_POR_REDE_HORA],
    ["max_mensagens_por_rede_hora", config.MAX_MENSAGENS_POR_REDE_HORA],
    ["dias_retencao_compra", config.DIAS_RETENCAO_COMPRA],
    ["termos_versao", config.TERMOS_VERSAO],
    ["dias_carencia_exclusao", config.CARENCIA_EXCLUSAO_DIAS],
    ["anonimizar_eventos_sistema_dias", config.ANONIMIZAR_EVENTOS_SISTEMA_DIAS],
    ["prazo_titular_dias", config.PRAZO_TITULAR_DIAS],
    ["prazo_consumo_dias", config.PRAZO_CONSUMO_DIAS],
  ])("privado.%s() = %i", async (funcao, valor) => {
    const r = await db.query<{ v: number }>(`select privado.${funcao}() as v`);
    expect(Number(r.rows[0].v)).toBe(valor);
  });
});

describe("códigos de erro do SQL", () => {
  it("todo raise exception '<codigo>' tem frase em lib/erros-banco.ts", () => {
    const pasta = path.resolve(__dirname, "../migrations");
    const sql = readdirSync(pasta)
      .map((f) => readFileSync(path.join(pasta, f), "utf8"))
      .join("\n");
    const codigos = new Set(
      [...sql.matchAll(/raise exception '([a-z_]+)'/g)].map((m) => m[1]),
    );
    const semFrase = [...codigos].filter((c) => !(c in FRASES_DOS_CODIGOS));
    expect(semFrase).toEqual([]);
    expect(codigos.size).toBeGreaterThan(10);
  });
});

describe("capa: paleta do config.ts x banco", () => {
  it("privado.capa_cores() = chaves de CAPA_CORES", async () => {
    const r = await db.query<{ v: string[] }>(
      "select privado.capa_cores() as v",
    );
    expect([...r.rows[0].v].sort()).toEqual(
      Object.keys(config.CAPA_CORES).sort(),
    );
  });
});
