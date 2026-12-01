"use client";

// /comprar/{compra} (P83, P84): nome e CPF, Pix na própria página (principal) ou cartão no
// Checkout do Asaas, e o estado do pagamento. Nome e CPF só passam pela ação do servidor.
import Link from "next/link";
import { useActionState, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Botao } from "@/components/ui/botao";
import { Campo } from "@/components/ui/campo";
import { Copiar } from "@/components/ui/copiar";
import { Marca } from "@/components/ui/marca";
import { RodapeTermos } from "@/components/ui/termos";
import { MAX_PARCELAS_CARTAO } from "@/lib/config";
import { mascararCpf, type EstadoDaTela } from "@/lib/pagamento/estado";
import type { AcaoFormulario } from "@/lib/resultado";
import { FaixaDeTeste } from "./tela-comprar";

export type PropsTelaCompra = {
  estado: EstadoDaTela;
  modoTeste: boolean;
  preco: string; // "R$ 467"
  /** Só com o cookie do dono. */
  emailMascarado: string | null;
  qr: { imagem: string; codigo: string } | null;
  /** Só com o cookie do dono. */
  gerarPix?: AcaoFormulario;
  pagarComCartao?: AcaoFormulario;
  /** Passou de 10 min esperando: "Pode fechar". */
  esperouDemais: boolean;
  entrarComGoogle: () => Promise<void> | void;
};

export function TelaCompra(props: PropsTelaCompra) {
  // "Tentar de novo" (não passou) e "Pagar de outro jeito" (voltou do Checkout) voltam a escolher.
  const [escolherDeNovo, setEscolherDeNovo] = useState(false);
  const estado =
    escolherDeNovo && props.gerarPix ? ("escolher" as const) : props.estado;

  return (
    <div className="flex min-h-dvh flex-col">
      {props.modoTeste ? <FaixaDeTeste /> : null}
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-6 pt-10 pb-12">
        <Marca />
        <div className="flex flex-1 flex-col justify-center gap-8 py-12">
          {estado === "escolher" ? (
            <Escolher {...props} />
          ) : estado === "pix" ? (
            <Pix {...props} />
          ) : estado === "conferindo_cartao" ? (
            <Mensagem
              titulo="Conferindo o pagamento…"
              frase={
                props.esperouDemais
                  ? "Pode fechar: avisamos por e-mail."
                  : "Leva poucos segundos."
              }
            >
              {props.gerarPix ? (
                <Botao variante="texto" onClick={() => setEscolherDeNovo(true)}>
                  Pagar de outro jeito
                </Botao>
              ) : null}
            </Mensagem>
          ) : estado === "pronto" ? (
            <Pronto {...props} />
          ) : estado === "nao_passou" ? (
            <Mensagem
              titulo="O pagamento não passou."
              frase="Nada foi cobrado."
            >
              <Botao className="w-full" onClick={() => setEscolherDeNovo(true)}>
                Tentar de novo
              </Botao>
            </Mensagem>
          ) : estado === "conferindo" ? (
            <Mensagem
              titulo="Estamos conferindo seu pagamento."
              frase="Avisamos por e-mail."
            />
          ) : estado === "esperando" ? (
            <Mensagem
              titulo="Esperando o pagamento."
              frase="Quando cair, esta página avisa."
            />
          ) : (
            <Mensagem
              titulo="Abra no aparelho onde começou."
              frase="Ou comece de novo."
            >
              <Link
                href="/comprar"
                className="font-ui bg-floresta text-papel inline-flex min-h-14 w-full items-center justify-center rounded-full px-7 text-[17px] font-semibold"
              >
                Começar de novo
              </Link>
            </Mensagem>
          )}
        </div>
        <RodapeTermos className="mt-auto pt-10" />
      </main>
    </div>
  );
}

function Titulo({ children }: { children: React.ReactNode }) {
  return (
    <h1 className="font-ui text-tinta text-[26px] leading-tight font-semibold md:text-[32px]">
      {children}
    </h1>
  );
}

function Mensagem({
  titulo,
  frase,
  children,
}: {
  titulo: string;
  frase: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Titulo>{titulo}</Titulo>
        <p className="font-ui text-tinta-2 text-[17px]">{frase}</p>
      </div>
      {children}
    </div>
  );
}

function Escolher({ preco, gerarPix, pagarComCartao }: PropsTelaCompra) {
  const [cpf, setCpf] = useState("");
  const [rPix, acaoPix, gerando] = useActionState(
    gerarPix ?? (async () => null),
    null,
  );
  const [rCartao, acaoCartao, indo] = useActionState(
    pagarComCartao ?? (async () => null),
    null,
  );
  const erro =
    (rPix && !rPix.ok && rPix) || (rCartao && !rCartao.ok && rCartao);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Titulo>{preco} · plano de 1 ano</Titulo>
        <p className="font-ui text-tinta-2 text-[17px]">
          Pix aqui mesmo, ou cartão em até {MAX_PARCELAS_CARTAO}x sem juros.
        </p>
      </div>
      <form action={acaoPix} className="flex flex-col gap-5">
        <Campo
          rotulo="Nome completo"
          name="nome"
          autoComplete="off"
          autoCapitalize="words"
          required
        />
        <Campo
          rotulo="CPF"
          name="cpf"
          inputMode="numeric"
          autoComplete="off"
          placeholder="000.000.000-00"
          required
          value={cpf}
          onChange={(e) => setCpf(mascararCpf(e.target.value))}
        />
        <Botao
          type="submit"
          carregando={gerando}
          disabled={indo}
          className="w-full"
        >
          Gerar Pix
        </Botao>
        <Botao
          type="submit"
          variante="texto"
          formAction={acaoCartao}
          formNoValidate
          carregando={indo}
          disabled={gerando}
        >
          Pagar com cartão em até {MAX_PARCELAS_CARTAO}x
        </Botao>
        {erro ? <Aviso ok={false}>{erro.mensagem}</Aviso> : null}
        <p className="font-ui text-tinta-2 text-[15px]">
          Nome e CPF só para o Pix, direto no Asaas. A Ecoa não guarda o CPF. No
          cartão, você preenche tudo na página do Asaas.
        </p>
      </form>
    </div>
  );
}

function Pix({ qr, preco, pagarComCartao, esperouDemais }: PropsTelaCompra) {
  const [rCartao, acaoCartao, indo] = useActionState(
    pagarComCartao ?? (async () => null),
    null,
  );
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Titulo>Pague {preco} com Pix</Titulo>
        <p className="font-ui text-tinta-2 text-[17px]">
          No celular, copie o código e cole no app do banco.
        </p>
      </div>
      {qr ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element -- QR do Asaas em base64 */}
          <img
            src={`data:image/png;base64,${qr.imagem}`}
            alt="QR do Pix"
            width={240}
            height={240}
            className="self-center rounded-2xl bg-white p-3"
          />
          <Copiar
            texto={qr.codigo}
            rotulo="Copiar código Pix"
            variante="principal"
          />
        </>
      ) : (
        <Aviso ok={false}>
          Não deu para mostrar o QR. Recarregue a página.
        </Aviso>
      )}
      <p className="font-ui text-tinta text-[17px]">
        {esperouDemais
          ? "Pode fechar: avisamos por e-mail quando o Pix cair."
          : "Esperando o pagamento. Pode fechar: avisamos por e-mail."}
      </p>
      {pagarComCartao ? (
        <form action={acaoCartao} className="flex flex-col gap-3">
          <Botao type="submit" variante="texto" carregando={indo}>
            Prefiro cartão
          </Botao>
          {rCartao && !rCartao.ok ? (
            <Aviso ok={false}>{rCartao.mensagem}</Aviso>
          ) : null}
        </form>
      ) : null}
    </div>
  );
}

function Pronto({ emailMascarado, entrarComGoogle }: PropsTelaCompra) {
  const [indo, setIndo] = useState(false);
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Titulo>Pronto! Seu livro está criado.</Titulo>
        {emailMascarado ? (
          <p className="font-ui text-tinta-2 text-[17px] [overflow-wrap:anywhere]">
            Enviamos o acesso para <strong>{emailMascarado}</strong>.
          </p>
        ) : null}
      </div>
      <Botao
        className="w-full"
        carregando={indo}
        onClick={async () => {
          setIndo(true);
          await entrarComGoogle();
        }}
      >
        Entrar com Google
      </Botao>
      <p className="font-ui text-tinta-2 text-center text-[16px]">
        ou abra o e-mail
      </p>
    </div>
  );
}
