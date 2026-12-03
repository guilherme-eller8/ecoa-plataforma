import "server-only";
// Exclusão por pedido (P87, T64). O admin dispara `livro/excluir` com { excluir: livroId }: a
// chave não se chama `livro` de propósito, porque depois do passo `banco` o livro não existe e
// o registro de falha (falhas.ts) gravaria um book_id que a FK recusa.
// Nada de texto nem e-mail sai nos retornos dos passos (T36): só ids e números.
import { NonRetriableError } from "inngest";
import { z } from "zod";
import { EXCLUSAO_VARREDURA_DE_NOVO_H } from "@/lib/config";
import { avisarAdminsDaExclusao } from "@/lib/email/alerta";
import { emailExclusaoHoje } from "@/lib/email/modelos";
import { enviarEmail } from "@/lib/email/enviar";
import { registrarEvento } from "@/lib/eventos";
import {
  BUCKETS_DO_LIVRO,
  apagarContas,
  apagarObjetos,
  type DepsExclusao,
} from "@/lib/exclusao/executar";
import { clienteAdmin } from "@/lib/supabase/admin";
import { marcarExclusaoNoBackup } from "./backup";
import { inngest } from "./cliente";

export const EVENTO_EXCLUIR_LIVRO = "livro/excluir";

const dados = z.object({ excluir: z.uuid() });

function depsReais(): DepsExclusao {
  const db = clienteAdmin();
  return {
    listar: async (livro, bucket, limite) => {
      const { data, error } = await db.rpc("servico_objetos_do_livro", {
        p_livro: livro,
        p_bucket: bucket,
        p_limite: limite,
      });
      if (error) throw new Error("storage_listar");
      return data ?? [];
    },
    remover: async (bucket, caminhos) => {
      const { error } = await db.storage.from(bucket).remove(caminhos);
      if (error) throw new Error("storage_remover");
    },
    contaSemLivro: async (usuario) => {
      const { data, error } = await db.rpc("servico_conta_sem_livro", {
        p_usuario: usuario,
      });
      if (error) throw new Error("conta_sem_livro");
      return data === true;
    },
    apagarConta: async (usuario) => {
      const { error } = await db.auth.admin.deleteUser(usuario);
      if (!error) return "apagada";
      if (error.status === 404) return "nao_existe";
      throw new Error("auth_apagar");
    },
  };
}

export const excluirLivroFn = inngest.createFunction(
  {
    id: "livro-excluir",
    name: "Excluir livro por pedido",
    triggers: [{ event: EVENTO_EXCLUIR_LIVRO }],
    retries: 4,
    concurrency: [{ limit: 1, key: "event.data.excluir" }],
    checkpointing: false,
    onFailure: async ({ event }) => {
      const original = dados.safeParse(event.data?.event?.data);
      if (!original.success) return;
      await avisarAdminsDaExclusao({
        livro: original.data.excluir,
        tipo: "falhou",
        frase: "A exclusão parou no meio. Abra o Inngest e rode de novo.",
      }).catch(() => undefined);
    },
  },
  async ({ event, step }) => {
    const lido = dados.safeParse(event.data);
    if (!lido.success) throw new NonRetriableError("evento_invalido");
    const livro = lido.data.excluir;

    // 1. Confere pedido e carência, guarda as contas e avisa o responsável. Se o livro já não
    // existe (repetição depois do passo banco), segue para o Storage sem contas novas.
    const contas = await step.run("preparar", async () => {
      const db = clienteAdmin();
      const { data: b } = await db
        .from("books")
        .select("id, autor_nome, autor_apelido, exclusao_pedida_em")
        .eq("id", livro)
        .maybeSingle();
      if (!b) return [] as string[];
      const { data: pedidos } = await db.rpc("admin_pedidos_exclusao");
      const pedido = (pedidos ?? []).find((p) => p.livro === livro);
      if (!pedido) throw new NonRetriableError("exclusao_nao_pedida");
      if (Date.parse(pedido.pode_em) > Date.now())
        throw new NonRetriableError("exclusao_em_carencia");
      const { data: ids, error } = await db.rpc("servico_contas_do_livro", {
        p_livro: livro,
      });
      if (error) throw new Error("contas_do_livro");
      const { data: resp } = await db
        .from("book_members")
        .select("user_id")
        .eq("book_id", livro)
        .eq("papel", "responsavel")
        .maybeSingle();
      if (resp) {
        const { data: u } = await db.auth.admin.getUserById(resp.user_id);
        if (u.user?.email)
          await enviarEmail(
            u.user.email,
            emailExclusaoHoje({
              autor: b.autor_apelido?.trim() || b.autor_nome?.trim() || "autor",
            }),
            { idempotencyKey: `exclusao-hoje:${livro}` },
          );
      }
      return ids ?? [];
    });

    // 2. Banco, numa transação. false = já tinha saído (repetição).
    await step.run("banco", async () => {
      const { data, error } = await clienteAdmin().rpc(
        "servico_excluir_livro",
        {
          p_livro: livro,
        },
      );
      if (error) throw new Error(error.message);
      return { apagou: data === true };
    });

    // 2b. Backup (S1): marca no R2 que o livro saiu; a purga diária apaga a cópia depois da
    // trava de BACKUP_TRAVA_DIAS. Antes do Storage: se parar aqui, nada se perdeu.
    await step.run("backup-marca", () => marcarExclusaoNoBackup(livro));

    // 3. Storage, bucket a bucket (o Supabase não deixa apagar storage.objects por SQL).
    const deps = depsReais();
    for (const bucket of BUCKETS_DO_LIVRO)
      await step.run(`storage-${bucket}`, () =>
        apagarObjetos(deps, livro, bucket),
      );

    // 4. Contas que ficaram sem livro (conferidas de novo na hora).
    const resultado = await step.run("contas", () =>
      apagarContas(deps, contas),
    );

    // 5. Upload em voo (a URL assinada vale até 2 h): varre de novo depois.
    await step.sleep("esperar-uploads", `${EXCLUSAO_VARREDURA_DE_NOVO_H}h`);
    for (const bucket of BUCKETS_DO_LIVRO)
      await step.run(`storage-de-novo-${bucket}`, () =>
        apagarObjetos(deps, livro, bucket),
      );

    // 6. A prova (S6, T71): o pedido do titular só fecha como atendido aqui, depois de banco,
    // arquivos e contas. Se o job parar antes, o pedido fica aberto e vence no /admin/pedidos.
    await step.run("registrar", async () => {
      const { error } = await clienteAdmin().rpc(
        "servico_titular_exclusao_concluida",
        { p_livro: livro },
      );
      if (error) throw new Error("titular_exclusao_concluida");
      await registrarEvento({
        quem: null,
        papel: "sistema",
        acao: "livro_excluido",
        livro: null,
      });
    });
    return { contas: resultado };
  },
);

/** Varredura diária: prefixos livros/{id}/ sem livro no banco (job em voo, upload atrasado). */
export async function apagarOrfaos(limite = 20): Promise<number> {
  const db = clienteAdmin();
  const deps = depsReais();
  let total = 0;
  for (const bucket of BUCKETS_DO_LIVRO) {
    const { data, error } = await db.rpc("servico_prefixos_orfaos", {
      p_bucket: bucket,
      p_limite: limite,
    });
    if (error) throw new Error("prefixos_orfaos");
    for (const livro of data ?? [])
      total += await apagarObjetos(deps, livro, bucket);
  }
  return total;
}
