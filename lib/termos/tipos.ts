// `tabela` entrou na v2 (S6). Opcional: a v1 não tem e o hash dela continua o mesmo.
// Uma célula que começa com https:// vira link na tela.
export type Tabela = { colunas: string[]; linhas: string[][] };

export type Secao = { titulo: string; paragrafos: string[]; tabela?: Tabela };

export type Documentos = {
  versao: number;
  data: string; // como aparece na página
  termos: Secao[];
  privacidade: Secao[];
};
