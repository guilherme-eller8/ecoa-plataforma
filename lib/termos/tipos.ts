export type Secao = { titulo: string; paragrafos: string[] };

export type Documentos = {
  versao: number;
  data: string; // como aparece na página
  termos: Secao[];
  privacidade: Secao[];
};
