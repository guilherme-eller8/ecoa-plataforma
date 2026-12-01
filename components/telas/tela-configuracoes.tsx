"use client";

// Configurações do livro (prompt 6): a confirmação do processamento com IA (P41), enquanto
// faltar, e os nomes de pessoas e lugares que a IA sugere a partir das histórias.
import Link from "next/link";
import { useState, useTransition } from "react";
import {
  SeusDados,
  type AcoesSeusDados,
  type ExclusaoDaTela,
} from "@/components/livro/seus-dados";
import { Aviso } from "@/components/ui/aviso";
import { Botao } from "@/components/ui/botao";
import { Campo } from "@/components/ui/campo";
import { EstadoVazio } from "@/components/ui/estado-vazio";
import { Seletor } from "@/components/ui/seletor";
import type { NomeDaTela } from "@/lib/historias/tipos";
import type { LivroDaTela, Resposta } from "@/lib/livro/tipos";

export type AcoesConfiguracoes = {
  confirmarIA: () => Promise<Resposta>;
  ajustar: (
    id: string,
    m: { estado?: "aceito" | "recusado"; nome?: string },
  ) => Promise<Resposta>;
  acrescentar: (n: {
    tipo: "pessoa" | "lugar";
    nome: string;
  }) => Promise<Resposta>;
  definirResumo: (ligado: boolean) => Promise<Resposta>;
};

/** Resumo semanal (P63): interruptor da própria pessoa. */
function ResumoSemanal({
  ligado: inicial,
  definir,
}: {
  ligado: boolean;
  definir: AcoesConfiguracoes["definirResumo"];
}) {
  const [ligado, setLigado] = useState(inicial);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  return (
    <section className="flex flex-col gap-3">
      <label className="min-h-alvo flex cursor-pointer items-center justify-between gap-4">
        <span className="flex flex-col gap-1">
          <span className="text-ui-20 text-tinta font-medium">
            Resumo semanal
          </span>
          <span className="text-ui-15 text-tinta-2">
            Um e-mail no domingo com os números do livro.
          </span>
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={ligado}
          disabled={pendente}
          onChange={(e) => {
            const novo = e.target.checked;
            setLigado(novo);
            iniciar(async () => {
              const r = await definir(novo);
              if (!r.ok) {
                setLigado(!novo);
                setErro(r.mensagem);
              } else setErro(null);
            });
          }}
          className="accent-floresta size-6 shrink-0"
        />
      </label>
      {erro ? <Aviso ok={false}>{erro}</Aviso> : null}
    </section>
  );
}

const TIPO = { pessoa: "Pessoa", lugar: "Lugar" } as const;

function ConfirmarIA({
  livro,
  confirmar,
}: {
  livro: LivroDaTela;
  confirmar: AcoesConfiguracoes["confirmarIA"];
}) {
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  if (!livro.ehResponsavel)
    return (
      <section className="rounded-cartao bg-papel border-linha flex flex-col gap-3 border p-5">
        <p className="text-ui-17 text-tinta">
          Quem comprou o livro precisa confirmar antes da primeira história.
        </p>
      </section>
    );
  return (
    <section
      id="ia"
      className="rounded-cartao bg-papel border-floresta/30 flex flex-col gap-4 border p-5"
    >
      <h2 className="font-livro text-livro-24 text-tinta leading-snug">
        Antes da primeira história
      </h2>
      <p className="text-ui-17 text-tinta">
        {livro.autor} sabe que as gravações vão ser transcritas e escritas com
        ajuda de inteligência artificial, por serviços fora do Brasil
        (ElevenLabs e Anthropic)?
      </p>
      <Botao
        larguraTotal
        carregando={pendente}
        onClick={() =>
          iniciar(async () => {
            const r = await confirmar();
            setErro(r.ok ? null : r.mensagem);
          })
        }
      >
        Sim, pode processar
      </Botao>
      {erro ? <Aviso ok={false}>{erro}</Aviso> : null}
    </section>
  );
}

function LinhaNome({
  n,
  acoes,
  podeEscrever,
}: {
  n: NomeDaTela;
  acoes: AcoesConfiguracoes;
  podeEscrever: boolean;
}) {
  const [corrigindo, setCorrigindo] = useState(false);
  const [valor, setValor] = useState(n.nome);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const rodar = (f: () => Promise<Resposta>, depois?: () => void) =>
    iniciar(async () => {
      const r = await f();
      setErro(r.ok ? null : r.mensagem);
      if (r.ok) depois?.();
    });

  if (corrigindo)
    return (
      <li className="bg-papel flex flex-col gap-3 rounded-2xl p-4">
        <Campo
          rotulo={`${TIPO[n.tipo]}: grafia certa`}
          value={valor}
          maxLength={80}
          autoFocus
          onChange={(e) => setValor(e.target.value)}
        />
        <div className="flex gap-3">
          <Botao
            carregando={pendente}
            onClick={() =>
              rodar(
                () => acoes.ajustar(n.id, { nome: valor }),
                () => setCorrigindo(false),
              )
            }
          >
            Salvar
          </Botao>
          <Botao variante="secundario" onClick={() => setCorrigindo(false)}>
            Cancelar
          </Botao>
        </div>
        {erro ? <Aviso ok={false}>{erro}</Aviso> : null}
      </li>
    );

  return (
    <li className="bg-papel flex flex-col gap-3 rounded-2xl p-4">
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-livro text-livro-20 text-tinta [overflow-wrap:anywhere]">
          {n.nome}
        </p>
        <span className="text-ui-13 text-tinta-2 shrink-0">{TIPO[n.tipo]}</span>
      </div>
      {podeEscrever ? (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {n.estado === "sugerido" ? (
            <Botao
              carregando={pendente}
              onClick={() =>
                rodar(() => acoes.ajustar(n.id, { estado: "aceito" }))
              }
            >
              Aceitar
            </Botao>
          ) : null}
          <button
            type="button"
            onClick={() => setCorrigindo(true)}
            className="text-ui-17 text-floresta min-h-alvo rounded-full px-3 font-medium"
          >
            Corrigir
          </button>
          {n.estado === "sugerido" ? (
            <button
              type="button"
              disabled={pendente}
              onClick={() =>
                rodar(() => acoes.ajustar(n.id, { estado: "recusado" }))
              }
              className="text-ui-17 text-tinta-2 min-h-alvo rounded-full px-3"
            >
              Não é nome
            </button>
          ) : null}
        </div>
      ) : null}
      {erro ? <Aviso ok={false}>{erro}</Aviso> : null}
    </li>
  );
}

function Acrescentar({
  acrescentar,
  aberto: abertoInicial = false,
}: {
  acrescentar: AcoesConfiguracoes["acrescentar"];
  aberto?: boolean;
}) {
  const [aberto, setAberto] = useState(abertoInicial);
  const [tipo, setTipo] = useState<"pessoa" | "lugar">("pessoa");
  const [nome, setNome] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  if (!aberto)
    return (
      <Botao
        variante="secundario"
        onClick={() => setAberto(true)}
        className="self-start"
      >
        Acrescentar nome
      </Botao>
    );
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        iniciar(async () => {
          const r = await acrescentar({ tipo, nome });
          setErro(r.ok ? null : r.mensagem);
          if (r.ok) {
            setNome("");
            setAberto(false);
          }
        });
      }}
    >
      <Seletor
        rotulo="É"
        value={tipo}
        onChange={(e) => setTipo(e.target.value as "pessoa" | "lugar")}
        opcoes={[
          { valor: "pessoa", rotulo: "Pessoa" },
          { valor: "lugar", rotulo: "Lugar" },
        ]}
      />
      <Campo
        rotulo="Nome, como deve ser escrito"
        value={nome}
        maxLength={80}
        onChange={(e) => setNome(e.target.value)}
      />
      <Botao type="submit" carregando={pendente} className="self-start">
        Acrescentar
      </Botao>
      {erro ? <Aviso ok={false}>{erro}</Aviso> : null}
    </form>
  );
}

export function TelaConfiguracoes({
  livro,
  nomes,
  acoes,
  resumoLigado = true,
  exclusao = null,
  acoesDados,
}: {
  livro: LivroDaTela;
  nomes: NomeDaTela[];
  acoes: AcoesConfiguracoes;
  resumoLigado?: boolean;
  exclusao?: ExclusaoDaTela;
  acoesDados?: AcoesSeusDados;
}) {
  const sugeridos = nomes.filter((n) => n.estado === "sugerido");
  const aceitos = nomes.filter((n) => n.estado === "aceito");
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-8 px-5 pt-8 pb-12 md:max-w-2xl lg:max-w-3xl">
      <Link
        href={`/livro/${livro.id}`}
        className="text-ui-15 text-tinta-2 hover:text-tinta inline-flex min-h-11 items-center self-start"
      >
        ← Livro do {livro.autor}
      </Link>
      <h1 className="font-livro text-livro-28 text-tinta leading-tight">
        Configurações
      </h1>

      {!livro.iaConfirmada && livro.podeEscrever ? (
        <ConfirmarIA livro={livro} confirmar={acoes.confirmarIA} />
      ) : null}

      <Link
        href={`/livro/${livro.id}/pessoas`}
        className="rounded-cartao bg-papel border-linha hover:border-linha-forte min-h-alvo flex items-center justify-between gap-4 border p-5"
      >
        <span className="flex flex-col gap-1">
          <span className="text-ui-20 text-tinta font-medium">Quem ajuda</span>
          <span className="text-ui-15 text-tinta-2">
            {livro.ehResponsavel
              ? "Chame um irmão para editar com você."
              : "Quem faz o livro com você."}
          </span>
        </span>
        <span aria-hidden="true" className="text-tinta-2 text-ui-20">
          →
        </span>
      </Link>

      <ResumoSemanal ligado={resumoLigado} definir={acoes.definirResumo} />

      <section className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-ui-20 text-tinta font-medium">Nomes do livro</h2>
          <p className="text-ui-15 text-tinta-2">
            A IA escreve estes nomes do jeito que estão aqui.
          </p>
        </div>
        {nomes.length === 0 ? (
          <EstadoVazio
            frase="Os nomes aparecem aqui depois da primeira história."
            acao={
              livro.podeEscrever ? (
                <Acrescentar acrescentar={acoes.acrescentar} />
              ) : null
            }
          />
        ) : (
          <>
            {sugeridos.length ? (
              <div className="flex flex-col">
                <h3 className="text-ui-15 text-tinta-2 font-medium">
                  Sugeridos pela IA
                </h3>
                <ul className="flex flex-col gap-2">
                  {sugeridos.map((n) => (
                    <LinhaNome
                      key={n.id}
                      n={n}
                      acoes={acoes}
                      podeEscrever={livro.podeEscrever}
                    />
                  ))}
                </ul>
              </div>
            ) : null}
            {aceitos.length ? (
              <div className="flex flex-col">
                <h3 className="text-ui-15 text-tinta-2 font-medium">
                  Confirmados
                </h3>
                <ul className="flex flex-col gap-2">
                  {aceitos.map((n) => (
                    <LinhaNome
                      key={n.id}
                      n={n}
                      acoes={acoes}
                      podeEscrever={livro.podeEscrever}
                    />
                  ))}
                </ul>
              </div>
            ) : null}
            {livro.podeEscrever ? (
              <Acrescentar acrescentar={acoes.acrescentar} />
            ) : null}
          </>
        )}
      </section>
      <SeusDados
        livroId={livro.id}
        autor={livro.autor}
        ehResponsavel={livro.ehResponsavel}
        exclusao={exclusao}
        acoes={acoesDados}
      />
    </main>
  );
}
