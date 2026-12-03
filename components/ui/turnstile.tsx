"use client";

// Turnstile invisível (S5, T69): /comprar (1 widget, nós conferimos), /entrar e o convite (2:
// um nosso e um para o CAPTCHA do Supabase, porque cada token vale uma vez). Modo "managed" com
// aparência interaction-only: a caixa só aparece, acima do botão, se a Cloudflare desconfiar.
// Sem siteKey (vitrine, e2e sem rede, configuração ausente), não desenha nada.
// O desafio leva alguns segundos no celular: se a pessoa toca antes, o envio espera os tokens
// (o botão mostra "carregando") e segue sozinho, em vez de voltar com "toque de novo".
import { useEffect, useRef } from "react";
import { CAMPO_TOKEN, CAMPO_TOKEN_AUTH } from "@/lib/seguranca/campos";

const SCRIPT =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

type OpcoesWidget = {
  sitekey: string;
  action: string;
  appearance: "interaction-only";
  language: string;
  size: "flexible";
  "response-field-name": string;
};

type ApiTurnstile = {
  render: (el: HTMLElement, o: OpcoesWidget) => string | undefined;
  reset: (id: string) => void;
  remove: (id: string) => void;
};

declare global {
  interface Window {
    turnstile?: ApiTurnstile;
  }
}

let carregando: Promise<ApiTurnstile> | null = null;

function carregarScript(): Promise<ApiTurnstile> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  carregando ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = SCRIPT;
    s.async = true;
    s.onload = () =>
      window.turnstile
        ? resolve(window.turnstile)
        : reject(new Error("sem api"));
    s.onerror = () => {
      carregando = null;
      reject(new Error("script"));
    };
    document.head.appendChild(s);
  });
  return carregando;
}

/** Quanto o envio espera o desafio antes de seguir sem token (o servidor responde a frase). */
const ESPERA_MAXIMA_MS = 10_000;
const INTERVALO_MS = 200;

type Props = {
  siteKey?: string;
  acao: "comprar" | "entrar" | "convite";
  quantos: 1 | 2;
  /** Muda depois de cada resposta do servidor: os widgets recomeçam (token vale uma vez). */
  reiniciar?: unknown;
  /** Avisa a tela enquanto o envio espera o desafio, para o botão mostrar "carregando". */
  aoEsperar?: (esperando: boolean) => void;
};

export function Turnstile({
  siteKey,
  acao,
  quantos,
  reiniciar,
  aoEsperar,
}: Props) {
  const nosso = useRef<HTMLDivElement>(null);
  const auth = useRef<HTMLDivElement>(null);
  const ids = useRef<string[]>([]);
  const semScript = useRef(false);
  const aviso = useRef(aoEsperar);
  useEffect(() => {
    aviso.current = aoEsperar;
  });

  // Segura o envio até os tokens chegarem. Um ouvinte nativo no formulário roda antes do React,
  // e o React não chama a ação de um envio com preventDefault.
  useEffect(() => {
    const form = nosso.current?.closest("form");
    if (!siteKey || !form) return;
    const campos: [HTMLDivElement | null, string][] = [
      [nosso.current, CAMPO_TOKEN],
    ];
    if (quantos === 2) campos.push([auth.current, CAMPO_TOKEN_AUTH]);
    const prontos = () =>
      campos.every(([el, campo]) =>
        Boolean(
          el?.querySelector<HTMLInputElement>(`input[name="${campo}"]`)?.value,
        ),
      );
    let espera: ReturnType<typeof setInterval> | null = null;
    let liberar = false;
    const soltar = (submitter: HTMLElement | null) => {
      if (espera) clearInterval(espera);
      espera = null;
      aviso.current?.(false);
      liberar = true;
      if (form.isConnected) form.requestSubmit(submitter);
      liberar = false;
    };
    const aoEnviar = (e: SubmitEvent) => {
      if (liberar || semScript.current || prontos()) return;
      e.preventDefault();
      if (espera) return; // já esperando: o 2º toque não faz nada
      aviso.current?.(true);
      const submitter = e.submitter;
      const inicio = Date.now();
      espera = setInterval(() => {
        if (prontos() || Date.now() - inicio > ESPERA_MAXIMA_MS)
          soltar(submitter);
      }, INTERVALO_MS);
    };
    form.addEventListener("submit", aoEnviar);
    return () => {
      form.removeEventListener("submit", aoEnviar);
      if (espera) clearInterval(espera);
    };
  }, [siteKey, quantos]);

  useEffect(() => {
    if (!siteKey) return;
    let ativo = true;
    carregarScript()
      .then((api) => {
        if (!ativo) return;
        const alvos: [HTMLDivElement | null, string, string][] = [
          [nosso.current, CAMPO_TOKEN, acao],
        ];
        if (quantos === 2)
          alvos.push([auth.current, CAMPO_TOKEN_AUTH, `${acao}-auth`]);
        ids.current = alvos.flatMap(([el, campo, action]) => {
          if (!el) return [];
          const id = api.render(el, {
            sitekey: siteKey,
            action,
            appearance: "interaction-only",
            language: "pt-BR",
            size: "flexible",
            "response-field-name": campo,
          });
          return id ? [id] : [];
        });
      })
      .catch(() => {
        // Sem o script, o envio não espera: vai sem token e o servidor pede para tentar de novo.
        semScript.current = true;
      });
    return () => {
      ativo = false;
      for (const id of ids.current) window.turnstile?.remove(id);
      ids.current = [];
    };
  }, [siteKey, acao, quantos]);

  // Cada resposta do servidor gasta os tokens: pede outros.
  const primeira = useRef(true);
  useEffect(() => {
    if (primeira.current) {
      primeira.current = false;
      return;
    }
    for (const id of ids.current) window.turnstile?.reset(id);
  }, [reiniciar]);

  if (!siteKey) return null;
  return (
    <div className="flex flex-col empty:hidden" data-turnstile={acao}>
      <div ref={nosso} />
      {quantos === 2 ? <div ref={auth} /> : null}
    </div>
  );
}
