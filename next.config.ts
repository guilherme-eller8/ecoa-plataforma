import type { NextConfig } from "next";
import { cabecalhosDeSeguranca } from "./lib/seguranca/cabecalhos";

// S3 (T67): a CSP conhece o Supabase do ambiente. Produção sem a URL não sobe.
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
if (!supabaseUrl && process.env.VERCEL_ENV === "production")
  throw new Error("Falta NEXT_PUBLIC_SUPABASE_URL para montar a CSP");
const SEGURANCA = cabecalhosDeSeguranca({
  supabaseUrl: supabaseUrl ?? "http://127.0.0.1:54321",
  dev: process.env.NODE_ENV === "development",
  previa: process.env.VERCEL_ENV === "preview",
});

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  poweredByHeader: false, // S3 (H9): sem impressão digital do framework
  // Os prompts são lidos do disco em tempo de execução (leitura dinâmica: o tracing não vê).
  // Typst (binário nativo) e mupdf (WASM) ficam fora do bundle e vão inteiros para a função.
  serverExternalPackages: [
    "@myriaddreamin/typst-ts-node-compiler",
    "mupdf",
    "sharp",
  ],
  outputFileTracingIncludes: {
    // Página de amostra: template e fontes lidos do disco.
    "/livro/[id]/historias/[historiaId]/amostra": [
      "./lib/livro/typst/**",
      "./lib/livro/fontes/*.ttf",
    ],
    // O ffmpeg do recorte do QR é achado em tempo de execução (o tracing não vê).
    // Montar o livro: templates e fontes do Typst, lidos do disco (prompt 13).
    "/api/inngest": [
      "./lib/ai/prompts/**/*",
      "./node_modules/ffmpeg-static/ffmpeg",
      "./lib/livro/typst/**",
      "./lib/livro/fontes/*.ttf",
    ],
  },
  // A Vercel roda glibc: a variante musl do Typst (52 MB) só engordaria a função (Q12, limite 250 MB).
  outputFileTracingExcludes: {
    "/api/inngest": [
      "./node_modules/@myriaddreamin/typst-ts-node-compiler-linux-x64-musl/**",
    ],
    "/livro/[id]/historias/[historiaId]/amostra": [
      "./node_modules/@myriaddreamin/typst-ts-node-compiler-linux-x64-musl/**",
    ],
  },
  partialPrefetching: true,
  // O service worker nunca fica em cache: uma versão nova vale na próxima abertura.
  async headers() {
    return [
      // S3 (H1 a H9): CSP, moldura, nosniff, Referer, permissões, HSTS e COOP em toda rota.
      { source: "/:path*", headers: SEGURANCA },
      // Player do QR: a URL assinada do áudio nunca fica em cache de ninguém.
      {
        source: "/ouvir/:path*",
        headers: [
          { key: "Cache-Control", value: "private, no-store" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
      {
        source: "/sw.js",
        headers: [
          {
            key: "Cache-Control",
            value: "no-cache, no-store, must-revalidate",
          },
          {
            key: "Content-Security-Policy",
            value: "default-src 'self'; script-src 'self'",
          },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
