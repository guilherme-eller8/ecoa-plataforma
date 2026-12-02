// Cabeçalhos de segurança do site inteiro (S3, auditoria de 01/12/2026, H1 a H9; T67).
// Puro e testado; next.config.ts aplica em toda rota.
//
// CSP sem nonce: nonce exige renderização dinâmica em todas as páginas e é incompatível com o
// PPR de cacheComponents (docs do Next, guia de CSP). Os scripts inline do RSC pedem
// 'unsafe-inline'; o resto fica fechado, para que um script injetado não consiga mandar nada
// para fora (connect, img, media só para a própria origem e o Supabase), nem virar moldura,
// nem trocar a base, nem enviar formulário para outro site.
//
// S5 (T69): o Turnstile da Cloudflare entra só em script-src (o api.js) e frame-src (o desafio
// roda num iframe). O resto continua fechado.

export type OpcoesCabecalhos = {
  /** NEXT_PUBLIC_SUPABASE_URL (https://{ref}.supabase.co). */
  supabaseUrl: string;
  /** next dev: o React precisa de eval e do websocket do HMR. */
  dev?: boolean;
  /** Deploy de prévia: a barra da Vercel (vercel.live) só existe lá. */
  previa?: boolean;
};

export type Cabecalho = { key: string; value: string };

/** As origens do Supabase: API, Realtime (wss) e o host de upload TUS ({ref}.storage). */
export function origensSupabase(supabaseUrl: string) {
  const u = new URL(supabaseUrl);
  const https = `${u.protocol}//${u.host}`;
  const ws = `${u.protocol === "https:" ? "wss" : "ws"}://${u.host}`;
  const storage = u.hostname.endsWith(".supabase.co")
    ? `${u.protocol}//${u.hostname.replace(/\.supabase\.co$/, ".storage.supabase.co")}`
    : null;
  return { https, ws, storage };
}

// Checkout do Asaas: o formulário da compra pode terminar num redirect para lá (form-action
// vale também para o redirect de um POST).
const ASAAS = [
  "https://asaas.com",
  "https://www.asaas.com",
  "https://sandbox.asaas.com",
];
const VERCEL_LIVE = "https://vercel.live";
export const TURNSTILE = "https://challenges.cloudflare.com";

export function politicaDeConteudo({
  supabaseUrl,
  dev = false,
  previa = false,
}: OpcoesCabecalhos): string {
  const sb = origensSupabase(supabaseUrl);
  const supabase = [sb.https, sb.ws, ...(sb.storage ? [sb.storage] : [])];
  const live = previa ? [VERCEL_LIVE] : [];
  const diretivas: [string, string[]][] = [
    ["default-src", ["'self'"]],
    [
      "script-src",
      [
        "'self'",
        "'unsafe-inline'",
        ...(dev ? ["'unsafe-eval'"] : []),
        TURNSTILE,
        ...live,
      ],
    ],
    ["style-src", ["'self'", "'unsafe-inline'", ...live]],
    ["img-src", ["'self'", "blob:", "data:", sb.https, ...live]],
    ["media-src", ["'self'", "blob:", sb.https]],
    ["font-src", ["'self'", ...live]],
    [
      "connect-src",
      [
        "'self'",
        ...supabase,
        ...(dev ? ["ws:"] : []),
        ...(previa ? [VERCEL_LIVE, "wss://ws-us3.pusher.com"] : []),
      ],
    ],
    ["worker-src", ["'self'", "blob:"]],
    ["manifest-src", ["'self'"]],
    ["frame-src", [TURNSTILE, ...live]],
    ["object-src", ["'none'"]],
    ["base-uri", ["'none'"]],
    ["form-action", ["'self'", ...ASAAS]],
    ["frame-ancestors", ["'none'"]],
  ];
  // Sem upgrade-insecure-requests: tudo já é https com HSTS, e no http local ele quebrava o
  // redirect do service worker (Compartilhar do Android, e2e/pwa.spec.ts).
  return diretivas.map(([k, v]) => `${k} ${v.join(" ")}`).join("; ");
}

export function cabecalhosDeSeguranca(o: OpcoesCabecalhos): Cabecalho[] {
  return [
    { key: "Content-Security-Policy", value: politicaDeConteudo(o) },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    // O app não precisa de Referer em lugar nenhum; as páginas com token já iam sem.
    { key: "Referrer-Policy", value: "no-referrer" },
    {
      key: "Permissions-Policy",
      value:
        "microphone=(self), camera=(), geolocation=(), payment=(), usb=(), serial=(), hid=(), bluetooth=(), interest-cohort=()",
    },
    {
      key: "Strict-Transport-Security",
      value: "max-age=63072000; includeSubDomains",
    },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  ];
}
