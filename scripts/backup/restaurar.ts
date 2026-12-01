// Restauração e ensaio do backup no R2 (S1). Roda local, com as variáveis do .env.local
// (NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY e R2_*). Roteiro em docs/seguranca/backup.md.
//
//   npm run backup -- --livro <id>            ensaio: confere o sha256 de cada cópia, nada grava
//   npm run backup -- --tudo                  ensaio de todos os arquivos
//   npm run backup -- --livro <id> --gravar   devolve ao Storage só o que falta (nunca sobrescreve)
import { createClient } from "@supabase/supabase-js";
import { lerEnvBackup } from "../../lib/backup/config";
import { conferirCopias, type DepsCopia } from "../../lib/backup/copiar";
import { maisNovas, origemDaChaveBase } from "../../lib/backup/plano";
import { clienteR2 } from "../../lib/backup/r2";

const args = process.argv.slice(2);
const livro = args.includes("--livro")
  ? args[args.indexOf("--livro") + 1]
  : null;
const tudo = args.includes("--tudo");
const gravar = args.includes("--gravar");

function sair(msg: string): never {
  console.error(msg);
  process.exit(1);
}

if (!livro && !tudo) sair("Diga --livro <id> ou --tudo.");
if (livro && !/^[0-9a-f-]{36}$/.test(livro)) sair("Id de livro inválido.");
const envR2 = lerEnvBackup(process.env) ?? sair("Faltam as variáveis R2_*.");
const url =
  process.env.NEXT_PUBLIC_SUPABASE_URL ??
  sair("Falta NEXT_PUBLIC_SUPABASE_URL.");
const chave =
  process.env.SUPABASE_SECRET_KEY ?? sair("Falta SUPABASE_SECRET_KEY.");

const db = createClient(url, chave, { auth: { persistSession: false } });
const r2 = clienteR2(envR2);
const deps: DepsCopia = {
  r2,
  baixar: async (bucket, nome) => {
    const { data } = await db.storage.from(bucket).download(nome);
    return data
      ? { bytes: new Uint8Array(await data.arrayBuffer()), tipo: data.type }
      : null;
  },
};

const inicio = Date.now();
const copias = await r2.listar();
const alvo = [...maisNovas(copias)]
  .map(([base, c]) => ({
    ...origemDaChaveBase(base)!,
    chave: c.chave,
    tamanho: c.tamanho,
  }))
  .filter((o) => o.bucket && (tudo || o.nome.startsWith(`livros/${livro}/`)));
const bytes = alvo.reduce((s, o) => s + o.tamanho, 0);
console.log(
  `${alvo.length} arquivo(s), ${(bytes / 1048576).toFixed(1)} MB no R2.`,
);

if (!gravar) {
  const r = await conferirCopias(deps, alvo);
  console.log(
    `Ensaio: ${r.conferidos} conferido(s), ${r.divergentes.length} divergente(s), ${r.semHash} sem sha256.`,
  );
  for (const d of r.divergentes) console.log(`  divergente: ${d}`);
} else {
  let devolvidos = 0;
  let jaEstavam = 0;
  for (const o of alvo) {
    const { data: existe } = await db.storage.from(o.bucket).exists(o.nome);
    if (existe) {
      jaEstavam++;
      continue;
    }
    const copia = await r2.ler(o.chave);
    const { error } = await db.storage
      .from(o.bucket)
      .upload(o.nome, copia.bytes, {
        upsert: false,
        contentType: copia.tipo ?? "application/octet-stream",
      });
    if (error) sair(`Falhou ao devolver ${o.chave}: ${error.message}`);
    devolvidos++;
  }
  console.log(
    `Restauração: ${devolvidos} devolvido(s), ${jaEstavam} já estavam no Storage.`,
  );
}
console.log(`Tempo: ${((Date.now() - inicio) / 1000).toFixed(1)} s.`);
