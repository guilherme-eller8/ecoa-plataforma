// Termos de uso e política de privacidade (P85): texto longo para ler, em Newsreader.
import Link from "next/link";
import { Marca } from "@/components/ui/marca";
import type { Secao } from "@/lib/termos";

type Props = {
  titulo: string;
  versao: number;
  data: string;
  secoes: Secao[];
  outro: { titulo: string; href: string };
  controlador: {
    nome: string;
    documento: string | null;
    encarregado: string | null;
    email: string;
  };
};

export function TelaDocumento({
  titulo,
  versao,
  data,
  secoes,
  outro,
  controlador,
}: Props) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col gap-10 px-5 pt-8 pb-16">
      <Link href="/" aria-label="Ecoa Memórias" className="self-start">
        <Marca />
      </Link>
      <header className="flex flex-col gap-3">
        <h1 className="font-livro text-livro-44 text-tinta leading-[1.05]">
          {titulo}
        </h1>
        <p className="font-ui text-tinta-2 text-ui-15">
          Versão {versao} · {data}
        </p>
      </header>
      <div className="font-livro text-tinta text-livro-20 flex flex-col gap-9">
        {secoes.map((s) => (
          <section key={s.titulo} className="flex flex-col gap-3">
            <h2 className="font-ui text-tinta text-ui-20 font-semibold">
              {s.titulo}
            </h2>
            {s.paragrafos.map((p) => (
              <p key={p.slice(0, 40)}>{p}</p>
            ))}
          </section>
        ))}
        <section className="flex flex-col gap-3">
          <h2 className="font-ui text-tinta text-ui-20 font-semibold">
            Quem cuida dos seus dados
          </h2>
          <p>
            {controlador.nome}
            {controlador.documento ? `, ${controlador.documento}` : ""}.{" "}
            {controlador.encarregado
              ? `Encarregado de dados: ${controlador.encarregado}. `
              : "Encarregado de dados: pelo e-mail ao lado. "}
            Fale com a gente em{" "}
            <a
              href={`mailto:${controlador.email}`}
              className="text-floresta [overflow-wrap:anywhere] underline underline-offset-4"
            >
              {controlador.email}
            </a>
            .
          </p>
        </section>
      </div>
      <Link
        href={outro.href}
        className="font-ui text-floresta min-h-alvo text-ui-17 inline-flex items-center self-start font-medium underline-offset-4 hover:underline"
      >
        {outro.titulo}
      </Link>
    </main>
  );
}
