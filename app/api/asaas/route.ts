// Aviso (webhook) do Asaas (T60). O token só autentica: o estado vem sempre da API com a nossa
// chave. Com o token certo, ou faltando configuração, responde 200 sempre: 15 falhas seguidas
// pausam a fila do Asaas e parariam todas as vendas. A falha vira erro_servidor e a conferência
// de 10 min termina o trabalho.
import { NextResponse } from "next/server";
import { tratarAviso } from "@/lib/pagamento/aviso";

export async function POST(request: Request) {
  const { status } = await tratarAviso(request);
  return NextResponse.json({ ok: status === 200 }, { status });
}
