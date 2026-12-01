import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { nivelAdmin } from "@/lib/acesso-admin";
import { envPublico } from "@/lib/env-publico";
import {
  APARELHO_DURA_S,
  COOKIE_APARELHO,
  aparelhoValido,
} from "@/lib/familia/aparelho";
import { decidirQr, type DecisaoQr } from "@/lib/qr/host";
import {
  CABECALHOS_PRIVADOS,
  decidirRota,
  ehPaginaComToken,
} from "@/lib/rotas";

// Links da família (/f) e de mensagens (/m, prompt 12): sem sessão nem chamada ao Supabase.
// Grava o cookie do aparelho na requisição (a página já o lê no primeiro acesso) e na resposta,
// só para aquele caminho (os dois cookies convivem), e pede para não indexar nem vazar o token
// pelo Referer.
function proxyAparelho(request: NextRequest, caminho: "/f" | "/m") {
  const atual = request.cookies.get(COOKIE_APARELHO)?.value;
  const valor = aparelhoValido(atual) ? atual : crypto.randomUUID();
  if (valor !== atual) request.cookies.set(COOKIE_APARELHO, valor);
  const resposta = NextResponse.next({ request });
  if (valor !== atual)
    resposta.cookies.set(COOKIE_APARELHO, valor, {
      httpOnly: true,
      sameSite: "lax",
      secure: request.nextUrl.protocol === "https:",
      maxAge: APARELHO_DURA_S,
      path: caminho,
    });
  resposta.headers.set("Referrer-Policy", "no-referrer");
  resposta.headers.set("X-Robots-Tag", "noindex, nofollow");
  return resposta;
}

// Link do autor: sem sessão nem chamada ao Supabase (quem abre não tem login). O token fica
// fora do Referer e da indexação.
function proxyAutor(request: NextRequest) {
  const resposta = NextResponse.next({ request });
  resposta.headers.set("Referrer-Policy", "no-referrer");
  resposta.headers.set("X-Robots-Tag", "noindex, nofollow");
  return resposta;
}

// Player do QR (prompt 10): sem sessão nem Supabase. No host ouvir., só / e /{código} existem;
// no host app., /ouvir vai para o ouvir. (o player não roda na origem dos cookies de sessão).
function proxyQr(request: NextRequest, decisao: NonNullable<DecisaoQr>) {
  let resposta: NextResponse;
  if (decisao.tipo === "reescrever")
    resposta = NextResponse.rewrite(new URL(decisao.destino, request.url));
  else if (decisao.tipo === "redirecionar")
    resposta = NextResponse.redirect(decisao.url, 308);
  else if (decisao.tipo === "nao_encontrado")
    resposta = NextResponse.rewrite(new URL("/nao-encontrado", request.url), {
      status: 404,
    });
  else resposta = NextResponse.next({ request });
  resposta.headers.set("Cache-Control", "private, no-store");
  resposta.headers.set("Referrer-Policy", "no-referrer");
  resposta.headers.set("X-Robots-Tag", "noindex, nofollow");
  return resposta;
}

// História compartilhada no grupo (/o/{token}, prompt 11): sem sessão nem Supabase, como o
// link do autor; sem cache, para desligar o link valer na hora.
function proxyCompartilhada(request: NextRequest) {
  return comCabecalhosPrivados(NextResponse.next({ request }));
}

function comCabecalhosPrivados(resposta: NextResponse) {
  for (const [chave, valor] of Object.entries(CABECALHOS_PRIVADOS))
    resposta.headers.set(chave, valor);
  return resposta;
}

// Renova a sessão do Supabase a cada requisição e decide redirects e 404 antes de renderizar.
export async function proxy(request: NextRequest) {
  // Antes de /f e /a: no host ouvir., nem o link da família nem o do autor existem.
  const qr = decidirQr(
    request.headers.get("host") ?? request.nextUrl.host,
    request.nextUrl.pathname,
  );
  if (qr) return proxyQr(request, qr);
  if (request.nextUrl.pathname.startsWith("/f/"))
    return proxyAparelho(request, "/f");
  // Mensagens: o link circula fora do grupo; sem cache também (rascunho é do aparelho).
  if (request.nextUrl.pathname.startsWith("/m/"))
    return comCabecalhosPrivados(proxyAparelho(request, "/m"));
  if (request.nextUrl.pathname.startsWith("/a/")) return proxyAutor(request);
  if (request.nextUrl.pathname.startsWith("/o/"))
    return proxyCompartilhada(request);
  // /convite e /resumo/sair passam pelo ramo de sessão, com os cabeçalhos de página com token.
  const privada = ehPaginaComToken(request.nextUrl.pathname);

  let resposta = NextResponse.next({ request });
  const env = envPublico();

  const supabase = createServerClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (paraGravar, cabecalhos) => {
          for (const { name, value } of paraGravar)
            request.cookies.set(name, value);
          resposta = NextResponse.next({ request });
          for (const { name, value, options } of paraGravar)
            resposta.cookies.set(name, value, options);
          for (const [chave, valor] of Object.entries(cabecalhos ?? {}))
            resposta.headers.set(chave, valor);
        },
      },
    },
  );

  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  const nivel = nivelAdmin(claims);
  const decisao = decidirRota(request.nextUrl.pathname, {
    temSessao: Boolean(claims?.sub),
    ehAdmin: nivel === "admin",
    faltaSegundaEtapa: nivel === "falta_segunda_etapa",
  });

  if (!decisao) return privada ? comCabecalhosPrivados(resposta) : resposta;

  const final =
    decisao.tipo === "redirect"
      ? NextResponse.redirect(new URL(decisao.destino, request.url))
      : NextResponse.rewrite(new URL("/nao-encontrado", request.url), {
          status: 404,
        });
  // Leva junto os cookies de sessão renovados.
  for (const cookie of resposta.cookies.getAll()) final.cookies.set(cookie);
  return privada ? comCabecalhosPrivados(final) : final;
}

export const config = {
  // Caminhos com token explícitos: um token nunca pode cair na exclusão de arquivos estáticos.
  matcher: [
    "/f/:path*",
    "/m/:path*",
    "/a/:path*",
    "/o/:path*",
    "/convite/:path*",
    "/resumo/sair/:path*",
    // /api/inngest e /api/asaas ficam de fora: o Inngest e o aviso do Asaas chamam sem sessão.
    "/((?!_next/static|_next/image|api/inngest|api/asaas|favicon.ico|.*\\.[a-z0-9]+$).*)",
  ],
};
