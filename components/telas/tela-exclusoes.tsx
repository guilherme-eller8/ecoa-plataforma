"use client";

// Admin → Exclusões (P87): pedidos em aberto. Excluir só depois da carência e com o id curto
// digitado; registrar o pedido de um titular que escreveu ao encarregado.
import { useState, useTransition } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Botao } from "@/components/ui/botao";
import { Campo } from "@/components/ui/campo";
import { EstadoVazio } from "@/components/ui/estado-vazio";
import type { Resposta } from "@/lib/livro/tipos";
import { CabecalhoAdmin } from "./admin-cabecalho";

export type PedidoDaLista = {
  livro: string;
  origem: "app" | "admin";
  pedidaEm: string;
  podeEm: string;
  pode: boolean;
};

export type AcoesExclusoes = {
  registrarPedido: (livro: string) => Promise<Resposta>;
  cancelarPedido: (livro: string) => Promise<Resposta>;
  excluirAgora: (livro: string, confirmacao: string) => Promise<Resposta>;
};

const data = (iso: string) =>
  new Intl.DateTimeFormat("pt-BR", {
    day: "numeric",
    month: "short",
    timeZone: "America/Sao_Paulo",
  }).format(new Date(iso));

export function TelaExclusoes({
  pedidos,
  acoes,
}: {
  pedidos: PedidoDaLista[];
  acoes: AcoesExclusoes;
}) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col gap-8 px-5 pt-8 pb-16 md:px-10">
      <CabecalhoAdmin aba="exclusoes" titulo="Exclusões" />
      {pedidos.length === 0 ? (
        <EstadoVazio
          frase="Nenhum pedido de exclusão em aberto."
          acao={<RegistrarPedido registrar={acoes.registrarPedido} />}
        />
      ) : (
        <>
          <ul className="flex flex-col gap-3">
            {pedidos.map((p) => (
              <Pedido key={p.livro} pedido={p} acoes={acoes} />
            ))}
          </ul>
          <RegistrarPedido registrar={acoes.registrarPedido} />
        </>
      )}
    </main>
  );
}

function Pedido({
  pedido,
  acoes,
}: {
  pedido: PedidoDaLista;
  acoes: AcoesExclusoes;
}) {
  const [confirmacao, setConfirmacao] = useState("");
  const [aviso, setAviso] = useState<{ ok: boolean; frase: string } | null>(
    null,
  );
  const [pendente, iniciar] = useTransition();
  return (
    <li className="rounded-cartao bg-papel border-linha flex flex-col gap-4 border p-5">
      <div className="flex flex-col gap-1">
        <p className="font-ui text-tinta text-ui-17 font-medium [overflow-wrap:anywhere]">
          {pedido.livro}
        </p>
        <p className="font-ui text-tinta-2 text-ui-15">
          {pedido.origem === "admin" ? "Pedido de titular" : "Pedido no app"} ·
          pedido em {data(pedido.pedidaEm)} ·{" "}
          {pedido.pode
            ? "pode excluir"
            : `pode a partir de ${data(pedido.podeEm)}`}
        </p>
      </div>
      {pedido.pode ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <Campo
            rotulo="8 primeiros caracteres do id"
            value={confirmacao}
            onChange={(e) => setConfirmacao(e.target.value)}
            autoComplete="off"
          />
          <Botao
            carregando={pendente}
            disabled={confirmacao.trim().length !== 8}
            onClick={() =>
              iniciar(async () => {
                const r = await acoes.excluirAgora(pedido.livro, confirmacao);
                setAviso(
                  r.ok
                    ? {
                        ok: true,
                        frase: "Exclusão começou. Acompanhe no Inngest.",
                      }
                    : { ok: false, frase: r.mensagem },
                );
              })
            }
          >
            Excluir agora
          </Botao>
        </div>
      ) : null}
      {pedido.origem === "admin" ? (
        <Botao
          variante="texto"
          className="self-start"
          onClick={() =>
            iniciar(async () => {
              const r = await acoes.cancelarPedido(pedido.livro);
              if (!r.ok) setAviso({ ok: false, frase: r.mensagem });
            })
          }
        >
          Cancelar pedido
        </Botao>
      ) : null}
      {aviso ? <Aviso ok={aviso.ok}>{aviso.frase}</Aviso> : null}
    </li>
  );
}

function RegistrarPedido({
  registrar,
}: {
  registrar: AcoesExclusoes["registrarPedido"];
}) {
  const [livro, setLivro] = useState("");
  const [aviso, setAviso] = useState<{ ok: boolean; frase: string } | null>(
    null,
  );
  const [pendente, iniciar] = useTransition();
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-ui text-tinta text-ui-17 font-semibold">
        Registrar pedido recebido por e-mail
      </h2>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <Campo
          rotulo="Id do livro"
          value={livro}
          onChange={(e) => setLivro(e.target.value)}
          autoComplete="off"
        />
        <Botao
          variante="secundario"
          carregando={pendente}
          disabled={!livro.trim()}
          onClick={() =>
            iniciar(async () => {
              const r = await registrar(livro);
              setAviso(
                r.ok
                  ? {
                      ok: true,
                      frase: "Pedido registrado. Carência de 7 dias.",
                    }
                  : { ok: false, frase: r.mensagem },
              );
              if (r.ok) setLivro("");
            })
          }
        >
          Registrar
        </Botao>
      </div>
      {aviso ? <Aviso ok={aviso.ok}>{aviso.frase}</Aviso> : null}
    </section>
  );
}
