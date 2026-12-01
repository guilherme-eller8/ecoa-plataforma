"use client";

// Modo conversa (S4, P88): antes da 1ª gravação, o próprio autor diz sim no celular de quem
// grava. Uma ação: "Sim, pode guardar". Revogado (T68): sem botão, só o caminho para a Ecoa.
import Link from "next/link";
import { PedidoDeConsentimentoAutor } from "@/components/autor/pedido-consentimento";
import type { Resposta } from "@/lib/livro/tipos";

export function PasseOCelular({
  autor,
  revogou,
  voltar,
  consentir,
  aoConsentir,
}: {
  autor: string;
  revogou: boolean;
  voltar: string;
  consentir: () => Promise<Resposta>;
  aoConsentir: () => void;
}) {
  if (revogou)
    return (
      <section className="flex flex-col gap-6">
        <h1 className="font-livro text-livro-36 text-tinta leading-tight text-balance">
          {autor} pediu para parar de gravar
        </h1>
        <p className="text-ui-17 text-tinta-2">
          Fale com a Ecoa em privacidade@ecoa-memorias.com.br.
        </p>
        <Link
          href={voltar}
          className="text-ui-15 text-tinta-2 hover:text-tinta inline-flex min-h-11 items-center self-start"
        >
          ← Voltar
        </Link>
      </section>
    );
  return (
    <section className="flex flex-col gap-6">
      <h1 className="font-livro text-livro-36 text-tinta leading-tight text-balance">
        Passe o celular para {autor}
      </h1>
      <PedidoDeConsentimentoAutor
        consentir={async () => {
          const r = await consentir();
          return r.ok ? { ok: true } : { ok: false, mensagem: r.mensagem };
        }}
        aoConsentir={aoConsentir}
      />
      <Link
        href={voltar}
        className="text-ui-15 text-tinta-2 hover:text-tinta inline-flex min-h-11 items-center self-start"
      >
        Ainda não
      </Link>
    </section>
  );
}
