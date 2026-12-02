import "server-only";
// Baixar tudo (P86, T63): lista do que sai em cada parte e os textos. Só servidor.
// Arquivos: os que o banco reconhece (pacote_arquivos, só o responsável). Textos e nomes: pela
// sessão (RLS), em blocos (o PostgREST corta em 1.000 linhas sem avisar).
import { PACOTE_PARTE_MB } from "@/lib/config";
import { COLUNAS_DO_PACOTE } from "./colunas";
import { normalizarTexto } from "@/lib/editor/conteudo";
import { nomeDoAutor } from "@/lib/livro/acesso";
import type { LivroDoMembro, Usuario } from "@/lib/sessao";
import { clienteAdmin } from "@/lib/supabase/admin";
import { lerEmBlocos } from "@/lib/supabase/paginar";
import { clienteSessao } from "@/lib/supabase/servidor";
import { Nomeador, dataCurta, extensaoDe, limparNome } from "./nomes";
import {
  dividirEmPartes,
  hashDaLista,
  type ArquivoDoPacote,
  type Parte,
  type TextoDoPacote,
} from "./partes";

export type Pacote = {
  autor: string;
  partes: Parte[];
  hash: string;
  textos: TextoDoPacote[]; // vão na parte 1
  totalBytes: number;
};

const MAX_LINHAS = 20_000;

export async function montarPacote(
  livro: LivroDoMembro,
  usuario: Usuario,
): Promise<Pacote> {
  const db = await clienteSessao();
  const { data: brutos, error } = await db.rpc("pacote_arquivos", {
    p_livro: livro.id,
  });
  if (error) throw new Error("pacote_arquivos");

  const [ligacoes, historias, perguntas, causos, mensagens, fotos, aceites] =
    await Promise.all([
      lerEmBlocos<{
        recording_id: string;
        stories: { titulo: string | null } | null;
      }>(
        (de, ate) =>
          db
            .from("story_recordings")
            .select(COLUNAS_DO_PACOTE.story_recordings)
            .eq("book_id", livro.id)
            .order("recording_id")
            .order("story_id")
            .range(de, ate)
            .overrideTypes<
              {
                recording_id: string;
                stories: { titulo: string | null } | null;
              }[],
              { merge: false }
            >(),
        MAX_LINHAS,
      ),
      lerEmBlocos<{
        id: string;
        titulo: string | null;
        ano: number | null;
        texto: unknown;
        criado_em: string;
      }>(
        (de, ate) =>
          db
            .from("stories")
            .select(COLUNAS_DO_PACOTE.stories)
            .eq("book_id", livro.id)
            .eq("estado", "pronta")
            .order("criado_em")
            .order("id")
            .range(de, ate),
        MAX_LINHAS,
      ),
      lerEmBlocos<{ texto: string; tipo: string; estado: string }>(
        (de, ate) =>
          db
            .from("prompts")
            .select(COLUNAS_DO_PACOTE.prompts)
            .eq("book_id", livro.id)
            .order("criado_em")
            .order("id")
            .range(de, ate),
        MAX_LINHAS,
      ),
      lerEmBlocos<{
        id: string;
        nome: string;
        texto: string | null;
        criado_em: string;
      }>(
        (de, ate) =>
          db
            .from("causos")
            .select(COLUNAS_DO_PACOTE.causos)
            .eq("book_id", livro.id)
            .order("criado_em")
            .order("id")
            .range(de, ate),
        MAX_LINHAS,
      ),
      lerEmBlocos<{
        id: string;
        nome: string;
        relacao: string;
        texto: string | null; // o texto que a família ajustou (a transcrição bruta não sai)
        texto_enviado: string | null;
        criado_em: string;
      }>(
        (de, ate) =>
          db
            .from("family_messages")
            .select(COLUNAS_DO_PACOTE.family_messages)
            .eq("book_id", livro.id)
            .neq("estado", "rascunho")
            .order("criado_em")
            .order("id")
            .range(de, ate),
        MAX_LINHAS,
      ),
      lerEmBlocos<{ id: string; legenda: string | null }>(
        (de, ate) =>
          db
            .from("photos")
            .select(COLUNAS_DO_PACOTE.photos)
            .eq("book_id", livro.id)
            .order("id")
            .range(de, ate),
        MAX_LINHAS,
      ),
      db.from("aceites").select(COLUNAS_DO_PACOTE.aceites).order("versao"),
    ]);

  const tituloDaGravacao = new Map<string, string>();
  for (const l of ligacoes)
    if (l.stories?.titulo && !tituloDaGravacao.has(l.recording_id))
      tituloDaGravacao.set(l.recording_id, l.stories.titulo);
  const causoPorId = new Map(causos.map((c) => [c.id, c]));
  const mensagemPorId = new Map(mensagens.map((m) => [m.id, m]));
  const legendaPorId = new Map(fotos.map((f) => [f.id, f.legenda]));

  const nomeador = new Nomeador();
  const arquivos: ArquivoDoPacote[] = (brutos ?? []).map((b) => {
    const data = dataCurta(b.criado_em);
    const ext = extensaoDe(b.caminho);
    let pasta = "audios";
    let base = `${data} gravação`;
    if (b.tipo === "gravacao") {
      const titulo = tituloDaGravacao.get(b.dono);
      base = `${data} ${limparNome(titulo, "gravação")}`;
    } else if (b.tipo === "foto") {
      pasta = "fotos";
      base = limparNome(legendaPorId.get(b.dono), `${data} foto`);
    } else if (b.tipo === "causo") {
      pasta = "causos";
      base = `${data} ${limparNome(causoPorId.get(b.dono)?.nome, "causo")}`;
    } else {
      const m = mensagemPorId.get(b.dono);
      pasta = "mensagens";
      base = `${data} ${limparNome(m ? `${m.nome}, ${m.relacao}` : null, "mensagem")}`;
    }
    return {
      bucket: b.bucket,
      caminho: b.caminho,
      nome: nomeador.nome(pasta, base, ext),
      bytes: Number(b.bytes),
    };
  });

  const autor = nomeDoAutor(livro);
  const textos: TextoDoPacote[] = [
    { nome: "LEIA-ME.txt", conteudo: leiaMe(autor) },
  ];
  historias.forEach((h, i) => {
    const t = normalizarTexto(h.texto);
    const cabecalho = [
      h.titulo?.trim() || "História",
      h.ano ? String(h.ano) : null,
    ]
      .filter(Boolean)
      .join(" · ");
    textos.push({
      nome: nomeador.nome(
        "historias",
        `${String(i + 1).padStart(3, "0")} ${limparNome(h.titulo, "história")}`,
        "txt",
      ),
      conteudo: `${cabecalho}\n\n${t.paragrafos.map((p) => p.texto).join("\n\n")}\n`,
    });
  });
  if (perguntas.length)
    textos.push({
      nome: "perguntas.txt",
      conteudo: perguntas.map((p) => `- ${p.texto}`).join("\n") + "\n",
    });
  const comTexto = causos.filter((c) => c.texto?.trim());
  if (comTexto.length)
    textos.push({
      nome: "causos.txt",
      conteudo:
        comTexto
          .map((c) => `${c.nome} (${dataCurta(c.criado_em)})\n${c.texto}`)
          .join("\n\n") + "\n",
    });
  const comMensagem = mensagens.filter((m) =>
    (m.texto ?? m.texto_enviado)?.trim(),
  );
  if (comMensagem.length)
    textos.push({
      nome: "mensagens.txt",
      conteudo:
        comMensagem
          .map(
            (m) =>
              `${m.nome}, ${m.relacao} (${dataCurta(m.criado_em)})\n${m.texto ?? m.texto_enviado}`,
          )
          .join("\n\n") + "\n",
    });
  textos.push({
    nome: "dados-da-conta.txt",
    conteudo: await dadosDaConta(livro, usuario, aceites.data ?? []),
  });

  const partes = dividirEmPartes(arquivos, PACOTE_PARTE_MB * 1024 * 1024);
  return {
    autor,
    partes,
    hash: hashDaLista(arquivos),
    textos,
    totalBytes: partes.reduce((s, p) => s + p.bytes, 0),
  };
}

function leiaMe(autor: string) {
  return [
    `Livro de ${autor} · Ecoa Memórias`,
    "",
    "Este pacote tem tudo o que a família guardou na Ecoa:",
    "- audios: as gravações originais, como foram feitas;",
    "- fotos: as fotos do acervo;",
    "- causos e mensagens: o que a família enviou pelos links;",
    "- historias: o texto de cada história pronta;",
    "- dados-da-conta.txt: o que a Ecoa guarda sobre a sua conta.",
    "",
    "O livro publicado em PDF fica em Versões publicadas, dentro do app.",
    "",
  ].join("\n");
}

const ORIGEM_DO_SIM: Record<string, string> = {
  link_autor: "pelo link do autor",
  conversa: "na conversa",
  admin: "registrado pela Ecoa",
};

/** Os dados da própria pessoa e do contrato (art. 18): conta, aceites, consentimentos, pagamento. */
async function dadosDaConta(
  livro: LivroDoMembro,
  usuario: Usuario,
  aceites: { versao: number; origem: string; aceito_em: string }[],
) {
  const admin = clienteAdmin();
  const [{ data: livroDb }, { data: pagamentos }, { data: historico }] =
    await Promise.all([
      admin
        .from("books")
        .select(
          "autor_consentimento_em, autor_consentimento_versao, ia_consentimento_em",
        )
        .eq("id", livro.id)
        .maybeSingle(),
      admin
        .from("payments")
        .select("aprovado_em, valor_centavos, meio, parcelas")
        .eq("book_id", livro.id)
        .eq("estado", "aprovado"),
      // S4 (T68): o histórico do sim do autor (sem quem segurava o celular: é outro titular).
      admin
        .from("autor_consentimentos")
        .select("tipo, versao, origem, criado_em")
        .eq("book_id", livro.id)
        .order("criado_em"),
    ]);
  const linhas = [
    `E-mail da conta: ${usuario.email ?? "-"}`,
    `Papel no livro: ${livro.papel === "responsavel" ? "responsável" : "co-facilitador"}`,
    "",
    "Termos aceitos:",
    ...(aceites.length
      ? aceites.map(
          (a) =>
            `- versão ${a.versao}, ${dataCurta(a.aceito_em)} (${a.origem})`,
        )
      : ["- nenhum registro"]),
    "",
    "Consentimentos do livro:",
    `- autor (voz e texto com IA): ${livroDb?.autor_consentimento_em ? `${dataCurta(livroDb.autor_consentimento_em)}, versão ${livroDb.autor_consentimento_versao}` : "ainda não"}`,
    `- responsável (processamento com IA fora do Brasil): ${livroDb?.ia_consentimento_em ? dataCurta(livroDb.ia_consentimento_em) : "ainda não"}`,
    ...(historico ?? []).map(
      (h) =>
        `- histórico do autor: ${h.tipo === "sim" ? `sim, versão ${h.versao}` : "pediu para parar"}, ${dataCurta(h.criado_em)} (${ORIGEM_DO_SIM[h.origem]})`,
    ),
    "",
    "Pagamentos:",
    ...((pagamentos ?? []).length
      ? (pagamentos ?? []).map(
          (p) =>
            `- ${p.aprovado_em ? dataCurta(p.aprovado_em) : "-"}: R$ ${(p.valor_centavos / 100).toFixed(2).replace(".", ",")}, ${p.meio === "cartao" ? `cartão em ${p.parcelas}x` : "Pix"}`,
        )
      : ["- nenhum registro nesta conta"]),
    "",
  ];
  return linhas.join("\n");
}
