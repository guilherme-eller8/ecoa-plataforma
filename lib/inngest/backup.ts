import "server-only";
// S1 (auditoria de 01/12/2026, L4): cópia dos arquivos do Storage no Cloudflare R2, de hora em
// hora. O R2 fica numa conta fora do Supabase e o bucket tem trava de BACKUP_TRAVA_DIAS: um erro,
// um bug de exclusão ou uma conta invadida não apagam a voz e a cópia juntas.
// Os passos devolvem só caminhos (ids) e números (T36). Detalhes em docs/seguranca/backup.md.
import { NonRetriableError, cron } from "inngest";
import { diaBrasilia } from "@/lib/aderencia/calculo";
import { diagnosticoEnvBackup } from "@/lib/backup/config";
import { conferirCopias, copiarLote, hashes } from "@/lib/backup/copiar";
import {
  PASTA_EXCLUIDOS,
  alvosDoEnsaio,
  atrasados,
  chaveDaMarca,
  emLotes,
  estimarRestauracaoMin,
  livrosExcluidos,
  planejarCopia,
  planejarPurga,
  type ObjetoOrigem,
} from "@/lib/backup/plano";
import { ErroR2, type Armazem } from "@/lib/backup/r2";
import {
  BACKUP_ATRASO_H,
  BACKUP_LOTE_ARQUIVOS,
  BACKUP_LOTE_MB,
  BACKUP_MAX_POR_EXECUCAO,
  BACKUP_TRAVA_DIAS,
} from "@/lib/config";
import { adminsParaAvisar } from "@/lib/email/alerta";
import { enviarEmail } from "@/lib/email/enviar";
import { emailAlerta } from "@/lib/email/modelos";
import { armazemBackup } from "@/lib/env-backup";
import { urlDoApp } from "@/lib/env-servidor";
import { registrarEvento } from "@/lib/eventos";
import { clienteAdmin } from "@/lib/supabase/admin";
import { inngest } from "./cliente";

/** Todos os arquivos dos buckets do livro, por chave (bucket, nome). */
export async function objetosDoStorage(): Promise<ObjetoOrigem[]> {
  const db = clienteAdmin();
  const todos: ObjetoOrigem[] = [];
  let bucket: string | null = null;
  let nome: string | null = null;
  for (let i = 0; i < 10_000; i++) {
    const pagina: {
      data:
        | {
            bucket: string;
            nome: string;
            tamanho: number;
            atualizado_em: string;
          }[]
        | null;
      error: unknown;
    } = await db.rpc("servico_objetos_para_copia", {
      p_bucket: bucket ?? "",
      p_nome: nome ?? "",
      p_limite: 1000,
    });
    if (pagina.error) throw new Error("backup_listar_storage");
    const linhas = pagina.data ?? [];
    for (const l of linhas)
      todos.push({
        bucket: l.bucket,
        nome: l.nome,
        tamanho: Number(l.tamanho),
        atualizadoEm: l.atualizado_em,
      });
    if (linhas.length < 1000) return todos;
    bucket = linhas[linhas.length - 1].bucket;
    nome = linhas[linhas.length - 1].nome;
  }
  throw new Error("backup_storage_sem_fim");
}

function baixarDoStorage() {
  const db = clienteAdmin();
  return async (bucket: string, nome: string) => {
    const { data, error } = await db.storage.from(bucket).download(nome);
    if (error || !data) {
      // 404 = apagado depois da lista; qualquer outro erro tenta de novo.
      const status = (error as { status?: number; statusCode?: string } | null)
        ?.status;
      if (status === 404 || status === 400) return null;
      const { data: existe } = await db.storage.from(bucket).exists(nome);
      if (!existe) return null;
      throw new Error("backup_baixar");
    }
    return {
      bytes: new Uint8Array(await data.arrayBuffer()),
      tipo: data.type,
    };
  };
}

function exigirArmazem(): Armazem {
  const r2 = armazemBackup();
  if (!r2) throw new NonRetriableError("backup_sem_configuracao");
  return r2;
}

async function avisarUmaVezPorDia(
  chave: string,
  titulo: string,
  linhas: string[],
) {
  const admins = await adminsParaAvisar();
  const dia = diaBrasilia(new Date());
  for (const admin of admins)
    await enviarEmail(
      admin.email,
      emailAlerta({ titulo, linhas, urlAdmin: `${urlDoApp()}/admin/erros` }),
      { idempotencyKey: `${chave}:${dia}:${admin.id}` },
    );
}

export const backupCopiarFn = inngest.createFunction(
  {
    id: "backup-copiar",
    name: "Backup dos arquivos no R2",
    triggers: [cron("TZ=America/Sao_Paulo 7 * * * *")],
    concurrency: [{ limit: 1 }],
    retries: 2,
    checkpointing: false,
    onFailure: async () => {
      await avisarUmaVezPorDia("backup-falhou", "backup dos arquivos falhou", [
        "A cópia no R2 parou com erro depois das tentativas.",
        "Veja a função backup-copiar no Inngest.",
      ]).catch(() => undefined);
    },
  },
  async ({ step }) => {
    // Sem as variáveis: o backup está desligado. Um aviso por dia, sem falhar o job.
    const configurado = await step.run("configurado", () =>
      Boolean(armazemBackup()),
    );
    if (!configurado) {
      // Só os nomes das variáveis, nunca os valores.
      const { faltam, invalidas } = diagnosticoEnvBackup(process.env);
      await step.run("avisar-sem-configuracao", () =>
        avisarUmaVezPorDia(
          "backup-desligado",
          "backup dos arquivos desligado",
          [
            ...(faltam.length
              ? [`Faltam na Vercel (Production): ${faltam.join(", ")}.`]
              : []),
            ...(invalidas.length
              ? [
                  `Fora do formato: ${invalidas.join(", ")}. O Access Key ID do R2 tem 32 letras e números e o Secret, 64 (não use o "Token value").`,
                ]
              : []),
            "Os áudios estão sem cópia fora do Supabase.",
          ],
        ),
      );
      return { configurado: false, faltam, invalidas };
    }

    const plano = await step.run("planejar", async () => {
      const [origem, copias] = await Promise.all([
        objetosDoStorage(),
        exigirArmazem().listar(),
      ]);
      const pendentes = planejarCopia(origem, copias);
      const ficam = pendentes.slice(BACKUP_MAX_POR_EXECUCAO);
      return {
        total: origem.length,
        pendentes: pendentes.slice(0, BACKUP_MAX_POR_EXECUCAO),
        restantes: ficam.length,
        // Os que ficam para a próxima hora e já deviam ter cópia (os desta execução são
        // copiados abaixo; se um lote falhar, o job falha e o onFailure avisa).
        atrasados: atrasados(ficam, new Date(), BACKUP_ATRASO_H),
        // Decidido dentro do passo (memorizado): a repetição não muda de ideia na virada da hora.
        purgar: new Date().getUTCHours() === 7, // 4h de Brasília
      };
    });

    const lotes = emLotes(
      plano.pendentes,
      BACKUP_LOTE_MB * 1024 * 1024,
      BACKUP_LOTE_ARQUIVOS,
    );
    let copiados = 0;
    let bytes = 0;
    for (const [i, lote] of lotes.entries()) {
      const r = await step.run(`copiar-${i}`, () =>
        copiarLote({ baixar: baixarDoStorage(), r2: exigirArmazem() }, lote),
      );
      copiados += r.copiados;
      bytes += r.bytes;
    }

    // Uma vez por dia (4h de Brasília): apaga a cópia de livro excluído por pedido, depois da
    // trava. Só com marca de exclusão (gravada pelo job livro-excluir), nunca por "sumiu do banco".
    let purgados = 0;
    if (plano.purgar) {
      purgados = await step.run("purgar-excluidos", async () => {
        const r2 = exigirArmazem();
        const excluidos = livrosExcluidos(await r2.listar(PASTA_EXCLUIDOS));
        if (!excluidos.size) return 0;
        const apagar = planejarPurga(
          await r2.listar(),
          excluidos,
          new Date(),
          BACKUP_TRAVA_DIAS,
        );
        for (const chave of apagar) await r2.apagar(chave);
        return apagar.length;
      });
    }

    // Arquivo que já devia ter cópia e não tem: alerta (1 por dia) e evento para o /admin/erros.
    const atrasadosAgora = plano.atrasados;
    if (atrasadosAgora > 0)
      await step.run("avisar-atraso", async () => {
        await registrarEvento({
          quem: null,
          papel: "sistema",
          acao: "erro_servidor",
          livro: null,
          detalhes: {
            rota: "/inngest/backup-copiar",
            tipo: "atraso",
            digest: "",
          },
        });
        await avisarUmaVezPorDia(
          "backup-atrasado",
          "backup dos arquivos atrasado",
          [
            `${atrasadosAgora} arquivo(s) sem cópia há mais de ${BACKUP_ATRASO_H} h.`,
            "Veja a função backup-copiar no Inngest.",
          ],
        );
      });

    return {
      configurado: true,
      total: plano.total,
      pendentes: plano.pendentes.length + plano.restantes,
      copiados,
      bytes,
      purgados,
    };
  },
);

/** Marca no R2 que o livro foi excluído por pedido: a purga apaga a cópia depois da trava. */
export async function marcarExclusaoNoBackup(livro: string) {
  const r2 = armazemBackup();
  if (!r2) return "sem_backup" as const;
  const vazio = new Uint8Array(0);
  return r2.gravar(chaveDaMarca(livro), vazio, {
    tipo: "application/octet-stream",
    ...hashes(vazio),
  });
}

export const EVENTO_ENSAIO_BACKUP = "backup/ensaio";

/**
 * Ensaio de restauração (S1, L5), todo dia 1º às 6h30 de Brasília ou pelo evento backup/ensaio:
 * baixa cada cópia do R2, confere o sha256 contra o gravado e contra o Storage, mede o tempo
 * (RTO estimado) e prova a trava tentando apagar uma cópia (o R2 tem de recusar). Não grava
 * nada no Storage. O resultado vai por e-mail ao admin e para events (só números).
 */
export const backupEnsaioFn = inngest.createFunction(
  {
    id: "backup-ensaio",
    name: "Ensaio de restauração do backup (R2)",
    triggers: [
      cron("TZ=America/Sao_Paulo 30 6 1 * *"),
      { event: EVENTO_ENSAIO_BACKUP },
    ],
    concurrency: [{ limit: 1 }],
    retries: 1,
    checkpointing: false,
  },
  async ({ step }) => {
    const alvos = await step.run("listar", async () =>
      alvosDoEnsaio(await exigirArmazem().listar()),
    );
    if (!alvos.length) throw new NonRetriableError("ensaio_sem_copias");

    let conferidos = 0;
    let semHash = 0;
    let bytes = 0;
    let ms = 0;
    const divergentes: string[] = [];
    for (const [i, lote] of emLotes(
      alvos,
      BACKUP_LOTE_MB * 1024 * 1024,
      BACKUP_LOTE_ARQUIVOS,
    ).entries()) {
      const r = await step.run(`conferir-${i}`, async () => {
        const inicio = Date.now();
        const c = await conferirCopias(
          { baixar: baixarDoStorage(), r2: exigirArmazem() },
          lote,
        );
        return {
          ...c,
          bytes: lote.reduce((s, x) => s + x.tamanho, 0),
          ms: Date.now() - inicio,
        };
      });
      conferidos += r.conferidos;
      semHash += r.semHash;
      bytes += r.bytes;
      ms += r.ms;
      divergentes.push(...r.divergentes);
    }

    // A trava: tentar apagar a cópia mais antiga tem de falhar. Se apagar, a próxima hora copia
    // de novo (o original está no Storage), mas o alerta sai na hora.
    const trava = await step.run("provar-trava", async () => {
      try {
        await exigirArmazem().apagar(alvos[0].chave);
        return { segura: false, status: 0 };
      } catch (e) {
        if (e instanceof ErroR2) return { segura: true, status: e.status };
        throw e;
      }
    });

    const rtoMin = estimarRestauracaoMin(ms);
    const ok = divergentes.length === 0 && trava.segura;
    await step.run("registrar", async () => {
      await registrarEvento({
        quem: null,
        papel: "sistema",
        acao: "backup_ensaio",
        livro: null,
        detalhes: {
          arquivos: alvos.length,
          conferidos,
          divergentes: divergentes.length,
          sem_hash: semHash,
          mb: Math.round(bytes / 1048576),
          rto_min: rtoMin,
          trava: trava.segura,
        },
      });
      await avisarUmaVezPorDia(
        "backup-ensaio",
        ok ? "ensaio do backup: tudo certo" : "ensaio do backup: FALHOU",
        [
          `${conferidos} de ${alvos.length} arquivo(s) conferidos pelo sha256 (${(bytes / 1048576).toFixed(1)} MB).`,
          divergentes.length
            ? `${divergentes.length} cópia(s) diferente(s) do original. Veja backup-ensaio no Inngest.`
            : "Nenhuma cópia diferente do original.",
          trava.segura
            ? `Trava conferida: o R2 recusou apagar uma cópia (HTTP ${trava.status}).`
            : "A TRAVA NÃO SEGUROU: uma cópia foi apagada. Confira a regra do bucket no R2.",
          `Restaurar tudo levaria cerca de ${rtoMin} min (RTO estimado).`,
        ],
      );
    });
    if (!ok) throw new NonRetriableError("ensaio_falhou");
    return {
      arquivos: alvos.length,
      conferidos,
      semHash,
      bytes,
      rtoMin,
      trava,
    };
  },
);
