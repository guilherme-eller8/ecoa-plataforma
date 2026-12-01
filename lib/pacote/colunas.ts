// Colunas que o Baixar tudo lê com a sessão (P86). Ficam aqui para o teste do banco conferir
// que o membro tem grant de cada uma (uma coluna sem grant derruba a consulta inteira).
export const COLUNAS_DO_PACOTE = {
  story_recordings: "recording_id, stories(titulo)",
  stories: "id, titulo, ano, texto, criado_em",
  prompts: "texto, tipo, estado",
  causos: "id, nome, texto, criado_em",
  family_messages: "id, nome, relacao, texto, texto_enviado, criado_em",
  photos: "id, legenda",
  aceites: "versao, origem, aceito_em",
} as const;
