// S4 (P88, T68): o sim do próprio autor no modo conversa, com histórico só de inserção, versão
// atual exigida pela RLS e revogação que guarda a prova. docs/designs/consentimento-autor-conversa.md.
import type { PGlite } from "@electric-sql/pglite";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  HASHES_CONSENTIMENTO_AUTOR,
  provaDoConsentimento,
} from "@/lib/autor/consentimento";
import {
  ativarPlano,
  como,
  consentirAutor,
  criarBanco,
  criarUsuario,
  tenta,
  vencerPlano,
} from "./banco";

const RAIZ = path.resolve(__dirname, "..");
const down = readFileSync(
  path.join(
    RAIZ,
    "reversao/20261206120000_consentimento_autor_conversa.down.sql",
  ),
  "utf8",
);
const downV2 = readFileSync(
  path.join(RAIZ, "reversao/20261208120000_lgpd_v2.down.sql"),
  "utf8",
);
const { p_versao: V, p_texto_sha256: H } = provaDoConsentimento();
const hash = (t: string) =>
  createHash("sha256").update(t, "utf8").digest("hex");

let db: PGlite;
let ana: string; // responsável do livro A
let beto: string; // responsável do livro B
let livroA: string;
let livroB: string;

/** Chama como membro; devolve o valor ou o erro. */
async function comoMembro<T>(usuario: string, sql: string, args: unknown[]) {
  return como(db, "authenticated", { sub: usuario }, async (tx) => {
    await tx.exec("savepoint s");
    try {
      const r = await tx.query<{ v: T }>(sql, args);
      return { valor: r.rows[0]?.v };
    } catch (e) {
      await tx.exec("rollback to savepoint s");
      return { erro: (e as Error).message };
    }
  });
}

const consentirNaConversa = (
  usuario: string,
  livro: string,
  versao = V,
  texto = H,
) =>
  comoMembro<string>(
    usuario,
    `select public.consentir_pelo_autor($1, $2::smallint, $3) v`,
    [livro, versao, texto],
  );

async function livro(id: string) {
  const r = await db.query<{
    em: string | null;
    versao: number | null;
    origem: string | null;
    revogado: string | null;
  }>(
    `select autor_consentimento_em em, autor_consentimento_versao versao,
       autor_consentimento_origem origem, autor_consentimento_revogado_em revogado
     from public.books where id = $1`,
    [id],
  );
  return r.rows[0];
}

async function historico(id: string) {
  const r = await db.query<{
    tipo: string;
    versao: number | null;
    texto_sha256: string | null;
    origem: string;
    por: string | null;
    autor_nome: string | null;
  }>(
    `select tipo, versao, texto_sha256, origem, por, autor_nome
     from public.autor_consentimentos where book_id = $1 order by criado_em, id`,
    [id],
  );
  return r.rows;
}

/** Linha "enviando" de gravação como membro (a RLS decide). */
function gravar(
  usuario: string,
  livroId: string,
  origem: "conversa" | "upload",
) {
  const id = crypto.randomUUID();
  return como(db, "authenticated", { sub: usuario }, (tx) =>
    tenta(
      tx,
      `insert into public.recordings (id, book_id, origem, nome_arquivo, caminho, content_type, tamanho_bytes)
       values ($1, $2, $3::public.recording_origem, 'a.webm', $4, 'audio/webm', 1000)`,
      [id, livroId, origem, `livros/${livroId}/audios/${id}.webm`],
    ),
  );
}

async function trocarLink(livroId: string, usuario: string, token: string) {
  await como(db, "service_role", {}, (tx) =>
    tx.query(
      `select public.servico_trocar_link_autor($1, $2, gen_random_uuid(), $3, 1::smallint)`,
      [livroId, usuario, hash(token)],
    ),
  );
}

const consentirPeloLink = (token: string, versao = V, texto = H) =>
  como(db, "anon", {}, async (tx) => {
    const r = await tx.query<{ v: boolean }>(
      `select public.autor_consentir($1, $2::smallint, $3) v`,
      [token, versao, texto],
    );
    return r.rows[0].v;
  });

beforeAll(async () => {
  db = await criarBanco();
  ana = await criarUsuario(db, "ana@exemplo.com");
  beto = await criarUsuario(db, "beto@exemplo.com");
  livroA = await ativarPlano(db, ana, "Jair");
  livroB = await ativarPlano(db, beto, "Zé");
});
afterAll(async () => {
  await db.close();
});

describe("o sim pela conversa", () => {
  it("sem o sim, a RLS recusa gravação de conversa; upload continua passando", async () => {
    expect((await gravar(ana, livroA, "conversa")).erro).toMatch(
      /row-level security/,
    );
    expect((await gravar(ana, livroA, "upload")).erro).toBeUndefined();
  });

  it("membro de outro livro não consente; anon e porta_autor não executam", async () => {
    expect((await consentirNaConversa(beto, livroA)).erro).toBe(
      "sem_permissao",
    );
    for (const papel of ["anon", "porta_autor"] as const) {
      const r = await como(db, papel, {}, (tx) =>
        tenta(tx, `select public.consentir_pelo_autor($1, $2::smallint, $3)`, [
          livroA,
          V,
          H,
        ]),
      );
      expect(r.erro).toMatch(/permission denied/);
    }
  });

  it("versão diferente da atual ou hash inválido: dados_invalidos", async () => {
    expect((await consentirNaConversa(ana, livroA, 2)).erro).toBe(
      "dados_invalidos",
    );
    expect((await consentirNaConversa(ana, livroA, V, "nao-e-hash")).erro).toBe(
      "dados_invalidos",
    );
  });

  it("grava versão, origem conversa e o histórico com quem segurava e o nome do autor", async () => {
    expect((await consentirNaConversa(ana, livroA)).valor).toBe("novo");
    expect(await livro(livroA)).toMatchObject({
      versao: 3,
      origem: "conversa",
      revogado: null,
    });
    expect(await historico(livroA)).toEqual([
      {
        tipo: "sim",
        versao: 3,
        texto_sha256: H,
        origem: "conversa",
        por: ana,
        autor_nome: "Jair",
      },
    ]);
    // De novo: nada muda, nenhuma linha nova.
    expect((await consentirNaConversa(ana, livroA)).valor).toBe("ja_tinha");
    expect(await historico(livroA)).toHaveLength(1);
  });

  it("com o sim, a gravação de conversa passa", async () => {
    expect((await gravar(ana, livroA, "conversa")).erro).toBeUndefined();
  });

  it("plano vencido: livro_fechado", async () => {
    const usuario = await criarUsuario(db, "cris@exemplo.com");
    const l = await ativarPlano(db, usuario, "Lia");
    await vencerPlano(db, l);
    expect((await consentirNaConversa(usuario, l)).erro).toBe("livro_fechado");
  });

  it("o membro lê o histórico do próprio livro, não o de outro", async () => {
    const r = await como(db, "authenticated", { sub: beto }, (tx) =>
      tx.query(`select 1 from public.autor_consentimentos where book_id = $1`, [
        livroA,
      ]),
    );
    expect(r.rows).toHaveLength(0);
  });

  it("o histórico não se edita nem se apaga", async () => {
    for (const sql of [
      `update public.autor_consentimentos set versao = 9 where book_id = $1`,
      `delete from public.autor_consentimentos where book_id = $1`,
    ]) {
      await expect(db.query(sql, [livroA])).rejects.toThrow(/versao_imutavel/);
    }
  });
});

describe("versões antigas", () => {
  it("um sim v2 não libera a conversa; o link pede de novo", async () => {
    const usuario = await criarUsuario(db, "dani@exemplo.com");
    const l = await ativarPlano(db, usuario, "Rosa");
    await consentirAutor(db, l, 2);
    expect((await gravar(usuario, l, "conversa")).erro).toMatch(
      /row-level security/,
    );
    const token = "v1_tokenDoAutorVersaoDois0";
    await trocarLink(l, usuario, token);
    const pagina = await como(db, "anon", {}, (tx) =>
      tx.query<{ p: { consentiu: boolean } }>(
        `select public.autor_pagina($1) p`,
        [token],
      ),
    );
    expect(pagina.rows[0].p.consentiu).toBe(false);
    const prep = await como(db, "anon", {}, (tx) =>
      tenta(
        tx,
        `select public.autor_preparar_gravacao($1, $2, null, 'webm', 1000, 10)`,
        [token, crypto.randomUUID()],
      ),
    );
    expect(prep.erro).toBe("sem_consentimento");
    // O link com a versão velha não grava; com a atual, sim.
    expect(
      await consentirPeloLink(token, 2, HASHES_CONSENTIMENTO_AUTOR[2]),
    ).toBe(false);
    expect(await consentirPeloLink(token)).toBe(true);
    expect(await livro(l)).toMatchObject({ versao: 3, origem: "link_autor" });
    expect((await historico(l)).at(-1)).toMatchObject({
      tipo: "sim",
      versao: 3,
      origem: "link_autor",
      por: null,
    });
  });
});

describe("revogação (B4)", () => {
  it("o admin revoga: para na hora, guarda a prova e bloqueia o sim pela conversa", async () => {
    const r = await como(db, "service_role", {}, (tx) =>
      tx.query<{ v: boolean }>(
        `select public.admin_revogar_consentimento_autor($1, $2, now(), 'dado_do_livro') v`,
        [livroA, beto],
      ),
    );
    expect(r.rows[0].v).toBe(true);
    expect(await livro(livroA)).toMatchObject({
      em: null,
      versao: null,
      origem: null,
    });
    expect((await livro(livroA)).revogado).not.toBeNull();
    const h = await historico(livroA);
    expect(h[0]).toMatchObject({ tipo: "sim", origem: "conversa" }); // a prova antiga fica
    expect(h.at(-1)).toMatchObject({
      tipo: "revogado",
      origem: "admin",
      por: beto,
    });
    expect((await gravar(ana, livroA, "conversa")).erro).toMatch(
      /row-level security/,
    );
    expect((await consentirNaConversa(ana, livroA)).erro).toBe("autor_revogou");
  });

  it("membro não revoga; só o link novo do autor reabre", async () => {
    const r = await como(db, "authenticated", { sub: ana }, (tx) =>
      tenta(
        tx,
        `select public.admin_revogar_consentimento_autor($1, $2, now(), 'documento')`,
        [livroA, ana],
      ),
    );
    expect(r.erro).toMatch(/permission denied/);
    const token = "v1_tokenNovoDepoisDaRevog0";
    await trocarLink(livroA, ana, token);
    expect(await consentirPeloLink(token)).toBe(true);
    expect(await livro(livroA)).toMatchObject({
      versao: 3,
      origem: "link_autor",
      revogado: null,
    });
  });
});

describe("constraints", () => {
  it("origem sem data e revogado com sim são recusados", async () => {
    await expect(
      db.query(
        `update public.books set autor_consentimento_origem = 'conversa',
         autor_consentimento_em = null, autor_consentimento_versao = null where id = $1`,
        [livroB],
      ),
    ).rejects.toThrow(/books_consentimento_origem/);
    await expect(
      db.query(
        `update public.books set autor_consentimento_revogado_em = now() where id = $1`,
        [livroA],
      ),
    ).rejects.toThrow(/books_consentimento_revogado_sem_sim/);
  });
});

describe("reversão", () => {
  it("trava com histórico novo; forçada, roda", async () => {
    await expect(db.exec(down)).rejects.toThrow(/reversao_com_consentimentos/);
    await db.exec(`set ecoa.reversao_destrutiva = 'sim'`);
    await db.exec(downV2); // a do S6 desce antes desta
    await db.exec(down);
    const r = await db.query(
      `select 1 from information_schema.tables where table_name = 'autor_consentimentos'`,
    );
    expect(r.rows).toHaveLength(0);
  });
});
