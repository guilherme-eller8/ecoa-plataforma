// S1: lista do Storage para a cópia no R2. Só a chave secreta; ordem estável por (bucket, nome).
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { como, criarBanco, tenta } from "./banco";

let db: PGlite;

beforeAll(async () => {
  db = await criarBanco();
  for (const [bucket, nome, tamanho] of [
    ["qr", "livros/x/q.m4a", 5],
    ["audios", "livros/x/b.webm", 2],
    ["audios", "livros/x/a.webm", 1],
    ["fotos-de-outro-lugar", "x", 9],
  ] as const)
    await db.query(
      `insert into storage.objects (bucket_id, name, metadata) values ($1, $2, jsonb_build_object('size', $3::int))`,
      [bucket, nome, tamanho],
    );
});
afterAll(() => db.close());

const listar = (bucket: string, nome: string, limite: number) =>
  como(db, "service_role", {}, (tx) =>
    tx.query<{ bucket: string; nome: string; tamanho: number }>(
      `select bucket, nome, tamanho::int from public.servico_objetos_para_copia($1, $2, $3)`,
      [bucket, nome, limite],
    ),
  );

describe("servico_objetos_para_copia", () => {
  it("só os buckets do livro, em ordem, com tamanho", async () => {
    const { rows } = await listar("", "", 1000);
    expect(rows).toEqual([
      { bucket: "audios", nome: "livros/x/a.webm", tamanho: 1 },
      { bucket: "audios", nome: "livros/x/b.webm", tamanho: 2 },
      { bucket: "qr", nome: "livros/x/q.m4a", tamanho: 5 },
    ]);
  });

  it("pagina pela chave (bucket, nome)", async () => {
    const { rows } = await listar("audios", "livros/x/a.webm", 1);
    expect(rows.map((r) => r.nome)).toEqual(["livros/x/b.webm"]);
  });

  it("anon e membro não executam", async () => {
    for (const papel of ["anon", "authenticated"] as const) {
      const r = await como(db, papel, { sub: crypto.randomUUID() }, (tx) =>
        tenta(
          tx,
          `select * from public.servico_objetos_para_copia('', '', 10)`,
        ),
      );
      expect(r.erro).toMatch(/permission denied/);
    }
  });
});
