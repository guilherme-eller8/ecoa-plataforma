// LGPD v2 (S6, P89, T71): termos v2, registros sem pessoa e pedidos do titular.
// Design: docs/designs/lgpd-v2.md §7 a §9 e §15.
import type { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { TERMOS_VERSAO } from "@/lib/config";
import { ativarPlano, como, criarBanco, criarUsuario, tenta } from "./banco";

const RAIZ = path.resolve(__dirname, "..");
const up = readFileSync(
  path.join(RAIZ, "migrations/20261208120000_lgpd_v2.sql"),
  "utf8",
);
const down = readFileSync(
  path.join(RAIZ, "reversao/20261208120000_lgpd_v2.down.sql"),
  "utf8",
);

let db: PGlite;
let admin: string;

async function sql<T = Record<string, unknown>>(q: string, p: unknown[] = []) {
  return (await db.query<T>(q, p)).rows;
}

async function membro(usuario: string, q: string, p: unknown[] = []) {
  return como(db, "authenticated", { sub: usuario }, (tx) => tenta(tx, q, p));
}

async function erro(q: string, p: unknown[] = []) {
  try {
    await db.query(q, p);
    return null;
  } catch (e) {
    return (e as Error).message;
  }
}

type Pedido = {
  id: string;
  tipo: string;
  origem: string;
  livro_id: string | null;
  chegou_em: Date;
  prazo_em: Date;
  desfecho: string | null;
};

async function pedidos(livro: string) {
  return sql<Pedido>(
    `select * from public.admin_pedidos_titular(true) where livro_id = $1 order by chegou_em`,
    [livro],
  );
}

async function livroCom(autor: string) {
  const resp = await criarUsuario(db, `resp-${autor.toLowerCase()}@x.com`);
  return { resp, livro: await ativarPlano(db, resp, autor) };
}

beforeAll(async () => {
  db = await criarBanco();
  admin = await criarUsuario(db, "admin-v2@x.com");
}, 60_000);

afterAll(async () => {
  await db.close();
});

describe("backfill (pedidos em curso no deploy)", () => {
  it("cria o pedido para um livro que já tinha pedido de exclusão", async () => {
    // Sem nenhum pedido, a reversão é completa; o livro recebe o pedido "antigo" e a v2 sobe.
    await db.exec(down);
    const { resp, livro } = await livroCom("Bento");
    const { livro: doTitular } = await livroCom("Clara");
    await sql(
      `update public.books set exclusao_pedida_em = now() - interval '2 days',
         exclusao_pedida_por = $2, exclusao_origem = 'app' where id = $1`,
      [livro, resp],
    );
    await sql(
      `update public.books set exclusao_pedida_em = now() - interval '1 day',
         exclusao_pedida_por = $2, exclusao_origem = 'admin' where id = $1`,
      [doTitular, admin],
    );
    await db.exec(up);
    expect(await pedidos(livro)).toMatchObject([
      { tipo: "exclusao", origem: "app", desfecho: null },
    ]);
    const [t] = await sql<{ origem: string; verificacao: string }>(
      `select origem, verificacao from public.titular_pedidos where livro_id = $1`,
      [doTitular],
    );
    expect(t).toEqual({ origem: "email", verificacao: "dado_do_livro" });
  }, 60_000);
});

describe("aceite da v2 (P85)", () => {
  it("quem aceitou só a v1 precisa aceitar a v2", async () => {
    expect(TERMOS_VERSAO).toBe(2);
    const ana = await criarUsuario(db, "ana-v2@x.com");
    await sql(
      `insert into public.aceites (user_id, versao, origem) values ($1, 1, 'entrada')`,
      [ana],
    );
    expect(
      await membro(ana, `select public.aceitar_termos(1::smallint, 'entrada')`),
    ).toEqual({ erro: "termos_versao_antiga" });
    expect(
      (
        await membro(
          ana,
          `select public.aceitar_termos(2::smallint, 'entrada')`,
        )
      ).erro,
    ).toBeUndefined();
    const [{ n }] = await sql<{ n: number }>(
      `select count(*)::int n from public.aceites where user_id = $1`,
      [ana],
    );
    expect(n).toBe(2); // a prova da v1 fica
  });

  it("a compra com a versão 1 é recusada; com a 2 passa", async () => {
    const dono = "b".repeat(64);
    expect(
      await erro(
        `select public.compra_criar('v1@x.com', $1, 'sandbox', 1::smallint)`,
        [dono],
      ),
    ).toMatch(/termos_versao_antiga/);
    expect(
      await erro(
        `select public.compra_criar('v2@x.com', $1, 'sandbox', 2::smallint)`,
        [dono],
      ),
    ).toBeNull();
  });
});

describe("registros sem pessoa (A8)", () => {
  it("evento sem livro com mais de 90 dias perde o ator e fica; o resto fica intacto", async () => {
    const pessoa = await criarUsuario(db, "pessoa-evento@x.com");
    const { livro } = await livroCom("Dora");
    const evento = async (dias: number, comLivro: boolean) => {
      const [{ id }] = await sql<{ id: number }>(
        `insert into public.events (criado_em, book_id, ator_tipo, ator_id, acao)
         values (now() - make_interval(days => $1), $2, 'sistema', $3, 'erro_servidor') returning id`,
        [dias, comLivro ? livro : null, pessoa],
      );
      return id;
    };
    const velho = await evento(91, false);
    const novo = await evento(89, false);
    const doLivro = await evento(730, true);
    await sql(
      `insert into public.aceites (user_id, versao, origem, aceito_em) values ($1, 2, 'entrada', now() - interval '3 years')`,
      [pessoa],
    );
    const contar = async () =>
      (
        await sql<{ e: number; a: number; c: number; p: number }>(
          `select (select count(*)::int from public.events) e,
                  (select count(*)::int from public.ai_usage) a,
                  (select count(*)::int from public.aceites) c,
                  (select count(*)::int from public.payments) p`,
        )
      )[0];
    const antes = await contar();
    const [{ n }] = await sql<{ n: number }>(
      `select public.servico_retencao() n`,
    );
    expect(n).toBeGreaterThanOrEqual(1);
    expect(await contar()).toEqual(antes);
    const atores = await sql<{ id: number; ator_id: string | null }>(
      `select id, ator_id from public.events where id = any($1) order by id`,
      [[velho, novo, doLivro]],
    );
    expect(atores).toEqual([
      { id: velho, ator_id: null },
      { id: novo, ator_id: pessoa },
      { id: doLivro, ator_id: pessoa },
    ]);
  });

  it("anda em blocos de 5.000", async () => {
    await sql(
      `insert into public.events (criado_em, ator_tipo, ator_id, acao)
       select now() - interval '100 days', 'sistema', gen_random_uuid(), 'erro_servidor'
       from generate_series(1, 5001)`,
    );
    expect(
      (await sql<{ n: number }>(`select public.servico_retencao() n`))[0].n,
    ).toBe(5000);
    expect(
      (await sql<{ n: number }>(`select public.servico_retencao() n`))[0].n,
    ).toBe(1);
    expect(
      (await sql<{ n: number }>(`select public.servico_retencao() n`))[0].n,
    ).toBe(0);
  });
});

describe("pedidos do titular (B6)", () => {
  it("só insert: update, delete e truncate recusados, inclusive no GUC da exclusão", async () => {
    const { livro } = await livroCom("Edu");
    const [{ id }] = await sql<{ id: string }>(
      `select public.admin_registrar_pedido_titular('acesso', now(), $1, null, $2) id`,
      [livro, admin],
    );
    await sql(
      `select public.admin_responder_pedido_titular($1, 'atendido', $2)`,
      [id, admin],
    );
    for (const q of [
      `update public.titular_pedidos set tipo = 'correcao' where id = '${id}'`,
      `delete from public.titular_pedidos where id = '${id}'`,
      `update public.titular_respostas set desfecho = 'recusado' where pedido_id = '${id}'`,
      `delete from public.titular_respostas where pedido_id = '${id}'`,
      `truncate public.titular_respostas`,
    ])
      expect(await erro(q)).toMatch(/pedido_imutavel/);
    await expect(
      db.transaction(async (tx) => {
        await tx.query(`select set_config('ecoa.excluir_livro', $1, true)`, [
          livro,
        ]);
        await tx.query(`delete from public.titular_pedidos where id = $1`, [
          id,
        ]);
      }),
    ).rejects.toThrow(/pedido_imutavel/);
  });

  it("pedir no app duas vezes grava um pedido só; o do admin grava sempre, com a data de chegada", async () => {
    const { resp, livro } = await livroCom("Fabi");
    await membro(resp, `select public.pedir_exclusao($1)`, [livro]);
    await membro(resp, `select public.pedir_exclusao($1)`, [livro]);
    expect(await pedidos(livro)).toHaveLength(1);
    await sql(
      `select public.admin_pedir_exclusao($1, $2, now() - interval '3 days', 'responsavel')`,
      [livro, admin],
    );
    const lista = await pedidos(livro);
    expect(lista.map((p) => p.origem)).toEqual(["email", "app"]);
    expect(Date.now() - lista[0].chegou_em.getTime()).toBeGreaterThan(
      2.9 * 86_400_000,
    );
    // Cancelar fecha os dois.
    await sql(`select public.admin_cancelar_exclusao($1)`, [livro]);
    expect((await pedidos(livro)).map((p) => p.desfecho)).toEqual([
      "cancelado",
      "cancelado",
    ]);
  });

  it("o responsável cancela o pedido dele", async () => {
    const { resp, livro } = await livroCom("Gil");
    await membro(resp, `select public.pedir_exclusao($1)`, [livro]);
    await membro(resp, `select public.cancelar_exclusao($1)`, [livro]);
    expect(await pedidos(livro)).toMatchObject([{ desfecho: "cancelado" }]);
  });

  it("a exclusão do livro não fecha o pedido; o fim do job fecha como atendido", async () => {
    const { resp, livro } = await livroCom("Hugo");
    await membro(resp, `select public.pedir_exclusao($1)`, [livro]);
    await sql(
      `update public.books set exclusao_pedida_em = now() - interval '8 days' where id = $1`,
      [livro],
    );
    await sql(`select public.servico_excluir_livro($1)`, [livro]);
    expect(
      await sql(`select 1 from public.books where id = $1`, [livro]),
    ).toEqual([]);
    expect(await pedidos(livro)).toMatchObject([{ desfecho: null }]);
    const [{ n }] = await sql<{ n: number }>(
      `select public.servico_titular_exclusao_concluida($1) n`,
      [livro],
    );
    expect(n).toBe(1);
    expect(await pedidos(livro)).toMatchObject([{ desfecho: "atendido" }]);
    // Repetir (job repetido) não grava de novo.
    expect(
      (
        await sql<{ n: number }>(
          `select public.servico_titular_exclusao_concluida($1) n`,
          [livro],
        )
      )[0].n,
    ).toBe(0);
  });

  it("revogar duas vezes grava uma vez, já atendida", async () => {
    const { livro } = await livroCom("Iara");
    const revogar = () =>
      sql<{ v: boolean }>(
        `select public.admin_revogar_consentimento_autor($1, $2, now(), 'dado_do_livro') v`,
        [livro, admin],
      );
    expect((await revogar())[0].v).toBe(true);
    expect((await revogar())[0].v).toBe(false);
    expect(await pedidos(livro)).toMatchObject([
      { tipo: "revogacao", desfecho: "atendido" },
    ]);
    const [{ n }] = await sql<{ n: number }>(
      `select count(*)::int n from public.autor_consentimentos where book_id = $1 and tipo = 'revogado'`,
      [livro],
    );
    expect(n).toBe(1);
  });

  it("responder: em dobro, inexistente, exclusão de livro e desfecho inválido", async () => {
    const { livro } = await livroCom("Juca");
    const [{ id }] = await sql<{ id: string }>(
      `select public.admin_registrar_pedido_titular('correcao', now(), $1, null, $2) id`,
      [livro, admin],
    );
    const responder = (pedido: string, desfecho = "atendido") =>
      erro(`select public.admin_responder_pedido_titular($1, $2, $3)`, [
        pedido,
        desfecho,
        admin,
      ]);
    expect(await responder(id, "cancelado")).toMatch(/desfecho_invalido/);
    expect(await responder(id)).toBeNull();
    expect(await responder(id, "recusado")).toMatch(/pedido_ja_respondido/);
    expect(await responder(crypto.randomUUID())).toMatch(/pedido_inexistente/);
    await sql(
      `select public.admin_pedir_exclusao($1, $2, now(), 'documento')`,
      [livro, admin],
    );
    const exclusao = (await pedidos(livro)).find((p) => p.tipo === "exclusao")!;
    expect(await responder(exclusao.id)).toMatch(/exclusao_fecha_sozinha/);
  });

  it("registrar: exclusão de livro e revogação vão pelo painel de Exclusões; sem futuro", async () => {
    const { livro } = await livroCom("Lu");
    const registrar = (
      tipo: string,
      chegou: string,
      l: string | null,
      v: string | null,
    ) =>
      erro(
        `select public.admin_registrar_pedido_titular($1, ${chegou}, $2, $3, $4)`,
        [tipo, l, v, admin],
      );
    expect(await registrar("exclusao", "now()", livro, "documento")).toMatch(
      /pedido_pelo_painel_exclusoes/,
    );
    expect(await registrar("revogacao", "now()", null, "documento")).toMatch(
      /pedido_pelo_painel_exclusoes/,
    );
    expect(
      await registrar("acesso", "now() + interval '1 day'", null, null),
    ).toMatch(/data_pedido_invalida/);
    // Exclusão sem livro (ex.: conta de quem ajudou) exige a verificação.
    expect(await registrar("exclusao", "now()", null, null)).toMatch(
      /verificacao_obrigatoria/,
    );
    expect(await registrar("exclusao", "now()", null, "documento")).toBeNull();
    expect(
      await erro(`select public.admin_pedir_exclusao($1, $2, now(), null)`, [
        livro,
        admin,
      ]),
    ).toMatch(/verificacao_obrigatoria/);
    expect(
      await erro(
        `select public.admin_pedir_exclusao($1, $2, now() + interval '1 hour', 'documento')`,
        [livro, admin],
      ),
    ).toMatch(/data_pedido_invalida/);
    // A tabela também confere, para quem escrever direto com a chave secreta.
    expect(
      await erro(
        `insert into public.titular_pedidos (tipo, origem, livro_id) values ('revogacao', 'email', $1)`,
        [livro],
      ),
    ).toMatch(/check constraint/);
  });

  it("prazo: chegada + 15 dias, ou + 5 no arrependimento", async () => {
    const { livro } = await livroCom("Mel");
    await sql(
      `select public.admin_registrar_pedido_titular('portabilidade', '2026-11-01T12:00:00Z', $1, null, $2)`,
      [livro, admin],
    );
    await sql(
      `select public.admin_registrar_pedido_titular('arrependimento', '2026-11-01T12:00:00Z', $1, null, $2)`,
      [livro, admin],
    );
    const lista = await pedidos(livro);
    const prazo = (tipo: string) =>
      lista.find((p) => p.tipo === tipo)!.prazo_em.toISOString();
    expect(prazo("portabilidade")).toBe("2026-11-16T12:00:00.000Z");
    expect(prazo("arrependimento")).toBe("2026-11-06T12:00:00.000Z");
  });

  it("a lista curta mostra os abertos e os respondidos nos últimos 90 dias", async () => {
    const [{ id }] = await sql<{ id: string }>(
      `select public.admin_registrar_pedido_titular('oposicao', now(), null, null, $1) id`,
      [admin],
    );
    const curta = await sql<{ id: string }>(
      `select id from public.admin_pedidos_titular()`,
    );
    expect(curta.map((p) => p.id)).toContain(id);
  });
});

describe("acesso", () => {
  it("authenticated, anon e porta_autor não leem, não escrevem e não executam", async () => {
    const pessoa = await criarUsuario(db, "curioso@x.com");
    const livro = crypto.randomUUID();
    const chamadas = [
      `select * from public.titular_pedidos`,
      `select * from public.titular_respostas`,
      `insert into public.titular_pedidos (tipo, origem) values ('acesso', 'app')`,
      `select public.servico_retencao()`,
      `select public.servico_titular_exclusao_concluida('${livro}')`,
      `select public.admin_pedir_exclusao('${livro}', '${pessoa}', now(), 'documento')`,
      `select public.admin_revogar_consentimento_autor('${livro}', '${pessoa}', now(), 'documento')`,
      `select public.admin_registrar_pedido_titular('acesso', now(), null, null, '${pessoa}')`,
      `select public.admin_responder_pedido_titular('${livro}', 'atendido', '${pessoa}')`,
      `select * from public.admin_pedidos_titular()`,
      `select privado.titular_fechar_exclusao('${livro}', 'atendido', null)`,
      `select privado.prazo_titular_dias()`,
    ];
    for (const papel of ["authenticated", "anon", "porta_autor"] as const)
      for (const q of chamadas) {
        const r = await como(db, papel, { sub: pessoa }, (tx) => tenta(tx, q));
        expect(`${papel}: ${r.erro ?? "passou"}`).toMatch(
          new RegExp(`^${papel}: permission denied`),
        );
      }
  });

  it("service_role só lê e insere nas tabelas", async () => {
    const r = await como(db, "service_role", {}, async (tx) => ({
      ler: await tenta(tx, `select * from public.titular_pedidos`),
      atualizar: await tenta(
        tx,
        `update public.titular_pedidos set origem = 'app'`,
      ),
    }));
    expect(r.ler.erro).toBeUndefined();
    expect(r.atualizar.erro).toMatch(/permission denied/);
  });
});

describe("reversão", () => {
  it("completa sem pedido: volta ao estado anterior e pedir_exclusao continua", async () => {
    const limpo = await criarBanco();
    await limpo.exec(down);
    const [{ t }] = (
      await limpo.query<{ t: string | null }>(
        `select to_regclass('public.titular_pedidos')::text t`,
      )
    ).rows;
    expect(t).toBeNull();
    const [{ v }] = (
      await limpo.query<{ v: number }>(`select privado.termos_versao() v`)
    ).rows;
    expect(v).toBe(1);
    const resp = (
      await limpo.query<{ id: string }>(
        `insert into auth.users (id, email) values (gen_random_uuid(), 'r@x.com') returning id`,
      )
    ).rows[0].id;
    const livro = await ativarPlano(limpo, resp, "Nina");
    const r = await como(limpo, "authenticated", { sub: resp }, (tx) =>
      tenta(tx, `select public.pedir_exclusao($1)`, [livro]),
    );
    expect(r.erro).toBeUndefined();
    await limpo.exec(up);
    await limpo.close();
  }, 60_000);

  it("parcial com pedidos: a prova fica e as portas antigas voltam", async () => {
    const antes = (
      await sql<{ n: number }>(
        `select count(*)::int n from public.titular_pedidos`,
      )
    )[0].n;
    expect(antes).toBeGreaterThan(0);
    await db.exec(down);
    expect(
      (
        await sql<{ n: number }>(
          `select count(*)::int n from public.titular_pedidos`,
        )
      )[0].n,
    ).toBe(antes);
    const { livro } = await livroCom("Olga");
    expect(
      await erro(`select public.admin_pedir_exclusao($1, $2)`, [livro, admin]),
    ).toBeNull();
    expect(
      await erro(`select * from public.admin_pedidos_titular(true)`),
    ).toBeNull();
    expect(
      (await sql<{ v: number }>(`select privado.termos_versao() v`))[0].v,
    ).toBe(1);
  }, 60_000);
});
