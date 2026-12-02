// S5 (T69): limite por rede nas portas que só o servidor alcança e tetos de cobrança com reserva.
// Design: docs/designs/portas-robo.md, seções 5 e 12.
import { readFileSync } from "node:fs";
import path from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  MAX_COBRANCAS_HORA,
  MAX_COBRANCAS_POR_COMPRA,
  MAX_COMPRAS_POR_REDE_HORA,
} from "@/lib/config";
import { criarBanco } from "./banco";

const RAIZ = path.resolve(__dirname, "..");
const up = readFileSync(
  path.join(RAIZ, "migrations/20261207120000_portas_robo.sql"),
  "utf8",
);
const down = readFileSync(
  path.join(RAIZ, "reversao/20261207120000_portas_robo.down.sql"),
  "utf8",
);

let db: PGlite;

async function sql<T = Record<string, unknown>>(q: string, p: unknown[] = []) {
  return (await db.query<T>(q, p)).rows;
}

async function erro(q: string, p: unknown[] = []) {
  try {
    await db.query(q, p);
    return null;
  } catch (e) {
    return (e as Error).message;
  }
}

const rede = (n: number) => n.toString(16).padStart(64, "0");

async function contar(porta: string, chave: string) {
  const [r] = await sql<{ v: { passa: boolean; avisar: boolean } }>(
    `select public.servico_porta_contar($1, $2) as v`,
    [porta, chave],
  );
  return r.v;
}

async function criarCompra(email: string) {
  const [r] = await sql<{ id: string }>(
    `select public.compra_criar($1, $2, 'sandbox') as id`,
    [email, "a".repeat(64)],
  );
  return r.id;
}

async function reservas(compra?: string) {
  const [r] = await sql<{ n: number }>(
    compra
      ? `select count(*)::int as n from public.compra_reservas where compra_id = $1`
      : `select count(*)::int as n from public.compra_reservas`,
    compra ? [compra] : [],
  );
  return r.n;
}

beforeAll(async () => {
  db = await criarBanco();
});
afterAll(async () => {
  await db.close();
});

describe("servico_porta_contar", () => {
  beforeEach(async () => {
    await sql(`delete from public.portas_consultas`);
  });

  it("50 compras da mesma rede: passam 10, avisa só na 11ª", async () => {
    const resultados = [];
    for (let i = 0; i < 50; i++)
      resultados.push(await contar("compra", rede(1)));
    expect(resultados.filter((r) => r.passa)).toHaveLength(
      MAX_COMPRAS_POR_REDE_HORA,
    );
    expect(resultados.slice(0, 10).every((r) => r.passa)).toBe(true);
    expect(resultados.slice(10).some((r) => r.passa)).toBe(false);
    expect(
      resultados.map((r, i) => (r.avisar ? i + 1 : 0)).filter(Boolean),
    ).toEqual([MAX_COMPRAS_POR_REDE_HORA + 1]);
  });

  it("outra rede e outra porta passam", async () => {
    for (let i = 0; i < 11; i++) await contar("compra", rede(1));
    expect((await contar("compra", rede(2))).passa).toBe(true);
    expect((await contar("entrar", rede(1))).passa).toBe(true);
  });

  it("a hora seguinte passa", async () => {
    for (let i = 0; i < 11; i++) await contar("compra", rede(1));
    await sql(
      `update public.portas_consultas set janela = janela - interval '1 hour'`,
    );
    expect((await contar("compra", rede(1))).passa).toBe(true);
  });

  it("robo nunca passa e avisa no 1º da hora", async () => {
    expect(await contar("robo", rede(3))).toEqual({
      passa: false,
      avisar: true,
    });
    expect(await contar("robo", rede(3))).toEqual({
      passa: false,
      avisar: false,
    });
  });

  it("porta inválida dá erro; chave fora do formato também", async () => {
    expect(
      await erro(`select public.servico_porta_contar('outra', $1)`, [rede(1)]),
    ).toBe("porta_invalida");
    expect(
      await erro(`select public.servico_porta_contar('compra', '1.2.3.4')`),
    ).toMatch(/check/);
  });

  it("a limpeza apaga só o que tem mais de 2 h", async () => {
    await contar("compra", rede(1));
    await contar("compra", rede(2));
    await sql(
      `update public.portas_consultas set janela = janela - interval '3 hours' where chave = $1`,
      [rede(1)],
    );
    const [r] = await sql<{ n: number }>(
      `select public.servico_portas_limpar() as n`,
    );
    expect(r.n).toBe(1);
    const resto = await sql<{ chave: string }>(
      `select chave from public.portas_consultas`,
    );
    expect(resto.map((x) => x.chave)).toEqual([rede(2)]);
  });
});

describe("compra_pode_cobrar com reserva", () => {
  beforeEach(async () => {
    await sql(`delete from public.payments`);
  });

  it("reserva na mesma chamada que confere; a 7ª dá compra_teto_compra", async () => {
    const id = await criarCompra("seis@exemplo.com");
    for (let i = 0; i < MAX_COBRANCAS_POR_COMPRA; i++) {
      expect(
        await erro(`select public.compra_pode_cobrar($1)`, [id]),
      ).toBeNull();
      expect(await reservas(id)).toBe(i + 1);
    }
    expect(await erro(`select public.compra_pode_cobrar($1)`, [id])).toBe(
      "compra_teto_compra",
    );
    expect(await reservas(id)).toBe(MAX_COBRANCAS_POR_COMPRA);
  });

  it("compra_cobrancas_restantes chega a 0", async () => {
    const id = await criarCompra("resta@exemplo.com");
    const restantes = async () =>
      (
        await sql<{ n: number }>(
          `select public.compra_cobrancas_restantes($1) as n`,
          [id],
        )
      )[0].n;
    expect(await restantes()).toBe(MAX_COBRANCAS_POR_COMPRA);
    for (let i = 0; i < MAX_COBRANCAS_POR_COMPRA; i++)
      await sql(`select public.compra_pode_cobrar($1)`, [id]);
    expect(await restantes()).toBe(0);
  });

  it("teto global pelas reservas, sem precisar de payment_attempts", async () => {
    for (let i = 0; i < MAX_COBRANCAS_HORA; i++) {
      const id = await criarCompra(`g${i}@exemplo.com`);
      expect(
        await erro(`select public.compra_pode_cobrar($1)`, [id]),
      ).toBeNull();
    }
    const nova = await criarCompra("outra@exemplo.com");
    expect(await erro(`select public.compra_pode_cobrar($1)`, [nova])).toBe(
      "compra_teto_global",
    );
    expect(await reservas()).toBe(MAX_COBRANCAS_HORA);
  });

  it("reserva de mais de 1 h não conta no teto global", async () => {
    for (let i = 0; i < MAX_COBRANCAS_HORA; i++) {
      const id = await criarCompra(`v${i}@exemplo.com`);
      await sql(`select public.compra_pode_cobrar($1)`, [id]);
    }
    await sql(
      `update public.compra_reservas set criado_em = criado_em - interval '61 minutes'`,
    );
    const nova = await criarCompra("depois@exemplo.com");
    expect(
      await erro(`select public.compra_pode_cobrar($1)`, [nova]),
    ).toBeNull();
  });

  it("a compra apagada leva as reservas (on delete cascade)", async () => {
    const id = await criarCompra("some@exemplo.com");
    await sql(`select public.compra_pode_cobrar($1)`, [id]);
    await sql(`delete from public.payments where id = $1`, [id]);
    expect(await reservas(id)).toBe(0);
  });
});

describe("reversão", () => {
  it("aplica, volta a contar payment_attempts e sobe de novo", async () => {
    await sql(`delete from public.payments`);
    await db.exec(down);
    const [t] = await sql<{ n: number }>(
      `select count(*)::int as n from pg_tables where tablename in ('portas_consultas', 'compra_reservas')`,
    );
    expect(t.n).toBe(0);
    const id = await criarCompra("volta@exemplo.com");
    for (let i = 0; i < 8; i++)
      expect(
        await erro(`select public.compra_pode_cobrar($1)`, [id]),
      ).toBeNull();
    await sql(`delete from public.payments`);
    await db.exec(up);
    expect(await reservas()).toBe(0);
  });
});
