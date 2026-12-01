"use server";

// Segunda etapa do admin (S2, D4): cadastrar o app autenticador e entrar com o código. Tudo
// pela sessão (cookies): o Supabase sobe a sessão para aal2 e grava os cookies novos aqui.
// Só quem tem o papel admin chega a chamar o Supabase. Erro vira frase curta, sem detalhe.
import { redirect } from "next/navigation";
import { codigoLimpo, voltaDoAdmin } from "@/lib/acesso-admin";
import { registrarEvento } from "@/lib/eventos";
import type { Resposta } from "@/lib/livro/tipos";
import { usuarioAtual } from "@/lib/sessao";
import { clienteSessao } from "@/lib/supabase/servidor";

const CODIGO_INVALIDO = "Digite os 6 números do aplicativo.";
const CODIGO_ERRADO = "Código errado ou vencido. Confira e tente de novo.";
const FALHOU = "Não deu certo agora. Tente de novo.";

async function adminDaSessao() {
  const usuario = await usuarioAtual();
  if (!usuario || !(usuario.ehAdmin || usuario.faltaSegundaEtapa)) return null;
  return usuario;
}

async function registrar(quem: string, ok: boolean) {
  await registrarEvento({
    quem,
    papel: "admin",
    acao: ok ? "admin_segunda_etapa_ok" : "admin_segunda_etapa_falhou",
    livro: null,
  });
}

export type Cadastro = { fator: string; qr: string; segredo: string };

/** Começa o cadastro: apaga tentativas não confirmadas e cria um fator TOTP novo. */
export async function comecarCadastro(): Promise<Resposta<Cadastro>> {
  const usuario = await adminDaSessao();
  if (!usuario) return { ok: false, mensagem: FALHOU };
  const db = await clienteSessao();
  const { data: fatores } = await db.auth.mfa.listFactors();
  for (const f of fatores?.all ?? [])
    if (f.status === "unverified")
      await db.auth.mfa.unenroll({ factorId: f.id });
  const { data, error } = await db.auth.mfa.enroll({
    factorType: "totp",
    issuer: "Ecoa Memórias",
    friendlyName: `Admin ${new Date().toISOString().slice(0, 16)}`,
  });
  if (error || !data) return { ok: false, mensagem: FALHOU };
  return {
    ok: true,
    dados: { fator: data.id, qr: data.totp.qr_code, segredo: data.totp.secret },
  };
}

async function verificar(fator: string, codigo: string) {
  const db = await clienteSessao();
  const { error } = await db.auth.mfa.challengeAndVerify({
    factorId: fator,
    code: codigo,
  });
  return !error;
}

/** Confirma o cadastro com o 1º código: a sessão já sai em aal2. */
export async function confirmarCadastro(
  volta: string,
  fator: string,
  entrada: string,
): Promise<Resposta> {
  const usuario = await adminDaSessao();
  if (!usuario) return { ok: false, mensagem: FALHOU };
  const codigo = codigoLimpo(entrada);
  if (!codigo) return { ok: false, mensagem: CODIGO_INVALIDO };
  if (!/^[0-9a-f-]{36}$/.test(fator)) return { ok: false, mensagem: FALHOU };
  const ok = await verificar(fator, codigo);
  await registrar(usuario.id, ok);
  if (!ok) return { ok: false, mensagem: CODIGO_ERRADO };
  redirect(voltaDoAdmin(volta));
}

/** Entrar com o código, quando o app autenticador já está cadastrado. */
export async function entrarComCodigo(
  volta: string,
  entrada: string,
): Promise<Resposta> {
  const usuario = await adminDaSessao();
  if (!usuario) return { ok: false, mensagem: FALHOU };
  const codigo = codigoLimpo(entrada);
  if (!codigo) return { ok: false, mensagem: CODIGO_INVALIDO };
  const db = await clienteSessao();
  const { data } = await db.auth.mfa.listFactors();
  const fator = data?.totp.find((f) => f.status === "verified");
  if (!fator) return { ok: false, mensagem: FALHOU };
  const ok = await verificar(fator.id, codigo);
  await registrar(usuario.id, ok);
  if (!ok) return { ok: false, mensagem: CODIGO_ERRADO };
  redirect(voltaDoAdmin(volta));
}
