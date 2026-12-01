"use client";

// Gravar conversa (modo conversa, M4): o filho grava no próprio celular, com a pergunta no
// topo como roteiro ou em conversa livre. Passo 1 escolhe; passo 2 grava.
import Link from "next/link";
import { useMemo, useState } from "react";
import { PasseOCelular } from "@/components/autor/passe-o-celular";
import { Gravar } from "@/components/gravacao/gravar";
import { PorNaTelaInicial } from "@/components/pwa/por-na-tela-inicial";
import { classesDoBotao } from "@/components/ui/botao";
import { DicaPrimeiraVez } from "@/components/ui/dica";
import { IconeChevron, IconeMicrofone } from "@/components/ui/icones";
import { enviarPorTus } from "@/lib/audios/tus";
import type { AdaptadorEnvio, SubirBlob } from "@/lib/gravacao/envio";
import { armazemIndexedDb, type Armazem } from "@/lib/gravacao/local";
import { topicosDaConversa, type Topico } from "@/lib/perguntas/topicos";
import type {
  AcoesAudios,
  AcoesConsentimentoAutor,
  LivroDaTela,
  PerguntaDaTela,
} from "@/lib/livro/tipos";

const LIVRE = "livre";

/** As ações do 5A, vistas pela fila de envio do gravador. */
export function adaptadorDoLivro(acoes: AcoesAudios): AdaptadorEnvio {
  return {
    async preparar(g, tamanho) {
      const r = await acoes.prepararAudios(
        [
          {
            nome: `conversa-parte-${g.parte}.${g.ext}`,
            tamanho,
            duracaoS: g.segundos,
            promptId: g.promptId,
            titulo: null,
          },
        ],
        {
          conversa: {
            loteId: g.loteId ?? g.id,
            parte: g.parte,
            totalPartes: g.totalPartes ?? g.parte,
          },
        },
      );
      if (!r.ok) return r;
      const p = r.dados[0];
      return { ok: true, dados: { ...p, recebida: false } };
    },
    assinar: (g) => acoes.reassinarAudio(g.preparado!.id),
    confirmar: (g) => acoes.confirmarAudio(g.preparado!.id),
  };
}

function ListaDePerguntas({
  perguntas,
  aoEscolher,
}: {
  perguntas: readonly PerguntaDaTela[];
  aoEscolher: (id: string) => void;
}) {
  return perguntas.map((p) => (
    <li key={p.id}>
      <button
        type="button"
        onClick={() => aoEscolher(p.id)}
        className="rounded-cartao border-linha bg-papel font-livro text-livro-20 text-tinta hover:bg-polen-2 min-h-alvo w-full border px-5 py-4 text-left leading-snug"
      >
        {p.texto}
      </button>
    </li>
  ));
}

// Um tópico (fase da vida): o nome abre e fecha; com a lista curta, todos vêm abertos.
function TopicoDePerguntas({
  topico,
  aoEscolher,
}: {
  topico: Topico;
  aoEscolher: (id: string) => void;
}) {
  const [aberto, setAberto] = useState(topico.abertoDeInicio);
  const id = `topico-${topico.categoria.id}`;
  return (
    <section aria-labelledby={id}>
      <h2 id={id}>
        <button
          type="button"
          aria-expanded={aberto}
          aria-controls={`${id}-lista`}
          onClick={() => setAberto((a) => !a)}
          className="rounded-cartao bg-polen-2 text-ui-17 text-tinta hover:bg-linha min-h-alvo flex w-full items-center gap-3 px-5 py-3 text-left font-medium"
        >
          <span className="flex-1">{topico.categoria.nome}</span>
          <span className="num text-ui-15 text-tinta-2 font-normal">
            {topico.itens.length}
            <span className="sr-only"> perguntas</span>
          </span>
          <IconeChevron
            className={`text-tinta-2 shrink-0 transition-transform ${aberto ? "rotate-180" : ""}`}
          />
        </button>
      </h2>
      {aberto ? (
        <ul id={`${id}-lista`} className="flex flex-col gap-3 pt-3 pb-2">
          <ListaDePerguntas perguntas={topico.itens} aoEscolher={aoEscolher} />
        </ul>
      ) : null}
    </section>
  );
}

export function TelaGravarConversa({
  livro,
  perguntas,
  acoes,
  consentimento,
  perguntaInicial = null,
  bemvindo = false,
  armazem,
  subir,
  limiteParteS,
}: {
  livro: LivroDaTela;
  perguntas: PerguntaDaTela[]; // para perguntar e enviadas
  acoes: AcoesAudios;
  consentimento: AcoesConsentimentoAutor; // S4: o sim do autor antes da 1ª conversa (P88)
  perguntaInicial?: string | null;
  /** Acabou de aceitar o convite: oferece pôr o Ecoa na tela inicial. */
  bemvindo?: boolean;
  armazem?: Armazem;
  subir?: SubirBlob;
  limiteParteS?: number;
}) {
  const [escolha, setEscolha] = useState<string | null>(
    perguntaInicial && perguntas.some((p) => p.id === perguntaInicial)
      ? perguntaInicial
      : null,
  );
  const deposito = useMemo(() => armazem ?? armazemIndexedDb(), [armazem]);
  const adaptador = useMemo(() => adaptadorDoLivro(acoes), [acoes]);
  const pergunta = perguntas.find((p) => p.id === escolha) ?? null;
  const topicos = useMemo(() => topicosDaConversa(perguntas), [perguntas]);
  const voltar = `/livro/${livro.id}/historias/nova`;
  const [consentiu, setConsentiu] = useState(livro.autorConsentiu);

  // S4 (P88): antes de tudo, inclusive com a pergunta já escolhida pelo link.
  if (livro.podeEscrever && !consentiu)
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-8 px-5 pt-8 pb-12 md:max-w-2xl lg:max-w-3xl">
        <PasseOCelular
          autor={livro.autor}
          revogou={livro.autorRevogou}
          voltar={voltar}
          consentir={consentimento.consentirAutor}
          aoConsentir={() => setConsentiu(true)}
        />
      </main>
    );

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-8 px-5 pt-8 pb-12 md:max-w-2xl lg:max-w-3xl">
      {escolha === null ? (
        <Link
          href={voltar}
          className="text-ui-15 text-tinta-2 hover:text-tinta inline-flex min-h-11 items-center self-start"
        >
          ← Nova história
        </Link>
      ) : (
        <button
          type="button"
          onClick={() => setEscolha(null)}
          className="text-ui-15 text-tinta-2 hover:text-tinta inline-flex min-h-11 items-center self-start"
        >
          ← Trocar a pergunta
        </button>
      )}

      {!livro.podeEscrever ? (
        <p className="text-ui-17 text-tinta-2">
          Este livro está em somente leitura.
        </p>
      ) : escolha === null ? (
        <>
          <h1 className="font-livro text-livro-28 text-tinta leading-tight">
            Sobre o que vão conversar?
          </h1>
          {bemvindo ? <PorNaTelaInicial /> : null}
          <ul className="flex flex-col gap-3">
            <li>
              <button
                type="button"
                onClick={() => setEscolha(LIVRE)}
                className="rounded-cartao border-floresta bg-papel text-ui-17 text-floresta hover:bg-polen-2 min-h-alvo flex w-full items-center gap-3 border-2 px-5 py-4 text-left font-medium"
              >
                <IconeMicrofone tamanho={22} />
                Conversa livre, sem pergunta
              </button>
            </li>
            {topicos ? null : (
              <ListaDePerguntas perguntas={perguntas} aoEscolher={setEscolha} />
            )}
          </ul>
          {topicos ? (
            <div className="flex flex-col gap-2">
              {topicos.map((t) => (
                <TopicoDePerguntas
                  key={t.categoria.id}
                  topico={t}
                  aoEscolher={setEscolha}
                />
              ))}
            </div>
          ) : null}
        </>
      ) : (
        <>
          <h1 className="font-livro text-livro-28 text-tinta leading-tight">
            {pergunta ? "Gravar conversa" : "Conversa livre"}
          </h1>
          {pergunta ? (
            <blockquote className="rounded-cartao bg-papel border-linha font-livro text-livro-24 text-tinta border p-5 leading-snug">
              {pergunta.texto}
            </blockquote>
          ) : null}
          <Gravar
            destino={{ tipo: "livro", livroId: livro.id }}
            promptId={pergunta?.id ?? null}
            emPartes
            limiteParteS={limiteParteS}
            armazem={deposito}
            adaptador={adaptador}
            subir={subir ?? ((b, p, pr, i) => enviarPorTus(b, p, pr, i))}
            depois={
              <div className="flex flex-col gap-3">
                <Link
                  href={`/livro/${livro.id}/audios`}
                  className={classesDoBotao({ larguraTotal: true })}
                >
                  Ver áudios recebidos
                </Link>
                <Link
                  href={voltar}
                  className={classesDoBotao({
                    variante: "texto",
                  })}
                >
                  Gravar outra
                </Link>
              </div>
            }
          />
          <DicaPrimeiraVez chave="gravar-conversa">
            Deixe o celular na mesa, perto de quem fala.
          </DicaPrimeiraVez>
        </>
      )}
    </main>
  );
}
