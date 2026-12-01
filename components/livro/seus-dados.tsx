"use client";

// Seus dados (P86, P87): Baixar tudo e Excluir o livro, só para o responsável. A exclusão tem
// 7 dias de carência e quem executa é a Ecoa; aqui só se pede (ou se desiste).
import Link from "next/link";
import { useState, useTransition } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Botao } from "@/components/ui/botao";
import { Campo } from "@/components/ui/campo";
import { FolhaInferior } from "@/components/ui/folha-inferior";
import type { Resposta } from "@/lib/livro/tipos";

export type ExclusaoDaTela = {
  apagarEm: string; // "11 de dezembro"
  doTitular: boolean; // pedido registrado pela Ecoa: só a Ecoa cancela
} | null;

export type AcoesSeusDados = {
  pedirExclusao: (confirmacao: string) => Promise<Resposta>;
  cancelarExclusao: () => Promise<Resposta>;
};

const normalizar = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();

export function SeusDados({
  livroId,
  autor,
  ehResponsavel,
  exclusao,
  acoes,
}: {
  livroId: string;
  autor: string;
  ehResponsavel: boolean;
  exclusao: ExclusaoDaTela;
  acoes?: AcoesSeusDados;
}) {
  const [aberta, setAberta] = useState(false);
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 className="text-ui-20 text-tinta font-medium">Seus dados</h2>
        <p className="text-ui-15 text-tinta-2">
          {ehResponsavel
            ? "Leve tudo com você ou peça para apagar."
            : "Quem comprou o livro baixa tudo e pode pedir a exclusão."}
        </p>
      </div>
      {ehResponsavel ? (
        <>
          <Link
            href={`/livro/${livroId}/baixar`}
            className="rounded-cartao bg-papel border-linha hover:border-linha-forte min-h-alvo flex items-center justify-between gap-4 border p-5"
          >
            <span className="flex flex-col gap-1">
              <span className="text-ui-20 text-tinta font-medium">
                Baixar tudo
              </span>
              <span className="text-ui-15 text-tinta-2">
                Áudios, fotos, textos e mensagens.
              </span>
            </span>
            <span aria-hidden="true" className="text-tinta-2 text-ui-20">
              →
            </span>
          </Link>
          {exclusao ? (
            <p className="text-ui-15 text-tinta-2">
              Exclusão pedida. Tudo será apagado a partir de {exclusao.apagarEm}
              .
            </p>
          ) : acoes ? (
            <button
              type="button"
              onClick={() => setAberta(true)}
              className="text-ui-17 text-erro min-h-alvo inline-flex items-center self-start font-medium underline-offset-4 hover:underline"
            >
              Excluir o livro
            </button>
          ) : null}
          {acoes ? (
            <PedirExclusao
              aberta={aberta}
              fechar={() => setAberta(false)}
              livroId={livroId}
              autor={autor}
              pedir={acoes.pedirExclusao}
            />
          ) : null}
        </>
      ) : null}
    </section>
  );
}

function PedirExclusao({
  aberta,
  fechar,
  livroId,
  autor,
  pedir,
}: {
  aberta: boolean;
  fechar: () => void;
  livroId: string;
  autor: string;
  pedir: AcoesSeusDados["pedirExclusao"];
}) {
  const [confirmacao, setConfirmacao] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const confere = normalizar(confirmacao) === normalizar(autor);
  return (
    <FolhaInferior
      aberta={aberta}
      aoFechar={fechar}
      titulo={`Excluir o livro de ${autor}`}
    >
      <ul className="text-ui-17 text-tinta flex flex-col gap-2">
        <li>Apaga áudios, textos, fotos e mensagens.</li>
        <li>Os QR impressos param de tocar.</li>
        <li>Você tem 7 dias para desistir.</li>
      </ul>
      <Link
        href={`/livro/${livroId}/baixar`}
        className="text-ui-17 text-floresta min-h-alvo inline-flex items-center self-start font-medium underline-offset-4 hover:underline"
      >
        Baixar tudo antes
      </Link>
      <Campo
        rotulo={`Escreva ${autor} para confirmar`}
        value={confirmacao}
        onChange={(e) => setConfirmacao(e.target.value)}
        autoComplete="off"
      />
      {erro ? <Aviso ok={false}>{erro}</Aviso> : null}
      <Botao
        larguraTotal
        disabled={!confere}
        carregando={pendente}
        onClick={() =>
          iniciar(async () => {
            const r = await pedir(confirmacao);
            if (!r.ok) setErro(r.mensagem);
            else fechar();
          })
        }
      >
        Pedir exclusão
      </Botao>
    </FolhaInferior>
  );
}

/** Faixa da home enquanto a exclusão espera a carência (P87). */
export function FaixaExclusao({
  exclusao,
  ehResponsavel,
  cancelar,
}: {
  exclusao: NonNullable<ExclusaoDaTela>;
  ehResponsavel: boolean;
  cancelar?: AcoesSeusDados["cancelarExclusao"];
}) {
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  return (
    <div
      role="status"
      className="rounded-cartao border-erro/40 bg-papel flex flex-col gap-2 border p-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <p className="text-ui-15 text-tinta">
        Exclusão pedida. Tudo será apagado a partir de {exclusao.apagarEm}.
      </p>
      {ehResponsavel && cancelar && !exclusao.doTitular ? (
        <Botao
          variante="secundario"
          carregando={pendente}
          onClick={() =>
            iniciar(async () => {
              const r = await cancelar();
              if (!r.ok) setErro(r.mensagem);
            })
          }
        >
          Cancelar exclusão
        </Botao>
      ) : null}
      {erro ? <Aviso ok={false}>{erro}</Aviso> : null}
    </div>
  );
}
