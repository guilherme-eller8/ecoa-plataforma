// Dados falsos da área do autor (styleguide e e2e). Nada aqui chama o servidor.
import type {
  AcoesAutor,
  CorrigirParagrafo,
  HistoriaDoAutor,
  HistoriaNaLista,
  PaginaDoAutor,
  PerguntaDoAutor,
} from "@/lib/autor/tipos";

export const TOKEN_AUTOR_EXEMPLO = "v1_exemploAUTORexemplo000";

export const PAGINA_AUTOR: PaginaDoAutor = {
  nome: "Jair",
  consentiu: true,
  aberto: true,
  historias: 3,
  perguntas: [
    {
      id: "00000000-0000-4000-8000-000000000601",
      tipo: "causo",
      texto:
        "Conta da vez em Guarapari que você dormiu demais e perdeu a praia.",
      fotoUrl: null,
      sugestaoNome: "Ana",
      sugestaoAudioUrl: "/exemplo/causo-ana.webm",
      enviada: true,
      bancoId: null,
    },
    {
      id: "00000000-0000-4000-8000-000000000602",
      tipo: "pergunta",
      texto: "Como era o caminho para a sua primeira escola?",
      fotoUrl: null,
      sugestaoNome: null,
      sugestaoAudioUrl: null,
      enviada: false,
      bancoId: "estudos-02",
    },
    ...(
      [
        ["603", "Qual é a lembrança mais antiga que você tem?", "raizes-01"],
        ["604", "Do que você brincava na rua?", "infancia-04"],
        ["605", "Como você conheceu a vó Lurdes?", "amor-01"],
        ["606", "Qual foi o seu primeiro emprego?", "trabalho-01"],
        ["607", "O que você gostaria que os netos soubessem?", "legado-02"],
        ["608", "Como foi o dia em que o primeiro filho nasceu?", "filhos-01"],
        ["609", "Que música marcou a sua juventude?", "juventude-03"],
        ["610", "Como era a feira de domingo em Piumhi?", null],
      ] as const
    ).map(([n, texto, bancoId]): PerguntaDoAutor => ({
      id: `00000000-0000-4000-8000-000000000${n}`,
      tipo: "pergunta",
      texto,
      fotoUrl: null,
      sugestaoNome: null,
      sugestaoAudioUrl: null,
      enviada: false,
      bancoId,
    })),
  ],
};

// Minhas histórias (P91).
export const HISTORIAS_AUTOR: HistoriaNaLista[] = [
  {
    id: "00000000-0000-4000-8000-000000000701",
    titulo: null,
    ano: null,
    estado: "escrevendo",
  },
  {
    id: "00000000-0000-4000-8000-000000000702",
    titulo: "A enchente de 1979",
    ano: 1979,
    estado: "pronta",
  },
  {
    id: "00000000-0000-4000-8000-000000000703",
    titulo: "O caminho da escola",
    ano: 1951,
    estado: "pronta",
  },
];

export const HISTORIA_AUTOR: HistoriaDoAutor = {
  id: "00000000-0000-4000-8000-000000000702",
  titulo: "A enchente de 1979",
  ano: 1979,
  estado: "pronta",
  rev: 3,
  paragrafos: [
    {
      id: "p1",
      texto:
        "Foi em janeiro. Choveu três dias sem parar e o rio passou por cima da ponte velha, aquela de madeira que meu pai ajudou a construir.",
    },
    {
      id: "p2",
      texto:
        "A gente subiu os móveis em cima dos tijolos e foi dormir na casa do compadre Tião, lá no alto. Sua avó levou só a máquina de costura.",
    },
    {
      id: "p3",
      texto:
        "Quando a água baixou, a cozinha estava cheia de barro até a janela. Levamos uma semana para limpar, e ninguém reclamou.",
    },
  ],
  ocupada: null,
  complemento: false,
  aberto: true,
};

export const CORRIGIR_FALSO: CorrigirParagrafo = async ({ rev }) => ({
  ok: true,
  rev: rev + 1,
});

export const ACOES_AUTOR_FALSAS: AcoesAutor = {
  consentir: async () => ({ ok: true }),
  preparar: async (g) => ({
    ok: true,
    dados: {
      id: g.id,
      caminho: `livros/exemplo/audios/${g.id}.${g.ext}`,
      contentType: g.ext === "m4a" ? "audio/mp4" : "audio/webm",
      token: "falso",
      recebida: false,
    },
  }),
  assinar: async (id) => ({
    ok: true,
    dados: {
      id,
      caminho: `livros/exemplo/audios/${id}.webm`,
      contentType: "audio/webm",
      token: "falso",
    },
  }),
  confirmar: async () => ({ ok: true }),
};
