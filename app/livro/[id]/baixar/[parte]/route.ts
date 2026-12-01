// Baixar tudo, uma parte por vez (P86, T63). Montado na hora, sem guardar nada: cada arquivo
// vem do Storage por URL assinada e passa direto para o zip (sem compressão; áudio e JPEG já
// são comprimidos). O Content-Length vai certo: um corte no meio aparece como download que
// falhou, não como zip pela metade.
import { downloadZip, predictLength } from "client-zip";
import { after } from "next/server";
import { PACOTE_PARTES_POR_HORA } from "@/lib/config";
import { lerEventos, registrarEvento } from "@/lib/eventos";
import { livroDaAcao } from "@/lib/livro/acesso";
import { montarPacote } from "@/lib/pacote/dados";
import { nomeDoZip } from "@/lib/pacote/nomes";
import { CABECALHOS_PRIVADOS } from "@/lib/rotas";
import { assinarLeitura } from "@/lib/storage/assinar";
import { aceitouTermos } from "@/lib/termos/servidor";

export const maxDuration = 300;

function pagina(status: number, frase: string, voltar: string) {
  return new Response(
    `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Baixar tudo</title><body style="font-family:system-ui;padding:32px;max-width:28rem;margin:auto;font-size:18px;line-height:1.45;color:#1c1917;background:#fbf8f1"><p>${frase}</p><p><a href="${voltar}" style="color:#2f5d46">Voltar</a></p></body></html>`,
    {
      status,
      headers: {
        ...CABECALHOS_PRIVADOS,
        "Content-Type": "text/html; charset=utf-8",
      },
    },
  );
}

export async function GET(
  request: Request,
  { params }: RouteContext<"/livro/[id]/baixar/[parte]">,
) {
  const { id, parte } = await params;
  const a = await livroDaAcao(id);
  // Só o responsável baixa (P86, P60). Para os outros, a rota nem existe.
  if (!a || a.livro.papel !== "responsavel" || !(await aceitouTermos()))
    return pagina(404, "Não achamos esta página.", "/");
  const voltar = `/livro/${a.livro.id}/baixar`;
  const numero = Number(parte);
  if (!Number.isInteger(numero) || numero < 1)
    return pagina(404, "Não achamos esta parte.", voltar);

  const umaHora = new Date(Date.now() - 60 * 60_000).toISOString();
  const recentes = await lerEventos({
    livro: a.livro.id,
    acoes: ["pacote_baixado"],
    desde: umaHora,
    limite: PACOTE_PARTES_POR_HORA + 1,
  }).catch(() => []);
  if (recentes.length >= PACOTE_PARTES_POR_HORA)
    return pagina(
      429,
      "Muitos downloads agora. Tente de novo em 1 hora.",
      voltar,
    );

  const pacote = await montarPacote(a.livro, a.usuario);
  const lista = new URL(request.url).searchParams.get("lista");
  if (lista !== pacote.hash)
    return pagina(
      409,
      "Algo novo chegou ao livro. Abra a página de novo.",
      voltar,
    );
  const atual = pacote.partes[numero - 1];
  if (!atual) return pagina(404, "Não achamos esta parte.", voltar);

  // URLs assinadas por bucket, válidas por 1 h (só caminhos lidos do banco).
  const assinadas = new Map<string, string>();
  for (const bucket of ["audios", "acervo", "causos", "mensagens"] as const) {
    const caminhos = atual.arquivos
      .filter((x) => x.bucket === bucket)
      .map((x) => x.caminho);
    for (const [caminho, url] of await assinarLeitura(bucket, caminhos))
      if (url) assinadas.set(`${bucket}/${caminho}`, url);
  }

  const agora = new Date();
  const textos = numero === 1 ? pacote.textos : [];
  const metadados = [
    ...textos.map((t) => ({ name: t.nome, input: t.conteudo })),
    ...atual.arquivos.map((x) => ({ name: x.nome, size: x.bytes })),
  ];

  async function* entradas() {
    for (const t of textos)
      yield { name: t.nome, input: t.conteudo, lastModified: agora };
    for (const x of atual.arquivos) {
      const url = assinadas.get(`${x.bucket}/${x.caminho}`);
      const r = url ? await fetch(url) : null;
      // Sem o arquivo, o download falha (Content-Length não fecha): nunca um zip incompleto calado.
      if (!r?.ok || !r.body) throw new Error("arquivo_indisponivel");
      yield { name: x.nome, input: r.body, size: x.bytes, lastModified: agora };
    }
  }

  const zip = downloadZip(entradas(), { length: predictLength(metadados) });
  after(() =>
    registrarEvento({
      quem: a.usuario.id,
      papel: "responsavel",
      acao: "pacote_baixado",
      livro: a.livro.id,
      detalhes: { parte: numero, partes: pacote.partes.length },
    }),
  );
  return new Response(zip.body, {
    headers: {
      ...CABECALHOS_PRIVADOS,
      "Content-Type": "application/zip",
      "Content-Length": zip.headers.get("Content-Length") ?? "",
      "Content-Disposition": `attachment; filename="${nomeDoZip(pacote.autor, numero, pacote.partes.length)}"`,
    },
  });
}
