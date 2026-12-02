// Compra do plano pelo Asaas (prompt 14, parte 1): payments, payment_attempts e as funções compra_*.
// Design: docs/designs/compra-asaas.md. Só a chave secreta (service_role) chama.
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { criarBanco, criarUsuario } from "./banco";

let db: PGlite;

async function sql<T = Record<string, unknown>>(q: string, p: unknown[] = []) {
  return (await db.query<T>(q, p)).rows;
}

const DONO = "a".repeat(64);

async function criar(email: string, ambiente = "sandbox") {
  const [r] = await sql<{ id: string }>(
    `select public.compra_criar($1, $2, $3) as id`,
    [email, DONO, ambiente],
  );
  return r.id;
}

async function tentativa(
  compra: string,
  tipo: "pix" | "checkout",
  asaasId: string,
  cliente: string | null = "cus_1",
) {
  await sql(
    `select public.compra_guardar_tentativa($1, $2, $3, $4, now() + interval '1 hour')`,
    [compra, tipo, asaasId, cliente],
  );
}

async function criarComPix(email: string, ambiente = "sandbox") {
  const id = await criar(email, ambiente);
  // A vaga que compra_pode_cobrar reservaria (S5), sem passar pelos tetos.
  await sql(`insert into public.compra_reservas (compra_id) values ($1)`, [id]);
  await tentativa(id, "pix", `pay_${id}`);
  return id;
}

type Registro = {
  book_id: string | null;
  novo: boolean;
  alerta: string | null;
};

async function registrar(
  compra: string,
  ref: string,
  acao: string,
  responsavel: string | null,
  extra: {
    valor?: number;
    alerta?: string | null;
    meio?: string;
    parcelas?: number;
  } = {},
) {
  const [r] = await sql<Registro>(
    `select * from public.compra_registrar($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      compra,
      ref,
      acao,
      extra.valor ?? 46700,
      extra.meio ?? "pix",
      extra.parcelas ?? 1,
      responsavel,
      extra.alerta ?? null,
    ],
  );
  return r;
}

type Compra = {
  estado: string;
  book_id: string | null;
  asaas_ref: string | null;
  asaas_pix_id: string | null;
  asaas_checkout_id: string | null;
  alertas: string[];
  alertas_enviados: string[];
  acesso_tentativas: number;
  ambiente: string;
  dono_hash: string;
  valor_centavos: number;
};

async function compra(id: string) {
  const [r] = await sql<Compra>(`select * from public.payments where id = $1`, [
    id,
  ]);
  return r;
}

async function erro(q: string, p: unknown[] = []) {
  try {
    await db.query(q, p);
    return null;
  } catch (e) {
    return (e as Error).message;
  }
}

async function paraConferir(ambiente = "sandbox") {
  return (
    await sql<{ id: string }>(
      `select id from public.compras_para_conferir($1)`,
      [ambiente],
    )
  ).map((r) => r.id);
}

/** Recua no tempo a compra e as cobranças dela. */
async function envelhecer(id: string, intervalo: string) {
  await sql(
    `update public.payments set criado_em = criado_em - $2::interval where id = $1`,
    [id, intervalo],
  );
  await sql(
    `update public.payment_attempts set criado_em = criado_em - $2::interval where compra_id = $1`,
    [id, intervalo],
  );
  await sql(
    `update public.compra_reservas set criado_em = criado_em - $2::interval where compra_id = $1`,
    [id, intervalo],
  );
}

beforeAll(async () => {
  db = await criarBanco();
});
afterAll(async () => {
  await db.close();
});

describe("compra_criar", () => {
  it("grava ambiente, dono e o valor do banco", async () => {
    const id = await criar("  Ana@Exemplo.com ", "producao");
    const c = await compra(id);
    expect(c.estado).toBe("criado");
    expect(c.ambiente).toBe("producao");
    expect(c.dono_hash).toBe(DONO);
    expect(c.valor_centavos).toBe(46700);
    const [e] = await sql<{ email: string }>(
      `select email from public.payments where id = $1`,
      [id],
    );
    expect(e.email).toBe("ana@exemplo.com");
  });

  it("recusa ambiente desconhecido", async () => {
    expect(
      await erro(`select public.compra_criar('x@y.com', $1, 'teste')`, [DONO]),
    ).toMatch(/check/);
  });
});

describe("compra_pode_cobrar", () => {
  beforeEach(async () => {
    await sql(`delete from public.payments`);
  });

  it("conta só compras com cobrança, pelo e-mail canônico", async () => {
    for (let i = 0; i < 5; i++) await criarComPix(`f.u.l.a.n.o+${i}@gmail.com`);
    const nova = await criar("fulano@gmail.com");
    expect(await erro(`select public.compra_pode_cobrar($1)`, [nova])).toBe(
      "compra_teto_email",
    );
  });

  it("5 compras sem cobrança não bloqueiam", async () => {
    for (let i = 0; i < 5; i++) await criar("beto@exemplo.com");
    const nova = await criar("beto@exemplo.com");
    expect(
      await erro(`select public.compra_pode_cobrar($1)`, [nova]),
    ).toBeNull();
  });

  it("cobranças de mais de 24 h não contam", async () => {
    for (let i = 0; i < 5; i++) {
      const id = await criarComPix("caio@exemplo.com");
      await envelhecer(id, "25 hours");
    }
    const nova = await criar("caio@exemplo.com");
    expect(
      await erro(`select public.compra_pode_cobrar($1)`, [nova]),
    ).toBeNull();
  });

  it("teto global por hora", async () => {
    for (let i = 0; i < 30; i++) await criarComPix(`p${i}@exemplo.com`);
    const nova = await criar("outra@exemplo.com");
    expect(await erro(`select public.compra_pode_cobrar($1)`, [nova])).toBe(
      "compra_teto_global",
    );
  });

  it("compra inexistente", async () => {
    expect(
      await erro(`select public.compra_pode_cobrar(gen_random_uuid())`),
    ).toBe("compra_inexistente");
  });
});

describe("compra_guardar_tentativa", () => {
  it("Pix e depois Checkout: os dois ficam guardados, o ativo é o Checkout", async () => {
    const id = await criar("troca@exemplo.com");
    await tentativa(id, "pix", "pay_troca");
    await tentativa(id, "checkout", "chk_troca", null);
    const c = await compra(id);
    expect(c.asaas_checkout_id).toBe("chk_troca");
    expect(c.asaas_pix_id).toBeNull();
    const [cl] = await sql<{ asaas_cliente_id: string }>(
      `select asaas_cliente_id from public.payments where id = $1`,
      [id],
    );
    expect(cl.asaas_cliente_id).toBe("cus_1");
    const t = await sql<{ asaas_id: string }>(
      `select asaas_id from public.payment_attempts where compra_id = $1 order by asaas_id`,
      [id],
    );
    expect(t.map((x) => x.asaas_id)).toEqual(["chk_troca", "pay_troca"]);
  });

  it("recusado volta para criado", async () => {
    const id = await criarComPix("recusa@exemplo.com");
    await registrar(id, "pay_x", "recusado", null);
    expect((await compra(id)).estado).toBe("recusado");
    await tentativa(id, "checkout", `chk_${id}`, null);
    expect((await compra(id)).estado).toBe("criado");
  });

  it("tipo inválido dá erro", async () => {
    const id = await criar("tipo@exemplo.com");
    expect(
      await erro(
        `select public.compra_guardar_tentativa($1, 'boleto', 'x', null, now())`,
        [id],
      ),
    ).toMatch(/check|compra_acao_invalida/);
  });
});

describe("compra_pode_consultar", () => {
  it("verdadeiro, falso em seguida, verdadeiro depois do intervalo", async () => {
    const id = await criar("consulta@exemplo.com");
    const pode = async () =>
      (
        await sql<{ v: boolean }>(
          `select public.compra_pode_consultar($1, 20) as v`,
          [id],
        )
      )[0].v;
    expect(await pode()).toBe(true);
    expect(await pode()).toBe(false);
    await sql(
      `update public.payments set consultado_em = now() - interval '21 seconds' where id = $1`,
      [id],
    );
    expect(await pode()).toBe(true);
  });
});

describe("aprovar", () => {
  it("cria 1 livro + 1 responsável com 12 meses; repetir devolve o mesmo livro", async () => {
    const ana = await criarUsuario(db, "aprova@exemplo.com");
    const id = await criarComPix("aprova@exemplo.com");
    const r = await registrar(id, "pay_ok", "aprovar", ana);
    expect(r.novo).toBe(true);
    expect(r.alerta).toBeNull();
    const [livro] = await sql<{ meses: number; plano_estado: string }>(
      `select plano_estado,
              round(extract(epoch from plano_vence_em - plano_ativado_em) / 86400 / 30) as meses
       from public.books where id = $1`,
      [r.book_id],
    );
    expect(livro.plano_estado).toBe("ativo");
    expect(Number(livro.meses)).toBe(12);
    const membros = await sql(
      `select 1 from public.book_members where book_id = $1 and user_id = $2 and papel = 'responsavel'`,
      [r.book_id, ana],
    );
    expect(membros).toHaveLength(1);

    const de_novo = await registrar(id, "pay_ok", "aprovar", ana);
    expect(de_novo).toEqual({ book_id: r.book_id, novo: false, alerta: null });
    const c = await compra(id);
    expect(c.estado).toBe("aprovado");
    expect(c.asaas_ref).toBe("pay_ok");
  });

  it("outro ref aprovado vira pagamento_duplicado 1 vez só", async () => {
    const u = await criarUsuario(db, "dup@exemplo.com");
    const id = await criarComPix("dup@exemplo.com");
    await registrar(id, "pay_a", "aprovar", u);
    const r = await registrar(id, "pay_b", "aprovar", u);
    expect(r.novo).toBe(false);
    expect(r.alerta).toBe("pagamento_duplicado");
    expect((await registrar(id, "pay_b", "aprovar", u)).alerta).toBeNull();
    expect((await compra(id)).alertas).toEqual(["pagamento_duplicado"]);
  });

  it("outro ref aprovado em compra retida também avisa", async () => {
    const u = await criarUsuario(db, "dupret@exemplo.com");
    const id = await criarComPix("dupret@exemplo.com");
    await registrar(id, "pay_ra", "reter", u, { alerta: "contestacao" });
    const r = await registrar(id, "pay_rb", "aprovar", u);
    expect(r.alerta).toBe("pagamento_duplicado");
    expect((await compra(id)).estado).toBe("retido");
  });

  it("valor diferente: retido, nenhum livro, alerta 1 vez", async () => {
    const u = await criarUsuario(db, "valor@exemplo.com");
    const id = await criarComPix("valor@exemplo.com");
    const r = await registrar(id, "pay_v", "aprovar", u, { valor: 100 });
    expect(r).toEqual({
      book_id: null,
      novo: false,
      alerta: "valor_diferente",
    });
    expect(
      (await registrar(id, "pay_v", "aprovar", u, { valor: 100 })).alerta,
    ).toBeNull();
    const c = await compra(id);
    expect(c.estado).toBe("retido");
    expect(c.book_id).toBeNull();
  });

  it("meio inválido e responsável nulo dão erro", async () => {
    const u = await criarUsuario(db, "meio@exemplo.com");
    const id = await criarComPix("meio@exemplo.com");
    expect(
      await erro(
        `select * from public.compra_registrar($1, 'p', 'aprovar', 46700, 'boleto', 1, $2, null)`,
        [id, u],
      ),
    ).toBe("compra_acao_invalida");
    expect(
      await erro(
        `select * from public.compra_registrar($1, 'p', 'aprovar', 46700, 'pix', 1, null, null)`,
        [id],
      ),
    ).toBe("compra_sem_responsavel");
    expect((await compra(id)).estado).toBe("criado");
  });

  it("segunda compra aprovada do mesmo e-mail em 24 h avisa", async () => {
    const u = await criarUsuario(db, "duas@exemplo.com");
    const a = await criarComPix("duas@exemplo.com");
    const b = await criarComPix("duas@exemplo.com");
    expect((await registrar(a, "pay_d1", "aprovar", u)).alerta).toBeNull();
    const r = await registrar(b, "pay_d2", "aprovar", u);
    expect(r.novo).toBe(true);
    expect(r.alerta).toBe("segunda_compra_24h");
  });
});

describe("outros estados", () => {
  it("recusado depois de aprovado não muda nada", async () => {
    const u = await criarUsuario(db, "rec@exemplo.com");
    const id = await criarComPix("rec@exemplo.com");
    await registrar(id, "pay_r", "aprovar", u);
    await registrar(id, "pay_r", "recusado", null);
    await registrar(id, "pay_r", "pendente", null);
    expect((await compra(id)).estado).toBe("aprovado");
  });

  it("pendente só a partir de criado ou recusado", async () => {
    const id = await criarComPix("pend@exemplo.com");
    await registrar(id, "pay_p", "pendente", null);
    expect((await compra(id)).estado).toBe("pendente");
  });

  it("estorno antes do aprovar: estornado, e o aprovar seguinte não cria livro", async () => {
    const u = await criarUsuario(db, "est@exemplo.com");
    const id = await criarComPix("est@exemplo.com");
    const e = await registrar(id, "pay_e", "estorno", null);
    expect(e.alerta).toBe("estorno");
    const r = await registrar(id, "pay_e", "aprovar", u);
    expect(r.book_id).toBeNull();
    expect(r.novo).toBe(false);
    expect((await compra(id)).estado).toBe("estornado");
  });

  it("estorno ou contestação de outro ref em compra aprovada só avisa", async () => {
    const u = await criarUsuario(db, "outro@exemplo.com");
    const id = await criarComPix("outro@exemplo.com");
    await registrar(id, "pay_1", "aprovar", u);
    const e = await registrar(id, "pay_2", "estorno", null);
    expect(e.alerta).toBe("estorno_outro_pagamento");
    const c1 = await registrar(id, "pay_2", "reter", null, {
      alerta: "contestacao",
    });
    expect(c1.alerta).toBe("contestacao_outro_pagamento");
    expect((await compra(id)).estado).toBe("aprovado");
  });

  it("estorno do próprio ref em compra aprovada: estornado", async () => {
    const u = await criarUsuario(db, "propr@exemplo.com");
    const id = await criarComPix("propr@exemplo.com");
    const a = await registrar(id, "pay_p1", "aprovar", u);
    const e = await registrar(id, "pay_p1", "estorno", null);
    expect(e).toEqual({ book_id: a.book_id, novo: false, alerta: "estorno" });
    expect((await compra(id)).estado).toBe("estornado");
  });

  it("reter sem alerta e ação desconhecida dão erro", async () => {
    const id = await criarComPix("reter@exemplo.com");
    expect(
      await erro(
        `select * from public.compra_registrar($1, 'p', 'reter', 46700, 'pix', 1, null, null)`,
        [id],
      ),
    ).toBe("compra_acao_invalida");
    expect(
      await erro(
        `select * from public.compra_registrar($1, 'p', 'pagar', 46700, 'pix', 1, null, null)`,
        [id],
      ),
    ).toBe("compra_acao_invalida");
    expect(
      await erro(
        `select * from public.compra_registrar(gen_random_uuid(), 'p', 'pendente', 1, 'pix', 1, null, null)`,
      ),
    ).toBe("compra_inexistente");
  });
});

describe("alertas e acesso", () => {
  it("compra_marcar_alerta tira o alerta de compras_para_conferir", async () => {
    const id = await criarComPix("alerta@exemplo.com", "producao");
    await registrar(id, "pay_al", "reter", null, { alerta: "baixa_manual" });
    expect(await paraConferir("producao")).toContain(id);
    await sql(`select public.compra_marcar_alerta($1, 'baixa_manual')`, [id]);
    await sql(`select public.compra_marcar_alerta($1, 'baixa_manual')`, [id]);
    expect((await compra(id)).alertas_enviados).toEqual(["baixa_manual"]);
    expect(await paraConferir("producao")).not.toContain(id);
  });

  it("compra_tentar_acesso: 6 tentativas, a 6ª devolve acesso_falhou, a 7ª não pode", async () => {
    const id = await criarComPix("acesso@exemplo.com");
    const tentar = async () =>
      (
        await sql<{ pode: boolean; alerta: string | null }>(
          `select * from public.compra_tentar_acesso($1)`,
          [id],
        )
      )[0];
    for (let i = 1; i <= 5; i++)
      expect(await tentar()).toEqual({ pode: true, alerta: null });
    expect(await tentar()).toEqual({ pode: true, alerta: "acesso_falhou" });
    expect(await tentar()).toEqual({ pode: false, alerta: null });
    const c = await compra(id);
    expect(c.acesso_tentativas).toBe(6);
    expect(c.alertas).toEqual(["acesso_falhou"]);
  });

  it("compra_marcar_acesso encerra as tentativas", async () => {
    const id = await criarComPix("marcar@exemplo.com");
    await sql(`select public.compra_marcar_acesso($1)`, [id]);
    const [r] = await sql<{ pode: boolean }>(
      `select * from public.compra_tentar_acesso($1)`,
      [id],
    );
    expect(r.pode).toBe(false);
  });
});

describe("compras_para_conferir", () => {
  beforeEach(async () => {
    await sql(`delete from public.payments`);
  });

  it("acha as que precisam e ignora as outras", async () => {
    const u = await criarUsuario(db, "conf@exemplo.com");
    const pendente = await criarComPix("c1@exemplo.com");
    await registrar(pendente, "pay_c1", "pendente", null);
    const recusado = await criar("c2@exemplo.com");
    await tentativa(recusado, "checkout", "chk_c2", null);
    await registrar(recusado, "chk_c2", "recusado", null);
    const aprovado = await criarComPix("c3@exemplo.com");
    await registrar(aprovado, "pay_c3", "aprovar", u);
    const retido = await criarComPix("c4@exemplo.com");
    await registrar(retido, "pay_c4", "reter", null, { alerta: "contestacao" });
    const semCobranca = await criar("c5@exemplo.com");
    const outroAmbiente = await criarComPix("c6@exemplo.com", "producao");
    const recente = await criarComPix("c7@exemplo.com");
    const velha = await criarComPix("c8@exemplo.com");
    for (const id of [pendente, recusado, semCobranca, outroAmbiente]) {
      await envelhecer(id, "10 minutes");
    }
    await envelhecer(velha, "73 hours");

    const ids = await paraConferir();
    expect(ids).toEqual(
      expect.arrayContaining([pendente, recusado, aprovado, retido]),
    );
    for (const fora of [semCobranca, outroAmbiente, recente, velha]) {
      expect(ids).not.toContain(fora);
    }
  });

  it("as nunca consultadas vêm primeiro", async () => {
    const a = await criarComPix("o1@exemplo.com");
    const b = await criarComPix("o2@exemplo.com");
    await envelhecer(a, "10 minutes");
    await envelhecer(b, "9 minutes");
    await sql(`select public.compra_pode_consultar($1, 0)`, [a]);
    expect(await paraConferir()).toEqual([b, a]);
  });
});

describe("servico_apagar_compras_vencidas", () => {
  beforeEach(async () => {
    await sql(`delete from public.payments`);
  });

  it("apaga as vencidas com as tentativas e mantém o resto", async () => {
    const u = await criarUsuario(db, "lgpd@exemplo.com");
    const velha = await criarComPix("v1@exemplo.com");
    await envelhecer(velha, "91 days");
    const semCobranca = await criar("v2@exemplo.com");
    await envelhecer(semCobranca, "2 days");
    const aprovada = await criarComPix("v3@exemplo.com");
    await registrar(aprovada, "pay_v3", "aprovar", u);
    await envelhecer(aprovada, "120 days");
    const retida = await criarComPix("v4@exemplo.com");
    await registrar(retida, "pay_v4", "reter", null, { alerta: "contestacao" });
    await envelhecer(retida, "120 days");
    const recente = await criarComPix("v5@exemplo.com");
    await envelhecer(recente, "89 days");

    const [r] = await sql<{ n: number }>(
      `select public.servico_apagar_compras_vencidas() as n`,
    );
    expect(r.n).toBe(2);
    const ficaram = (
      await sql<{ id: string }>(`select id from public.payments`)
    ).map((x) => x.id);
    expect(ficaram.sort()).toEqual([aprovada, retida, recente].sort());
    const orfas = await sql(
      `select 1 from public.payment_attempts where compra_id = $1`,
      [velha],
    );
    expect(orfas).toHaveLength(0);
  });
});

describe("livro apagado", () => {
  it("deixa a compra com book_id nulo", async () => {
    const u = await criarUsuario(db, "apaga@exemplo.com");
    const id = await criarComPix("apaga@exemplo.com");
    const r = await registrar(id, "pay_ap", "aprovar", u);
    await sql(`delete from public.books where id = $1`, [r.book_id]);
    const c = await compra(id);
    expect(c.book_id).toBeNull();
    expect(c.estado).toBe("aprovado");
  });
});
