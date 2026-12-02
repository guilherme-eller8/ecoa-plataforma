import { describe, expect, it } from "vitest";
import {
  alvosDoEnsaio,
  atrasados,
  chaveDaMarca,
  emLotes,
  estimarRestauracaoMin,
  livroDaChave,
  livrosExcluidos,
  maisNovas,
  origemDaChaveBase,
  planejarCopia,
  planejarPurga,
  type ObjetoOrigem,
} from "./plano";

const L1 = "11111111-1111-4111-8111-111111111111";
const L2 = "22222222-2222-4222-8222-222222222222";
const obj = (o: Partial<ObjetoOrigem> = {}): ObjetoOrigem => ({
  bucket: "audios",
  nome: `livros/${L1}/audios/a.webm`,
  tamanho: 100,
  atualizadoEm: "2026-12-01T10:00:00.000Z",
  ...o,
});

describe("planejarCopia", () => {
  it("copia o que não está no R2, com a chave {bucket}/{caminho}", () => {
    expect(planejarCopia([obj()], [])).toEqual([
      { ...obj(), chave: `audios/livros/${L1}/audios/a.webm` },
    ]);
  });

  it("não regrava o que já tem o mesmo tamanho", () => {
    const c = {
      chave: `audios/livros/${L1}/audios/a.webm`,
      tamanho: 100,
      gravadoEm: "x",
    };
    expect(planejarCopia([obj()], [c])).toEqual([]);
  });

  it("arquivo que mudou no mesmo caminho vai com versão (a trava recusa regravar)", () => {
    const c = { chave: `qr/livros/${L1}/q.m4a`, tamanho: 50, gravadoEm: "x" };
    const o = obj({ bucket: "qr", nome: `livros/${L1}/q.m4a`, tamanho: 60 });
    const [p] = planejarCopia([o], [c]);
    expect(p.chave).toBe(`qr/livros/${L1}/q.m4a@${Date.parse(o.atualizadoEm)}`);
    expect(
      planejarCopia([o], [c, { ...c, chave: p.chave, tamanho: 60 }]),
    ).toEqual([]);
  });
});

describe("emLotes", () => {
  it("respeita bytes e quantidade; arquivo maior que o teto vai sozinho", () => {
    const itens = [50, 50, 200, 10, 10, 10].map((tamanho) => ({ tamanho }));
    expect(emLotes(itens, 100, 2).map((l) => l.map((i) => i.tamanho))).toEqual([
      [50, 50],
      [200],
      [10, 10],
      [10],
    ]);
  });
});

describe("purga (LGPD)", () => {
  const agora = new Date("2026-12-31T00:00:00Z");
  const velho = "2026-11-01T00:00:00Z";
  const novo = "2026-12-25T00:00:00Z";
  const copias = [
    { chave: `audios/livros/${L1}/a.webm`, tamanho: 1, gravadoEm: velho },
    { chave: `audios/livros/${L1}/b.webm`, tamanho: 1, gravadoEm: novo },
    { chave: `audios/livros/${L2}/a.webm`, tamanho: 1, gravadoEm: velho },
    { chave: chaveDaMarca(L1), tamanho: 0, gravadoEm: novo },
  ];

  it("só livro com marca, e só depois da trava", () => {
    const excluidos = livrosExcluidos(copias);
    expect([...excluidos]).toEqual([L1]);
    expect(planejarPurga(copias, excluidos, agora, 30)).toEqual([
      `audios/livros/${L1}/a.webm`,
    ]);
  });

  it("sem marca não apaga nada, mesmo que o livro tenha sumido do banco", () => {
    expect(planejarPurga(copias, new Set(), agora, 30)).toEqual([]);
  });

  it("nunca apaga a marca nem chave fora de livros/{uuid}/", () => {
    expect(livroDaChave(chaveDaMarca(L1))).toBeNull();
    expect(livroDaChave("audios/livros/nao-uuid/a")).toBeNull();
    expect(livroDaChave(`audios/outra/${L1}/a`)).toBeNull();
  });
});

describe("restauração", () => {
  it("a cópia mais nova de cada arquivo; a marca fica de fora", () => {
    const m = maisNovas([
      { chave: "qr/livros/x/q.m4a", tamanho: 1, gravadoEm: "" },
      { chave: "qr/livros/x/q.m4a@200", tamanho: 3, gravadoEm: "" },
      { chave: "qr/livros/x/q.m4a@100", tamanho: 2, gravadoEm: "" },
      { chave: chaveDaMarca(L1), tamanho: 0, gravadoEm: "" },
    ]);
    expect([...m]).toEqual([
      ["qr/livros/x/q.m4a", { chave: "qr/livros/x/q.m4a@200", tamanho: 3 }],
    ]);
    expect(origemDaChaveBase("qr/livros/x/q.m4a")).toEqual({
      bucket: "qr",
      nome: "livros/x/q.m4a",
    });
    expect(origemDaChaveBase("semnome")).toBeNull();
  });
});

describe("atrasados", () => {
  it("conta só o que mudou há mais que o limite", () => {
    const agora = new Date("2026-12-01T12:00:00Z");
    const p = [
      { ...obj({ atualizadoEm: "2026-12-01T09:00:00Z" }), chave: "a" },
      { ...obj({ atualizadoEm: "2026-12-01T11:30:00Z" }), chave: "b" },
    ];
    expect(atrasados(p, agora, 2)).toBe(1);
  });
});

describe("ensaio", () => {
  it("RTO: o dobro do tempo de baixar, em minutos para cima, mínimo 1", () => {
    expect(estimarRestauracaoMin(0)).toBe(1);
    expect(estimarRestauracaoMin(29_000)).toBe(1);
    expect(estimarRestauracaoMin(31_000)).toBe(2);
    expect(estimarRestauracaoMin(10 * 60_000)).toBe(20);
  });

  it("alvos: a cópia mais nova de cada arquivo, sem a marca de exclusão", () => {
    expect(
      alvosDoEnsaio([
        { chave: "qr/livros/x/q.m4a", tamanho: 1, gravadoEm: "" },
        { chave: "qr/livros/x/q.m4a@9", tamanho: 2, gravadoEm: "" },
        { chave: chaveDaMarca(L1), tamanho: 0, gravadoEm: "" },
      ]),
    ).toEqual([
      {
        bucket: "qr",
        nome: "livros/x/q.m4a",
        chave: "qr/livros/x/q.m4a@9",
        tamanho: 2,
      },
    ]);
  });
});
