// Baixar tudo (P86): uma linha por parte, cada uma é um download. Uma ação por linha; nada
// mais na tela além do caminho para os PDFs publicados.
import Link from "next/link";
import { DicaPrimeiraVez } from "@/components/ui/dica";
import { EstadoVazio } from "@/components/ui/estado-vazio";
import { classesDoBotao } from "@/components/ui/botao";

export type ParteDaTela = { numero: number; tamanho: string; href: string };

export function TelaBaixar({
  livroId,
  autor,
  partes,
}: {
  livroId: string;
  autor: string;
  partes: ParteDaTela[];
}) {
  const base = `/livro/${livroId}`;
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-8 px-5 pt-8 pb-12 md:max-w-2xl">
      <Link
        href={`${base}/configuracoes`}
        className="text-ui-15 text-tinta-2 hover:text-tinta inline-flex min-h-11 items-center self-start"
      >
        ← Configurações
      </Link>
      <div className="flex flex-col gap-2">
        <h1 className="font-livro text-livro-36 text-tinta leading-tight">
          Baixar tudo
        </h1>
        {partes.length ? (
          <p className="text-ui-17 text-tinta-2">
            Áudios, fotos, textos e mensagens do livro de {autor}
            {partes.length > 1 ? `, em ${partes.length} partes.` : "."}
          </p>
        ) : null}
      </div>
      {partes.length ? (
        <>
          <DicaPrimeiraVez chave="baixar-wifi">
            No celular, use o Wi-Fi: são arquivos grandes.
          </DicaPrimeiraVez>
          <ul className="flex flex-col gap-3">
            {partes.map((p) => (
              <li
                key={p.numero}
                className="rounded-cartao bg-papel border-linha flex items-center justify-between gap-4 border p-5"
              >
                <span className="flex flex-col gap-1">
                  <span className="text-ui-20 text-tinta font-medium">
                    {partes.length > 1
                      ? `Parte ${p.numero} de ${partes.length}`
                      : "Tudo em um arquivo"}
                  </span>
                  <span className="text-ui-15 text-tinta-2">{p.tamanho}</span>
                </span>
                <a
                  href={p.href}
                  download
                  className={classesDoBotao({ variante: "secundario" })}
                >
                  Baixar
                </a>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <EstadoVazio
          frase="Ainda não há nada para baixar."
          acao={
            <Link href={base} className={classesDoBotao({})}>
              Voltar ao livro
            </Link>
          }
        />
      )}
      <p className="text-ui-15 text-tinta-2">
        O livro publicado em PDF fica em{" "}
        <Link
          href={`${base}/montar`}
          className="text-floresta font-medium underline underline-offset-4"
        >
          Montar o livro
        </Link>
        .
      </p>
    </main>
  );
}
