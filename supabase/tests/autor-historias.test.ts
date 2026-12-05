// Link do autor com a lista inteira, histórias, correção e complemento (P90 a P93).
// Tudo pela porta do token (anon → funções autor_* com dono porta_autor, T29).
import type { PGlite } from "@electric-sql/pglite";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  ativarPlano,
  como,
  consentirAutor,
  criarBanco,
  criarUsuario,
  tenta,
  vencerPlano,
} from "./banco";

let db: PGlite;
let ana: string;
let livroA: string;
let livroB: string;
const tokenA = "v1_tokenDoAutorDoLivroA0";
const tokenB = "v1_tokenDoAutorDoLivroB0";
const hash = (t: string) =>
  createHash("sha256").update(t, "utf8").digest("hex");

const RAIZ = path.resolve(__dirname, "..");
const DESCIDA = readFileSync(
  path.join(RAIZ, "reversao/20261209120000_autor_historias.down.sql"),
  "utf8",
);

async function trocarLink(livro: string, usuario: string, token: string) {
  await como(db, "service_role", {}, (tx) =>
    tx.query(
      `select public.servico_trocar_link_autor($1, $2, gen_random_uuid(), $3, 1::smallint)`,
      [livro, usuario, hash(token)],
    ),
  );
}

async function anon<T>(sql: string, args: unknown[] = []) {
  return como(db, "anon", {}, async (tx) => {
    await tx.exec("savepoint p");
    try {
      const q = await tx.query<{ r: T }>(sql, args);
      await tx.exec("release savepoint p");
      return { r: q.rows[0]?.r as T };
    } catch (e) {
      await tx.exec("rollback to savepoint p");
      return { erro: (e as Error).message };
    }
  });
}

async function historiaPronta(livro: string, estado = "pronta") {
  const r = await db.query<{ id: string }>(
    `insert into public.stories (book_id, estado, pronta_em, titulo) values ($1, $2::public.story_estado, case when $2 = 'pronta' then now() end, 'Da IA') returning id`,
    [livro, estado],
  );
  const id = r.rows[0].id;
  await db.query(
    `insert into public.story_versions (story_id, book_id, numero, origem, tamanho, conteudo, marcacoes)
     values ($1, $2, 1, 'ia', 'medio', $3::jsonb, $4::jsonb)`,
    [
      id,
      livro,
      JSON.stringify({
        titulo: "Da IA",
        paragrafos: [
          { texto: "Nasci em Piuí.", fontes: [1] },
          { texto: "Meu pai era ferreiro.", fontes: [2] },
        ],
        lacunas: [],
      }),
      JSON.stringify([
        { paragrafo: 1, inicio: 0, fim: 5 },
        { paragrafo: 2, inicio: 0, fim: 3 },
      ]),
    ],
  );
  return id;
}

type Historia = {
  existe: boolean;
  rev: number;
  estado: string;
  titulo: string;
  paragrafos: { id: string; texto: string }[];
  ocupada: string | null;
  complemento: boolean;
};

const ler = (token: string, story: string) =>
  anon<Historia>(`select public.autor_historia($1, $2) as r`, [token, story]);
const corrigir = (
  token: string,
  story: string,
  rev: number,
  par: string,
  texto: string,
) =>
  anon<number>(
    `select public.autor_corrigir_paragrafo($1, $2, $3, $4, $5) as r`,
    [token, story, rev, par, texto],
  );
const preparar = (
  token: string,
  campos: { prompt?: string | null; historia?: string | null; s?: number },
) =>
  anon<{ id: string }>(
    `select public.autor_preparar_gravacao($1, gen_random_uuid(), $2, 'webm', 300000, $3, $4) as r`,
    [token, campos.prompt ?? null, campos.s ?? 60, campos.historia ?? null],
  );

beforeAll(async () => {
  db = await criarBanco();
  ana = await criarUsuario(db, "ana@exemplo.com");
  const beto = await criarUsuario(db, "beto@exemplo.com");
  livroA = await ativarPlano(db, ana, "Jair");
  livroB = await ativarPlano(db, beto, "Zé");
  await trocarLink(livroA, ana, tokenA);
  await trocarLink(livroB, beto, tokenB);
  await consentirAutor(db, livroA);
  await consentirAutor(db, livroB);
  await db.query(
    `update public.books set ia_consentimento_em = now(), ia_consentimento_versao = privado.consentimento_ia_versao() where id in ($1, $2)`,
    [livroA, livroB],
  );
});

afterAll(async () => {
  await db.close();
});

describe("perguntas (P90)", () => {
  it("mostra para_enviar e enviada, enviadas primeiro; esconde respondida e pulada", async () => {
    const ins = (estado: string, texto: string) =>
      db.query(
        `insert into public.prompts (book_id, tipo, texto, origem, estado, enviada_em)
         values ($1, 'pergunta', $2, 'propria', $3::public.prompt_estado,
                 case when $3 = 'enviada' then now() end)`,
        [livroA, texto, estado],
      );
    await ins("para_enviar", "Pergunta na lista");
    await ins("enviada", "Pergunta enviada");
    await ins("respondida", "Já respondida");
    await ins("pulada", "Pulada");
    const r = await anon<{ perguntas: { texto: string; enviada: boolean }[] }>(
      `select public.autor_pagina($1) as r`,
      [tokenA],
    );
    if (!r.r) throw new Error(String(r.erro));
    expect(r.r!.perguntas.map((p) => p.texto)).toEqual([
      "Pergunta enviada",
      "Pergunta na lista",
    ]);
  });

  it("sugestão de causo em para_enviar mostra o texto, sem nome nem áudio", async () => {
    const c = await db.query<{ id: string }>(
      `insert into public.causos (book_id, nome, texto, consentimento_em, consentimento_versao)
       values ($1, 'Rita', 'A enchente de 79', now(), 1) returning id`,
      [livroA],
    );
    await db.query(
      `insert into public.prompts (book_id, tipo, texto, origem, causo_id, estado, sugestao_nome, sugestao_audio_caminho)
       values ($1, 'causo', 'A enchente de 79', 'causo', $2, 'para_enviar', 'Rita', 'livros/x/causos/a.webm')`,
      [livroA, c.rows[0].id],
    );
    const r = await anon<{
      perguntas: {
        texto: string;
        enviada: boolean;
        sugestao_nome: string | null;
        sugestao_audio: string | null;
      }[];
    }>(`select public.autor_pagina($1) as r`, [tokenA]);
    const p = r.r!.perguntas.find((x) => x.texto === "A enchente de 79");
    expect(p).toMatchObject({
      enviada: false,
      sugestao_nome: null,
      sugestao_audio: null,
    });
  });

  it("grava resposta a pergunta para_enviar e ela vira respondida", async () => {
    const p = await db.query<{ id: string }>(
      `insert into public.prompts (book_id, tipo, texto, origem, estado) values ($1, 'pergunta', 'Outra', 'propria', 'para_enviar') returning id`,
      [livroA],
    );
    const r = await preparar(tokenA, { prompt: p.rows[0].id });
    expect(r.erro).toBeUndefined();
  });

  it("não aceita pergunta de outro livro", async () => {
    const p = await db.query<{ id: string }>(
      `insert into public.prompts (book_id, tipo, texto, origem, estado) values ($1, 'pergunta', 'De B', 'propria', 'para_enviar') returning id`,
      [livroB],
    );
    const r = await preparar(tokenA, { prompt: p.rows[0].id });
    expect(r.erro).toMatch(/pergunta_invalida/);
  });
});

describe("histórias (P91)", () => {
  it("lista as do livro, com escrevendo; esconde falhou, arquivada e outro livro", async () => {
    const pronta = await historiaPronta(livroA);
    await db.query(
      `insert into public.stories (book_id, estado, erro_etapa) values ($1, 'escrevendo', null), ($1, 'falhou', 'transcrever')`,
      [livroA],
    );
    await db.query(
      `insert into public.stories (book_id, estado, pronta_em, arquivada_em) values ($1, 'pronta', now(), now())`,
      [livroA],
    );
    await historiaPronta(livroB);
    const r = await anon<{ id: string; estado: string }[]>(
      `select public.autor_historias($1) as r`,
      [tokenA],
    );
    expect(r.r!.map((h) => h.estado).sort()).toEqual(["escrevendo", "pronta"]);
    expect(r.r!.some((h) => h.id === pronta)).toBe(true);
  });

  it("lê a história recém-escrita (texto null) pela última versão, sem fontes", async () => {
    const s = await historiaPronta(livroA);
    const r = await ler(tokenA, s);
    expect(r.r!.paragrafos).toEqual([
      { id: "p1", texto: "Nasci em Piuí." },
      { id: "p2", texto: "Meu pai era ferreiro." },
    ]);
    expect(JSON.stringify(r.r)).not.toMatch(/fontes/);
  });

  it("história de outro livro responde igual à inexistente", async () => {
    const deB = await historiaPronta(livroB);
    expect((await ler(tokenA, deB)).r).toEqual({ existe: false });
    expect((await ler(tokenA, crypto.randomUUID())).r).toEqual({
      existe: false,
    });
  });

  it("sem o sim do autor na versão atual, recusa", async () => {
    const s = await historiaPronta(livroB);
    await db.query(
      `update public.books set autor_consentimento_em = null, autor_consentimento_versao = null, autor_consentimento_origem = null where id = $1`,
      [livroB],
    );
    expect((await ler(tokenB, s)).erro).toMatch(/sem_consentimento/);
    await consentirAutor(db, livroB);
  });
});

describe("corrigir (P92)", () => {
  it("vira versão do autor, trava o parágrafo, tira só os grifos dele e a marca de revisada", async () => {
    const s = await historiaPronta(livroA);
    await db.query(
      `update public.stories set revisada_em = now(), revisada_por = $2 where id = $1`,
      [s, ana],
    );
    const r = await corrigir(tokenA, s, 0, "p2", "  Meu pai era sapateiro.  ");
    if (r.erro) throw new Error(r.erro);
    expect(r).toEqual({ r: 1 });
    const st = await db.query<{
      texto: { paragrafos: { texto: string; editado: boolean }[] };
      texto_marcacoes: { paragrafo: number }[];
      texto_origem: string;
      revisada_em: string | null;
    }>(
      `select texto, texto_marcacoes, texto_origem, revisada_em from public.stories where id = $1`,
      [s],
    );
    const linha = st.rows[0];
    expect(linha.texto.paragrafos[1]).toMatchObject({
      texto: "Meu pai era sapateiro.",
      editado: true,
    });
    expect(linha.texto.paragrafos[0].editado).toBe(false);
    expect(linha.texto_marcacoes.map((m) => m.paragrafo)).toEqual([1]);
    expect(linha.texto_origem).toBe("autor");
    expect(linha.revisada_em).toBeNull();
    const v = await db.query<{ numero: number; origem: string }>(
      `select numero, origem from public.story_versions where story_id = $1 order by numero`,
      [s],
    );
    expect(v.rows).toEqual([
      { numero: 1, origem: "ia" },
      { numero: 2, origem: "autor" },
    ]);
    expect((await ler(tokenA, s)).r!.rev).toBe(1);
  });

  it("recusa rev velho, parágrafo inexistente, vazio e livro de outro token", async () => {
    const s = await historiaPronta(livroA);
    expect((await corrigir(tokenA, s, 0, "p1", "Ok.")).r).toBe(1);
    expect((await corrigir(tokenA, s, 0, "p1", "De novo.")).erro).toMatch(
      /texto_desatualizado/,
    );
    expect((await corrigir(tokenA, s, 1, "p9", "X")).erro).toMatch(
      /texto_desatualizado/,
    );
    expect((await corrigir(tokenA, s, 1, "p1", "   ")).erro).toMatch(
      /dados_invalidos/,
    );
    expect((await corrigir(tokenB, s, 1, "p1", "Invasão")).erro).toMatch(
      /historia_indisponivel/,
    );
  });

  it("tira caracteres de controle e de direção do texto", async () => {
    const s = await historiaPronta(livroA);
    await corrigir(tokenA, s, 0, "p1", "Nasci‮ em\u0007 Piumhi.");
    expect((await ler(tokenA, s)).r!.paragrafos[0].texto).toBe(
      "Nasci em Piumhi.",
    );
  });

  it("espera a família: trava ativa ou vencida há pouco recusa", async () => {
    const s = await historiaPronta(livroA);
    await db.query(
      `insert into public.edit_locks (story_id, book_id, user_id, aba, nome, desde, expira_em)
       values ($1, $2, $3, gen_random_uuid(), 'Ana', now(), now() - interval '1 minute')`,
      [s, livroA, ana],
    );
    expect((await ler(tokenA, s)).r!.ocupada).toBe("Ana");
    expect((await corrigir(tokenA, s, 0, "p1", "X.")).erro).toMatch(
      /historia_ocupada/,
    );
    await db.query(
      `update public.edit_locks set expira_em = now() - interval '10 minutes' where story_id = $1`,
      [s],
    );
    expect((await corrigir(tokenA, s, 0, "p1", "X.")).r).toBe(1);
  });

  it("teto de 20 por história no dia", async () => {
    const s = await historiaPronta(livroA);
    let rev = 0;
    for (let i = 0; i < 20; i++) {
      const r = await corrigir(tokenA, s, rev, "p1", `Versão ${i}.`);
      expect(r.erro).toBeUndefined();
      rev = r.r!;
    }
    expect((await corrigir(tokenA, s, rev, "p1", "A mais.")).erro).toMatch(
      /limite_correcoes/,
    );
  });

  it("livro fechado recusa", async () => {
    const outro = await criarUsuario(db, "caio@exemplo.com");
    const livro = await ativarPlano(db, outro, "Lia");
    const token = "v1_tokenDoAutorDoLivroC0";
    await trocarLink(livro, outro, token);
    await consentirAutor(db, livro);
    const s = await historiaPronta(livro);
    await vencerPlano(db, livro);
    expect((await corrigir(token, s, 0, "p1", "X.")).erro).toMatch(
      /livro_fechado/,
    );
  });

  it("anon não escreve em stories nem lê edit_locks direto", async () => {
    const r = await como(db, "anon", {}, (tx) =>
      tenta(tx, `update public.stories set titulo = 'x'`),
    );
    expect(r.erro).toMatch(/permission denied/);
    const r2 = await db.query<{ algum: boolean }>(
      `select has_table_privilege('porta_autor', 'public.edit_locks', 'select') or
              has_table_privilege('porta_autor', 'public.story_proposals', 'select') or
              has_table_privilege('porta_autor', 'public.story_versions', 'select') as algum`,
    );
    expect(r2.rows[0].algum).toBe(false);
  });
});

describe("corrida com a família", () => {
  const membro = (sql: string, args: unknown[]) =>
    como(
      db,
      "authenticated",
      { sub: ana, user_metadata: { full_name: "Ana" } },
      (tx) => tenta(tx, sql, args),
    );
  const salvarFamilia = (s: string, aba: string, rev: number, texto: string) =>
    membro(
      `select public.salvar_historia($1, $2, $3, $4::jsonb, '[]'::jsonb)`,
      [
        s,
        aba,
        rev,
        JSON.stringify({
          titulo: "Da IA",
          paragrafos: [
            { id: "p1", texto, fontes: [1], editado: true },
            { id: "p2", texto: "Meu pai era ferreiro.", fontes: [2] },
          ],
          lacunas: [],
        }),
      ],
    );

  it("a sessão pendente da família vira versão antes; o save velho dela é recusado", async () => {
    const s = await historiaPronta(livroA);
    const aba = crypto.randomUUID();
    expect((await salvarFamilia(s, aba, 0, "Nasci em Piumhi.")).erro).toBe(
      undefined,
    );
    // A aba fechou sem soltar a trava, que venceu há mais que a carência.
    await db.query(
      `update public.edit_locks set expira_em = now() - interval '10 minutes' where story_id = $1`,
      [s],
    );
    expect(
      (await corrigir(tokenA, s, 1, "p2", "Meu pai era sapateiro.")).r,
    ).toBe(2);
    const v = await db.query<{ origem: string; p1: string; p2: string }>(
      `select origem, conteudo -> 'paragrafos' -> 0 ->> 'texto' as p1,
              conteudo -> 'paragrafos' -> 1 ->> 'texto' as p2
       from public.story_versions where story_id = $1 order by numero`,
      [s],
    );
    // A família não perde a sessão: vira versão própria antes da do autor.
    expect(v.rows.map((x) => x.origem)).toEqual(["ia", "responsavel", "autor"]);
    expect(v.rows[2]).toMatchObject({
      p1: "Nasci em Piumhi.",
      p2: "Meu pai era sapateiro.",
    });
    // A aba da família ainda acha que está no rev 1: o save dela não apaga a correção.
    expect(
      (await salvarFamilia(s, aba, 1, "Nasci em Piuí de novo.")).erro,
    ).toMatch(/texto_desatualizado/);
    expect((await ler(tokenA, s)).r!.paragrafos[1].texto).toBe(
      "Meu pai era sapateiro.",
    );
  });

  it("a família com a trava salva; o autor no meio é recusado", async () => {
    const s = await historiaPronta(livroA);
    const aba = crypto.randomUUID();
    expect((await salvarFamilia(s, aba, 0, "Nasci em Piumhi.")).erro).toBe(
      undefined,
    );
    expect((await corrigir(tokenA, s, 1, "p2", "Outra coisa.")).erro).toMatch(
      /historia_ocupada/,
    );
    expect((await salvarFamilia(s, aba, 1, "Nasci em Piumhi, MG.")).erro).toBe(
      undefined,
    );
  });
});

describe("complementar (P93)", () => {
  it("grava presa à história pronta do livro, até 30 min, sem pergunta junto", async () => {
    const s = await historiaPronta(livroB);
    expect((await preparar(tokenB, { historia: s })).erro).toBeUndefined();
    const r = await db.query<{ para_historia: string; origem: string }>(
      `select para_historia, origem from public.recordings where para_historia = $1`,
      [s],
    );
    expect(r.rows[0]).toEqual({ para_historia: s, origem: "livre" });
    expect((await ler(tokenB, s)).r!.complemento).toBe(true);
    // O anterior ainda não virou proposta: espera.
    expect((await preparar(tokenB, { historia: s })).erro).toMatch(
      /complemento_pendente/,
    );
  });

  it("recusa história de outro livro, escrevendo, longa demais ou com pergunta", async () => {
    const deA = await historiaPronta(livroA);
    expect((await preparar(tokenB, { historia: deA })).erro).toMatch(
      /historia_indisponivel/,
    );
    const escrevendo = await historiaPronta(livroB, "escrevendo");
    expect((await preparar(tokenB, { historia: escrevendo })).erro).toMatch(
      /historia_indisponivel/,
    );
    const s = await historiaPronta(livroB);
    expect((await preparar(tokenB, { historia: s, s: 1801 })).erro).toMatch(
      /complemento_longo/,
    );
    const p = await db.query<{ id: string }>(
      `insert into public.prompts (book_id, tipo, texto, origem, estado) values ($1, 'pergunta', 'Junto', 'propria', 'para_enviar') returning id`,
      [livroB],
    );
    expect(
      (await preparar(tokenB, { historia: s, prompt: p.rows[0].id })).erro,
    ).toMatch(/dados_invalidos/);
  });

  it("sem o consentimento de IA, não grava complemento", async () => {
    const s = await historiaPronta(livroB);
    await db.query(
      `update public.books set ia_consentimento_em = null, ia_consentimento_versao = null where id = $1`,
      [livroB],
    );
    expect((await preparar(tokenB, { historia: s })).erro).toMatch(
      /sem_consentimento_ia/,
    );
    await db.query(
      `update public.books set ia_consentimento_em = now(), ia_consentimento_versao = privado.consentimento_ia_versao() where id = $1`,
      [livroB],
    );
  });

  it("proposta da família pendente: o autor espera", async () => {
    const s = await historiaPronta(livroB);
    await db.query(
      `insert into public.story_proposals (story_id, book_id, tipo, tamanho, estado) values ($1, $2, 'audio', 'medio', 'gerando')`,
      [s, livroB],
    );
    expect((await preparar(tokenB, { historia: s })).erro).toMatch(
      /complemento_pendente/,
    );
  });
});

describe("reversão", () => {
  it("volta ao estado anterior e mantém a política da família em recordings", async () => {
    const r = await criarBanco();
    await r.exec(DESCIDA);
    const q = await r.query<{
      f6: string | null;
      f7: string | null;
      pol: number;
      pront: string;
    }>(
      `select to_regprocedure('public.autor_preparar_gravacao(text, uuid, uuid, text, bigint, integer)')::text as f6,
              to_regprocedure('public.autor_preparar_gravacao(text, uuid, uuid, text, bigint, integer, uuid)')::text as f7,
              (select count(*)::int from pg_policies where tablename = 'recordings'
                 and policyname = 'acrescenta só em história pronta') as pol,
              (select qual from pg_policies where tablename = 'prompts' and policyname = 'porta do autor') as pront`,
    );
    expect(q.rows[0].f6).not.toBeNull();
    expect(q.rows[0].f7).toBeNull();
    expect(q.rows[0].pol).toBe(1);
    expect(q.rows[0].pront).toMatch(/'enviada'/);
    expect(q.rows[0].pront).not.toMatch(/para_enviar/);
    const g = await r.query<{ algum: boolean }>(
      `select has_column_privilege('porta_autor', 'public.stories', 'texto', 'select') as algum`,
    );
    expect(g.rows[0].algum).toBe(false);
    await r.close();
  });
});
