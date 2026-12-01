// Frase de aceite ao lado do botão (P85) e rodapé com os dois documentos.
import Link from "next/link";

const LINK =
  "text-floresta font-medium underline underline-offset-4 decoration-1";

/** "Ao continuar, você aceita os Termos de uso e a Política de privacidade." */
export function FraseAceite({
  acao = "continuar",
  className = "",
}: {
  acao?: string;
  className?: string;
}) {
  return (
    <p className={`font-ui text-tinta-2 text-ui-15 leading-snug ${className}`}>
      Ao {acao}, você aceita os{" "}
      <Link href="/termos" target="_blank" className={LINK}>
        Termos de uso
      </Link>{" "}
      e a{" "}
      <Link href="/privacidade" target="_blank" className={LINK}>
        Política de privacidade
      </Link>
      .
    </p>
  );
}

/** Rodapé discreto: "Termos · Privacidade". */
export function RodapeTermos({ className = "" }: { className?: string }) {
  return (
    <p className={`font-ui text-tinta-2 text-ui-15 ${className}`}>
      <Link
        href="/termos"
        className="min-h-alvo inline-flex items-center hover:underline"
      >
        Termos
      </Link>
      <span aria-hidden="true"> · </span>
      <Link
        href="/privacidade"
        className="min-h-alvo inline-flex items-center hover:underline"
      >
        Privacidade
      </Link>
    </p>
  );
}

/** Nas portas sem login que pedem consentimento (autor, causo, mensagem): abre a política. */
export function LinkPrivacidade({ className = "" }: { className?: string }) {
  return (
    <Link
      href="/privacidade"
      target="_blank"
      className={`font-ui text-ui-15 text-floresta min-h-alvo inline-flex items-center self-start underline-offset-4 hover:underline ${className}`}
    >
      Como cuidamos dos seus dados
    </Link>
  );
}
