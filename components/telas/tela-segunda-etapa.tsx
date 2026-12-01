"use client";

// Segunda etapa do admin (S2): o código do app autenticador. Uma ação por tela: cadastrar o
// app (uma vez) ou digitar o código (todas as outras). Recebe as ações por props.
import { useState, useTransition, type FormEvent } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Botao } from "@/components/ui/botao";
import { Campo } from "@/components/ui/campo";
import { Copiar } from "@/components/ui/copiar";
import { Marca } from "@/components/ui/marca";
import type { Resposta } from "@/lib/livro/tipos";

type Cadastro = { fator: string; qr: string; segredo: string };

export type AcoesSegundaEtapa = {
  comecarCadastro: () => Promise<Resposta<Cadastro>>;
  confirmarCadastro: (fator: string, codigo: string) => Promise<Resposta>;
  entrarComCodigo: (codigo: string) => Promise<Resposta>;
};

type Props = {
  modo: "cadastrar" | "codigo";
  acoes: AcoesSegundaEtapa;
  /** Só no styleguide: abre já com o QR na tela. */
  cadastroInicial?: Cadastro | null;
};

export function TelaSegundaEtapa({
  modo,
  acoes,
  cadastroInicial = null,
}: Props) {
  const [cadastro, setCadastro] = useState<Cadastro | null>(cadastroInicial);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  const enviar = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const codigo = String(new FormData(e.currentTarget).get("codigo") ?? "");
    setErro(null);
    iniciar(async () => {
      const r = cadastro
        ? await acoes.confirmarCadastro(cadastro.fator, codigo)
        : await acoes.entrarComCodigo(codigo);
      if (r && !r.ok) setErro(r.mensagem);
    });
  };

  const formulario = (rotuloBotao: string) => (
    <form onSubmit={enviar} className="flex flex-col gap-4">
      <Campo
        rotulo="Código de 6 números"
        name="codigo"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9 -]*"
        maxLength={7}
        required
        autoFocus={modo === "codigo"}
        erro={erro ?? undefined}
      />
      <Botao type="submit" larguraTotal carregando={pendente}>
        {rotuloBotao}
      </Botao>
    </form>
  );

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-6 pt-10 pb-12">
      <Marca />
      <div className="flex flex-1 flex-col justify-center gap-6 py-12">
        {modo === "codigo" ? (
          <>
            <h1 className="font-ui text-tinta text-[26px] leading-tight font-semibold md:text-[32px]">
              Código de acesso
            </h1>
            <p className="text-ui-17 text-tinta-2">
              Abra o aplicativo autenticador e digite o código da Ecoa.
            </p>
            {formulario("Entrar no admin")}
          </>
        ) : !cadastro ? (
          <>
            <h1 className="font-ui text-tinta text-[26px] leading-tight font-semibold md:text-[32px]">
              Proteja o admin
            </h1>
            <p className="text-ui-17 text-tinta-2">
              O admin pede um código do celular além do e-mail. Instale um
              aplicativo autenticador e toque abaixo.
            </p>
            {erro ? <Aviso ok={false}>{erro}</Aviso> : null}
            <Botao
              larguraTotal
              carregando={pendente}
              onClick={() =>
                iniciar(async () => {
                  setErro(null);
                  const r = await acoes.comecarCadastro();
                  if (r.ok) setCadastro(r.dados);
                  else setErro(r.mensagem);
                })
              }
            >
              Mostrar o QR
            </Botao>
          </>
        ) : (
          <>
            <h1 className="font-ui text-tinta text-[26px] leading-tight font-semibold md:text-[32px]">
              Leia o QR no aplicativo
            </h1>
            {/* O Supabase devolve o QR como SVG em data: (nada sai para outro site). */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={cadastro.qr}
              alt="QR para o aplicativo autenticador"
              width={200}
              height={200}
              className="rounded-interno border-linha-forte self-center border bg-white p-2"
            />
            <div className="flex flex-wrap items-center gap-x-3">
              <p className="text-ui-15 text-tinta-2">Não dá para ler o QR?</p>
              <Copiar texto={cadastro.segredo} rotulo="Copiar o código" />
            </div>
            <p className="text-ui-15 text-tinta-2">
              Leia o mesmo QR num 2º aparelho: se perder o celular, você entra
              pelo outro.
            </p>
            {formulario("Confirmar")}
          </>
        )}
      </div>
    </main>
  );
}
