"use client";

// Minhas histórias no link do autor (P91): as histórias do livro, a pronta com título e ano,
// a em andamento com "Escrevendo…". Relê a cada AUTOR_RELER_HISTORIAS_S enquanto houver alguma
// escrevendo (o link do autor não assina o canal do livro: não tem sessão).
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { classesDoBotao } from "@/components/ui/botao";
import { EstadoVazio } from "@/components/ui/estado-vazio";
import { IconeMicrofone } from "@/components/ui/icones";
import type { HistoriaNaLista } from "@/lib/autor/tipos";
import { AUTOR_RELER_HISTORIAS_S } from "@/lib/config";
import { Moldura, voltar } from "./tela-autor";

/** Relê o servidor enquanto `ligado` (história escrevendo). */
export function useReler(ligado: boolean) {
  const router = useRouter();
  useEffect(() => {
    if (!ligado) return;
    const t = window.setInterval(
      () => router.refresh(),
      AUTOR_RELER_HISTORIAS_S * 1000,
    );
    return () => window.clearInterval(t);
  }, [ligado, router]);
}

export function Escrevendo({ className = "" }: { className?: string }) {
  return (
    <span className={`text-ui-17 text-tinta-2 ${className}`}>Escrevendo…</span>
  );
}

export function TelaAutorHistorias({
  token,
  historias,
}: {
  token: string;
  historias: HistoriaNaLista[];
}) {
  const base = `/a/${token}`;
  useReler(historias.some((h) => h.estado === "escrevendo"));
  return (
    <Moldura>
      <Link href={base} className={voltar}>
        ← Início
      </Link>
      <h1 className="font-livro text-livro-36 text-tinta leading-tight">
        Minhas histórias
      </h1>
      {historias.length === 0 ? (
        <EstadoVazio
          frase="Suas histórias aparecem aqui depois que você gravar."
          acao={
            <Link
              href={`${base}/gravar`}
              className={classesDoBotao({ tamanho: "autor" })}
            >
              <IconeMicrofone tamanho={24} />
              <span>Gravar uma história</span>
            </Link>
          }
        />
      ) : (
        <ul className="flex flex-col gap-4">
          {historias.map((h) => (
            <li key={h.id}>
              {h.estado === "pronta" ? (
                <Link
                  href={`${base}/historias/${h.id}`}
                  className="rounded-cartao bg-papel border-linha hover:bg-polen-2 min-h-alvo-autor flex flex-col gap-1 border p-5"
                >
                  <span className="font-livro text-livro-24 text-tinta leading-snug">
                    {h.titulo || "Sem título"}
                  </span>
                  {h.ano ? (
                    <span className="num text-ui-17 text-tinta-2">{h.ano}</span>
                  ) : null}
                </Link>
              ) : (
                <div className="rounded-cartao border-linha min-h-alvo-autor flex flex-col justify-center gap-1 border border-dashed p-5">
                  {h.titulo ? (
                    <span className="font-livro text-livro-24 text-tinta-2 leading-snug">
                      {h.titulo}
                    </span>
                  ) : null}
                  <Escrevendo />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </Moldura>
  );
}
