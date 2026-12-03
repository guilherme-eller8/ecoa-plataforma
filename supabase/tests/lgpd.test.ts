// LGPD (prompt 15): aceite, pacote, pedido e exclusão por pedido (P85 a P87, T62 a T64).
// O livro cheio é montado direto no banco (superusuário), com uma linha de cada tabela que
// tem guarda, para a exclusão passar por todas elas.
import type { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { TERMOS_VERSAO as V } from "@/lib/config";
import { COLUNAS_DO_PACOTE } from "@/lib/pacote/colunas";
import { ativarPlano, como, criarBanco, criarUsuario, tenta } from "./banco";

const RAIZ = path.resolve(__dirname, "..");
const up = readFileSync(
  path.join(RAIZ, "migrations/20261204120000_lgpd.sql"),
  "utf8",
);
const down = readFileSync(
  path.join(RAIZ, "reversao/20261204120000_lgpd.down.sql"),
  "utf8",
);

// A reversão desce na ordem: a do S6 antes desta.
const downV2 = readFileSync(
  path.join(RAIZ, "reversao/20261208120000_lgpd_v2.down.sql"),
  "utf8",
);

let db: PGlite;

async function sql<T = Record<string, unknown>>(q: string, p: unknown[] = []) {
  return (await db.query<T>(q, p)).rows;
}

async function membro(usuario: string, q: string, p: unknown[] = []) {
  return como(db, "authenticated", { sub: usuario }, (tx) => tenta(tx, q, p));
}

async function linhasDoLivro(livro: string) {
  const tabelas = await sql<{ table_name: string }>(
    `select table_name from information_schema.columns
     where table_schema = 'public' and column_name = 'book_id' order by 1`,
  );
  const sobra: string[] = [];
  for (const { table_name } of tabelas) {
    const [{ n }] = await sql<{ n: number }>(
      `select count(*)::int n from public."${table_name}" where book_id = $1`,
      [livro],
    );
    if (n) sobra.push(`${table_name}=${n}`);
  }
  return sobra;
}

async function objeto(bucket: string, nome: string, bytes: number) {
  await sql(
    `insert into storage.objects (bucket_id, name, metadata) values ($1, $2, jsonb_build_object('size', $3::int))`,
    [bucket, nome, bytes],
  );
}

/** Um livro com uma linha em cada tabela que tem guarda (versão, proposta, transcrição, QR…). */
async function livroCheio(responsavel: string, autor = "Jair") {
  const livro = await ativarPlano(db, responsavel, autor);
  const gravacao = crypto.randomUUID();
  const caminho = `livros/${livro}/audios/${gravacao}.webm`;
  await sql(
    `insert into public.recordings (id, book_id, origem, nome_arquivo, caminho, content_type, tamanho_bytes)
     values ($1, $2, 'upload', 'a.webm', $3, 'audio/webm', 1000)`,
    [gravacao, livro, caminho],
  );
  await objeto("audios", caminho, 1000);
  // S4: histórico do sim do autor (só insert; sai com o livro pela porta da exclusão).
  await sql(
    `insert into public.autor_consentimentos (book_id, tipo, versao, texto_sha256, origem)
     values ($1, 'sim', 3, repeat('a', 64), 'conversa')`,
    [livro],
  );
  const [{ id: mae }] = await sql<{ id: string }>(
    `insert into public.stories (book_id, estado, pronta_em) values ($1, 'pronta', now()) returning id`,
    [livro],
  );
  const [{ id: historia }] = await sql<{ id: string }>(
    `insert into public.stories (book_id, estado, pronta_em, divisao_de) values ($1, 'pronta', now(), $2) returning id`,
    [livro, mae],
  );
  await sql(
    `insert into public.story_recordings (story_id, recording_id, book_id, ordem) values ($1, $2, $3, 1)`,
    [historia, gravacao, livro],
  );
  await sql(
    `insert into public.transcripts (recording_id, book_id, provedor, modelo, segmentos, palavras, minutos)
     values ($1, $2, 'teste', 'x', '[]', '[]', 1)`,
    [gravacao, livro],
  );
  const [{ id: proposta }] = await sql<{ id: string }>(
    `insert into public.story_proposals (story_id, book_id, tipo, tamanho, estado, decidida_em)
     values ($1, $2, 'tamanho', 'medio', 'descartada', now()) returning id`,
    [historia, livro],
  );
  await sql(
    `insert into public.story_versions (story_id, book_id, numero, origem, tamanho, conteudo, proposta_id)
     values ($1, $2, 1, 'ia', 'medio', '{}', $3)`,
    [historia, livro, proposta],
  );
  await sql(
    `insert into public.book_context (story_id, book_id, resumo) values ($1, $2, 'r')`,
    [historia, livro],
  );
  await sql(
    `insert into public.glossary_entries (book_id, tipo, nome, origem_story_id) values ($1, 'pessoa', 'Ana', $2)`,
    [livro, historia],
  );
  await sql(
    `insert into public.ai_usage (book_id, etapa, provedor, modelo, ok, custo_usd, story_id, recording_id)
     values ($1, 'escrever', 'teste', 'x', true, 0.01, $2, $3)`,
    [livro, historia, gravacao],
  );
  const [{ codigo }] = await sql<{ codigo: string }>(
    `insert into public.qr_codes (codigo, book_id, story_id) values (privado.qr_sortear_codigo(), $1, $2)
     returning codigo`,
    [livro, historia],
  );
  await sql(
    `insert into public.book_exports (book_id, versao, conteudo, qr_esperados) values ($1, 1, '{}', 1)`,
    [livro],
  );
  await objeto(
    "exportacoes",
    `livros/${livro}/v1-abcdefabcdef/miolo.pdf`,
    5000,
  );
  await objeto("qr", `livros/${livro}/${codigo}-abcdefabcdef.m4a`, 300);
  return { livro, historia, gravacao, codigo };
}

beforeAll(async () => {
  db = await criarBanco();
}, 60_000);

describe("aceite (P85, T62)", () => {
  it("só a versão atual, uma vez, e cada um lê só os próprios", async () => {
    const ana = await criarUsuario(db, "ana-aceite@x.com");
    const beto = await criarUsuario(db, "beto-aceite@x.com");
    expect(
      await membro(ana, `select public.aceitar_termos(9::smallint, 'entrada')`),
    ).toEqual({ erro: "termos_versao_antiga" });
    expect(
      await membro(
        ana,
        `select public.aceitar_termos(${V}::smallint, 'compra')`,
      ),
    ).toEqual({ erro: "termos_origem_invalida" });
    expect(
      (
        await membro(
          ana,
          `select public.aceitar_termos(${V}::smallint, 'entrada')`,
        )
      ).erro,
    ).toBeUndefined();
    await membro(
      ana,
      `select public.aceitar_termos(${V}::smallint, 'convite')`,
    );
    await membro(
      beto,
      `select public.aceitar_termos(${V}::smallint, 'convite')`,
    );
    const visto = await como(db, "authenticated", { sub: ana }, (tx) =>
      tx.query<{ origem: string }>(`select origem from public.aceites`),
    );
    expect(visto.rows).toEqual([{ origem: "entrada" }]);
    expect(
      await membro(
        ana,
        `insert into public.aceites (user_id, versao, origem) values ($1, ${V}, 'entrada')`,
        [beto],
      ),
    ).toMatchObject({ erro: expect.stringMatching(/permission denied/) });
    expect(await membro(ana, `delete from public.aceites`)).toMatchObject({
      erro: expect.stringMatching(/permission denied/),
    });
  });

  it("sem sessão não aceita", async () => {
    const r = await como(db, "authenticated", {}, (tx) =>
      tenta(tx, `select public.aceitar_termos(${V}::smallint, 'entrada')`),
    );
    expect(r).toEqual({ erro: "sem_sessao" });
  });

  it("a compra guarda a versão; a de 3 argumentos (app antigo) continua", async () => {
    const dono = "a".repeat(64);
    const [{ id }] = await sql<{ id: string }>(
      `select public.compra_criar('c1@x.com', $1, 'sandbox', ${V}::smallint) id`,
      [dono],
    );
    const [{ termos_versao }] = await sql<{ termos_versao: number }>(
      `select termos_versao from public.payments where id = $1`,
      [id],
    );
    expect(termos_versao).toBe(V);
    const [{ id: antiga }] = await sql<{ id: string }>(
      `select public.compra_criar('c2@x.com', $1, 'sandbox') id`,
      [dono],
    );
    expect(antiga).toBeTruthy();
    await expect(
      sql(
        `select public.compra_criar('c3@x.com', $1, 'sandbox', 9::smallint)`,
        [dono],
      ),
    ).rejects.toThrow(/termos_versao_antiga/);
  });

  it("aprovar grava o aceite do responsável na mesma transação; sem versão, não grava", async () => {
    const dono = "b".repeat(64);
    const aprovar = async (email: string, versao: number | null) => {
      const usuario = await criarUsuario(db, email);
      const [{ id }] = await sql<{ id: string }>(
        `select public.compra_criar($1, $2, 'sandbox', $3::smallint) id`,
        [email, dono, versao],
      );
      await sql(
        `select * from public.compra_registrar($1, $2, 'aprovar', 46700, 'pix', 1, $3, null)`,
        [id, `ref-${email}`, usuario],
      );
      return sql<{ origem: string }>(
        `select origem from public.aceites where user_id = $1`,
        [usuario],
      );
    };
    expect(await aprovar("d1@x.com", V)).toEqual([{ origem: "compra" }]);
    expect(await aprovar("d2@x.com", null)).toEqual([]);
  });
});

describe("baixar tudo (P86, T63)", () => {
  it("só o responsável, só o que o banco reconhece e chegou inteiro", async () => {
    const resp = await criarUsuario(db, "resp-pacote@x.com");
    const cofa = await criarUsuario(db, "cofa-pacote@x.com");
    const { livro } = await livroCheio(resp);
    await sql(
      `insert into public.book_members (book_id, user_id, papel) values ($1, $2, 'cofacilitador')`,
      [livro, cofa],
    );
    // Órfão (sem linha no banco) e upload pela metade (tamanho zero): fora.
    await objeto(
      "audios",
      `livros/${livro}/audios/${crypto.randomUUID()}.webm`,
      900,
    );
    const metade = crypto.randomUUID();
    const caminho = `livros/${livro}/audios/${metade}.webm`;
    await sql(
      `insert into public.recordings (id, book_id, origem, nome_arquivo, caminho, content_type, tamanho_bytes)
       values ($1, $2, 'upload', 'b.webm', $3, 'audio/webm', 1000)`,
      [metade, livro, caminho],
    );
    await objeto("audios", caminho, 0);

    const r = await como(db, "authenticated", { sub: resp }, (tx) =>
      tx.query<{ bucket: string; tipo: string; bytes: number }>(
        `select bucket, tipo, bytes from public.pacote_arquivos($1)`,
        [livro],
      ),
    );
    expect(r.rows).toEqual([
      { bucket: "audios", tipo: "gravacao", bytes: 1000 },
    ]);
    expect(
      await membro(cofa, `select * from public.pacote_arquivos($1)`, [livro]),
    ).toEqual({ erro: "so_responsavel" });
  });
});

describe("colunas que o Baixar tudo lê com a sessão", () => {
  it.each(Object.entries(COLUNAS_DO_PACOTE))("%s", async (tabela, colunas) => {
    const resp = await criarUsuario(db, `col-${tabela}@x.com`);
    await ativarPlano(db, resp, "Col");
    // stories(titulo) é embutido do PostgREST: aqui confere a coluna da tabela ligada.
    const lista = colunas.replace("stories(titulo)", "story_id");
    const r = await membro(
      resp,
      `select ${lista} from public.${tabela} limit 1`,
    );
    expect(r.erro).toBeUndefined();
    if (tabela === "story_recordings")
      expect(
        (await membro(resp, `select titulo from public.stories limit 1`)).erro,
      ).toBeUndefined();
  });
});

describe("pedido de exclusão (P87)", () => {
  it("só o responsável pede e cancela; pedido do admin o responsável não cancela", async () => {
    const resp = await criarUsuario(db, "resp-pedido@x.com");
    const cofa = await criarUsuario(db, "cofa-pedido@x.com");
    const livro = await ativarPlano(db, resp, "Lia");
    await sql(
      `insert into public.book_members (book_id, user_id, papel) values ($1, $2, 'cofacilitador')`,
      [livro, cofa],
    );
    expect(
      await membro(cofa, `select public.pedir_exclusao($1)`, [livro]),
    ).toEqual({ erro: "so_responsavel" });
    expect(
      (await membro(resp, `select public.pedir_exclusao($1)`, [livro])).erro,
    ).toBeUndefined();
    const [b] = await sql<{ por: string; origem: string }>(
      `select exclusao_pedida_por por, exclusao_origem origem from public.books where id = $1`,
      [livro],
    );
    expect(b).toEqual({ por: resp, origem: "app" });
    expect(
      (await membro(resp, `select public.cancelar_exclusao($1)`, [livro])).erro,
    ).toBeUndefined();

    const admin = await criarUsuario(db, "admin-pedido@x.com");
    await sql(
      `select public.admin_pedir_exclusao($1, $2, now(), 'dado_do_livro')`,
      [livro, admin],
    );
    expect(
      await membro(resp, `select public.cancelar_exclusao($1)`, [livro]),
    ).toEqual({ erro: "exclusao_do_titular" });
    const lista = await sql<{ origem: string }>(
      `select origem from public.admin_pedidos_exclusao() where livro = $1`,
      [livro],
    );
    expect(lista).toEqual([{ origem: "admin" }]);
    await sql(`select public.admin_cancelar_exclusao($1)`, [livro]);
    expect(
      await membro(resp, `select public.admin_pedidos_exclusao()`),
    ).toMatchObject({ erro: expect.stringMatching(/permission denied/) });
  });
});

describe("exclusão (P87, T64)", () => {
  it("recusa sem pedido e na carência", async () => {
    const resp = await criarUsuario(db, "resp-carencia@x.com");
    const livro = await ativarPlano(db, resp, "Rui");
    await expect(
      sql(`select public.servico_excluir_livro($1)`, [livro]),
    ).rejects.toThrow(/exclusao_nao_pedida/);
    await membro(resp, `select public.pedir_exclusao($1)`, [livro]);
    await expect(
      sql(`select public.servico_excluir_livro($1)`, [livro]),
    ).rejects.toThrow(/exclusao_em_carencia/);
  });

  it("apaga tudo do livro, guarda o código do QR e não toca no outro livro", async () => {
    const resp = await criarUsuario(db, "resp-cheio@x.com");
    const outra = await criarUsuario(db, "outra-cheio@x.com");
    const admin = await criarUsuario(db, "admin-cheio@x.com");
    await sql(
      `update auth.users set raw_app_meta_data = '{"role":"admin"}' where id = $1`,
      [admin],
    );
    const cheio = await livroCheio(resp);
    const outro = await livroCheio(outra, "Zé");
    // A outra pessoa e o admin também estão no livro excluído; a outra tem outro livro.
    await sql(
      `insert into public.book_members (book_id, user_id, papel) values ($1, $2, 'cofacilitador'), ($1, $3, 'cofacilitador')`,
      [cheio.livro, outra, admin],
    );
    const [{ c: contas }] = await sql<{ c: string[] }>(
      `select public.servico_contas_do_livro($1) c`,
      [cheio.livro],
    );
    expect(contas).toEqual([resp]);

    await sql(
      `update public.books set exclusao_pedida_em = now() - interval '8 days', exclusao_origem = 'app' where id = $1`,
      [cheio.livro],
    );
    const [{ r }] = await sql<{ r: boolean }>(
      `select public.servico_excluir_livro($1) r`,
      [cheio.livro],
    );
    expect(r).toBe(true);
    expect(await linhasDoLivro(cheio.livro)).toEqual([]);
    expect((await linhasDoLivro(outro.livro)).length).toBeGreaterThan(5);

    const [{ n }] = await sql<{ n: number }>(
      `select count(*)::int n from public.qr_codigos_extintos where codigo = $1`,
      [cheio.codigo],
    );
    expect(n).toBe(1);
    const [{ r: ouvir }] = await sql<{ r: { estado: string } }>(
      `select public.servico_ouvir_qr($1, $2) r`,
      [cheio.codigo, "c".repeat(64)],
    );
    expect(ouvir.estado).toBe("removido");
    const [{ r: outroOuvir }] = await sql<{ r: { estado: string } }>(
      `select public.servico_ouvir_qr($1, $2) r`,
      [outro.codigo, "c".repeat(64)],
    );
    expect(outroOuvir.estado).not.toBe("removido");

    const [{ r: repetir }] = await sql<{ r: boolean }>(
      `select public.servico_excluir_livro($1) r`,
      [cheio.livro],
    );
    expect(repetir).toBe(false);
    // Os objetos continuam até o servidor apagar pela API; a lista os encontra.
    const objetos = await sql<{ n: string }>(
      `select public.servico_objetos_do_livro($1, 'audios', 1000) n`,
      [cheio.livro],
    );
    expect(objetos).toHaveLength(1);
    expect(
      (
        await sql<{ s: boolean }>(
          `select public.servico_conta_sem_livro($1) s`,
          [resp],
        )
      )[0].s,
    ).toBe(true);
    expect(
      (
        await sql<{ s: boolean }>(
          `select public.servico_conta_sem_livro($1) s`,
          [outra],
        )
      )[0].s,
    ).toBe(false);
  });

  it("conta com convite pendente para o e-mail não é apagada", async () => {
    const resp = await criarUsuario(db, "resp-convite@x.com");
    const livro = await ativarPlano(db, resp, "Bia");
    const novo = await criarUsuario(db, "convidado-lgpd@x.com");
    await sql(
      `insert into public.book_invites (id, book_id, email, token_hash, chave_versao, criado_por, expira_em)
       values (gen_random_uuid(), $1, 'convidado-lgpd@x.com', $2, 1, $3, now() + interval '1 day')`,
      [livro, "d".repeat(64), resp],
    );
    const [{ s }] = await sql<{ s: boolean }>(
      `select public.servico_conta_sem_livro($1) s`,
      [novo],
    );
    expect(s).toBe(false);
  });

  it("compra aprovada cujo livro foi excluído não cria outro livro", async () => {
    const usuario = await criarUsuario(db, "compra-excluida@x.com");
    const [{ id }] = await sql<{ id: string }>(
      `select public.compra_criar('compra-excluida@x.com', $1, 'sandbox', ${V}::smallint) id`,
      ["e".repeat(64)],
    );
    await sql(
      `select * from public.compra_registrar($1, 'ref-x', 'aprovar', 46700, 'pix', 1, $2, null)`,
      [id, usuario],
    );
    const [{ book_id: livro }] = await sql<{ book_id: string }>(
      `select book_id from public.payments where id = $1`,
      [id],
    );
    await sql(
      `update public.books set exclusao_pedida_em = now() - interval '8 days', exclusao_origem = 'app' where id = $1`,
      [livro],
    );
    await sql(`select public.servico_excluir_livro($1)`, [livro]);
    const [p] = await sql<{ book_id: string | null; estado: string }>(
      `select book_id, estado from public.payments where id = $1`,
      [id],
    );
    expect(p).toEqual({ book_id: null, estado: "aprovado" });
    const antes = await sql(`select count(*)::int n from public.books`);
    // O aviso do Asaas chega de novo (e até sem responsável): não falha nem cria livro.
    await sql(
      `select * from public.compra_registrar($1, 'ref-x', 'aprovar', 46700, 'pix', 1, null, null)`,
      [id],
    );
    expect(await sql(`select count(*)::int n from public.books`)).toEqual(
      antes,
    );
  });
});

describe("guardas (T64)", () => {
  it("toda guarda de apagar das tabelas com book_id tem a porta da exclusão", async () => {
    const guardas = await sql<{
      tabela: string;
      funcao: string;
      fonte: string;
    }>(
      `select c.relname tabela, p.proname funcao, p.prosrc fonte
       from pg_trigger t
       join pg_class c on c.oid = t.tgrelid
       join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
       join pg_proc p on p.oid = t.tgfoid
       where not t.tgisinternal
         and (t.tgtype & 8) <> 0          -- dispara em DELETE
         and (t.tgtype & 1) <> 0          -- por linha
         and (t.tgtype & 2) <> 0          -- BEFORE
         and exists (select 1 from information_schema.columns k
                     where k.table_schema = 'public' and k.table_name = c.relname and k.column_name = 'book_id')`,
    );
    expect(guardas.length).toBeGreaterThanOrEqual(6);
    for (const g of guardas)
      expect(
        `${g.tabela}:${g.fonte.includes("privado.excluindo(old.book_id)")}`,
      ).toBe(`${g.tabela}:true`);
  });

  it("sem a exclusão em curso, e com o GUC de outro livro, a guarda continua recusando", async () => {
    const resp = await criarUsuario(db, "resp-guarda@x.com");
    const a = await livroCheio(resp, "Teo");
    const b = await livroCheio(resp, "Ivo");
    await expect(
      sql(`delete from public.story_versions where book_id = $1`, [a.livro]),
    ).rejects.toThrow(/versao_imutavel/);
    await expect(
      db.transaction(async (tx) => {
        await tx.query(`select set_config('ecoa.excluir_livro', $1, true)`, [
          b.livro,
        ]);
        await tx.query(`delete from public.qr_codes where book_id = $1`, [
          a.livro,
        ]);
      }),
    ).rejects.toThrow(/qr_imutavel/);
  });

  it("o sorteio descarta código extinto", async () => {
    const fonte = (
      await sql<{ s: string }>(
        `select prosrc s from pg_proc where proname = 'qr_sortear_codigo'`,
      )
    )[0].s;
    expect(fonte).toContain("qr_codigos_extintos");
  });
});

describe("reversão", () => {
  it("trava com dado LGPD; forçada desce e sobe", async () => {
    await expect(db.exec(down)).rejects.toThrow(/reversao_com_dados_lgpd/);
    await db.exec(`set ecoa.reversao_destrutiva = 'sim'`);
    await db.exec(downV2); // a v2 (S6) desce antes; com pedidos, a prova fica (parcial)
    await db.exec(down);
    const [{ t }] = await sql<{ t: string | null }>(
      `select to_regclass('public.aceites')::text t`,
    );
    expect(t).toBeNull();
    await db.exec(up);
    await db.exec(`reset ecoa.reversao_destrutiva`);
  }, 60_000);
});
