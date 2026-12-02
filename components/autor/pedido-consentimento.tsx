"use client";

// O sim do próprio autor (P41, P88): o mesmo texto e o mesmo botão no link do autor e no
// modo conversa. O texto vem de lib/autor/consentimento.ts (um por versão, com hash).
import { useState, useTransition } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Botao } from "@/components/ui/botao";
import { LinkPrivacidade } from "@/components/ui/termos";
import { FRASE_CONSENTIMENTO_AUTOR } from "@/lib/autor/consentimento";

export function PedidoDeConsentimentoAutor({
  consentir,
  aoConsentir,
}: {
  consentir: () => Promise<{ ok: boolean; mensagem?: string }>;
  aoConsentir: () => void;
}) {
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  return (
    <>
      <div className="flex flex-col gap-3">
        {FRASE_CONSENTIMENTO_AUTOR.map((linha) => (
          <p key={linha} className="text-ui-20 text-tinta">
            {linha}
          </p>
        ))}
      </div>
      <Botao
        tamanho="autor"
        larguraTotal
        carregando={pendente}
        onClick={() =>
          iniciar(async () => {
            setErro(null);
            const r = await consentir();
            if (!r.ok) return setErro(r.mensagem ?? "Não deu certo agora.");
            aoConsentir();
          })
        }
      >
        Sim, pode guardar
      </Botao>
      <LinkPrivacidade />
      {erro ? <Aviso ok={false}>{erro}</Aviso> : null}
    </>
  );
}
