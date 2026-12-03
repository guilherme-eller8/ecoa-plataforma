"use client";

// Admin → Pedidos do titular (S6, T71): o que chegou ao encarregado e o prazo de cada um.
// Uma ação principal: Registrar pedido. Os que vencem em até 3 dias (ou já venceram) em destaque.
import Link from "next/link";
import { useState, useTransition } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Botao } from "@/components/ui/botao";
import { Campo } from "@/components/ui/campo";
import { EstadoVazio } from "@/components/ui/estado-vazio";
import { Seletor } from "@/components/ui/seletor";
import { useHoje } from "@/components/ui/usar-hoje";
import {
  DESFECHOS,
  TIPOS_DE_PEDIDO,
  TIPOS_DO_FORMULARIO,
  VERIFICACOES,
  frasePrazo,
  pedeVerificacao,
  type PedidoDaTela,
} from "@/lib/admin/pedidos";
import type { Resposta } from "@/lib/livro/tipos";
import type { TipoPedidoTitular } from "@/lib/supabase/tipos";
import { CabecalhoAdmin } from "./admin-cabecalho";

export type AcoesPedidos = {
  registrar: (dados: {
    tipo: string;
    chegou: string;
    livro: string;
    verificacao: string;
  }) => Promise<Resposta>;
  responder: (pedido: string, desfecho: string) => Promise<Resposta>;
};

const data = (iso: string) =>
  new Intl.DateTimeFormat("pt-BR", {
    day: "numeric",
    month: "short",
    timeZone: "America/Sao_Paulo",
  }).format(new Date(iso));

export function TelaAdminPedidos({
  abertos,
  respondidos,
  todos,
  acoes,
}: {
  abertos: PedidoDaTela[];
  respondidos: PedidoDaTela[];
  /** true = histórico completo; false = respondidos dos últimos 90 dias. */
  todos: boolean;
  acoes: AcoesPedidos;
}) {
  const [aberto, setAberto] = useState(false);
  const registrar = aberto ? (
    <RegistrarPedido acoes={acoes} fechar={() => setAberto(false)} />
  ) : (
    <Botao className="self-start" onClick={() => setAberto(true)}>
      Registrar pedido
    </Botao>
  );
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col gap-8 px-5 pt-8 pb-16 md:px-10">
      <CabecalhoAdmin aba="pedidos" titulo="Pedidos do titular" />
      {abertos.length === 0 ? (
        <EstadoVazio frase="Nenhum pedido aberto." acao={registrar} />
      ) : (
        <>
          {registrar}
          <ul className="flex flex-col gap-3" aria-label="Pedidos abertos">
            {abertos.map((p) => (
              <PedidoAberto key={p.id} pedido={p} acoes={acoes} />
            ))}
          </ul>
        </>
      )}
      {respondidos.length ? (
        <section className="flex flex-col gap-3">
          <h2 className="font-ui text-tinta text-ui-17 font-semibold">
            Respondidos{todos ? "" : " nos últimos 90 dias"}
          </h2>
          <ul className="flex flex-col gap-2">
            {respondidos.map((p) => (
              <li
                key={p.id}
                className="font-ui text-ui-15 text-tinta-2 bg-polen-2 rounded-cartao flex flex-wrap gap-x-3 px-4 py-3"
              >
                <span className="text-tinta font-medium">
                  {TIPOS_DE_PEDIDO[p.tipo]}
                </span>
                <span>chegou em {data(p.chegouEm)}</span>
                <span>
                  {p.desfecho ? DESFECHOS[p.desfecho] : ""}
                  {p.respondidoEm ? ` em ${data(p.respondidoEm)}` : ""}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {todos ? null : (
        <Link
          href="/admin/pedidos?todos=1"
          className="font-ui text-floresta min-h-alvo text-ui-15 inline-flex items-center self-start font-medium underline-offset-4 hover:underline"
        >
          Ver todos
        </Link>
      )}
    </main>
  );
}

function PedidoAberto({
  pedido,
  acoes,
}: {
  pedido: PedidoDaTela;
  acoes: AcoesPedidos;
}) {
  const [aviso, setAviso] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const responder = (desfecho: "atendido" | "recusado") =>
    iniciar(async () => {
      const r = await acoes.responder(pedido.id, desfecho);
      if (!r.ok) setAviso(r.mensagem);
    });
  return (
    <li
      className={`rounded-cartao flex flex-col gap-3 p-5 ${
        pedido.destaque ? "bg-erro-fundo" : "bg-papel"
      }`}
    >
      <div className="flex flex-col gap-1">
        <p
          className={`font-ui text-ui-15 font-semibold ${pedido.destaque ? "text-erro" : "text-tinta-2"}`}
        >
          {frasePrazo(pedido.dias)}
        </p>
        <p className="font-ui text-tinta text-ui-17 font-medium">
          {TIPOS_DE_PEDIDO[pedido.tipo]}
        </p>
        <p className="font-ui text-tinta-2 text-ui-15 [overflow-wrap:anywhere]">
          {pedido.origem === "app" ? "No app" : "Por e-mail"} · chegou em{" "}
          {data(pedido.chegouEm)}
          {pedido.livro ? ` · livro ${pedido.livro}` : ""}
        </p>
      </div>
      {pedido.fechaSozinho ? (
        <p className="font-ui text-tinta-2 text-ui-15">
          Fecha sozinho quando a exclusão terminar, em Exclusões.
        </p>
      ) : (
        <div className="flex flex-wrap gap-3">
          <Botao
            variante="secundario"
            carregando={pendente}
            onClick={() => responder("atendido")}
          >
            Respondido
          </Botao>
          <Botao
            variante="texto"
            disabled={pendente}
            onClick={() => responder("recusado")}
          >
            Recusado
          </Botao>
        </div>
      )}
      {aviso ? <Aviso ok={false}>{aviso}</Aviso> : null}
    </li>
  );
}

function RegistrarPedido({
  acoes,
  fechar,
}: {
  acoes: AcoesPedidos;
  fechar: () => void;
}) {
  const [tipo, setTipo] = useState<TipoPedidoTitular | "">("");
  const hoje = useHoje();
  const [escolhido, setChegou] = useState<string | null>(null);
  const chegou = escolhido ?? hoje;
  const [livro, setLivro] = useState("");
  const [verificacao, setVerificacao] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const precisaVerificar = tipo !== "" && pedeVerificacao(tipo);
  const pronto = tipo !== "" && chegou && (!precisaVerificar || verificacao);
  return (
    <section className="rounded-cartao bg-papel border-linha flex flex-col gap-4 border p-5">
      <h2 className="font-ui text-tinta text-ui-17 font-semibold">
        Registrar pedido recebido por e-mail
      </h2>
      <p className="font-ui text-tinta-2 text-ui-15">
        Exclusão de um livro inteiro e o autor que pediu para parar ficam em{" "}
        <Link
          href="/admin/exclusoes"
          className="text-floresta underline underline-offset-4"
        >
          Exclusões
        </Link>
        .
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Seletor
          rotulo="Tipo"
          vazio="Escolha"
          value={tipo}
          onChange={(e) => setTipo(e.target.value as TipoPedidoTitular)}
          opcoes={TIPOS_DO_FORMULARIO.map((t) => ({
            valor: t,
            rotulo: TIPOS_DE_PEDIDO[t],
          }))}
        />
        <Campo
          rotulo="Dia em que chegou"
          type="date"
          value={chegou}
          max={hoje || undefined}
          onChange={(e) => setChegou(e.target.value)}
        />
        <Campo
          rotulo="Id do livro (opcional)"
          value={livro}
          onChange={(e) => setLivro(e.target.value)}
          autoComplete="off"
          dica={
            tipo === "exclusao"
              ? "Sem livro: a conta de quem ajudou, por exemplo."
              : undefined
          }
        />
        {precisaVerificar ? (
          <Seletor
            rotulo="Como confirmou quem pediu"
            vazio="Escolha"
            value={verificacao}
            onChange={(e) => setVerificacao(e.target.value)}
            opcoes={Object.entries(VERIFICACOES).map(([valor, rotulo]) => ({
              valor,
              rotulo,
            }))}
          />
        ) : null}
      </div>
      {erro ? <Aviso ok={false}>{erro}</Aviso> : null}
      <div className="flex flex-wrap gap-3">
        <Botao
          carregando={pendente}
          disabled={!pronto}
          onClick={() =>
            iniciar(async () => {
              const r = await acoes.registrar({
                tipo,
                chegou,
                livro,
                verificacao: precisaVerificar ? verificacao : "",
              });
              if (r.ok) fechar();
              else setErro(r.mensagem);
            })
          }
        >
          Registrar
        </Botao>
        <Botao variante="texto" onClick={fechar}>
          Cancelar
        </Botao>
      </div>
    </section>
  );
}
