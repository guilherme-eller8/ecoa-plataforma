// Comparações em tempo constante do token do aviso e do dono da compra (T60). Puras, testadas;
// só no servidor (node:crypto).
import { createHash, timingSafeEqual } from "node:crypto";

const sha256 = (texto: string) =>
  createHash("sha256").update(texto, "utf8").digest();

/** Compara em tempo constante; nunca lança (tamanho diferente vira falso). */
function iguais(a: Buffer, b: Buffer): boolean {
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * O token do aviso confere com algum dos aceitos (o atual e, na troca, o anterior). Compara os
 * hashes, então tamanho diferente não lança nem vaza pelo tempo.
 */
export function tokenConfere(
  recebido: string | null | undefined,
  aceitos: string[],
): boolean {
  if (!recebido) return false;
  const h = sha256(recebido);
  let ok = false;
  for (const t of aceitos) if (t && iguais(h, sha256(t))) ok = true;
  return ok;
}

/** SHA-256 em hex do segredo do dono (o banco guarda só isto). */
export function hashDoDono(segredo: string): string {
  return createHash("sha256").update(segredo, "utf8").digest("hex");
}

/** O segredo do cookie bate com o `dono_hash` da compra, em tempo constante. */
export function donoConfere(
  segredo: string | null | undefined,
  donoHash: string | null | undefined,
): boolean {
  if (!segredo || !donoHash || !/^[0-9a-f]{64}$/.test(donoHash)) return false;
  return iguais(
    Buffer.from(hashDoDono(segredo), "hex"),
    Buffer.from(donoHash, "hex"),
  );
}

/** Cookie `{compra}.{segredo}` → partes, ou null se não tiver o formato. */
export function lerCookieDono(
  valor: string | null | undefined,
): { compra: string; segredo: string } | null {
  if (!valor) return null;
  const m = /^([0-9a-f-]{36})\.([A-Za-z0-9_-]{43})$/.exec(valor);
  return m ? { compra: m[1], segredo: m[2] } : null;
}
