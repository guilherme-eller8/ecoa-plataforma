"use client";

// Um tópico de perguntas (fase da vida): o nome abre e fecha; com a lista curta, todos vêm
// abertos (P80). Usado em Gravar conversa e no link do autor (P90), cada um com os seus itens.
import { useState } from "react";
import { IconeChevron } from "@/components/ui/icones";

export function TopicoDePerguntas({
  id,
  nome,
  quantidade,
  abertoDeInicio,
  tamanho = "padrao",
  children,
}: {
  id: string;
  nome: string;
  quantidade: number;
  abertoDeInicio: boolean;
  tamanho?: "padrao" | "autor";
  children: React.ReactNode; // os <li> da lista
}) {
  const [aberto, setAberto] = useState(abertoDeInicio);
  const dom = `topico-${id}`;
  const autor = tamanho === "autor";
  return (
    <section aria-labelledby={dom}>
      <h2 id={dom}>
        <button
          type="button"
          aria-expanded={aberto}
          aria-controls={`${dom}-lista`}
          onClick={() => setAberto((a) => !a)}
          className={`rounded-cartao bg-polen-2 text-tinta hover:bg-linha flex w-full items-center gap-3 px-5 py-3 text-left font-medium ${
            autor ? "min-h-alvo-autor text-ui-20" : "min-h-alvo text-ui-17"
          }`}
        >
          <span className="flex-1">{nome}</span>
          <span
            className={`num text-tinta-2 font-normal ${autor ? "text-ui-17" : "text-ui-15"}`}
          >
            {quantidade}
            <span className="sr-only"> perguntas</span>
          </span>
          <IconeChevron
            className={`text-tinta-2 shrink-0 transition-transform ${aberto ? "rotate-180" : ""}`}
          />
        </button>
      </h2>
      {aberto ? (
        <ul
          id={`${dom}-lista`}
          className={`flex flex-col pt-3 pb-2 ${autor ? "gap-4" : "gap-3"}`}
        >
          {children}
        </ul>
      ) : null}
    </section>
  );
}
