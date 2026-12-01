// Cliente mínimo do Cloudflare R2 pela API S3 (S1). Puro de Next: o script de restauração usa.
// Só o que o backup precisa: listar, gravar (sem sobrescrever), ler e apagar. Todo erro vira
// ErroR2 com o status e a operação: nunca o corpo, a chave secreta nem o caminho completo.
import { AwsClient } from "aws4fetch";
import type { EnvBackup } from "./config";
import type { ObjetoCopia } from "./plano";

export class ErroR2 extends Error {
  constructor(
    readonly operacao: string,
    readonly status: number,
    /** O <Code> do XML de erro do R2 (ex.: InvalidArgument): nunca a mensagem nem o corpo. */
    readonly codigo: string | null = null,
  ) {
    super(`r2_${operacao}_${status}${codigo ? `_${codigo}` : ""}`);
  }
}

/** Só o <Code> do erro, se for uma palavra (nada do resto do corpo sai daqui). */
async function codigoDoErro(r: Response): Promise<string | null> {
  const t = await r.text().catch(() => "");
  const m = /<Code>([A-Za-z]{1,40})<\/Code>/.exec(t);
  return m ? m[1] : null;
}

export type Armazem = {
  /** Todas as chaves com o prefixo, em páginas de 1.000. */
  listar(prefixo?: string): Promise<ObjetoCopia[]>;
  /** Grava a chave. "existia" quando a trava ou a pré-condição recusam regravar. */
  gravar(
    chave: string,
    bytes: Uint8Array,
    meta: { tipo: string; md5: string; sha256: string },
  ): Promise<"gravado" | "existia">;
  ler(
    chave: string,
  ): Promise<{ bytes: Uint8Array; sha256: string | null; tipo?: string }>;
  apagar(chave: string): Promise<void>;
};

const desescapar = (t: string) =>
  t
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");

function campo(bloco: string, nome: string): string | null {
  const m = new RegExp(`<${nome}>([\\s\\S]*?)</${nome}>`).exec(bloco);
  return m ? desescapar(m[1]) : null;
}

/** Lê uma página do ListObjectsV2. Exportada para o teste. */
export function lerPaginaDaLista(xml: string): {
  objetos: ObjetoCopia[];
  proxima: string | null;
} {
  const objetos: ObjetoCopia[] = [];
  for (const m of xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) {
    const chave = campo(m[1], "Key");
    const tamanho = Number(campo(m[1], "Size"));
    const gravadoEm = campo(m[1], "LastModified");
    if (chave && Number.isFinite(tamanho) && gravadoEm)
      objetos.push({ chave, tamanho, gravadoEm });
  }
  const truncada = campo(xml, "IsTruncated") === "true";
  return {
    objetos,
    proxima: truncada ? campo(xml, "NextContinuationToken") : null,
  };
}

const codificar = (chave: string) =>
  chave.split("/").map(encodeURIComponent).join("/");

export function clienteR2(
  env: EnvBackup,
  buscar: typeof fetch = fetch,
): Armazem {
  const aws = new AwsClient({
    accessKeyId: env.chaveId,
    secretAccessKey: env.segredo,
    service: "s3",
    region: "auto",
  });
  const base = `https://${env.contaId}.r2.cloudflarestorage.com/${env.bucket}`;
  // Assina e reenvia com o corpo original (bytes), não o Request assinado: com o Request, o
  // fetch manda o corpo em pedaços, sem Content-Length, e o R2 recusa o PUT (411).
  const pedir = async (url: string, init?: RequestInit) => {
    const assinado = await aws.sign(url, init);
    return buscar(assinado.url, {
      method: assinado.method,
      headers: assinado.headers,
      body: init?.body,
    });
  };

  return {
    async listar(prefixo = "") {
      const todos: ObjetoCopia[] = [];
      let token: string | null = null;
      for (let i = 0; i < 10_000; i++) {
        const q = new URLSearchParams({ "list-type": "2", "max-keys": "1000" });
        if (prefixo) q.set("prefix", prefixo);
        if (token) q.set("continuation-token", token);
        const r = await pedir(`${base}?${q}`);
        if (!r.ok) throw new ErroR2("listar", r.status, await codigoDoErro(r));
        const pagina = lerPaginaDaLista(await r.text());
        todos.push(...pagina.objetos);
        token = pagina.proxima;
        if (!token) return todos;
      }
      throw new ErroR2("listar_sem_fim", 0);
    },

    async gravar(chave, bytes, meta) {
      const r = await pedir(`${base}/${codificar(chave)}`, {
        method: "PUT",
        body: bytes as BodyInit,
        headers: {
          "Content-Type": meta.tipo,
          "Content-MD5": meta.md5, // o R2 confere os bytes que chegaram
          "If-None-Match": "*", // nunca sobrescreve
          "x-amz-meta-sha256": meta.sha256,
        },
      });
      if (r.ok) return "gravado";
      // 412: a chave já existe; 403/409 com trava: idem. O plano não pede isso de propósito.
      if (r.status === 412) return "existia";
      throw new ErroR2("gravar", r.status, await codigoDoErro(r));
    },

    async ler(chave) {
      const r = await pedir(`${base}/${codificar(chave)}`);
      if (!r.ok) throw new ErroR2("ler", r.status, await codigoDoErro(r));
      return {
        bytes: new Uint8Array(await r.arrayBuffer()),
        sha256: r.headers.get("x-amz-meta-sha256"),
        tipo: r.headers.get("content-type") ?? undefined,
      };
    },

    async apagar(chave) {
      const r = await pedir(`${base}/${codificar(chave)}`, {
        method: "DELETE",
      });
      if (!r.ok && r.status !== 404)
        throw new ErroR2("apagar", r.status, await codigoDoErro(r));
    },
  };
}
