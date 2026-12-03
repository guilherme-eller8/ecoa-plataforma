// Termos de uso e política de privacidade (P85, S6): texto longo para ler, em Newsreader.
// A identificação (quem vende, controlador e encarregado) é desenhada aqui, fora do texto
// versionado (P89): trocar o endereço ou passar a CNPJ não muda o que a pessoa aceitou.
import Link from "next/link";
import { Marca } from "@/components/ui/marca";
import type { Secao, Tabela } from "@/lib/termos";

type Props = {
  titulo: string;
  versao: number;
  data: string;
  secoes: Secao[];
  outro: { titulo: string; href: string };
  /** `cpf` só em /termos (Decreto 7.962, art. 2º, I); /privacidade passa sem. */
  controlador: {
    nome: string;
    email: string;
    endereco: string;
    cpf?: string;
  };
};

const LINHA_DA_TABELA = "border-linha border-b"; // taste-skill-ignore: tabela de verdade

const classeLink =
  "text-floresta [overflow-wrap:anywhere] underline underline-offset-4";

function Celula({ texto }: { texto: string }) {
  if (texto.startsWith("https://"))
    return (
      <a
        href={texto}
        className="text-floresta whitespace-nowrap underline underline-offset-4"
        rel="noreferrer"
      >
        {new URL(texto).hostname.replace(/^www\./, "")}
      </a>
    );
  return <>{texto}</>;
}

function TabelaDoDocumento({ tabela }: { tabela: Tabela }) {
  const [primeira, ...resto] = tabela.colunas;
  return (
    <>
      {/* Celular: um cartão por linha, a 1ª coluna como título. */}
      <ul className="flex flex-col gap-4 md:hidden">
        {tabela.linhas.map((l) => (
          <li
            key={l[0]}
            className="border-linha flex flex-col gap-1 border-l-2 pl-4"
          >
            <p className="font-ui text-tinta text-ui-17 font-semibold">
              {l[0]}
            </p>
            {resto.map((c, i) => (
              <p key={c}>
                <span className="font-ui text-tinta-2 text-ui-15">{c}: </span>
                <Celula texto={l[i + 1]} />
              </p>
            ))}
          </li>
        ))}
      </ul>
      <table className="text-ui-17 hidden w-full border-collapse text-left md:table">
        <caption className="sr-only">{primeira}</caption>
        <thead>
          <tr className="border-linha-forte border-b">
            {tabela.colunas.map((c) => (
              <th
                key={c}
                scope="col"
                className="font-ui text-tinta-2 text-ui-15 py-2 pr-4 align-bottom font-medium"
              >
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {tabela.linhas.map((l) => (
            <tr key={l[0]} className={LINHA_DA_TABELA}>
              {l.map((celula, i) =>
                i === 0 ? (
                  <th
                    key={i}
                    scope="row"
                    className="font-ui text-tinta text-ui-15 py-3 pr-4 align-top font-semibold"
                  >
                    {celula}
                  </th>
                ) : (
                  <td key={i} className="py-3 pr-4 align-top">
                    <Celula texto={celula} />
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

export function TelaDocumento({
  titulo,
  versao,
  data,
  secoes,
  outro,
  controlador,
}: Props) {
  const email = (
    <a href={`mailto:${controlador.email}`} className={classeLink}>
      {controlador.email}
    </a>
  );
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col gap-10 px-5 pt-8 pb-16">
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
        {controlador.cpf ? (
          <section className="flex flex-col gap-3" aria-label="Quem vende">
            <h2 className="font-ui text-tinta text-ui-20 font-semibold">
              Quem vende
            </h2>
            <p>
              {controlador.nome}, pessoa física, CPF {controlador.cpf}.
              Endereço: {controlador.endereco}. E-mail: {email}.
            </p>
            <p>
              A Ecoa Memórias vende como pessoa física até a abertura da
              empresa. Quando houver CNPJ, esta página muda e avisamos.
            </p>
          </section>
        ) : null}
        {secoes.map((s) => (
          <section key={s.titulo} className="flex flex-col gap-3">
            <h2 className="font-ui text-tinta text-ui-20 font-semibold">
              {s.titulo}
            </h2>
            {s.paragrafos.map((p) => (
              <p key={p.slice(0, 40)}>{p}</p>
            ))}
            {s.tabela ? <TabelaDoDocumento tabela={s.tabela} /> : null}
          </section>
        ))}
        <section
          className="flex flex-col gap-3"
          aria-label="Controlador e encarregado"
        >
          <h2 className="font-ui text-tinta text-ui-20 font-semibold">
            Controlador e encarregado
          </h2>
          <p>
            Quem cuida dos seus dados (o controlador) é {controlador.nome},
            pessoa física, com endereço em {controlador.endereco}. O encarregado
            de dados também é {controlador.nome}.
          </p>
          <p>Fale com o encarregado em {email}. Respondemos em até 15 dias.</p>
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
