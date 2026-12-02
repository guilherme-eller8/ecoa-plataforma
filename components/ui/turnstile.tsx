"use client";

// Turnstile invisível (S5, T69): /comprar (1 widget, nós conferimos), /entrar e o convite (2:
// um nosso e um para o CAPTCHA do Supabase, porque cada token vale uma vez). Modo "managed" com
// aparência interaction-only: a caixa só aparece, acima do botão, se a Cloudflare desconfiar.
// Sem siteKey (vitrine, e2e sem rede, configuração ausente), não desenha nada.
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

type Props = {
  siteKey?: string;
  acao: "comprar" | "entrar" | "convite";
  quantos: 1 | 2;
  /** Muda depois de cada resposta do servidor: os widgets recomeçam (token vale uma vez). */
  reiniciar?: unknown;
};

export function Turnstile({ siteKey, acao, quantos, reiniciar }: Props) {
  const nosso = useRef<HTMLDivElement>(null);
  const auth = useRef<HTMLDivElement>(null);
  const ids = useRef<string[]>([]);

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
        // Sem o script, o envio vai sem token e o servidor pede para tentar de novo.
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
