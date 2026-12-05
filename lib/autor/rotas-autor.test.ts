// O token do autor nunca alcança as tabelas da família (M7, T5). As rotas do autor usam a chave
// secreta para algumas tabelas (recordings, author_access, storage), e a RLS não segura a chave
// secreta: este teste lê o código e reprova qualquer tabela da família citada ali.
// Limite: não pega um nome de tabela montado em variável. As duas camadas do banco (sem grant
// e política restritiva) continuam sendo a defesa principal.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { BUCKETS_DA_FAMILIA, TABELAS_DA_FAMILIA } from "@/lib/familia/tabelas";
import { proxy } from "@/proxy";

const RAIZ = path.resolve(__dirname, "../..");

function arquivos(pasta: string): string[] {
  const abs = path.join(RAIZ, pasta);
  return readdirSync(abs).flatMap((n) => {
    const p = path.join(abs, n);
    if (statSync(p).isDirectory()) return arquivos(path.join(pasta, n));
    return /\.(ts|tsx)$/.test(n) && !/\.test\.tsx?$/.test(n)
      ? [path.join(pasta, n)]
      : [];
  });
}

/** Os arquivos do autor e os de lib/ que eles importam, um nível abaixo. */
function codigoDoAutor() {
  const base = [...arquivos("app/a"), ...arquivos("lib/autor")];
  const importados = new Set<string>();
  for (const f of base) {
    for (const m of readFileSync(path.join(RAIZ, f), "utf8").matchAll(
      /from\s+["']@\/(lib\/[^"']+)["']/g,
    )) {
      for (const ext of [".ts", ".tsx", "/index.ts"]) {
        try {
          statSync(path.join(RAIZ, m[1] + ext));
          importados.add(m[1] + ext);
          break;
        } catch {
          // não é esse
        }
      }
    }
  }
  return [...new Set([...base, ...importados])];
}

function nomesUsados(fonte: string) {
  return [...fonte.matchAll(/\.(?:from|rpc)\(\s*["'`]([a-z_]+)["'`]/g)].map(
    (m) => m[1],
  );
}

describe("rotas do autor x tabelas da família", () => {
  const lidos = codigoDoAutor();

  it("lê as rotas e os módulos que elas importam", () => {
    expect(lidos.some((f) => f.startsWith("app/a/"))).toBe(true);
    expect(lidos).toContain("lib/autor/pagina.ts");
    expect(lidos).toContain("lib/autor/historias.ts");
    expect(lidos).toContain("app/a/[token]/historias/page.tsx");
  });

  it.each(lidos)("%s não cita nenhuma tabela da família", (f) => {
    const fonte = readFileSync(path.join(RAIZ, f), "utf8");
    const proibidas = nomesUsados(fonte).filter((n) =>
      (TABELAS_DA_FAMILIA as readonly string[]).includes(n),
    );
    expect(proibidas).toEqual([]);
  });

  // Prompt 12: nem o bucket das mensagens nem as funções do link /m.
  it.each(lidos)("%s não cita bucket nem função de mensagens", (f) => {
    const fonte = readFileSync(path.join(RAIZ, f), "utf8");
    const proibidos = nomesUsados(fonte).filter(
      (n) =>
        (BUCKETS_DA_FAMILIA as readonly string[]).includes(n) ||
        /mensage/.test(n),
    );
    expect(proibidos).toEqual([]);
  });

  it("o detector pega o bucket e a função de mensagens", () => {
    expect(
      nomesUsados(
        `admin.storage.from("mensagens"); admin.rpc("servico_reservar_transcricao_mensagem")`,
      ),
    ).toEqual(["mensagens", "servico_reservar_transcricao_mensagem"]);
  });

  it("o detector pega um .from() de family_messages", () => {
    expect(
      nomesUsados(`await admin.from("family_messages").select("*")`),
    ).toEqual(["family_messages"]);
  });
});

// P91 a P93: Minhas histórias, uma história e complementar, sob /a/, sem sessão nem cache.
describe("rotas novas do autor no proxy", () => {
  const token = "v1_tokenDoAutorAAAAAAAAAA";
  const id = "00000000-0000-4000-8000-000000000702";

  it.each([
    ["app/a/[token]/historias/page.tsx"],
    ["app/a/[token]/historias/[historiaId]/page.tsx"],
    ["app/a/[token]/historias/[historiaId]/complementar/page.tsx"],
  ])("%s existe", (f) => {
    expect(existsSync(path.join(RAIZ, f))).toBe(true);
  });

  it.each([
    [`/a/${token}`],
    [`/a/${token}/historias`],
    [`/a/${token}/historias/${id}`],
    [`/a/${token}/historias/${id}/complementar`],
  ])("%s: sem sessão, sem cache, sem índice nem Referer", async (caminho) => {
    const r = await proxy(
      new NextRequest(`https://app.ecoa-memorias.com.br${caminho}`, {
        headers: { cookie: "sb-x-auth-token=qualquer" },
      }),
    );
    expect(r.status).toBe(200);
    expect(r.headers.get("set-cookie")).toBeNull();
    expect(r.headers.get("cache-control")).toMatch(/no-store/);
    expect(r.headers.get("referrer-policy")).toBe("no-referrer");
    expect(r.headers.get("x-robots-tag")).toMatch(/noindex/);
  });
});
