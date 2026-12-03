import "server-only";
import { alertasAdminFn } from "./alertas";
import { conferirComprasFn } from "./compras";
import { registrarFalhaFn } from "./falhas";
import { resumoDoLivroFn, resumoSemanalFn } from "./resumo";
// Funções do Inngest (T34). O Inngest só orquestra: o código roda aqui, na Vercel, e cada
// passo devolve só ids e contagens (T36). Design: docs/designs/pipeline-texto-ao-vivo.md.
import { join } from "node:path";
import { NonRetriableError, cron } from "inngest";
import { backupCopiarFn, backupEnsaioFn } from "./backup";
import { apagarOrfaos, excluirLivroFn } from "./excluir";
import { z } from "zod";
import { leitorDeDiretorio } from "@/lib/ai/carregar-prompt";
import { ClienteAnthropic } from "@/lib/ai/claude";
import { TRANSCRITORES } from "@/lib/ai/transcricao";
import {
  EDICOES_SIMULTANEAS,
  MODELOS_TRANSCRICAO,
  PROVEDOR_PADRAO,
  TENTATIVAS_POR_PASSO,
  VARREDURA_CONFIRMADA_MIN,
  VARREDURA_GRAVACAO_MIN,
  VARREDURA_PARADA_MIN,
} from "@/lib/config";
import { emailDivisaoPronta, emailHistoriaPronta } from "@/lib/email/modelos";
import { enviarEmail } from "@/lib/email/enviar";
import { urlDoApp } from "@/lib/env-servidor";
import { tipoDoErro } from "@/lib/erros-servidor";
import { ErroAsaas } from "@/lib/pagamento/asaas";
import { pagamentoReal } from "@/lib/pagamento/dependencias";
import { registrarEvento } from "@/lib/eventos";
import { bancoPipeline } from "@/lib/pipeline/banco";
import { gravacoesOrfas } from "@/lib/pipeline/fila";
import { exportarLivroFn } from "./livro";
import { recortarQrFn } from "./qr";
import { publicarNoLivro } from "@/lib/pipeline/canal";
import { envPipeline } from "@/lib/pipeline/env";
import { avisarAdminsDaFalha } from "@/lib/email/alerta";
import {
  ehDefinitivo,
  lerErroPipeline,
  logarSemTexto,
} from "@/lib/pipeline/erros";
import { bancoPropostas } from "@/lib/pipeline/banco-propostas";
import {
  escreverHistoria,
  processarGravacao,
  type Passos,
} from "@/lib/pipeline/processar";
import {
  proporAudio,
  proporTamanho,
  type DependenciasPropostas,
} from "@/lib/pipeline/propostas";
import {
  EVENTO_GRAVACAO,
  EVENTO_HISTORIA_CONFIRMADA,
  EVENTO_PROPOSTA,
  chaveDoEvento,
  tipoDeFalha,
} from "@/lib/pipeline/regras";
import { clienteAdmin } from "@/lib/supabase/admin";
import { inngest } from "./cliente";

// `chave` é opcional: eventos enviados antes do prompt 7 não a têm (a concorrência cai no id).
const dadosDoEvento = z.object({
  recordingId: z.uuid(),
  chave: z.uuid().optional(),
});
const dadosDaEscrita = z.object({ historiaId: z.uuid() });
const dadosDaProposta = z.object({
  propostaId: z.uuid(),
  historiaId: z.uuid(),
});

/** Prompt 9: proposta que falhou (nada desfaz o texto; a pessoa vê "Tentar de novo"). */
async function falharProposta(proposta: string, erro?: string) {
  const { codigo } = lerErroPipeline(erro);
  const db = clienteAdmin();
  const mudou = await bancoPropostas(db).falhar(proposta, codigo);
  if (!mudou) return;
  const { data } = await db
    .from("story_proposals")
    .select("story_id, book_id")
    .eq("id", proposta)
    .maybeSingle();
  if (data)
    await publicarNoLivro(data.book_id, {
      tipo: "proposta",
      historia: data.story_id,
      proposta,
      estado: "falhou",
    }).catch((e) => logarSemTexto("publicar proposta", e));
}

/** Dependências reais do pipeline (também usadas pela ação de "Revisar", prompt 9). */
export function dependencias(): DependenciasPropostas {
  const env = envPipeline();
  const db = clienteAdmin();
  const banco = bancoPipeline(db);
  return {
    banco,
    propostas: bancoPropostas(db),
    ia: new ClienteAnthropic(),
    ler: leitorDeDiretorio(join(process.cwd(), "lib/ai/prompts")),
    transcrever: TRANSCRITORES[PROVEDOR_PADRAO].transcrever,
    provedor: PROVEDOR_PADRAO,
    modeloTranscricao: MODELOS_TRANSCRICAO[PROVEDOR_PADRAO],
    chaveTranscricao: env.ELEVENLABS_API_KEY,
    async baixarAudio(caminho) {
      const { data, error } = await db.storage.from("audios").download(caminho);
      if (error || !data) throw new Error("audio_ausente");
      return new Uint8Array(await data.arrayBuffer());
    },
    publicar: publicarNoLivro,
    async avisarPorEmail(para, apelido, historia) {
      const { data: s } = await db
        .from("stories")
        .select("book_id")
        .eq("id", historia)
        .maybeSingle();
      if (!s) return false;
      const r = await enviarEmail(
        para,
        emailHistoriaPronta({
          apelido,
          urlHistoria: `${urlDoApp()}/livro/${s.book_id}/historias/${historia}`,
        }),
        { idempotencyKey: `historia_pronta:${historia}` },
      );
      return r.ok;
    },
    async avisarDivisao(para, apelido, historia) {
      const { data: s } = await db
        .from("stories")
        .select("book_id")
        .eq("id", historia)
        .maybeSingle();
      if (!s) return false;
      const r = await enviarEmail(
        para,
        emailDivisaoPronta({
          apelido,
          urlDivisao: `${urlDoApp()}/livro/${s.book_id}/historias/${historia}/dividir`,
        }),
        { idempotencyKey: `divisao:${historia}` },
      );
      return r.ok;
    },
    async registrarEvento(acao, livro, historia, detalhes) {
      await registrarEvento({
        quem: null,
        papel: "sistema",
        acao,
        livro,
        detalhes: { story: historia, ...detalhes },
      });
    },
  };
}

/**
 * O `step` do Inngest como o pipeline usa. Erro que uma nova tentativa não muda (áudio sem
 * fala, recusa, resposta cortada…) vira NonRetriableError: a história falha na hora, sem
 * esperar nem pagar as outras tentativas. A mensagem `etapa:codigo` segue igual para o onFailure.
 */
export function passosDe(step: unknown): Passos {
  const s = step as Passos;
  return {
    run: (id, fn) =>
      s.run(id, async () => {
        try {
          return await fn();
        } catch (e) {
          if (ehDefinitivo(e)) throw new NonRetriableError(e.message);
          throw e;
        }
      }),
    sleep: (id, tempo) => s.sleep(id, tempo),
  };
}

/** onFailure das duas funções: só muda quem está em andamento (nada desfaz o "pronta"). */
async function marcarFalha(historia: string, livro: string, erro?: string) {
  const { etapa, codigo } = lerErroPipeline(erro);
  const mudou = await bancoPipeline(clienteAdmin()).mudarEtapa(
    historia,
    "falhou",
    { etapa, codigo },
  );
  if (!mudou) return;
  const falha = tipoDeFalha(codigo);
  await publicarNoLivro(livro, {
    tipo: "etapa",
    historia,
    etapa: "falhou",
    falha,
  }).catch((e) => logarSemTexto("publicar falha", e));
  // Áudio sem fala é a pessoa quem resolve (a tela diz "Grave de novo"). O resto avisa o admin:
  // é o que torna verdadeira a frase "Já fomos avisados".
  if (falha === "geral")
    await avisarAdminsDaFalha({ livro, etapa, codigo }).catch((e) =>
      logarSemTexto("avisar admin", e),
    );
}

export const processarGravacaoFn = inngest.createFunction(
  {
    id: "processar-gravacao",
    name: "Processar gravação",
    triggers: [{ event: EVENTO_GRAVACAO }],
    retries: (TENTATIVAS_POR_PASSO - 1) as 2,
    // Prompt 7: as partes de um lote passam uma de cada vez (o contêiner é um só).
    concurrency: {
      limit: 1,
      key: "has(event.data.chave) ? event.data.chave : event.data.recordingId",
    },
    // Cada passo numa chamada própria, com o teto inteiro da função (300 s no Hobby).
    checkpointing: false,
    onFailure: async ({ event, error }) => {
      const original = dadosDoEvento.safeParse(event.data?.event?.data);
      if (!original.success) return;
      // O contêiner: a história mais antiga da gravação.
      const db = clienteAdmin();
      const { data: srs } = await db
        .from("story_recordings")
        .select("story_id")
        .eq("recording_id", original.data.recordingId);
      const ids = (srs ?? []).map((x) => x.story_id);
      if (!ids.length) return;
      // Prompt 9: áudio acrescentado: quem falhou foi a proposta, não a história (já pronta).
      const { data: g } = await db
        .from("recordings")
        .select("para_historia")
        .eq("id", original.data.recordingId)
        .maybeSingle();
      if (g?.para_historia) {
        const { data: p } = await db
          .from("story_proposals")
          .select("id")
          .eq("story_id", g.para_historia)
          .eq("tipo", "audio")
          .eq("estado", "gerando")
          .maybeSingle();
        if (p) await falharProposta(p.id, error?.message);
        return;
      }
      const { data: s } = await db
        .from("stories")
        .select("id, book_id")
        .in("id", ids)
        .order("criado_em")
        .limit(1)
        .maybeSingle();
      if (s) await marcarFalha(s.id, s.book_id, error?.message);
    },
  },
  async ({ event, step }) => {
    const dados = dadosDoEvento.safeParse(event.data);
    if (!dados.success) throw new NonRetriableError("evento:dados_invalidos");
    return processarGravacao(
      dados.data.recordingId,
      dependencias(),
      passosDe(step),
    );
  },
);

/** Prompt 7: escreve uma história que saiu de uma divisão confirmada. */
export const escreverHistoriaFn = inngest.createFunction(
  {
    id: "escrever-historia",
    name: "Escrever história",
    triggers: [{ event: EVENTO_HISTORIA_CONFIRMADA }],
    retries: (TENTATIVAS_POR_PASSO - 1) as 2,
    concurrency: [
      { limit: 1, key: "event.data.historiaId" },
      { limit: EDICOES_SIMULTANEAS }, // uma divisão de 30 histórias não abre 30 edições de uma vez
    ],
    checkpointing: false,
    onFailure: async ({ event, error }) => {
      const original = dadosDaEscrita.safeParse(event.data?.event?.data);
      if (!original.success) return;
      const { data: s } = await clienteAdmin()
        .from("stories")
        .select("book_id")
        .eq("id", original.data.historiaId)
        .maybeSingle();
      if (s)
        await marcarFalha(original.data.historiaId, s.book_id, error?.message);
    },
  },
  async ({ event, step }) => {
    const dados = dadosDaEscrita.safeParse(event.data);
    if (!dados.success) throw new NonRetriableError("evento:dados_invalidos");
    const d = dependencias();
    const historia = dados.data.historiaId;
    const passos = passosDe(step);
    const r = await passos.run("retomar", async () => {
      const info = await d.banco.info(historia);
      if (!info) return { seguir: false, livro: null, estado: null };
      const seguir = info.estado === "ouvindo" || info.estado === "escrevendo";
      // O cartão sai de "Conferir" assim que a escrita começa.
      if (seguir)
        await d
          .publicar(info.livro, { tipo: "etapa", historia, etapa: "ouvindo" })
          .catch((e) => logarSemTexto("publicar retomar", e));
      return { seguir, livro: info.livro, estado: info.estado };
    });
    if (!r.seguir || !r.livro)
      return { fim: "ja_estava" as const, estado: r.estado };
    return escreverHistoria(historia, r.livro, d, passos);
  },
);

/** Prompt 9: tamanho ou "usar este áudio no texto", pedidos no editor. */
export const proporFn = inngest.createFunction(
  {
    id: "propor",
    name: "Proposta da IA",
    triggers: [{ event: EVENTO_PROPOSTA }],
    retries: (TENTATIVAS_POR_PASSO - 1) as 2,
    concurrency: [
      { limit: 1, key: "event.data.historiaId" },
      { limit: EDICOES_SIMULTANEAS },
    ],
    checkpointing: false,
    onFailure: async ({ event, error }) => {
      const original = dadosDaProposta.safeParse(event.data?.event?.data);
      if (original.success)
        await falharProposta(original.data.propostaId, error?.message);
    },
  },
  async ({ event, step }) => {
    const dados = dadosDaProposta.safeParse(event.data);
    if (!dados.success) throw new NonRetriableError("evento:dados_invalidos");
    const d = dependencias();
    const passos = passosDe(step);
    const tipo = await passos.run("tipo", async () => {
      const p = await d.propostas.proposta(dados.data.propostaId);
      return p && p.historia === dados.data.historiaId ? p.tipo : null;
    });
    if (tipo === "tamanho")
      return proporTamanho(dados.data.propostaId, d, passos);
    if (tipo === "audio") return proporAudio(dados.data.propostaId, d, passos);
    return { fim: "ja_estava" as const, proposta: dados.data.propostaId };
  },
);

/**
 * A cada 15 min: reenvia gravações recebidas que ficaram sem história (evento perdido) e
 * marca como "parada" a história em andamento há tempo demais. Nada fica preso em "Ouvindo…".
 */
export const varreduraFn = inngest.createFunction(
  {
    id: "varredura-pipeline",
    name: "Varredura do pipeline",
    triggers: [cron("*/15 * * * *")],
    retries: 1,
    checkpointing: false,
  },
  async ({ step }) => {
    const reenviadas = await step.run("orfas", async () => {
      const agora = Date.now();
      const orfas = (
        await gravacoesOrfas(clienteAdmin(), agora, VARREDURA_GRAVACAO_MIN)
      ).slice(0, 50);
      const janela = Math.floor(agora / (15 * 60_000));
      if (orfas.length)
        await inngest.send(
          orfas.map((g) => {
            const chave = chaveDoEvento(g);
            return {
              name: EVENTO_GRAVACAO,
              id: `${chave === g.id ? g.id : `${chave}:${g.id}`}:varredura:${janela}`,
              data: { recordingId: g.id, chave },
            };
          }),
        );
      return orfas.length;
    });

    // Prompt 7: história que saiu de uma divisão confirmada e não começou a ser escrita
    // (evento perdido): reenvia antes de qualquer "parada".
    const retomadas = await step.run("confirmadas", async () => {
      const db = clienteAdmin();
      const agora = Date.now();
      const { data } = await db
        .from("stories")
        .select("id, divisao_de, divisao")
        .eq("estado", "ouvindo")
        .lt(
          "atualizado_em",
          new Date(agora - VARREDURA_CONFIRMADA_MIN * 60_000).toISOString(),
        )
        .gt(
          "atualizado_em",
          new Date(agora - VARREDURA_PARADA_MIN * 60_000).toISOString(),
        )
        .limit(50);
      const ids = (data ?? [])
        .filter(
          (s) =>
            s.divisao_de ||
            Boolean((s.divisao as { final?: unknown } | null)?.final),
        )
        .map((s) => s.id);
      const janela = Math.floor(agora / (15 * 60_000));
      if (ids.length)
        await inngest.send(
          ids.map((historiaId) => ({
            name: EVENTO_HISTORIA_CONFIRMADA,
            id: `historia:${historiaId}:varredura:${janela}`,
            data: { historiaId },
          })),
        );
      return ids.length;
    });

    const paradas = await step.run("paradas", async () => {
      const db = clienteAdmin();
      const limite = new Date(
        Date.now() - VARREDURA_PARADA_MIN * 60_000,
      ).toISOString();
      const { data } = await db
        .from("stories")
        .select("id, book_id")
        .in("estado", ["ouvindo", "escrevendo", "dividindo"])
        .lt("atualizado_em", limite)
        .limit(50);
      const banco = bancoPipeline(db);
      let n = 0;
      for (const s of data ?? []) {
        if (
          await banco.mudarEtapa(s.id, "falhou", {
            etapa: "varredura",
            codigo: "parada",
          })
        ) {
          n++;
          await publicarNoLivro(s.book_id, {
            tipo: "etapa",
            historia: s.id,
            etapa: "falhou",
          }).catch((e) => logarSemTexto("publicar parada", e));
        }
      }
      return n;
    });

    // Prompt 9: proposta gerando há tempo demais vira "falhou" (com "Tentar de novo").
    const propostas = await step.run("propostas-paradas", async () => {
      const { data } = await clienteAdmin()
        .from("story_proposals")
        .select("id")
        .eq("estado", "gerando")
        .lt(
          "pedida_em",
          new Date(Date.now() - VARREDURA_PARADA_MIN * 60_000).toISOString(),
        )
        .limit(50);
      for (const p of data ?? [])
        await falharProposta(p.id, "varredura:parada");
      return (data ?? []).length;
    });

    // Prompt 10: contadores do player do QR com mais de 2 h.
    const contadores = await step.run("qr-contadores", async () => {
      const { data } = await clienteAdmin().rpc("servico_qr_limpar_consultas");
      return data ?? 0;
    });

    // S5 (T69): contadores por rede das portas públicas com mais de 2 h.
    const portas = await step.run("portas-contadores", async () => {
      const { data } = await clienteAdmin().rpc("servico_portas_limpar");
      return data ?? 0;
    });

    // Prompt 12: rascunhos de mensagem não enviados em 48 h saem com os arquivos (LGPD). Os
    // arquivos primeiro; a linha só sai depois (se o Storage falhar, a próxima varredura tenta).
    const rascunhos = await step.run("mensagens-rascunhos", async () => {
      const db = clienteAdmin();
      const { data } = await db.rpc("servico_mensagem_rascunhos_vencidos", {
        p_limite: 100,
      });
      const vencidos = data ?? [];
      if (!vencidos.length) return 0;
      const caminhos = vencidos.flatMap((r) =>
        [r.audio_caminho, r.foto_caminho].filter((c): c is string =>
          Boolean(c),
        ),
      );
      if (caminhos.length) {
        const { error } = await db.storage.from("mensagens").remove(caminhos);
        if (error) return 0;
      }
      const { data: n } = await db.rpc("servico_mensagem_apagar_rascunhos", {
        p_ids: vencidos.map((r) => r.id),
      });
      return n ?? 0;
    });

    // Prompt 14 (T60, LGPD): compra que não virou pagamento não guarda o e-mail para sempre. Uma
    // vez por dia, uma chamada leve ao Asaas para a chave não ser desativada por falta de uso.
    const compras = await step.run("compras-vencidas", async () => {
      const { data: n } = await clienteAdmin().rpc(
        "servico_apagar_compras_vencidas",
      );
      const agora = new Date();
      if (agora.getUTCHours() === 9 && agora.getUTCMinutes() < 15) {
        const p = pagamentoReal();
        if (p)
          await p.asaas.manterChaveViva().catch(async (e) => {
            await registrarEvento({
              quem: null,
              papel: "sistema",
              acao: "erro_servidor",
              livro: null,
              detalhes: {
                rota: "/inngest/compras-vencidas",
                tipo: tipoDoErro(e),
                digest: e instanceof ErroAsaas ? String(e.status) : "",
              },
            });
          });
      }
      return n ?? 0;
    });

    // LGPD (P87, T64): arquivo que chegou depois da exclusão de um livro (job em voo, upload
    // atrasado). Uma vez por dia, só prefixos com mais de 1 dia e sem livro no banco.
    const orfaos = await step.run("storage-orfaos", async () => {
      const agora = new Date();
      if (agora.getUTCHours() !== 10 || agora.getUTCMinutes() >= 15) return 0;
      return apagarOrfaos();
    });

    // S6 (T71): registros ficam para sempre; os de sistema (sem livro) com mais de
    // ANONIMIZAR_EVENTOS_SISTEMA_DIAS perdem o ator. Uma vez por dia, em blocos de 5.000.
    const retencao = await step.run("retencao", async () => {
      const agora = new Date();
      if (agora.getUTCHours() !== 7 || agora.getUTCMinutes() >= 15) return 0;
      const { data, error } = await clienteAdmin().rpc("servico_retencao");
      if (error) throw new Error("retencao");
      return data ?? 0;
    });

    return {
      reenviadas,
      retomadas,
      paradas,
      propostas,
      contadores,
      portas,
      rascunhos,
      compras,
      orfaos,
      retencao,
    };
  },
);

export const funcoes = [
  processarGravacaoFn,
  escreverHistoriaFn,
  proporFn,
  varreduraFn,
  recortarQrFn,
  resumoSemanalFn,
  resumoDoLivroFn,
  exportarLivroFn,
  registrarFalhaFn,
  alertasAdminFn,
  conferirComprasFn,
  excluirLivroFn,
  backupCopiarFn,
  backupEnsaioFn,
];
