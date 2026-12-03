"use client";

// Aceite dos termos para quem já usava o app (P85): uma frase, os dois links, um botão.
import { useState, useTransition } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Botao } from "@/components/ui/botao";
import { Marca } from "@/components/ui/marca";
import { FraseAceite } from "@/components/ui/termos";
import { EMAIL_PRIVACIDADE } from "@/lib/termos/contato";
import type { Resposta } from "@/lib/livro/tipos";

export function TelaAceitar({ aceitar }: { aceitar: () => Promise<Resposta> }) {
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-6 pt-10 pb-12">
      <Marca />
      <div className="flex flex-1 flex-col justify-center gap-6 py-12">
        <h1 className="font-ui text-tinta text-[26px] leading-tight font-semibold md:text-[32px]">
          Atualizamos nossos termos
        </h1>
        <p className="text-ui-17 text-tinta-2">
          Escrevemos como cuidamos das vozes e histórias da sua família.
        </p>
        {erro ? <Aviso ok={false}>{erro}</Aviso> : null}
        <Botao
          larguraTotal
          carregando={pendente}
          onClick={() =>
            iniciar(async () => {
              const r = await aceitar();
              if (r && !r.ok) setErro(r.mensagem);
            })
          }
        >
          Aceitar e continuar
        </Botao>
        <FraseAceite acao="continuar" />
        {/* S6 (P89): quem não concorda tem saída, e os direitos do titular não dependem do aceite. */}
        <p className="text-ui-15 text-tinta-2">
          Não concorda? Escreva para{" "}
          <a
            href={`mailto:${EMAIL_PRIVACIDADE}`}
            className="text-floresta [overflow-wrap:anywhere] underline underline-offset-4"
          >
            {EMAIL_PRIVACIDADE}
          </a>
          : você recebe uma cópia de tudo ou pede a exclusão, e devolvemos o
          valor proporcional se quiser encerrar.
        </p>
      </div>
    </main>
  );
}
