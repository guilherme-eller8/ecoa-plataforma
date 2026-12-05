"use client";

// Uma história no link do autor (P91 a P93): ler, corrigir um parágrafo e complementar.
// Régua do autor: texto do livro em 20 px, alvos de 56 px, uma ação principal por tela
// (*Complementar esta história*). Tocar num parágrafo abre a folha de correção.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Gravar } from "@/components/gravacao/gravar";
import { Aviso } from "@/components/ui/aviso";
import { Botao, classesDoBotao } from "@/components/ui/botao";
import { DicaPrimeiraVez } from "@/components/ui/dica";
import { FolhaInferior } from "@/components/ui/folha-inferior";
import { IconeMicrofone } from "@/components/ui/icones";
import { enviarPorTus } from "@/lib/audios/tus";
import type {
  AcoesAutor,
  CorrigirParagrafo,
  HistoriaDoAutor,
} from "@/lib/autor/tipos";
import type { SubirBlob } from "@/lib/gravacao/envio";
import { armazemIndexedDb, type Armazem } from "@/lib/gravacao/local";
import { Moldura, adaptadorDoAutor, voltar } from "./tela-autor";
import { Escrevendo, useReler } from "./tela-autor-historias";

function Faixa({ children }: { children: React.ReactNode }) {
  return (
    <p
      role="status"
      className="rounded-cartao bg-polen-2 text-ui-20 text-tinta px-5 py-4"
    >
      {children}
    </p>
  );
}

function Cabecalho({ historia }: { historia: HistoriaDoAutor }) {
  return (
    <header className="flex flex-col gap-2">
      <h1 className="font-livro text-livro-36 text-tinta leading-tight">
        {historia.titulo || "Sem título"}
      </h1>
      {historia.ano ? (
        <p className="num text-ui-20 text-tinta-2">{historia.ano}</p>
      ) : null}
    </header>
  );
}

/** Folha de correção: o parágrafo num campo grande, Salvar e Cancelar. */
function FolhaCorrigir({
  aberta,
  texto,
  salvando,
  erro,
  aoMudar,
  aoSalvar,
  aoFechar,
}: {
  aberta: boolean;
  texto: string;
  salvando: boolean;
  erro: string | null;
  aoMudar: (t: string) => void;
  aoSalvar: () => void;
  aoFechar: () => void;
}) {
  return (
    <FolhaInferior aberta={aberta} aoFechar={aoFechar} titulo="Corrigir">
      <form
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          aoSalvar();
        }}
      >
        <label htmlFor="paragrafo" className="sr-only">
          Texto do parágrafo
        </label>
        <textarea
          id="paragrafo"
          value={texto}
          onChange={(e) => aoMudar(e.target.value)}
          rows={7}
          className="rounded-interno border-linha-forte bg-papel font-livro text-livro-20 text-tinta focus:border-floresta w-full border px-4 py-3 leading-relaxed outline-none"
        />
        {erro ? <Aviso ok={false}>{erro}</Aviso> : null}
        <div className="flex flex-col gap-3">
          <Botao
            type="submit"
            tamanho="autor"
            larguraTotal
            carregando={salvando}
            disabled={salvando || !texto.trim()}
          >
            Salvar
          </Botao>
          <Botao
            type="button"
            variante="texto"
            tamanho="autor"
            larguraTotal
            onClick={aoFechar}
          >
            Cancelar
          </Botao>
        </div>
      </form>
    </FolhaInferior>
  );
}

function Ler({
  base,
  historia,
  corrigir,
  corrigindoInicial,
}: {
  base: string;
  historia: HistoriaDoAutor;
  corrigir: CorrigirParagrafo;
  corrigindoInicial?: string;
}) {
  const router = useRouter();
  const [paragrafos, setParagrafos] = useState(historia.paragrafos);
  const [rev, setRev] = useState(historia.rev);
  const [aberto, setAberto] = useState<string | null>(
    corrigindoInicial ?? null,
  );
  const [texto, setTexto] = useState(
    historia.paragrafos.find((p) => p.id === corrigindoInicial)?.texto ?? "",
  );
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [salvo, setSalvo] = useState(false);
  const podeCorrigir = historia.aberto && !historia.ocupada;

  async function salvar() {
    if (!aberto) return;
    setSalvando(true);
    setErro(null);
    const r = await corrigir({
      historiaId: historia.id,
      rev,
      paragrafoId: aberto,
      texto,
    });
    setSalvando(false);
    if (!r.ok) {
      setErro(r.mensagem);
      return;
    }
    const limpo = texto.trim();
    setParagrafos((ps) =>
      ps.map((p) => (p.id === aberto ? { ...p, texto: limpo } : p)),
    );
    setRev(r.rev);
    setAberto(null);
    setSalvo(true);
    router.refresh();
  }

  return (
    <>
      {podeCorrigir && paragrafos.length ? (
        <DicaPrimeiraVez chave="autor-corrigir">
          Toque num parágrafo para corrigir.
        </DicaPrimeiraVez>
      ) : null}
      <article className="flex flex-col gap-1">
        {paragrafos.map((p) =>
          podeCorrigir ? (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setTexto(p.texto);
                setErro(null);
                setSalvo(false);
                setAberto(p.id);
              }}
              className="rounded-interno font-livro text-livro-20 text-tinta hover:bg-polen-2 focus-visible:bg-polen-2 -mx-3 px-3 py-2 text-left leading-relaxed"
            >
              {p.texto}
            </button>
          ) : (
            <p
              key={p.id}
              className="font-livro text-livro-20 text-tinta py-2 leading-relaxed"
            >
              {p.texto}
            </p>
          ),
        )}
      </article>
      {salvo ? (
        <Aviso ok>Correção salva. A família vê na próxima vez que abrir.</Aviso>
      ) : null}
      {!historia.aberto ? null : historia.ocupada ? (
        <Faixa>
          {historia.ocupada} está mexendo nesta história agora. Tente daqui a
          pouco.
        </Faixa>
      ) : historia.complemento ? (
        <Faixa>Seu complemento está com a família para conferir.</Faixa>
      ) : (
        <Link
          href={`${base}/historias/${historia.id}/complementar`}
          className={`${classesDoBotao({ tamanho: "autor", larguraTotal: true })} px-4!`}
        >
          <IconeMicrofone tamanho={24} />
          <span>Complementar esta história</span>
        </Link>
      )}
      <FolhaCorrigir
        aberta={aberto !== null}
        texto={texto}
        salvando={salvando}
        erro={erro}
        aoMudar={setTexto}
        aoSalvar={() => void salvar()}
        aoFechar={() => setAberto(null)}
      />
    </>
  );
}

function Complementar({
  token,
  historia,
  acoes,
  armazem,
  subir,
}: {
  token: string;
  historia: HistoriaDoAutor;
  acoes: AcoesAutor;
  armazem?: Armazem;
  subir?: SubirBlob;
}) {
  const base = `/a/${token}`;
  const deposito = useMemo(() => armazem ?? armazemIndexedDb(), [armazem]);
  const adaptador = useMemo(() => adaptadorDoAutor(acoes), [acoes]);
  const destino = useMemo(
    () => ({ tipo: "autor" as const, token, historiaId: historia.id }),
    [token, historia.id],
  );
  const voltarHistoria = (
    <Link
      href={`${base}/historias/${historia.id}`}
      className={classesDoBotao({ tamanho: "autor", larguraTotal: true })}
    >
      Voltar à história
    </Link>
  );
  if (!historia.aberto)
    return (
      <p className="text-ui-20 text-tinta-2">
        Este livro está fechado para novas gravações.
      </p>
    );
  if (historia.complemento)
    return (
      <>
        <Faixa>Seu complemento está com a família para conferir.</Faixa>
        {voltarHistoria}
      </>
    );
  return (
    <>
      <p className="text-ui-20 text-tinta-2">
        Conte mais detalhes ou corrija o que ficou errado. A família confere
        antes de entrar no livro.
      </p>
      <Gravar
        destino={destino}
        promptId={null}
        emPartes={false}
        tamanho="autor"
        armazem={deposito}
        adaptador={adaptador}
        subir={subir ?? ((b, p, pr, i) => enviarPorTus(b, p, pr, i))}
        depois={
          <>
            <p className="text-ui-20 text-tinta-2">
              Seu complemento está com a família para conferir.
            </p>
            {voltarHistoria}
          </>
        }
      />
    </>
  );
}

export function TelaAutorHistoria({
  token,
  historia,
  modo,
  corrigir,
  corrigindoInicial,
  acoes,
  armazem,
  subir,
}: {
  token: string;
  historia: HistoriaDoAutor;
  modo: "ler" | "complementar";
  corrigir: CorrigirParagrafo;
  /** Só o styleguide: abre com a folha de correção deste parágrafo. */
  corrigindoInicial?: string;
  acoes: AcoesAutor;
  armazem?: Armazem;
  subir?: SubirBlob;
}) {
  const base = `/a/${token}`;
  const escrevendo = historia.estado === "escrevendo";
  useReler(escrevendo);
  return (
    <Moldura>
      <Link
        href={
          modo === "complementar"
            ? `${base}/historias/${historia.id}`
            : `${base}/historias`
        }
        className={voltar}
      >
        ← {modo === "complementar" ? "A história" : "Minhas histórias"}
      </Link>
      {modo === "complementar" ? (
        <h1 className="font-livro text-livro-28 text-tinta leading-snug">
          Complementar: {historia.titulo || "sua história"}
        </h1>
      ) : (
        <Cabecalho historia={historia} />
      )}
      {escrevendo ? (
        <>
          <Escrevendo className="text-ui-20" />
          <p className="text-ui-20 text-tinta-2">
            A história aparece aqui quando estiver pronta.
          </p>
        </>
      ) : modo === "complementar" ? (
        <Complementar
          token={token}
          historia={historia}
          acoes={acoes}
          armazem={armazem}
          subir={subir}
        />
      ) : (
        <Ler
          base={base}
          historia={historia}
          corrigir={corrigir}
          corrigindoInicial={corrigindoInicial}
        />
      )}
    </Moldura>
  );
}

export function TelaAutorHistoriaInexistente({ token }: { token: string }) {
  return (
    <Moldura>
      <h1 className="font-livro text-livro-36 text-tinta leading-tight">
        Esta história não está mais aqui.
      </h1>
      <Link
        href={`/a/${token}/historias`}
        className={classesDoBotao({ tamanho: "autor", larguraTotal: true })}
      >
        Ver minhas histórias
      </Link>
    </Moldura>
  );
}
