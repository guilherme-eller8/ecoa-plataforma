// Quem é o controlador dos dados e como falar com o encarregado (LGPD art. 41). Fica fora do
// texto versionado: preencher o CNPJ quando sair não muda o que a pessoa aceitou.
// PENDÊNCIA DO FUNDADOR (docs/designs/lgpd.md, seção 11): razão social e CNPJ, nome do
// encarregado e uma caixa de entrada real para o e-mail de privacidade.
export const CONTROLADOR = {
  nome: "Ecoa Memórias",
  documento: null as string | null, // "CNPJ 00.000.000/0001-00" quando existir
  encarregado: null as string | null, // nome do encarregado, quando o Guilherme definir
  email: "privacidade@ecoa-memorias.com.br",
} as const;
