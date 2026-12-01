import { describe, expect, it } from "vitest";
import { diagnosticoEnvBackup, lerEnvBackup } from "./config";
import { ErroR2, clienteR2, lerPaginaDaLista } from "./r2";

const VALIDAS = {
  R2_ACCOUNT_ID: "0123456789abcdef0123456789abcdef",
  R2_ACCESS_KEY_ID: "fedcba9876543210fedcba9876543210",
  R2_SECRET_ACCESS_KEY: "a".repeat(64),
  R2_BUCKET: "ecoa-backup",
};
const env = lerEnvBackup(VALIDAS)!;

describe("lerEnvBackup", () => {
  it("sem alguma variável, ou fora do formato, o backup fica desligado", () => {
    expect(env).not.toBeNull();
    expect(lerEnvBackup({})).toBeNull();
    expect(lerEnvBackup({ R2_ACCOUNT_ID: "x", R2_BUCKET: "a" })).toBeNull();
  });

  it("espaço ou quebra de linha do copiar e colar não atrapalha", () => {
    const r = lerEnvBackup({
      ...VALIDAS,
      R2_ACCESS_KEY_ID: ` ${VALIDAS.R2_ACCESS_KEY_ID}\n`,
    });
    expect(r?.chaveId).toBe(VALIDAS.R2_ACCESS_KEY_ID);
  });

  it('o "Token value" no lugar do Access Key ID é recusado', () => {
    expect(
      lerEnvBackup({
        ...VALIDAS,
        R2_ACCESS_KEY_ID: "Abc_defGHIjkl-123456789012345678901234",
      }),
    ).toBeNull();
  });
});

describe("diagnosticoEnvBackup", () => {
  it("só os nomes do que falta e do que está fora do formato", () => {
    expect(
      diagnosticoEnvBackup({
        ...VALIDAS,
        R2_BUCKET: undefined,
        R2_ACCESS_KEY_ID: "curta",
      }),
    ).toEqual({ faltam: ["R2_BUCKET"], invalidas: ["R2_ACCESS_KEY_ID"] });
    expect(diagnosticoEnvBackup(VALIDAS)).toEqual({
      faltam: [],
      invalidas: [],
    });
  });
});

describe("lerPaginaDaLista", () => {
  it("lê chave, tamanho, data e a próxima página", () => {
    const xml = `<ListBucketResult><IsTruncated>true</IsTruncated>
      <Contents><Key>audios/livros/a&amp;b.webm</Key><Size>12</Size><LastModified>2026-12-01T10:00:00.000Z</LastModified></Contents>
      <Contents><Key>qr/x</Key><Size>0</Size><LastModified>2026-12-01T11:00:00.000Z</LastModified></Contents>
      <NextContinuationToken>tok</NextContinuationToken></ListBucketResult>`;
    expect(lerPaginaDaLista(xml)).toEqual({
      objetos: [
        {
          chave: "audios/livros/a&b.webm",
          tamanho: 12,
          gravadoEm: "2026-12-01T10:00:00.000Z",
        },
        { chave: "qr/x", tamanho: 0, gravadoEm: "2026-12-01T11:00:00.000Z" },
      ],
      proxima: "tok",
    });
  });
});

describe("clienteR2", () => {
  it("grava assinado, sem sobrescrever, com md5 e sha256", async () => {
    let pedido: Request | null = null;
    let corpo: unknown = null;
    const r2 = clienteR2(env, async (url, init) => {
      pedido = new Request(url as string, init);
      corpo = init?.body;
      return new Response(null, { status: 200 });
    });
    const r = await r2.gravar("audios/livros/x/a b.webm", new Uint8Array([1]), {
      tipo: "audio/webm",
      md5: "md5",
      sha256: "abc",
    });
    expect(r).toBe("gravado");
    const p = pedido as unknown as Request;
    expect(p.method).toBe("PUT");
    expect(p.url).toBe(
      "https://0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com/ecoa-backup/audios/livros/x/a%20b.webm",
    );
    expect(p.headers.get("if-none-match")).toBe("*");
    expect(p.headers.get("content-md5")).toBe("md5");
    expect(p.headers.get("x-amz-meta-sha256")).toBe("abc");
    expect(p.headers.get("authorization")).toMatch(/^AWS4-HMAC-SHA256 /);
    // Os bytes vão como estão (o fetch declara o Content-Length; com stream, o R2 dá 411).
    expect(corpo).toBeInstanceOf(Uint8Array);
  });

  it("412 = já existia; outro erro vira ErroR2 sem corpo", async () => {
    const r2 = clienteR2(
      env,
      async () => new Response("segredo", { status: 412 }),
    );
    expect(
      await r2.gravar("k", new Uint8Array(), {
        tipo: "x",
        md5: "",
        sha256: "",
      }),
    ).toBe("existia");
    const r2b = clienteR2(
      env,
      async () => new Response("segredo", { status: 403 }),
    );
    const erro = await r2b
      .gravar("k", new Uint8Array(), { tipo: "x", md5: "", sha256: "" })
      .catch((e) => e);
    expect(erro).toBeInstanceOf(ErroR2);
    expect(String(erro.message)).toBe("r2_gravar_403");
  });

  it("leva só o <Code> do erro do R2, nunca a mensagem", async () => {
    const xml =
      "<Error><Code>InvalidArgument</Code><Message>Credential access key has length 16</Message></Error>";
    const r2 = clienteR2(env, async () => new Response(xml, { status: 400 }));
    const erro = await r2.listar().catch((e) => e);
    expect(erro.message).toBe("r2_listar_400_InvalidArgument");
    expect(erro.codigo).toBe("InvalidArgument");
  });

  it("lista todas as páginas", async () => {
    let n = 0;
    const r2 = clienteR2(env, async (entrada) => {
      const url = new URL(entrada as string);
      n++;
      const segunda = url.searchParams.get("continuation-token") === "t2";
      return new Response(
        `<r><IsTruncated>${segunda ? "false" : "true"}</IsTruncated>
         <Contents><Key>${segunda ? "b" : "a"}</Key><Size>1</Size><LastModified>2026-12-01T00:00:00Z</LastModified></Contents>
         ${segunda ? "" : "<NextContinuationToken>t2</NextContinuationToken>"}</r>`,
      );
    });
    expect((await r2.listar()).map((o) => o.chave)).toEqual(["a", "b"]);
    expect(n).toBe(2);
  });
});
