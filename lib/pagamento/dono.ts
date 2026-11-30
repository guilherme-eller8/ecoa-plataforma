import "server-only";
// Dono da compra (P83, T60): o aparelho que começou a compra guarda `{compra}.{segredo}` num
// cookie; o banco guarda só o SHA-256 do segredo. Sem o cookie, /comprar/{compra} só mostra o
// estado. Gravar o cookie só numa ação do servidor (guia do Next: cookies.set).
import { cookies } from "next/headers";
import { donoConfere, hashDoDono, lerCookieDono } from "./segredos";

export const COOKIE_DONO = "ecoa_compra";
const VALIDADE_S = 72 * 60 * 60;

/** Sorteia o segredo (32 bytes, base64url) e devolve ele e o hash que vai ao banco. */
export function sortearSegredo(): { segredo: string; hash: string } {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  const segredo = Buffer.from(bytes).toString("base64url");
  return { segredo, hash: hashDoDono(segredo) };
}

export async function gravarCookieDono(compra: string, segredo: string) {
  (await cookies()).set(COOKIE_DONO, `${compra}.${segredo}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/comprar",
    maxAge: VALIDADE_S,
  });
}

/** A compra do cookie deste aparelho, se houver (sem conferir no banco). */
export async function compraDoCookie(): Promise<{
  compra: string;
  segredo: string;
} | null> {
  return lerCookieDono((await cookies()).get(COOKIE_DONO)?.value);
}

/** Este aparelho é o dono da compra `compra` com o `dono_hash` dado. */
export async function ehDono(
  compra: string,
  donoHash: string,
): Promise<boolean> {
  const c = await compraDoCookie();
  return !!c && c.compra === compra && donoConfere(c.segredo, donoHash);
}
